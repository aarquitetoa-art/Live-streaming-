import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { GIFT_CATALOG } from '../shared/catalog.ts';
import { verifyRawToken } from './auth.ts';
import { SlidingWindowRateLimiter } from './rateLimiter.ts';

interface PeerClient {
  socketId: string;
  ws: WebSocket;
  uid: string | null;
  displayName: string;
  roomId: string | null;
  isHost: boolean;
}

export interface SignalingStats {
  activeRooms: number;
  connectedClients: number;
}

export function createSignalingHub(httpServer: HttpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  const peers = new Map<string, PeerClient>();
  const rooms = new Map<string, Set<string>>();
  const chatLimiter = new SlidingWindowRateLimiter(12, 10_000);

  let seq = 0;
  const nextSocketId = () => `sock_${Date.now().toString(36)}_${(++seq).toString(36)}`;

  function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastToRoom(roomId: string, payload: Record<string, unknown>, excludeSocketId?: string) {
    const members = rooms.get(roomId);
    if (!members) return;
    for (const sid of members) {
      if (sid === excludeSocketId) continue;
      const peer = peers.get(sid);
      if (peer) sendJson(peer.ws, payload);
    }
  }

  function emitPresence(roomId: string) {
    const members = rooms.get(roomId);
    const activePeers: Array<{ socketId: string; uid: string | null; displayName: string; isHost: boolean }> = [];
    if (members) {
      for (const sid of members) {
        const peer = peers.get(sid);
        if (peer) {
          activePeers.push({
            socketId: peer.socketId,
            uid: peer.uid,
            displayName: peer.displayName,
            isHost: peer.isHost,
          });
        }
      }
    }
    broadcastToRoom(roomId, {
      type: 'room:presence',
      roomId,
      viewerCount: activePeers.length,
      peers: activePeers,
    });
  }

  function leaveCurrentRoom(peer: PeerClient) {
    if (!peer.roomId) return;
    const prevRoomId = peer.roomId;
    const set = rooms.get(prevRoomId);
    if (set) {
      set.delete(peer.socketId);
      if (set.size === 0) {
        rooms.delete(prevRoomId);
      } else {
        broadcastToRoom(prevRoomId, {
          type: 'webrtc:peer-left',
          roomId: prevRoomId,
          socketId: peer.socketId,
          uid: peer.uid,
        });
        emitPresence(prevRoomId);
      }
    }
    peer.roomId = null;
    peer.isHost = false;
  }

  wss.on('connection', (ws) => {
    const socketId = nextSocketId();
    const peer: PeerClient = {
      socketId,
      ws,
      uid: null,
      displayName: 'Espectador',
      roomId: null,
      isHost: false,
    };
    peers.set(socketId, peer);
    sendJson(ws, { type: 'ws:welcome', socketId });

    ws.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'ws:error', error: 'Invalid JSON payload' });
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'auth') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        const decoded = await verifyRawToken(token);
        if (!decoded) {
          sendJson(ws, { type: 'auth:error', error: 'Invalid authentication token' });
          return;
        }
        peer.uid = decoded.uid;
        peer.displayName =
          typeof msg.displayName === 'string' && msg.displayName.trim()
            ? msg.displayName.trim().slice(0, 60)
            : decoded.name || decoded.email?.split('@')[0] || 'Creator';
        sendJson(ws, { type: 'auth:ok', uid: peer.uid, socketId });
        return;
      }

      if (type === 'room:join') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim() : '';
        if (!roomId || !/^[a-zA-Z0-9_-]{1,128}$/.test(roomId)) {
          sendJson(ws, { type: 'ws:error', error: 'Invalid roomId' });
          return;
        }
        leaveCurrentRoom(peer);
        peer.roomId = roomId;
        peer.isHost = Boolean(msg.isHost && peer.uid);
        if (!rooms.has(roomId)) {
          rooms.set(roomId, new Set());
        }
        rooms.get(roomId)!.add(socketId);

        emitPresence(roomId);
        broadcastToRoom(
          roomId,
          {
            type: 'webrtc:peer-joined',
            roomId,
            socketId,
            uid: peer.uid,
            displayName: peer.displayName,
            isHost: peer.isHost,
          },
          socketId,
        );
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(peer);
        return;
      }

      if (type === 'chat:send') {
        if (!peer.uid || !peer.roomId) {
          sendJson(ws, { type: 'ws:error', error: 'Authentication and active room required to chat' });
          return;
        }
        if (!chatLimiter.allow(`${peer.uid}:${peer.roomId}`)) {
          sendJson(ws, { type: 'ws:error', error: 'Rate limit exceeded. Slow down messages.' });
          return;
        }
        const body = typeof msg.body === 'string' ? msg.body.trim() : '';
        if (!body || body.length > 500) {
          sendJson(ws, { type: 'ws:error', error: 'Message must be between 1 and 500 characters' });
          return;
        }
        broadcastToRoom(peer.roomId, {
          type: 'chat:message',
          id: typeof msg.id === 'string' ? msg.id : `msg_${Date.now().toString(36)}`,
          roomId: peer.roomId,
          senderId: peer.uid,
          senderName: peer.displayName,
          senderAvatar: typeof msg.senderAvatar === 'string' ? msg.senderAvatar.slice(0, 500) : '',
          body,
          createdAt: new Date().toISOString(),
        });
        return;
      }

      if (type === 'gift:send') {
        if (!peer.uid || !peer.roomId) {
          sendJson(ws, { type: 'ws:error', error: 'Authentication required to send gifts' });
          return;
        }
        const giftSlug = typeof msg.giftSlug === 'string' ? msg.giftSlug : '';
        const gift = GIFT_CATALOG.find((g) => g.slug === giftSlug);
        if (!gift) {
          sendJson(ws, { type: 'ws:error', error: 'Unknown gift item' });
          return;
        }
        broadcastToRoom(peer.roomId, {
          type: 'gift:event',
          id: `gift_${Date.now().toString(36)}`,
          roomId: peer.roomId,
          senderId: peer.uid,
          senderName: peer.displayName,
          giftSlug: gift.slug,
          coinCost: gift.coinCost,
          accentHex: gift.accentHex,
          createdAt: new Date().toISOString(),
        });
        return;
      }

      if (type === 'webrtc:offer' || type === 'webrtc:answer' || type === 'webrtc:ice') {
        if (!peer.roomId) return;
        const targetSocketId = typeof msg.targetSocketId === 'string' ? msg.targetSocketId : '';
        const targetPeer = peers.get(targetSocketId);
        if (!targetPeer || targetPeer.roomId !== peer.roomId) return;
        sendJson(targetPeer.ws, {
          type,
          roomId: peer.roomId,
          fromSocketId: socketId,
          fromUid: peer.uid,
          isHost: peer.isHost,
          payload: msg.payload ?? null,
        });
        return;
      }

      if (type === 'guest:signal') {
        if (!peer.uid || !peer.roomId) return;
        broadcastToRoom(peer.roomId, {
          type: 'guest:signal',
          roomId: peer.roomId,
          fromUid: peer.uid,
          displayName: peer.displayName,
          action: typeof msg.action === 'string' ? msg.action : 'update',
          targetUid: typeof msg.targetUid === 'string' ? msg.targetUid : peer.uid,
        });
        return;
      }

      if (type === 'room:moderate') {
        if (!peer.uid || !peer.roomId) return;
        const status = msg.status === 'suspended' ? 'suspended' : 'ended';
        broadcastToRoom(peer.roomId, {
          type: 'room:closed',
          roomId: peer.roomId,
          status,
          byUid: peer.uid,
        });
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(peer);
      peers.delete(socketId);
    });
  });

  return {
    getStats(): SignalingStats {
      return {
        activeRooms: rooms.size,
        connectedClients: peers.size,
      };
    },
    close() {
      wss.close();
    },
  };
}
