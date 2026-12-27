import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Ban,
  Coins,
  Flag,
  Gift,
  Languages,
  LayoutGrid,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Send,
  Share2,
  Signal,
  UserCheck,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { GiftIcon } from './GiftIcon.tsx';
import { useWebRTC, type LiveChatItem } from '../hooks/useWebRTC.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { authFetch } from '../lib/firebase.ts';
import {
  sendRoomChatMessage,
  submitModerationReport,
  subscribeRoomMessages,
  updateLiveRoomSettings,
  upsertRoomGuest,
  type LiveRoom,
  type UserProfile,
} from '../lib/firestoreService.ts';
import {
  GIFT_CATALOG,
  type QualityPreset,
  type SupportedLocale,
} from '../shared/catalog.ts';

interface LiveRoomViewProps {
  room: LiveRoom;
  locale: SupportedLocale;
  currentUser: UserProfile | null;
  coinBalance: number;
  hostFollowersCount: number;
  isFollowingHost: boolean;
  blockedIds: string[];
  onBack: () => void;
  onToggleFollow: (hostId: string) => void;
  onToggleBlock: (targetUid: string) => void;
  onSendGift: (room: LiveRoom, giftSlug: string) => Promise<void>;
  onOpenCoinSheet: () => void;
  onRoomEnded: () => void;
  onRequireAuth: () => void;
}

function formatCompactCount(n: number): string {
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(n);
}

function getBadgeTone(seed: string): { label: string; className: string } {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) sum += seed.charCodeAt(i);
  const lvl = (sum % 18) + 1;
  if (lvl >= 12) {
    return { label: String(lvl).padStart(2, '0'), className: 'bg-amber-500/85 text-[#140D00]' };
  }
  if (lvl >= 6) {
    return { label: String(lvl).padStart(2, '0'), className: 'bg-teal-400/85 text-[#041214]' };
  }
  return { label: String(lvl).padStart(2, '0'), className: 'bg-cyan-500/80 text-[#041214]' };
}

