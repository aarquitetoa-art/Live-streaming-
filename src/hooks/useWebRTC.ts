import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase.ts';
import type { QualityPreset } from '../shared/catalog.ts';

export interface LiveChatItem {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  body: string;
  type: 'chat' | 'gift' | 'system';
  giftSlug?: string;
  giftCoins?: number;
  createdAt: string;
}

export interface GiftOverlayEvent {
  id: string;
  senderName: string;
  giftSlug: string;
  coinCost: number;
  accentHex: string;
}

interface UseWebRTCOptions {
  roomId: string;
  isHost: boolean;
  qualityPreset: QualityPreset;
  displayName: string;
  avatarUrl: string;
  onRoomClosed?: (status: 'ended' | 'suspended') => void;
}

function getMediaConstraints(preset: QualityPreset): MediaStreamConstraints {
  const videoMap: Record<QualityPreset, MediaTrackConstraints> = {
    auto: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    '1080p': { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
    '720p': { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    '480p': { width: { ideal: 854 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
  };
  return {
    video: videoMap[preset],
    audio: { echoCancellation: true, noiseSuppression: true },
  };
}

export function useWebRTC({
  roomId,
  isHost,
  qualityPreset,
  displayName,
  avatarUrl,
  onRoomClosed,
}: UseWebRTCOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [liveViewerCount, setLiveViewerCount] = useState(1);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [liveChatMessages, setLiveChatMessages] = useState<LiveChatItem[]>([]);
  const [activeGiftOverlay, setActiveGiftOverlay] = useState<GiftOverlayEvent | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const mySocketIdRef = useRef<string | null>(null);
  const roomPeersRef = useRef<Set<string>>(new Set());
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const onRoomClosedRef = useRef(onRoomClosed);
  onRoomClosedRef.current = onRoomClosed;

  const closeAllPeers = useCallback(() => {
    for (const pc of peerConnectionsRef.current.values()) {
      pc.close();
    }
    peerConnectionsRef.current.clear();
  }, []);

  const createPeerConnection = useCallback(
    (targetSocketId: string) => {
      const existing = peerConnectionsRef.current.get(targetSocketId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'webrtc:ice',
              targetSocketId,
              payload: event.candidate.toJSON(),
            }),
          );
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          setRemoteStream(stream);
        }
      };

      peerConnectionsRef.current.set(targetSocketId, pc);
      return pc;
    },
    [],
  );

  const sendOfferToPeer = useCallback(
    async (targetSocketId: string) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const pc = createPeerConnection(targetSocketId);
      const stream = localStreamRef.current;
      if (stream) {
        const existingSenders = pc.getSenders();
        for (const track of stream.getTracks()) {
          const alreadySending = existingSenders.some((s) => s.track?.id === track.id);
          if (!alreadySending) {
            pc.addTrack(track, stream);
          }
        }
      }
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ws.send(
          JSON.stringify({
            type: 'webrtc:offer',
            targetSocketId,
            payload: pc.localDescription,
          }),
        );
      } catch {
        // Ignore negotiation race
      }
    },
    [createPeerConnection],
  );

  // Load STUN/ICE config from backend
  useEffect(() => {
    let active = true;
    fetch('/api/rtc/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.iceServers) {
          iceServersRef.current = data.iceServers;
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Capture local camera/microphone when hosting and renegotiate with peers already in room
  useEffect(() => {
    if (!isHost) return;
    let cancelled = false;

    async function startMedia() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Câmera ou microfone indisponíveis neste navegador.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia(getMediaConstraints(qualityPreset));
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        setLocalStream(stream);
        setMediaError(null);

        // Push camera/mic tracks to any viewers who already joined before permission was granted
        for (const targetSocketId of roomPeersRef.current) {
          if (targetSocketId !== mySocketIdRef.current) {
            void sendOfferToPeer(targetSocketId);
          }
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Permissão de câmera/microfone não concedida.';
        setMediaError(msg);
      }
    }

    void startMedia();

    return () => {
      cancelled = true;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setLocalStream(null);
    };
  }, [isHost, qualityPreset, sendOfferToPeer]);

  // Connect WebSocket signaling hub for the active room
  useEffect(() => {
    if (!roomId) return;
    let mounted = true;
    let joinedSent = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    const joinRoomNow = () => {
      if (joinedSent || !mounted || ws.readyState !== WebSocket.OPEN) return;
      joinedSent = true;
      ws.send(JSON.stringify({ type: 'room:join', roomId, isHost }));
    };

    ws.onopen = async () => {
      if (!mounted) return;
      setWsConnected(true);
      const user = auth.currentUser;
      if (user) {
        try {
          const token = await user.getIdToken();
          ws.send(JSON.stringify({ type: 'auth', token, displayName }));
          // Fallback join in case auth ack takes too long
          setTimeout(joinRoomNow, 1500);
          return;
        } catch {
          // Continue in spectator mode
        }
      }
      joinRoomNow();
    };

    ws.onmessage = async (event) => {
      if (!mounted) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      if (type === 'ws:welcome' && typeof msg.socketId === 'string') {
        mySocketIdRef.current = msg.socketId;
      } else if (type === 'auth:ok' || type === 'auth:error') {
        // Wait for auth verification to complete before joining so server recognizes isHost accurately
        joinRoomNow();
      } else if (type === 'room:presence') {
        setLiveViewerCount(Math.max(1, Number(msg.viewerCount || 1)));
        if (Array.isArray(msg.peers)) {
          const nextPeers = new Set<string>();
          for (const p of msg.peers) {
            if (p && typeof p === 'object' && typeof (p as { socketId?: unknown }).socketId === 'string') {
              const sid = (p as { socketId: string }).socketId;
              nextPeers.add(sid);
              // If I'm the host with an active camera and notice a viewer without a peer connection yet, offer stream
              if (isHost && localStreamRef.current && sid !== mySocketIdRef.current && !peerConnectionsRef.current.has(sid)) {
                void sendOfferToPeer(sid);
              }
            }
          }
          roomPeersRef.current = nextPeers;
        }
      } else if (type === 'webrtc:peer-joined' && typeof msg.socketId === 'string') {
        roomPeersRef.current.add(msg.socketId);
        if (isHost) {
          void sendOfferToPeer(msg.socketId);
        }
      } else if (type === 'webrtc:offer' && typeof msg.fromSocketId === 'string' && msg.payload) {
        const pc = createPeerConnection(msg.fromSocketId);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          ws.send(
            JSON.stringify({
              type: 'webrtc:answer',
              targetSocketId: msg.fromSocketId,
              payload: pc.localDescription,
            }),
          );
        } catch {
          // Ignore SDP mismatch
        }
      } else if (type === 'webrtc:answer' && typeof msg.fromSocketId === 'string' && msg.payload) {
        const pc = peerConnectionsRef.current.get(msg.fromSocketId);
        if (pc) {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
          } catch {
            // Ignore state error
          }
        }
      } else if (type === 'webrtc:ice' && typeof msg.fromSocketId === 'string' && msg.payload) {
        const pc = peerConnectionsRef.current.get(msg.fromSocketId);
        if (pc) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.payload as RTCIceCandidateInit));
          } catch {
            // Ignore candidate race
          }
        }
      } else if (type === 'webrtc:peer-left' && typeof msg.socketId === 'string') {
        roomPeersRef.current.delete(msg.socketId);
        const pc = peerConnectionsRef.current.get(msg.socketId);
        if (pc) {
          pc.close();
          peerConnectionsRef.current.delete(msg.socketId);
        }
      } else if (type === 'chat:message') {
        const incomingItem: LiveChatItem = {
          id: String(msg.id || Date.now()),
          senderId: String(msg.senderId || ''),
          senderName: String(msg.senderName || 'Viewer'),
          senderAvatar: String(msg.senderAvatar || ''),
          body: String(msg.body || ''),
          type: 'chat',
          createdAt: String(msg.createdAt || new Date().toISOString()),
        };
        setLiveChatMessages((prev) =>
          prev.some((m) => m.id === incomingItem.id) ? prev : [...prev.slice(-49), incomingItem],
        );
      } else if (type === 'gift:event') {
        const giftEvent: GiftOverlayEvent = {
          id: String(msg.id || Date.now()),
          senderName: String(msg.senderName || 'Viewer'),
          giftSlug: String(msg.giftSlug || 'pulse_heart'),
          coinCost: Number(msg.coinCost || 10),
          accentHex: String(msg.accentHex || '#14B8A6'),
        };
        setActiveGiftOverlay(giftEvent);
        setTimeout(() => {
          setActiveGiftOverlay((cur) => (cur?.id === giftEvent.id ? null : cur));
        }, 3200);
      } else if (type === 'room:closed') {
        onRoomClosedRef.current?.(msg.status === 'suspended' ? 'suspended' : 'ended');
      }
    };

    ws.onclose = () => {
      if (mounted) setWsConnected(false);
    };

    return () => {
      mounted = false;
      roomPeersRef.current.clear();
      mySocketIdRef.current = null;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'room:leave' }));
      }
      ws.close();
      wsRef.current = null;
      closeAllPeers();
      setRemoteStream(null);
    };
  }, [roomId, isHost, displayName, createPeerConnection, closeAllPeers, sendOfferToPeer]);

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  }, [micEnabled]);

  const toggleCam = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  }, [camEnabled]);

  const sendSocketChat = useCallback(
    (id: string, body: string) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'chat:send',
            id,
            body,
            senderAvatar: avatarUrl,
          }),
        );
      }
    },
    [avatarUrl],
  );

  const sendSocketGift = useCallback((giftSlug: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'gift:send', giftSlug }));
    }
  }, []);

  const broadcastRoomClosed = useCallback((status: 'ended' | 'suspended') => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:moderate', status }));
    }
  }, []);

  return {
    localStream,
    remoteStream,
    micEnabled,
    camEnabled,
    wsConnected,
    liveViewerCount,
    mediaError,
    liveChatMessages,
    activeGiftOverlay,
    toggleMic,
    toggleCam,
    sendSocketChat,
    sendSocketGift,
    broadcastRoomClosed,
  };
}
