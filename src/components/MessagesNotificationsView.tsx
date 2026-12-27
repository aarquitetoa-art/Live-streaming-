import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, MessageCircle, Send } from 'lucide-react';
import { TRANSLATIONS, formatLocalizedTime } from '../i18n/translations.ts';
import {
  fetchDirectMessages,
  fetchMyNotifications,
  markNotificationRead,
  sendDirectMessage,
  type DirectMessageRecord,
  type NotificationRecord,
  type UserProfile,
} from '../lib/firestoreService.ts';
import type { SupportedLocale } from '../shared/catalog.ts';

interface MessagesNotificationsViewProps {
  locale: SupportedLocale;
  currentUser: UserProfile;
  creators: UserProfile[];
  blockedIds: string[];
  onUnreadCountChange: (count: number) => void;
}

type ViewMode = 'inbox' | 'interactive' | 'thread';

export function MessagesNotificationsView({
  locale,
  currentUser,
  creators,
  blockedIds,
  onUnreadCountChange,
}: MessagesNotificationsViewProps) {
  const t = TRANSLATIONS[locale];
  const [viewMode, setViewMode] = useState<ViewMode>('inbox');
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [selectedPeerId, setSelectedPeerId] = useState<string>('');
  const [dmText, setDmText] = useState('');
  const [sending, setSending] = useState(false);

  const availablePeers = creators.filter(
    (c) => c.uid !== currentUser.uid && !blockedIds.includes(c.uid),
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchDirectMessages(currentUser.uid),
      fetchMyNotifications(currentUser.uid),
    ])
      .then(([dms, notifs]) => {
        if (!active) return;
        setMessages(dms);
        setNotifications(notifs);
        onUnreadCountChange(notifs.filter((n) => !n.read).length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser.uid, onUnreadCountChange]);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const selectedPeer = availablePeers.find((p) => p.uid === selectedPeerId);

  const threadMessages = messages.filter(
    (m) =>
      !blockedIds.includes(m.senderId) &&
      !blockedIds.includes(m.receiverId) &&
      ((m.senderId === currentUser.uid && m.receiverId === selectedPeerId) ||
        (m.senderId === selectedPeerId && m.receiverId === currentUser.uid)),
  );

  const handleOpenPeer = (peerUid: string) => {
    setSelectedPeerId(peerUid);
    setViewMode('thread');
  };

  const handleSendDm = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPeerId || !dmText.trim()) return;
    setSending(true);
    try {
      await sendDirectMessage(currentUser.uid, selectedPeerId, dmText.trim());
      setDmText('');
      const updated = await fetchDirectMessages(currentUser.uid);
      setMessages(updated);
    } finally {
      setSending(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    await markNotificationRead(id);
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      onUnreadCountChange(next.filter((n) => !n.read).length);
      return next;
    });
  };

  if (viewMode === 'interactive') {
    return (
      <div className="max-w-2xl mx-auto space-y-4 pb-24">
        <header className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setViewMode('inbox')}
            aria-label="Voltar"
            className="h-10 w-10 rounded-full bg-[#0F1820] border border-white/10 text-white flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display text-xl font-bold text-white">{t.interactiveTitle}</h1>
        </header>

        <div className="rounded-3xl bg-[#0F1820] border border-white/10 divide-y divide-white/8 overflow-hidden">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#8FA5B5]">
              Nenhuma interação recente.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-center justify-between gap-4 ${
                  n.read ? 'opacity-70' : 'bg-teal-400/[0.06]'
                }`}
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">{n.title}</p>
                  <p className="text-xs text-slate-300">{n.body}</p>
                  <p className="text-[11px] text-[#8FA5B5]">
                    {n.createdAt ? formatLocalizedTime(n.createdAt.toDate(), locale) : 'Agora'}
                  </p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="h-9 px-3 rounded-full bg-teal-400/20 hover:bg-teal-400/35 text-xs font-medium text-teal-200 flex items-center gap-1 shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Lida</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (viewMode === 'thread' && selectedPeer) {
    return (
      <div className="max-w-2xl mx-auto flex flex-col h-[calc(100vh-8rem)] pb-20">
        <header className="flex items-center gap-3 pb-3 border-b border-white/10">
          <button
            type="button"
            onClick={() => setViewMode('inbox')}
            aria-label="Voltar"
            className="h-10 w-10 rounded-full bg-[#0F1820] border border-white/10 text-white flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <img
            src={selectedPeer.avatarUrl}
            alt={selectedPeer.displayName}
            referrerPolicy="no-referrer"
            className="h-10 w-10 rounded-full object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{selectedPeer.displayName}</p>
            <p className="text-xs text-[#8FA5B5] truncate">@{selectedPeer.username}</p>
          </div>
        </header>

        <div className="flex-1 py-4 space-y-3 overflow-y-auto no-scrollbar">
          {threadMessages.length === 0 ? (
            <p className="text-sm text-[#8FA5B5] text-center py-12">
              Envie uma mensagem para iniciar a conversa com {selectedPeer.displayName}.
            </p>
          ) : (
            threadMessages.map((m) => {
              const mine = m.senderId === currentUser.uid;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                      mine
                        ? 'bg-gradient-to-r from-teal-400 to-cyan-400 text-[#041214] font-medium'
                        : 'bg-[#15222D] text-slate-100 border border-white/10'
                    }`}
                  >
                    <p>{m.body}</p>
                    <p className="text-[10px] opacity-70 mt-1">
                      {m.createdAt ? formatLocalizedTime(m.createdAt.toDate(), locale) : 'Agora'}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSendDm} className="pt-3 flex items-center gap-2">
          <input
            type="text"
            maxLength={1000}
            value={dmText}
            onChange={(e) => setDmText(e.target.value)}
            placeholder="Escreva uma mensagem..."
            className="flex-1 h-11 rounded-full bg-[#0F1820] border border-white/10 px-4 text-sm text-white placeholder:text-[#8FA5B5] focus:outline-none focus:border-teal-400"
          />
          <button
            type="submit"
            disabled={sending}
            aria-label="Enviar mensagem"
            className="h-11 w-11 rounded-full bg-gradient-to-tr from-teal-400 to-cyan-400 text-[#041214] flex items-center justify-center disabled:opacity-50 shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    );
  }

  /* ============ INBOX LIST (Matches Reference /message screenshot) ============ */
  return (
    <div className="max-w-2xl mx-auto space-y-2 pb-24">
      <h1 className="font-display text-2xl font-bold text-white pb-2">{t.navMessages}</h1>

      <div className="divide-y divide-white/6">
        {/* Pinned Interactive / Notifications Row */}
        <button
          type="button"
          onClick={() => setViewMode('interactive')}
          className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-white/[0.03] rounded-2xl transition-colors"
        >
          <div className="h-12 w-12 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-white">{t.interactiveTitle}</p>
            <p className="text-xs text-[#8FA5B5] truncate">
              Seguidores, presentes e avisos de moderação
            </p>
          </div>
          {unreadNotifCount > 0 && (
            <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-orange-600 text-[11px] font-bold text-white flex items-center justify-center shrink-0">
              {unreadNotifCount}
            </span>
          )}
        </button>

        {/* Creator Conversation Rows */}
        {availablePeers.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#8FA5B5]">
            Nenhum contato disponível no momento.
          </div>
        ) : (
          availablePeers.map((peer) => {
            const peerMessages = messages.filter(
              (m) =>
                (m.senderId === currentUser.uid && m.receiverId === peer.uid) ||
                (m.senderId === peer.uid && m.receiverId === currentUser.uid),
            );
            const lastMsg = peerMessages[peerMessages.length - 1];
            const incomingCount = peerMessages.filter((m) => m.senderId === peer.uid).length;

            return (
              <button
                key={peer.uid}
                type="button"
                onClick={() => handleOpenPeer(peer.uid)}
                className="w-full py-3.5 px-1 flex items-center gap-3.5 text-left hover:bg-white/[0.03] rounded-2xl transition-colors"
              >
                <img
                  src={peer.avatarUrl}
                  alt={peer.displayName}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-full object-cover shrink-0 border border-white/10"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-white truncate">{peer.displayName}</p>
                    <span className="text-[11px] font-mono-tabular text-[#8FA5B5] shrink-0">
                      {lastMsg?.createdAt
                        ? formatLocalizedTime(lastMsg.createdAt.toDate(), locale)
                        : ''}
                    </span>
                  </div>
                  <p className="text-xs text-[#8FA5B5] truncate mt-0.5">
                    {lastMsg ? lastMsg.body : `Toque para conversar com @${peer.username}`}
                  </p>
                </div>
                {incomingCount > 0 && !lastMsg && (
                  <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-orange-600 text-[11px] font-bold text-white flex items-center justify-center shrink-0">
                    {incomingCount}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
