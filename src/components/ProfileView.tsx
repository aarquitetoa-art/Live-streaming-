import { useState, type FormEvent } from 'react';
import {
  Ban,
  CheckCircle2,
  ChevronRight,
  Coins,
  Globe,
  LogOut,
  Save,
  Settings,
  Shield,
  ShoppingBag,
  Store,
  Wallet,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { updateUserProfile, type UserProfile } from '../lib/firestoreService.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import {
  COUNTRIES,
  GENDER_OPTIONS,
  GENERATED_STREAM_COVERS,
  INTEREST_OPTIONS,
  getCountryMeta,
  type SupportedLocale,
  type UserGender,
  type ViewingInterest,
} from '../shared/catalog.ts';

interface ProfileViewProps {
  locale: SupportedLocale;
  profile: UserProfile;
  email: string;
  coinBalance: number;
  isAdmin: boolean;
  blockedProfiles: UserProfile[];
  onLocaleChange: (loc: SupportedLocale) => void;
  onProfileUpdated: (next: UserProfile) => void;
  onUnblock: (targetUid: string) => void;
  onOpenCoinSheet: () => void;
  onOpenWalletLedger: () => void;
  onOpenAdmin: () => void;
  onSignOut: () => void;
}

const AVATAR_PRESETS = [
  GENERATED_STREAM_COVERS.podcast,
  GENERATED_STREAM_COVERS.music,
  GENERATED_STREAM_COVERS.gaming,
  GENERATED_STREAM_COVERS.travel,
  GENERATED_STREAM_COVERS.acoustic,
];