export function LiveRoomView({
  room,
  locale,
  currentUser,
  coinBalance,
  isFollowingHost,
  blockedIds,
  onBack,
  onToggleFollow,
  onToggleBlock,
  onSendGift,
  onOpenCoinSheet,
  onRoomEnded,
  onRequireAuth,
}: LiveRoomViewProps) {
  const t = TRANSLATIONS[locale];
  const isHost = currentUser?.uid === room.hostId;
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>(room.qualityPreset || 'auto');
  const [onStageGuest, setOnStageGuest] = useState(false);
  const [persistedMessages, setPersistedMessages] = useState<LiveChatItem[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [giftDrawerOpen, setGiftDrawerOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<
    'harassment' | 'spam' | 'inappropriate_content' | 'fraud'
  >('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const {
    localStream,
    remoteStream,
    micEnabled,
    camEnabled,
    liveViewerCount,
    mediaError,
    liveChatMessages,
    activeGiftOverlay,
    toggleMic,
    toggleCam,
    sendSocketChat,
    sendSocketGift,
    broadcastRoomClosed,
  } = useWebRTC({
    roomId: room.id,
    isHost: isHost || onStageGuest,
    qualityPreset,
    displayName: currentUser?.displayName || 'Espectador',
    avatarUrl: currentUser?.avatarUrl || '',
    onRoomClosed: () => {
      onRoomEnded();
    },
  });

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  useEffect(() => {
    const unsub = subscribeRoomMessages(room.id, (rows) => {
      setPersistedMessages(
        rows.map((m) => ({
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderName,
          senderAvatar: m.senderAvatar,
          body: m.body,
          type: m.type,
          giftSlug: m.giftSlug,
          giftCoins: m.giftCoins,
          createdAt: m.createdAt?.toDate().toISOString() ?? new Date().toISOString(),
        })),
      );
    });
    return () => {
      unsub();
    };
  }, [room.id]);

  const handleShareRoom = async () => {
    const shareUrl = `${window.location.origin}/?room=${encodeURIComponent(room.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: room.title,
          text: `Assista ao vivo com ${room.hostName} no Orbis Live!`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setStatusFeedback('Link da live copiado! Envie para quem quiser assistir.');
    } catch {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setStatusFeedback('Link da live copiado!');
      } catch {
        setStatusFeedback(`Compartilhe: ${shareUrl}`);
      }
    }
  };

  const mergedMessages = [...persistedMessages];
  for (const liveMsg of liveChatMessages) {
    if (!mergedMessages.some((m) => m.id === liveMsg.id)) {
      mergedMessages.push(liveMsg);
    }
  }
  const visibleMessages = mergedMessages.filter((m) => !blockedIds.includes(m.senderId));

  const handleSendComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = commentInput.trim();
    if (!text) return;
    setCommentInput('');

    const optimisticId = `msg_${Date.now().toString(36)}`;
    sendSocketChat(optimisticId, text);
    try {
      await sendRoomChatMessage(room.id, currentUser, text, 'chat');
    } catch (err) {
      setStatusFeedback(err instanceof Error ? err.message : 'Erro ao enviar comentário.');
    }
  };

  const handleTranslateMessage = async (msg: LiveChatItem) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setTranslatingId(msg.id);
    try {
      const res = await authFetch('/api/translate', {
        method: 'POST',
        body: JSON.stringify({ text: msg.body, targetLang: locale }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusFeedback(data.error || 'Tradução indisponível no momento.');
        return;
      }
      setTranslatedMap((prev) => ({ ...prev, [msg.id]: data.translatedText }));
    } catch {
      setStatusFeedback('Falha de rede ao traduzir mensagem.');
    } finally {
      setTranslatingId(null);
    }
  };

  const handleSendGift = async (giftSlug: string, coinCost: number) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (coinBalance < coinCost) {
      setStatusFeedback('Saldo insuficiente. Recarregue suas moedas!');
      onOpenCoinSheet();
      return;
    }
    try {
      await onSendGift(room, giftSlug);
      sendSocketGift(giftSlug);
      setGiftDrawerOpen(false);
    } catch (err) {
      setStatusFeedback(err instanceof Error ? err.message : 'Falha ao enviar presente.');
    }
  };

  const handleQualityChange = async (next: QualityPreset) => {
    setQualityPreset(next);
    if (isHost) {
      try {
        await updateLiveRoomSettings(room.id, { qualityPreset: next });
      } catch {
        // Non-blocking
      }
    }
  };

  const handleJoinStage = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const next = !onStageGuest;
    setOnStageGuest(next);
    try {
      await upsertRoomGuest(
        room.id,
        { uid: currentUser.uid, displayName: currentUser.displayName },
        {
          status: next ? 'on_stage' : 'removed',
          micEnabled: true,
          camEnabled: true,
        },
      );
      setStatusFeedback(next ? 'Você entrou no palco!' : 'Você saiu do palco.');
    } catch {
      // Non-blocking
    }
  };

  const handleEndLive = async () => {
    if (!isHost) return;
    await updateLiveRoomSettings(room.id, { status: 'ended' });
    broadcastRoomClosed('ended');
    onRoomEnded();
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    await submitModerationReport(
      currentUser.uid,
      room.hostId,
      room.id,
      reportReason,
      reportDetails || 'Denúncia enviada na sala ao vivo.',
    );
    setReportModalOpen(false);
    setReportDetails('');
    setStatusFeedback('Denúncia registrada para revisão da moderação.');
  };

  const activeStream = localStream || remoteStream;

  return (
    <div className="relative h-[calc(100vh-1rem)] md:h-[calc(100vh-6rem)] max-h-[920px] rounded-2xl md:rounded-[28px] overflow-hidden bg-black border border-white/10 shadow-2xl">
      {/* Full-bleed Video / Cover Stage */}
      {activeStream ? (
        <video
          ref={localStream ? localVideoRef : remoteVideoRef}
          autoPlay
          playsInline
          muted={Boolean(localStream)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <img
          src={room.coverUrl}
          alt={room.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Subtle gradient scrims for crisp legibility */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-black/55 pointer-events-none" />

      {/* ================= TOP OVERLAY BAR ================= */}
      <div className="relative z-10 p-3 sm:p-4 flex items-start justify-between gap-2">
        {/* Left Host Capsule: Avatar + Name + Viewer Count + Follow + */}
        <div className="flex items-center gap-2 bg-black/45 backdrop-blur-xl border border-white/15 rounded-full p-1 pr-2">
          <img
            src={room.hostAvatar}
            alt={room.hostName}
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-full object-cover border border-teal-400/50"
          />
          <div className="min-w-0 leading-tight">
            <p className="text-xs sm:text-sm font-bold text-white truncate max-w-[120px] sm:max-w-[180px]">
              {room.hostName}
            </p>
            <p className="text-[11px] font-mono-tabular text-slate-200 flex items-center gap-1">
              <Users className="w-3 h-3 text-teal-300" />
              <span>{formatCompactCount(Math.max(room.viewerCount, liveViewerCount))}</span>
            </p>
          </div>
          {!isHost && (
            <button
              type="button"
              aria-label={isFollowingHost ? t.following : t.follow}
              onClick={() => onToggleFollow(room.hostId)}
              className={`h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all whitespace-nowrap ${
                isFollowingHost
                  ? 'bg-white/20 text-white'
                  : 'bg-gradient-to-r from-teal-400 to-cyan-400 text-[#041214]'
              }`}
            >
              {isFollowingHost ? <UserCheck className="w-3 h-3" /> : <Plus className="w-3 h-3 stroke-[2.5]" />}
              <span className="hidden sm:inline">{isFollowingHost ? t.following : t.follow}</span>
            </button>
          )}
        </div>

        {/* Right Actions: Signal Quality + Close X */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <div className="h-9 px-2.5 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 flex items-center gap-1 text-[11px] text-white">
              <Signal className="w-3.5 h-3.5 text-teal-300" />
              <select
                aria-label={t.qualityLabel}
                value={qualityPreset}
                onChange={(e) => handleQualityChange(e.target.value as QualityPreset)}
                className="bg-transparent focus:outline-none text-[11px]"
              >
                <option value="auto" className="bg-[#0F1820]">Auto</option>
                <option value="1080p" className="bg-[#0F1820]">1080p</option>
                <option value="720p" className="bg-[#0F1820]">720p</option>
                <option value="480p" className="bg-[#0F1820]">480p</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => void handleShareRoom()}
              aria-label="Compartilhar live"
              className="h-9 w-9 rounded-full bg-black/45 hover:bg-teal-500/30 backdrop-blur-xl border border-white/15 text-teal-200 flex items-center justify-center transition-colors"
            >
              <Share2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onBack}
              aria-label="Fechar sala"
              className="h-9 w-9 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-xl border border-white/15 text-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <span className="text-[10px] font-mono-tabular text-white/70 pr-1">
            ID {room.id.slice(-8).toUpperCase()}
          </span>
        </div>
      </div>

      {/* Animated Gift Rise Overlay */}
      {activeGiftOverlay && (
        <div className="absolute inset-x-0 top-24 flex justify-center z-20 pointer-events-none px-4">
          <div
            className="animate-gift-rise px-5 py-3 rounded-2xl bg-[#070C10]/85 backdrop-blur-xl border border-teal-400/50 shadow-2xl flex items-center gap-3"
            style={{ boxShadow: `0 0 32px ${activeGiftOverlay.accentHex}66` }}
          >
            <Gift className="w-6 h-6 text-teal-300" />
            <div>
              <p className="text-xs font-semibold text-white">
                {activeGiftOverlay.senderName} enviou um presente
              </p>
              <p className="text-[11px] font-mono-tabular text-amber-300">
                +{activeGiftOverlay.coinCost} moedas
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ================= BOTTOM OVERLAY: CHAT + QUICK GIFT STRIP + INPUT BAR ================= */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-3 sm:p-4 space-y-2.5 max-w-xl">
        {/* Host/Viewer Extra Controls Popover */}
        {controlsOpen && (
          <div className="rounded-2xl bg-[#0F1820]/95 backdrop-blur-xl border border-white/15 p-3 flex flex-wrap items-center gap-2">
            {(isHost || onStageGuest) && (
              <>
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`h-9 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                    micEnabled ? 'bg-white/10 text-white' : 'bg-rose-600 text-white'
                  }`}
                >
                  {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span>{micEnabled ? 'Mic' : 'Mudo'}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`h-9 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                    camEnabled ? 'bg-white/10 text-white' : 'bg-rose-600 text-white'
                  }`}
                >
                  {camEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                  <span>{camEnabled ? 'Câmera' : 'Off'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onOpenCoinSheet}
              className="h-9 px-3 rounded-full bg-amber-400/20 text-amber-200 text-xs font-semibold flex items-center gap-1.5"
            >
              <Coins className="w-3.5 h-3.5" />
              <span className="font-mono-tabular">{coinBalance.toLocaleString()}</span>
            </button>

            {!isHost && currentUser && (
              <>
                <button
                  type="button"
                  onClick={() => onToggleBlock(room.hostId)}
                  className="h-9 px-3 rounded-full bg-white/10 hover:bg-rose-600/30 text-xs text-slate-100 flex items-center gap-1.5"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{t.blockUser}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportModalOpen(true)}
                  className="h-9 px-3 rounded-full bg-white/10 hover:bg-amber-600/30 text-xs text-slate-100 flex items-center gap-1.5"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{t.reportStream}</span>
                </button>
              </>
            )}

            {isHost && (
              <button
                type="button"
                onClick={handleEndLive}
                className="h-9 px-3.5 rounded-full bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>{t.endLive}</span>
              </button>
            )}
          </div>
        )}

        {/* Chat Stream with Level Badges */}
        <div className="max-h-48 overflow-y-auto no-scrollbar space-y-1.5 pr-1">
          {visibleMessages.slice(-8).map((msg) => {
            const badge = getBadgeTone(msg.senderName);
            return (
              <div
                key={msg.id}
                className={`inline-flex flex-col max-w-[92%] rounded-2xl backdrop-blur-md px-3 py-1.5 border ${
                  msg.type === 'gift'
                    ? 'bg-teal-500/30 border-teal-400/45'
                    : 'bg-black/45 border-white/10'
                }`}
              >
                <div className="flex items-start gap-1.5 text-xs leading-snug">
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold font-mono-tabular shrink-0 mt-0.5 ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="font-bold text-teal-200 mr-1">{msg.senderName}:</span>
                    <span className="text-white break-words">{msg.body}</span>
                  </div>
                  <button
                    type="button"
                    disabled={translatingId === msg.id}
                    onClick={() => handleTranslateMessage(msg)}
                    aria-label={t.translate}
                    className="text-white/60 hover:text-teal-300 shrink-0 mt-0.5 ml-1"
                  >
                    <Languages className="w-3 h-3" />
                  </button>
                </div>
                {translatedMap[msg.id] && (
                  <p className="text-[11px] text-cyan-200 mt-0.5 pl-6">
                    {t.translatedLabel}: {translatedMap[msg.id]}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Status / Media Note */}
        {(statusFeedback || mediaError) && (
          <div className="inline-flex items-center gap-2 rounded-full bg-black/70 border border-white/15 px-3 py-1 text-[11px] text-amber-200">
            <span>{statusFeedback || 'Modo estúdio ativo · chat em tempo real conectado'}</span>
            {statusFeedback && (
              <button type="button" onClick={() => setStatusFeedback(null)}>
                ×
              </button>
            )}
          </div>
        )}

        {/* Full Gift Drawer Popover (when clicking gift button) */}
        {giftDrawerOpen && (
          <div className="rounded-3xl bg-[#0F1820]/95 backdrop-blur-xl border border-teal-400/35 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={onOpenCoinSheet}
                className="text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="font-mono-tabular text-amber-300">{coinBalance.toLocaleString()}</span>
                <span className="text-teal-300 underline ml-1">Recarregar</span>
              </button>
              <button
                type="button"
                onClick={() => setGiftDrawerOpen(false)}
                className="text-xs text-[#8FA5B5] hover:text-white"
              >
                Fechar
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {GIFT_CATALOG.map((gift) => (
                <button
                  key={gift.slug}
                  type="button"
                  onClick={() => handleSendGift(gift.slug, gift.coinCost)}
                  className="p-2 rounded-2xl bg-[#070C10] hover:bg-[#15222D] border border-white/10 flex flex-col items-center gap-1 transition-colors"
                >
                  <GiftIcon icon={gift.icon} color={gift.accentHex} className="w-5 h-5" />
                  <span className="text-[10px] font-semibold text-white truncate max-w-full">
                    {gift.name[locale]}
                  </span>
                  <span className="text-[10px] font-mono-tabular text-amber-300">
                    {gift.coinCost}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quick-Send Gift Strip (Right above input bar, matching reference video-room!) */}
        <div className="flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          {GIFT_CATALOG.slice(0, 7).map((gift) => (
            <button
              key={gift.slug}
              type="button"
              onClick={() => handleSendGift(gift.slug, gift.coinCost)}
              className="shrink-0 flex flex-col items-center gap-0.5 group active:scale-95 transition-transform"
              title={`${gift.name[locale]} · ${gift.coinCost} moedas`}
            >
              <div
                className="h-9 w-9 rounded-full bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center group-hover:border-teal-400/60"
                style={{ boxShadow: `inset 0 0 12px ${gift.accentHex}33` }}
              >
                <GiftIcon icon={gift.icon} color={gift.accentHex} className="w-4 h-4" />
              </div>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-tabular font-semibold text-amber-300 drop-shadow">
                {gift.coinCost}
              </span>
            </button>
          ))}
        </div>

        {/* Bottom Input Pill + 3 Circular Action Buttons */}
        <form onSubmit={handleSendComment} className="flex items-center gap-2">
          <div className="flex-1 flex items-center bg-black/45 backdrop-blur-xl border border-white/15 rounded-full pl-3.5 pr-1 h-11">
            <input
              type="text"
              maxLength={500}
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder={t.typeComment}
              className="flex-1 bg-transparent text-sm text-white placeholder:text-white/60 focus:outline-none min-w-0"
            />
            <button
              type="submit"
              aria-label="Enviar comentário"
              className="h-9 w-9 rounded-full bg-gradient-to-tr from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-[#041214] flex items-center justify-center shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>

          {!isHost && room.allowGuests && (
            <button
              type="button"
              aria-label={onStageGuest ? t.leaveStage : t.joinStage}
              onClick={handleJoinStage}
              className={`h-11 w-11 rounded-full backdrop-blur-xl border flex items-center justify-center shrink-0 transition-colors ${
                onStageGuest
                  ? 'bg-teal-400 border-teal-300 text-[#041214]'
                  : 'bg-black/45 border-white/15 text-teal-300 hover:bg-black/70'
              }`}
            >
              <Users className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            aria-label={t.sendGift}
            onClick={() => setGiftDrawerOpen((v) => !v)}
            className="h-11 w-11 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-xl border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0 transition-colors"
          >
            <Gift className="w-5 h-5" />
          </button>

          <button
            type="button"
            aria-label="Controles da sala"
            onClick={() => setControlsOpen((v) => !v)}
            className={`h-11 w-11 rounded-full backdrop-blur-xl border flex items-center justify-center shrink-0 transition-colors ${
              controlsOpen
                ? 'bg-teal-400 border-teal-300 text-[#041214]'
                : 'bg-black/45 border-white/15 text-white hover:bg-black/70'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
          </button>
        </form>
      </div>

      {/* Report Modal */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-3xl bg-[#0F1820] border border-white/10 p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-white">{t.reportStream}</h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Motivo</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as typeof reportReason)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2.5 text-sm text-white"
              >
                <option value="harassment">Assédio ou abuso</option>
                <option value="spam">Spam</option>
                <option value="inappropriate_content">Conteúdo impróprio</option>
                <option value="fraud">Fraude financeira</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Detalhes</label>
              <textarea
                rows={3}
                maxLength={500}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Descreva brevemente o ocorrido..."
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="px-4 py-2 rounded-full text-sm text-slate-300 hover:bg-white/5"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white"
              >
                Enviar Denúncia
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
