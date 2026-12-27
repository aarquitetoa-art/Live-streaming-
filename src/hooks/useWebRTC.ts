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

  // Capture local camera/microphone when hosting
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
  }, [isHost, qualityPreset]);

  // Connect WebSocket signaling hub for the active room
  useEffect(() => {
    if (!roomId) return;
    let mounted = true;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = async () => {
      if (!mounted) return;
      setWsConnected(true);
      const user = auth.currentUser;
      if (user) {
        try {
          const token = await user.getIdToken();
          ws.send(JSON.stringify({ type: 'auth', token, displayName }));
        } catch {
          // Continue in spectator mode
        }
      }
      ws.send(JSON.stringify({ type: 'room:join', roomId, isHost }));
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
      if (type === 'room:presence') {
        setLiveViewerCount(Math.max(1, Number(msg.viewerCount || 1)));
      } else if (type === 'webrtc:peer-joined' && isHost && typeof msg.socketId === 'string') {
        const pc = createPeerConnection(msg.socketId);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          ws.send(
            JSON.stringify({
              type: 'webrtc:offer',
              targetSocketId: msg.socketId,
              payload: pc.localDescription,
            }),
          );
        } catch {
          // Ignore negotiation race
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
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'room:leave' }));
      }
      ws.close();
      wsRef.current = null;
      closeAllPeers();
      setRemoteStream(null);
    };
  }, [roomId, isHost, displayName, createPeerConnection, closeAllPeers]);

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
