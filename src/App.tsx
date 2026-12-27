import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  MessageSquare,
  PlaySquare,
  Plus,
  Radar,
  Shield,
  User as UserIcon,
  Wallet,
  LogIn,
} from 'lucide-react';
import { AdminConsoleView } from './components/AdminConsoleView.tsx';
import { CoinSheetModal } from './components/CoinSheetModal.tsx';
import { DiscoverView } from './components/DiscoverView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { GoLiveModal } from './components/GoLiveModal.tsx';
import { LiveRoomView } from './components/LiveRoomView.tsx';
import { MessagesNotificationsView } from './components/MessagesNotificationsView.tsx';
import { OnboardingModal } from './components/OnboardingModal.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { WalletView } from './components/WalletView.tsx';
import { TRANSLATIONS } from './i18n/translations.ts';
import {
  auth,
  logOut,
  signInWithGoogle,
  testFirestoreConnection,
} from './lib/firebase.ts';
import {
  createLiveRoom,
  ensureUserAccount,
  fetchMyBlockedIds,
  fetchMyFavoriteRoomIds,
  fetchMyFollowingIds,
  fetchPublicCreators,
  fetchPublicRooms,
  seedOfficialCatalog,
  sendVirtualGift,
  subscribePublicRooms,
  toggleBlockUser,
  toggleFavoriteRoom,
  toggleFollowUser,
  type LiveRoom,
  type UserPrivateAccount,
  type UserProfile,
} from './lib/firestoreService.ts';
import type { SupportedLocale } from './shared/catalog.ts';

type AppPage = 'home' | 'explore' | 'messages' | 'wallet' | 'profile' | 'admin';

