import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Eye,
  Gift,
  Globe,
  Plus,
  Radio,
  Search,
  Signal,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations.ts';
import type { LiveRoom, UserProfile } from '../lib/firestoreService.ts';
import {
  COUNTRIES,
  INTEREST_OPTIONS,
  getCountryMeta,
  type SupportedLocale,
  type ViewingInterest,
} from '../shared/catalog.ts';

type FeedTab = 'popular' | 'premium' | 'following';

interface DiscoverViewProps {
  mode: 'home' | 'explore';
  locale: SupportedLocale;
  currentUser: UserProfile | null;
  isAdmin: boolean;
  rooms: LiveRoom[];
  creators: UserProfile[];
  followingIds: string[];
  favoriteRoomIds: string[];
  unreadNotifications: number;
  loading: boolean;
  onOpenRoom: (room: LiveRoom) => void;
  onToggleFollow: (targetUid: string) => void;
  onToggleFavorite: (roomId: string) => void;
  onOpenGoLive: () => void;
  onOpenCoinSheet: () => void;
  onOpenNotifications: () => void;
  onSwitchToExplore: () => void;
  onSeedCatalog: () => Promise<void>;
}

function formatCompactCount(n: number): string {
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(n);
}

export function DiscoverView({
  mode,
  locale,
  currentUser,
  isAdmin,
  rooms,
  creators,
  followingIds,
  loading,
  onOpenRoom,
  onOpenGoLive,
  onOpenCoinSheet,
  onSeedCatalog,
}: DiscoverViewProps) {
  const t = TRANSLATIONS[locale];
  const [feedTab, setFeedTab] = useState<FeedTab>('popular');
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [interestFilter, setInterestFilter] = useState<ViewingInterest>(
    currentUser?.interestedIn ?? 'both',
  );
  const [rankingSort, setRankingSort] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (currentUser?.interestedIn) {
      setInterestFilter(currentUser.interestedIn);
    }
  }, [currentUser?.interestedIn]);

  const creatorByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const c of creators) map.set(c.uid, c);
    return map;
  }, [creators]);

  const activeLiveRooms = useMemo(
    () => rooms.filter((r) => r.status === 'live'),
    [rooms],
  );

  const filteredRooms = useMemo(() => {
    let list = [...activeLiveRooms];

    if (feedTab === 'premium') {
      list = list.filter((r) => r.viewerCount >= 800 || r.visibility === 'private');
      if (list.length === 0) list = [...activeLiveRooms];
    } else if (feedTab === 'following') {
      const followed = list.filter((r) => followingIds.includes(r.hostId));
      list = followed;
    }

    if (interestFilter !== 'both') {
      const targetGender = interestFilter === 'women' ? 'female' : 'male';
      list = list.filter((r) => {
        const host = creatorByUid.get(r.hostId);
        return !host?.gender || host.gender === targetGender || host.gender === 'other';
      });
    }

    if (countryFilter !== 'all') {
      list = list.filter((r) => r.country === countryFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.hostName.toLowerCase().includes(q) ||
          r.country.toLowerCase().includes(q),
      );
    }

    if (rankingSort) {
      list.sort((a, b) => b.likesCount + b.viewerCount - (a.likesCount + a.viewerCount));
    } else {
      list.sort((a, b) => b.viewerCount - a.viewerCount);
    }
    return list;
  }, [activeLiveRooms, feedTab, followingIds, interestFilter, creatorByUid, countryFilter, searchQuery, rankingSort]);

  const filteredCreators = useMemo(() => {
    let list = creators.filter((c) => c.uid !== currentUser?.uid);
    if (interestFilter !== 'both') {
      const targetGender = interestFilter === 'women' ? 'female' : 'male';
      list = list.filter((c) => !c.gender || c.gender === targetGender || c.gender === 'other');
    }
    if (countryFilter !== 'all') {
      list = list.filter((c) => c.country === countryFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (c) =>
          c.displayName.toLowerCase().includes(q) ||
          c.username.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q),
      );
    }
    return list.sort((a, b) => b.followersCount - a.followersCount);
  }, [creators, currentUser?.uid, interestFilter, countryFilter, searchQuery]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedCatalog();
    } finally {
      setSeeding(false);
    }
  };

  const countryPills = (
    <div className="space-y-2">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setCountryFilter('all')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
            countryFilter === 'all'
              ? 'bg-white text-[#070C10]'
              : 'bg-[#0F1820] text-slate-200 border border-white/10 hover:border-teal-400/40'
          }`}
        >
          <Globe className={`w-3.5 h-3.5 ${countryFilter === 'all' ? 'text-teal-600' : 'text-teal-300'}`} />
          <span>{t.recommended}</span>
        </button>

        {COUNTRIES.map((c) => {
          const active = countryFilter === c.code;
          return (
            <button
              key={c.code}
              type="button"
              onClick={() => setCountryFilter(c.code)}
              className={`h-8 px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                active
                  ? 'bg-gradient-to-r from-teal-400 to-cyan-400 text-[#041214] font-semibold'
                  : 'bg-[#0F1820] text-slate-200 border border-white/10 hover:border-teal-400/40'
              }`}
            >
              <span className="text-sm leading-none">{c.flag}</span>
              <span>{c.name[locale]}</span>
            </button>
          );
        })}
      </div>

      {/* Quick Viewing Interest Filter: Mulheres / Homens / Ambos */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span className="text-[11px] text-[#8FA5B5] mr-1 shrink-0">{t.interestedInLabel}:</span>
        {INTEREST_OPTIONS.map((opt) => {
          const active = interestFilter === opt.id;
          const label =
            opt.id === 'women'
              ? t.interestWomen
              : opt.id === 'men'
                ? t.interestMen
                : t.interestBoth;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setInterestFilter(opt.id)}
              className={`h-7 px-3 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all ${
                active
                  ? 'bg-teal-400/20 text-teal-200 border border-teal-400/50'
                  : 'bg-[#0F1820] text-[#8FA5B5] border border-white/10 hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-3.5 pb-24">
      {/* Top Header */}
      {mode === 'home' ? (
        <header className="space-y-3 pt-0.5">
          <div className="flex items-center justify-between gap-3">
            {/* Popular / Premium / Seguir text tabs */}
            <nav className="flex items-center gap-5 overflow-x-auto no-scrollbar">
              {(
                [
                  ['popular', t.tabPopular],
                  ['premium', t.tabPremium],
                  ['following', t.tabFollowing],
                ] as [FeedTab, string][]
              ).map(([key, label]) => {
                const active = feedTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFeedTab(key)}
                    className={`relative py-1 text-base sm:text-lg whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'font-display font-bold text-white'
                        : key === 'premium'
                          ? 'font-medium text-amber-400/80 hover:text-amber-300'
                          : 'font-medium text-[#8FA5B5] hover:text-white'
                    }`}
                  >
                    {label}
                    {active && (
                      <span
                        className={`block h-0.5 w-5 mx-auto mt-0.5 rounded-full ${
                          key === 'premium' ? 'bg-amber-400' : 'bg-teal-400'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right icon buttons: Coins/Gift, Ranking, Search */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label={t.getTokensTitle}
                onClick={onOpenCoinSheet}
                className="relative h-9 w-9 rounded-full bg-[#15222D] hover:bg-[#1D303F] border border-white/10 text-amber-300 flex items-center justify-center transition-colors"
              >
                <Gift className="w-4 h-4" />
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-orange-500" />
              </button>
              <button
                type="button"
                aria-label={t.tabRanking}
                onClick={() => setRankingSort((v) => !v)}
                className={`h-9 w-9 rounded-full border flex items-center justify-center transition-colors ${
                  rankingSort
                    ? 'bg-teal-400 border-teal-300 text-[#041214]'
                    : 'bg-[#15222D] hover:bg-[#1D303F] border-white/10 text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Buscar"
                onClick={() => setSearchOpen((s) => !s)}
                className="h-9 w-9 rounded-full bg-[#15222D] hover:bg-[#1D303F] border border-white/10 text-white flex items-center justify-center transition-colors"
              >
                {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {searchOpen && (
            <div className="relative">
              <Search className="w-4 h-4 text-[#8FA5B5] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full h-10 pl-10 pr-4 rounded-full bg-[#0F1820] border border-white/10 text-sm text-white placeholder:text-[#8FA5B5] focus:outline-none focus:border-teal-400"
              />
            </div>
          )}

          {countryPills}
        </header>
      ) : (
        <header className="space-y-3 pt-0.5">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              {t.exploreTitle}
            </h1>
            <button
              type="button"
              aria-label="Buscar"
              onClick={() => setSearchOpen((s) => !s)}
              className="h-9 w-9 rounded-full bg-[#15222D] hover:bg-[#1D303F] border border-white/10 text-white flex items-center justify-center transition-colors"
            >
              {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>
          </div>

          {searchOpen && (
            <div className="relative">
              <Search className="w-4 h-4 text-[#8FA5B5] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full h-10 pl-10 pr-4 rounded-full bg-[#0F1820] border border-white/10 text-sm text-white placeholder:text-[#8FA5B5] focus:outline-none focus:border-teal-400"
              />
            </div>
          )}

          {countryPills}
        </header>
      )}

      {/* Main Grids */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="aspect-[3/4] rounded-2xl bg-[#0F1820] border border-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : mode === 'home' ? (
        /* ============ LIVE FEED 2-COL TIGHT VERTICAL GRID ============ */
        filteredRooms.length === 0 ? (
          <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-8 sm:p-12 text-center max-w-xl mx-auto space-y-4 mt-4">
            <div className="h-12 w-12 rounded-2xl bg-teal-400/15 text-teal-300 flex items-center justify-center mx-auto">
              <Radio className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-semibold text-white">
              {feedTab === 'following'
                ? 'Você ainda não segue nenhum criador ao vivo'
                : t.emptyStreamsTitle}
            </h2>
            <p className="text-sm text-[#8FA5B5] max-w-md mx-auto">
              {feedTab === 'following'
                ? 'Explore a aba Popular para descobrir criadores e acompanhar suas transmissões.'
                : t.emptyStreamsBody}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {feedTab === 'following' ? (
                <button
                  type="button"
                  onClick={() => setFeedTab('popular')}
                  className="px-5 py-2.5 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 text-sm font-semibold text-[#041214]"
                >
                  Ver {t.tabPopular}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenGoLive}
                  className="px-5 py-2.5 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 text-sm font-semibold text-[#041214] flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.startFirstLive}</span>
                </button>
              )}
              {isAdmin && rooms.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeed}
                  className="px-5 py-2.5 rounded-full bg-[#15222D] hover:bg-[#1D303F] border border-white/10 text-sm font-medium text-white flex items-center gap-2 disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4 text-teal-300" />
                  <span>{seeding ? 'Publicando...' : t.seedCatalog}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
            {filteredRooms.map((room) => {
              const country = getCountryMeta(room.country);
              const isPremium = room.viewerCount >= 800 || room.visibility === 'private';

              return (
                <article
                  key={room.id}
                  onClick={() => onOpenRoom(room)}
                  className="group relative aspect-[3/4.1] rounded-2xl overflow-hidden bg-[#0F1820] border border-white/10 hover:border-teal-400/50 cursor-pointer transition-all"
                >
                  <img
                    src={room.coverUrl}
                    alt={room.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/35" />

                  {/* Top Row: Viewer Count + Optional Premium Badge */}
                  <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-md text-[11px] font-mono-tabular font-semibold text-white">
                      <Eye className="w-3 h-3 text-slate-200" />
                      {formatCompactCount(room.viewerCount)}
                    </span>

                    {isPremium && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500 text-[10px] font-bold text-[#140D00] shadow">
                        Premium
                      </span>
                    )}
                  </div>

                  {/* Bottom Metadata: Flag + Country + Signal + Title */}
                  <div className="absolute bottom-2 inset-x-2 space-y-0.5">
                    <div className="flex items-center gap-1 text-[11px] font-medium text-white drop-shadow">
                      <span className="text-xs leading-none">{country.flag}</span>
                      <span className="truncate">{country.name[locale]}</span>
                    </div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-white drop-shadow">
                      <Signal className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                      <span className="truncate">{room.title}</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )
      ) : (
        /* ============ EXPLORE 1-ON-1 CREATOR GRID ============ */
        filteredCreators.length === 0 ? (
          <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-8 text-center max-w-xl mx-auto">
            <p className="text-sm text-[#8FA5B5]">Nenhum criador encontrado neste filtro.</p>
          </div>
        ) : (
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
            {filteredCreators.map((creator, idx) => {
              const liveRoom = activeLiveRooms.find((r) => r.hostId === creator.uid);
              const isOnline = Boolean(liveRoom);
              const country = getCountryMeta(creator.country);
              const ratePerMin = 15 + (idx % 4) * 10;

              return (
                <article
                  key={creator.uid}
                  onClick={() => {
                    if (liveRoom) {
                      onOpenRoom(liveRoom);
                    } else if (activeLiveRooms[0]) {
                      onOpenRoom(activeLiveRooms[0]);
                    } else {
                      onOpenGoLive();
                    }
                  }}
                  className="group relative aspect-[3/3.9] rounded-2xl overflow-hidden bg-[#0F1820] border border-white/10 hover:border-teal-400/50 cursor-pointer transition-all"
                >
                  <img
                    src={creator.avatarUrl}
                    alt={creator.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-black/25" />

                  {/* Top Left Status Pill: Online / Ocupado */}
                  <span className="absolute top-2 left-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/50 backdrop-blur-md text-[10px] font-semibold text-white">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isOnline ? 'bg-emerald-400' : 'bg-orange-400'
                      }`}
                    />
                    <span>{isOnline ? t.onlineLabel : t.busyLabel}</span>
                  </span>

                  {/* Bottom Left Creator Info + Bottom Right Teal Video Call Button */}
                  <div className="absolute bottom-2.5 inset-x-2.5 flex items-end justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-white truncate drop-shadow">
                        {creator.displayName}
                      </p>
                      <p className="text-[11px] text-slate-200 flex items-center gap-1 truncate">
                        <span>{country.flag}</span>
                        <span>{country.name[locale]}</span>
                      </p>
                      <p className="text-[11px] font-mono-tabular font-semibold text-amber-300">
                        {ratePerMin} moedas{t.perMin}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label={`Chamar ${creator.displayName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (liveRoom) onOpenRoom(liveRoom);
                        else onOpenGoLive();
                      }}
                      className="h-10 w-10 rounded-full bg-gradient-to-tr from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-[#041214] flex items-center justify-center shrink-0 shadow-lg shadow-teal-500/35 transition-transform group-hover:scale-105"
                    >
                      <Video className="w-4 h-4 fill-current" />
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )
      )}
    </div>
  );
}