export function ProfileView({
  locale,
  profile,
  email,
  coinBalance,
  isAdmin,
  blockedProfiles,
  onLocaleChange,
  onProfileUpdated,
  onUnblock,
  onOpenCoinSheet,
  onOpenWalletLedger,
  onOpenAdmin,
  onSignOut,
}: ProfileViewProps) {
  const t = TRANSLATIONS[locale];
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [country, setCountry] = useState(profile.country);
  const [language, setLanguage] = useState<SupportedLocale>(
    (profile.language as SupportedLocale) || locale,
  );
  const [role, setRole] = useState<'viewer' | 'creator'>(
    profile.role === 'viewer' ? 'viewer' : 'creator',
  );
  const [gender, setGender] = useState<UserGender>(profile.gender ?? 'other');
  const [interestedIn, setInterestedIn] = useState<ViewingInterest>(profile.interestedIn ?? 'both');
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  const countryMeta = getCountryMeta(profile.country);
  const interestLabel =
    (profile.interestedIn ?? 'both') === 'women'
      ? t.interestWomen
      : (profile.interestedIn ?? 'both') === 'men'
        ? t.interestMen
        : t.interestBoth;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedFeedback(null);
    try {
      await updateUserProfile(profile.uid, {
        username,
        displayName,
        bio,
        avatarUrl,
        country,
        language,
        role,
        gender,
        interestedIn,
      });
      onLocaleChange(language);
      onProfileUpdated({
        ...profile,
        username,
        displayName,
        bio,
        avatarUrl,
        country,
        language,
        gender,
        interestedIn,
        role: profile.role === 'admin' || profile.role === 'moderator' ? profile.role : role,
      });
      setSavedFeedback('Perfil atualizado com sucesso.');
      setEditing(false);
    } catch (err) {
      setSavedFeedback(err instanceof Error ? err.message : 'Falha ao salvar perfil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-24">
      {/* Reference /mine Top Profile Header */}
      <section className="flex items-center justify-between gap-4 pt-2">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative h-18 w-18 sm:h-20 sm:w-20 rounded-full p-0.5 bg-gradient-to-tr from-teal-400 to-cyan-300 shrink-0">
            <img
              src={avatarUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-full object-cover border-2 border-[#070C10]"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <h1 className="font-display text-xl font-bold text-white truncate">
                {profile.displayName}
              </h1>
              {profile.isVerified && (
                <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" aria-label="Verificado" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#8FA5B5]">
              <span className="font-mono-tabular">ID:{profile.uid.slice(0, 8).toUpperCase()}</span>
              <span className="px-2 py-0.5 rounded-full bg-[#15222D] text-slate-200 border border-white/10">
                {countryMeta.flag} {countryMeta.name[locale]}
              </span>
              {profile.ageVerified18Plus && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 font-semibold">
                  18+
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-teal-400/15 text-teal-200">
                {t.interestedInLabel}: {interestLabel}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#15222D] text-slate-300">
                {profile.role}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          aria-label="Editar perfil"
          className="h-10 w-10 rounded-full bg-[#0F1820] border border-white/10 text-slate-200 hover:text-white flex items-center justify-center shrink-0"
        >
          <Settings className="w-4 h-4" />
        </button>
      </section>

      {/* 3-Column Stat Strip: Amigos | Seguindo | Fãs */}
      <section className="grid grid-cols-3 text-center py-1">
        <div>
          <p className="font-mono-tabular text-xl font-bold text-white">
            {Math.min(profile.followersCount, profile.followingCount).toLocaleString()}
          </p>
          <p className="text-xs text-[#8FA5B5] mt-0.5">{t.friendsLabel}</p>
        </div>
        <div>
          <p className="font-mono-tabular text-xl font-bold text-white">
            {profile.followingCount.toLocaleString()}
          </p>
          <p className="text-xs text-[#8FA5B5] mt-0.5">{t.following}</p>
        </div>
        <div>
          <p className="font-mono-tabular text-xl font-bold text-white">
            {profile.followersCount.toLocaleString()}
          </p>
          <p className="text-xs text-[#8FA5B5] mt-0.5">{t.fansLabel}</p>
        </div>
      </section>

      {/* Prominent Tokens / Coins Balance Card (opens Obter Moedas 3x2 sheet) */}
      <button
        type="button"
        onClick={onOpenCoinSheet}
        className="w-full rounded-2xl bg-[#0F1820] hover:bg-[#15222D] border border-white/10 px-5 py-4 flex items-center justify-between transition-colors text-left"
      >
        <div className="space-y-1">
          <p className="text-xs text-[#8FA5B5]">{t.coinBalance}</p>
          <p className="font-mono-tabular text-2xl font-bold text-white flex items-center gap-2">
            <span className="h-7 w-7 rounded-full bg-amber-400/20 border border-amber-400/40 flex items-center justify-center">
              <Coins className="w-4 h-4 text-amber-400" />
            </span>
            <span>{coinBalance.toLocaleString()}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 text-xs font-bold text-[#041214]">
            Recarregar
          </span>
          <ChevronRight className="w-5 h-5 text-[#8FA5B5]" />
        </div>
      </button>

      {savedFeedback && (
        <p className="text-xs text-teal-200 bg-teal-400/15 border border-teal-400/25 rounded-2xl px-4 py-2.5">
          {savedFeedback}
        </p>
      )}

      {/* Clean Menu Rows (Matches Reference /mine list) */}
      <section className="rounded-3xl bg-[#0F1820] border border-white/10 divide-y divide-white/8 overflow-hidden">
        <button
          type="button"
          onClick={onOpenCoinSheet}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.03] transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Store className="w-5 h-5 text-teal-300" />
            <span>{t.accessoryShop}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#8FA5B5]" />
        </button>

        <button
          type="button"
          onClick={onOpenWalletLedger}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.03] transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Wallet className="w-5 h-5 text-cyan-300" />
            <span>{t.transactions}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#8FA5B5]" />
        </button>

        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.03] transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <ShoppingBag className="w-5 h-5 text-amber-300" />
            <span>{t.backpackLabel} & Conta ({locale.toUpperCase()})</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#8FA5B5]" />
        </button>

        <PWAInstallButton variant="menu-row" />

        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.03] transition-colors"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-white">
              <Shield className="w-5 h-5 text-teal-300" />
              <span>{t.adminTitle}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#8FA5B5]" />
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-rose-500/10 transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-rose-300">
            <LogOut className="w-5 h-5" />
            <span>{t.signOut}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-rose-300/60" />
        </button>
      </section>

      {/* Expandable Account Edit Form */}
      {editing && (
        <form
          onSubmit={handleSave}
          className="rounded-3xl bg-[#0F1820] border border-white/10 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Editar Conta</h2>
            <span className="text-xs text-[#8FA5B5] truncate max-w-[180px]">{email}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Nome de exibição</label>
              <input
                type="text"
                required
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Usuário (@)</label>
              <input
                type="text"
                required
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3.5 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Biografia</label>
            <textarea
              rows={2}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">País</label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2 text-sm text-white"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name[locale]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1 flex items-center gap-1">
                <Globe className="w-3.5 h-3.5 text-teal-300" />
                <span>Idioma</span>
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLocale)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2 text-sm text-white"
              >
                <option value="pt">Português</option>
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Modo</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'viewer' | 'creator')}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2 text-sm text-white"
              >
                <option value="creator">Criador ao Vivo</option>
                <option value="viewer">Espectador</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.interestedInLabel}</label>
              <select
                value={interestedIn}
                onChange={(e) => setInterestedIn(e.target.value as ViewingInterest)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2 text-sm text-white"
              >
                {INTEREST_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label[locale]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">{t.myGenderLabel}</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as UserGender)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2 text-sm text-white"
              >
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label[locale]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {AVATAR_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAvatarUrl(preset)}
                className={`h-11 w-11 rounded-full overflow-hidden border-2 transition-all ${
                  avatarUrl === preset ? 'border-teal-400 scale-105' : 'border-white/15 opacity-70'
                }`}
              >
                <img
                  src={preset}
                  alt="Avatar"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2 rounded-full text-sm text-slate-300 hover:bg-white/5"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 text-sm font-semibold text-[#041214] flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Salvando...' : 'Salvar'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Blocked Users */}
      {blockedProfiles.length > 0 && (
        <section className="rounded-3xl bg-[#0F1820] border border-white/10 p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-400" />
            <span>Usuários Bloqueados</span>
          </h2>
          <div className="divide-y divide-white/8">
            {blockedProfiles.map((u) => (
              <div key={u.uid} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">{u.displayName}</p>
                  <p className="text-xs text-[#8FA5B5]">@{u.username}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUnblock(u.uid)}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-medium text-white"
                >
                  {t.unblockUser}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