function OrbisLiveApp() {
  const [locale, setLocale] = useState<SupportedLocale>('pt');
  const t = TRANSLATIONS[locale];

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [page, setPage] = useState<AppPage>('home');
  const [activeRoom, setActiveRoom] = useState<LiveRoom | null>(null);
  const [goLiveOpen, setGoLiveOpen] = useState(false);
  const [coinSheetOpen, setCoinSheetOpen] = useState(false);

  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [creators, setCreators] = useState<UserProfile[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [favoriteRoomIds, setFavoriteRoomIds] = useState<string[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const refreshPublicDiscovery = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const [loadedRooms, loadedCreators] = await Promise.all([
        fetchPublicRooms(40),
        fetchPublicCreators(30),
      ]);
      setRooms(loadedRooms);
      setCreators(loadedCreators);
    } catch {
      // Handled smoothly without crashing UI
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  const refreshUserGraph = useCallback(async (uid: string) => {
    try {
      const [following, favorites, blocked] = await Promise.all([
        fetchMyFollowingIds(uid),
        fetchMyFavoriteRoomIds(uid),
        fetchMyBlockedIds(uid),
      ]);
      setFollowingIds(following);
      setFavoriteRoomIds(favorites);
      setBlockedIds(blocked);
    } catch {
      // Ignore if unready
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    void refreshPublicDiscovery();
    const unsubRooms = subscribePublicRooms((liveRooms) => {
      setRooms(liveRooms);
      setLoadingFeed(false);
    }, 40);
    return () => {
      unsubRooms();
    };
  }, [refreshPublicDiscovery]);

  // Support deep links like /?room=ROOM_ID when people share a live
  useEffect(() => {
    if (activeRoom || rooms.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const linkedRoomId = params.get('room');
    if (!linkedRoomId) return;
    const matched = rooms.find((r) => r.id === linkedRoomId && r.status === 'live');
    if (matched) {
      setActiveRoom(matched);
    }
  }, [rooms, activeRoom]);

  const openRoom = useCallback((room: LiveRoom) => {
    setActiveRoom(room);
    const url = new URL(window.location.href);
    url.searchParams.set('room', room.id);
    window.history.replaceState({}, '', url.toString());
  }, []);

  const closeRoom = useCallback(() => {
    setActiveRoom(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setPrivateAccount(null);
        setIsAdmin(false);
        setFollowingIds([]);
        setFavoriteRoomIds([]);
        setBlockedIds([]);
        setAuthReady(true);
        return;
      }
      try {
        const account = await ensureUserAccount(user, locale);
        setProfile(account.profile);
        setPrivateAccount(account.privateAccount);
        setIsAdmin(account.isAdmin);
        if (
          account.profile.language === 'pt' ||
          account.profile.language === 'en' ||
          account.profile.language === 'es'
        ) {
          setLocale(account.profile.language);
        }
        await Promise.all([refreshUserGraph(user.uid), refreshPublicDiscovery()]);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao sincronizar conta.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [locale, refreshPublicDiscovery, refreshUserGraph, showToast]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Login cancelado ou falhou.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    closeRoom();
    setPage('home');
  };

  const handleToggleFollow = async (targetUid: string) => {
    if (!profile) {
      await handleSignIn();
      return;
    }
    const currently = followingIds.includes(targetUid);
    const next = await toggleFollowUser(profile.uid, targetUid, currently);
    setFollowingIds((prev) =>
      next ? [...prev, targetUid] : prev.filter((id) => id !== targetUid),
    );
    await refreshPublicDiscovery();
  };

  const handleToggleFavorite = async (roomId: string) => {
    if (!profile) {
      await handleSignIn();
      return;
    }
    const currently = favoriteRoomIds.includes(roomId);
    const next = await toggleFavoriteRoom(profile.uid, roomId, currently);
    setFavoriteRoomIds((prev) =>
      next ? [...prev, roomId] : prev.filter((id) => id !== roomId),
    );
  };

  const handleToggleBlock = async (targetUid: string) => {
    if (!profile) return;
    const currently = blockedIds.includes(targetUid);
    const next = await toggleBlockUser(profile.uid, targetUid, currently);
    setBlockedIds((prev) =>
      next ? [...prev, targetUid] : prev.filter((id) => id !== targetUid),
    );
    showToast(next ? 'Usuário bloqueado.' : 'Usuário desbloqueado.');
  };

  const handleStartLive = async (input: Parameters<typeof createLiveRoom>[1]) => {
    if (!profile) {
      await handleSignIn();
      return;
    }
    const created = await createLiveRoom(profile, input);
    await refreshPublicDiscovery();
    openRoom(created);
  };

  const handleSendGift = async (room: LiveRoom, giftSlug: string) => {
    if (!profile || !privateAccount) {
      await handleSignIn();
      return;
    }
    const idempotencyKey = `${profile.uid.slice(0, 6)}_${Date.now().toString(36)}`;
    const result = await sendVirtualGift(
      profile,
      privateAccount.coinBalance,
      room,
      giftSlug,
      idempotencyKey,
    );
    if (result.spentCoins > 0) {
      setPrivateAccount((prev) =>
        prev ? { ...prev, coinBalance: Math.max(0, prev.coinBalance - result.spentCoins) } : prev,
      );
      showToast('Presente enviado ao criador!');
    }
  };

  const handleSeedCatalog = async () => {
    if (!profile || !firebaseUser?.email) return;
    const count = await seedOfficialCatalog(profile, firebaseUser.email);
    showToast(`${count} transmissões oficiais publicadas.`);
    await refreshPublicDiscovery();
  };

  const handleNavigate = (target: AppPage) => {
    closeRoom();
    if ((target === 'messages' || target === 'wallet' || target === 'profile') && !profile) {
      void handleSignIn();
      return;
    }
    if (target === 'admin' && !isAdmin) {
      showToast('Acesso restrito a administradores e moderadores.');
      return;
    }
    setPage(target);
  };

  const blockedProfiles = creators.filter((c) => blockedIds.includes(c.uid));
  const activeHostProfile = activeRoom
    ? creators.find((c) => c.uid === activeRoom.hostId)
    : undefined;
  const needsOnboarding = Boolean(
    profile && (profile.onboardingCompleted !== true || profile.ageVerified18Plus !== true),
  );

  return (
    <div className="min-h-screen bg-[#070C10] text-slate-100 flex flex-col">
      {/* Desktop Top Bar (Hidden on mobile where the native greeting header leads, clean 3-zone on desktop) */}
      <header className="hidden md:block sticky top-0 z-40 bg-[#070C10]/85 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="font-display text-lg font-bold tracking-tight text-white flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-teal-400 to-cyan-300 shadow-[0_0_12px_rgba(20,184,166,0.75)]" />
            <span>{t.brand}</span>
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium text-[#8FA5B5]">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                page === 'home' && !activeRoom ? 'text-white' : ''
              }`}
            >
              Início
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('explore')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                page === 'explore' && !activeRoom ? 'text-white' : ''
              }`}
            >
              {t.navDiscover}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('messages')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                page === 'messages' ? 'text-white' : ''
              }`}
            >
              {t.navMessages}
              {unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('wallet')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                page === 'wallet' ? 'text-white' : ''
              }`}
            >
              {t.navWallet}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                  page === 'admin' ? 'text-white' : ''
                }`}
              >
                {t.navAdmin}
              </button>
            )}
          </nav>

          <div className="shrink-0 flex items-center gap-2.5">
            <PWAInstallButton variant="pill" />
            {profile ? (
              <button
                type="button"
                onClick={() => setGoLiveOpen(true)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-xs sm:text-sm font-semibold text-[#041214] flex items-center gap-2 transition-all shadow-lg shadow-teal-500/20 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.navGoLive}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady}
                onClick={handleSignIn}
                className="min-h-[40px] px-4 py-2 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-xs sm:text-sm font-semibold text-[#041214] flex items-center gap-2 transition-all disabled:opacity-50 shadow-lg shadow-teal-500/20 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>{t.signIn}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 md:pt-6">
        {/* Mobile Sign-in Banner when unauthenticated */}
        {!profile && authReady && !activeRoom && (
          <div className="md:hidden mb-4 rounded-full bg-[#0F1820] border border-teal-400/30 p-1.5 pl-4 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-200 truncate">Entre para transmitir e enviar presentes</span>
            <button
              type="button"
              onClick={handleSignIn}
              className="px-3.5 py-1.5 rounded-full bg-teal-400 hover:bg-teal-300 text-xs font-semibold text-[#041214] whitespace-nowrap shrink-0"
            >
              {t.signIn}
            </button>
          </div>
        )}

        {activeRoom ? (
          <LiveRoomView
            room={activeRoom}
            locale={locale}
            currentUser={profile}
            coinBalance={privateAccount?.coinBalance ?? 0}
            hostFollowersCount={activeHostProfile?.followersCount ?? 0}
            isFollowingHost={followingIds.includes(activeRoom.hostId)}
            blockedIds={blockedIds}
            onBack={closeRoom}
            onToggleFollow={handleToggleFollow}
            onToggleBlock={handleToggleBlock}
            onSendGift={handleSendGift}
            onOpenCoinSheet={() => setCoinSheetOpen(true)}
            onRoomEnded={() => {
              closeRoom();
              void refreshPublicDiscovery();
              showToast('Transmissão encerrada.');
            }}
            onRequireAuth={handleSignIn}
          />
        ) : page === 'home' || page === 'explore' ? (
          <DiscoverView
            mode={page}
            locale={locale}
            currentUser={profile}
            isAdmin={isAdmin}
            rooms={rooms}
            creators={creators}
            followingIds={followingIds}
            favoriteRoomIds={favoriteRoomIds}
            unreadNotifications={unreadNotifications}
            loading={loadingFeed}
            onOpenRoom={openRoom}
            onToggleFollow={handleToggleFollow}
            onToggleFavorite={handleToggleFavorite}
            onOpenGoLive={() => (profile ? setGoLiveOpen(true) : void handleSignIn())}
            onOpenCoinSheet={() => setCoinSheetOpen(true)}
            onOpenNotifications={() => handleNavigate('messages')}
            onSwitchToExplore={() => handleNavigate('explore')}
            onSeedCatalog={handleSeedCatalog}
          />
        ) : page === 'messages' && profile ? (
          <MessagesNotificationsView
            locale={locale}
            currentUser={profile}
            creators={creators}
            blockedIds={blockedIds}
            onUnreadCountChange={setUnreadNotifications}
          />
        ) : page === 'wallet' && profile && privateAccount ? (
          <WalletView
            locale={locale}
            uid={profile.uid}
            privateAccount={privateAccount}
            onBalanceUpdated={(delta) =>
              setPrivateAccount((prev) =>
                prev ? { ...prev, coinBalance: prev.coinBalance + delta } : prev,
              )
            }
          />
        ) : page === 'profile' && profile ? (
          <ProfileView
            locale={locale}
            profile={profile}
            email={privateAccount?.email || firebaseUser?.email || ''}
            coinBalance={privateAccount?.coinBalance ?? 0}
            isAdmin={isAdmin}
            blockedProfiles={blockedProfiles}
            onLocaleChange={setLocale}
            onProfileUpdated={setProfile}
            onUnblock={handleToggleBlock}
            onOpenCoinSheet={() => setCoinSheetOpen(true)}
            onOpenWalletLedger={() => handleNavigate('wallet')}
            onOpenAdmin={() => handleNavigate('admin')}
            onSignOut={handleSignOut}
          />
        ) : page === 'admin' && isAdmin && profile ? (
          <AdminConsoleView
            locale={locale}
            actor={{ uid: profile.uid, email: firebaseUser?.email || '' }}
            onRoomsChanged={() => void refreshPublicDiscovery()}
          />
        ) : null}
      </main>

      {/* Quiet Footer with Locale Switcher on Desktop */}
      <footer className="hidden md:block border-t border-white/10 py-6 mt-auto mb-16">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-[#8FA5B5]">
          <span>Orbis Live · Plataforma Internacional de Transmissões ao Vivo</span>
          <div className="flex items-center gap-2">
            {(['pt', 'en', 'es'] as SupportedLocale[]).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocale(loc)}
                className={`px-2.5 py-1 rounded-full transition-colors ${
                  locale === loc
                    ? 'bg-teal-400 text-[#041214] font-semibold'
                    : 'hover:text-white'
                }`}
              >
                {loc.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* Bottom Navigation Bar (Matches Reference 5-icon dark bar on mobile & sleek floating bar on desktop) */}
      {!activeRoom && (
        <nav
          aria-label="Navegação principal"
          className="fixed bottom-0 inset-x-0 md:bottom-4 md:left-1/2 md:right-auto md:-translate-x-1/2 z-40 h-16 px-4 md:px-5 md:rounded-full bg-[#070C10]/95 md:bg-[#0F1820]/85 backdrop-blur-2xl border-t md:border border-white/10 shadow-2xl flex items-center justify-around md:justify-center md:gap-5"
        >
          <button
            type="button"
            aria-label="Lives"
            onClick={() => handleNavigate('home')}
            className={`relative h-11 w-11 rounded-full flex items-center justify-center transition-all ${
              page === 'home' ? 'text-teal-300' : 'text-[#8FA5B5] hover:text-white'
            }`}
          >
            <PlaySquare className="w-5 h-5" />
            {page === 'home' && <span className="absolute bottom-1 h-1 w-4 rounded-full bg-teal-400" />}
          </button>

          <button
            type="button"
            aria-label={t.navDiscover}
            onClick={() => handleNavigate('explore')}
            className={`relative h-11 w-11 rounded-full flex items-center justify-center transition-all ${
              page === 'explore' ? 'text-teal-300' : 'text-[#8FA5B5] hover:text-white'
            }`}
          >
            <Radar className="w-5 h-5" />
            {page === 'explore' && <span className="absolute bottom-1 h-1 w-4 rounded-full bg-teal-400" />}
          </button>

          <button
            type="button"
            aria-label={t.navGoLive}
            onClick={() => (profile ? setGoLiveOpen(true) : void handleSignIn())}
            className="h-10 w-10 rounded-full bg-gradient-to-tr from-teal-400 to-cyan-400 text-[#041214] flex items-center justify-center shadow-lg shadow-teal-500/30 hover:scale-105 transition-transform"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </button>

          <button
            type="button"
            aria-label={t.navMessages}
            onClick={() => handleNavigate('messages')}
            className={`relative h-11 w-11 rounded-full flex items-center justify-center transition-all ${
              page === 'messages' ? 'text-teal-300' : 'text-[#8FA5B5] hover:text-white'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            {unreadNotifications > 0 && (
              <span className="absolute top-1.5 right-1 h-4 min-w-[16px] px-1 rounded-full bg-orange-600 text-[9px] font-bold text-white flex items-center justify-center">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
            {page === 'messages' && <span className="absolute bottom-1 h-1 w-4 rounded-full bg-teal-400" />}
          </button>

          <button
            type="button"
            aria-label={t.navWallet}
            onClick={() => handleNavigate('wallet')}
            className={`hidden md:flex relative h-11 w-11 rounded-full items-center justify-center transition-all ${
              page === 'wallet' ? 'text-teal-300' : 'text-[#8FA5B5] hover:text-white'
            }`}
          >
            <Wallet className="w-5 h-5" />
            {page === 'wallet' && <span className="absolute bottom-1 h-1 w-4 rounded-full bg-teal-400" />}
          </button>

          <button
            type="button"
            aria-label={t.navProfile}
            onClick={() => handleNavigate('profile')}
            className={`relative h-11 w-11 rounded-full flex items-center justify-center transition-all ${
              page === 'profile' ? 'text-teal-300' : 'text-[#8FA5B5] hover:text-white'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            {page === 'profile' && <span className="absolute bottom-1 h-1 w-4 rounded-full bg-teal-400" />}
          </button>

          {isAdmin && (
            <button
              type="button"
              aria-label={t.navAdmin}
              onClick={() => handleNavigate('admin')}
              className={`hidden md:flex relative h-11 w-11 rounded-full items-center justify-center transition-all ${
                page === 'admin' ? 'text-teal-300' : 'text-[#8FA5B5] hover:text-white'
              }`}
            >
              <Shield className="w-5 h-5" />
            </button>
          )}
        </nav>
      )}

      {/* Go Live Setup Modal */}
      <GoLiveModal
        open={goLiveOpen}
        locale={locale}
        defaultCountry={profile?.country || 'BR'}
        onClose={() => setGoLiveOpen(false)}
        onStartLive={handleStartLive}
      />

      {/* Obter Moedas 3x2 Sheet Modal */}
      <CoinSheetModal
        open={coinSheetOpen}
        locale={locale}
        uid={profile?.uid ?? null}
        currentBalance={privateAccount?.coinBalance ?? 0}
        onClose={() => setCoinSheetOpen(false)}
        onBalanceUpdated={(delta) =>
          setPrivateAccount((prev) =>
            prev ? { ...prev, coinBalance: prev.coinBalance + delta } : prev,
          )
        }
        onRequireAuth={handleSignIn}
      />

      {/* Mandatory 18+ Global Onboarding & Interest Modal */}
      {profile && (
        <OnboardingModal
          open={needsOnboarding}
          locale={locale}
          profile={profile}
          onLocaleChange={setLocale}
          onCompleted={(updated) => {
            setProfile(updated);
            setPrivateAccount((prev) =>
              prev ? { ...prev, ageVerified18Plus: true } : prev,
            );
            showToast('Cadastro 18+ confirmado! Bem-vindo ao Orbis Live.');
          }}
          onSignOut={handleSignOut}
        />
      )}

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-24 right-4 z-50 rounded-2xl bg-[#0F1820] border border-teal-400/40 px-4 py-3 text-sm text-white shadow-xl">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OrbisLiveApp />
    </ErrorBoundary>
  );
}
