import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, Globe, LogOut, ShieldAlert, ShieldCheck, UserRound, Users } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { completeUserOnboarding, type UserProfile } from '../lib/firestoreService.ts';
import {
  COUNTRIES,
  GENDER_OPTIONS,
  INTEREST_OPTIONS,
  calculateAgeYears,
  isAdultAge,
  type SupportedLocale,
  type UserGender,
  type ViewingInterest,
} from '../shared/catalog.ts';

interface OnboardingModalProps {
  open: boolean;
  locale: SupportedLocale;
  profile: UserProfile;
  onLocaleChange: (loc: SupportedLocale) => void;
  onCompleted: (updated: UserProfile) => void;
  onSignOut: () => void;
}

export function OnboardingModal({
  open,
  locale,
  profile,
  onLocaleChange,
  onCompleted,
  onSignOut,
}: OnboardingModalProps) {
  const t = TRANSLATIONS[locale];
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [country, setCountry] = useState(profile.country || 'BR');
  const [language, setLanguage] = useState<SupportedLocale>(
    profile.language === 'en' || profile.language === 'es' ? profile.language : locale,
  );
  const [gender, setGender] = useState<UserGender>(profile.gender ?? 'other');
  const [interestedIn, setInterestedIn] = useState<ViewingInterest>(profile.interestedIn ?? 'both');
  const [birthDate, setBirthDate] = useState('');
  const [confirmed18Plus, setConfirmed18Plus] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const detectedAge = useMemo(
    () => (birthDate ? calculateAgeYears(birthDate) : null),
    [birthDate],
  );
  const isUnderage = detectedAge !== null && detectedAge < 18;

  const maxAdultDate = useMemo(() => {
    const d = new Date();
    d.setUTCFullYear(d.getUTCFullYear() - 18);
    return d.toISOString().slice(0, 10);
  }, []);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!birthDate || detectedAge === null) {
      setErrorMsg(t.invalidBirthDateError);
      return;
    }
    if (!isAdultAge(birthDate)) {
      setErrorMsg(t.underageError);
      return;
    }
    if (!confirmed18Plus) {
      setErrorMsg(t.confirmCheckboxError);
      return;
    }

    setSubmitting(true);
    try {
      const updated = await completeUserOnboarding(profile.uid, {
        displayName,
        country,
        language,
        gender,
        interestedIn,
        birthDate,
        confirmed18Plus,
      });
      onLocaleChange(updated.language);
      onCompleted({
        ...profile,
        displayName: updated.displayName,
        country: updated.country,
        language: updated.language,
        gender: updated.gender,
        interestedIn: updated.interestedIn,
        ageVerified18Plus: true,
        onboardingCompleted: true,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.underageError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#05090D]/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-heading"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-3xl bg-[#0F1820] border border-white/10 shadow-2xl overflow-hidden my-auto"
      >
        {/* Top Accent Strip */}
        <div className="bg-gradient-to-r from-teal-500/20 via-cyan-500/15 to-amber-500/15 border-b border-white/10 px-6 py-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-[11px] font-bold text-amber-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>18+ Global</span>
            </div>
            <h2
              id="onboarding-heading"
              className="font-display text-xl font-bold text-white tracking-tight"
            >
              {t.onboardingTitle}
            </h2>
            <p className="text-xs text-[#8FA5B5] leading-relaxed">{t.onboardingSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label={t.signOut}
            className="h-9 w-9 rounded-full bg-[#15222D] hover:bg-rose-500/20 border border-white/10 text-slate-300 hover:text-rose-300 flex items-center justify-center shrink-0 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Display Name */}
          <div>
            <label htmlFor="onb-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Nome de exibição
            </label>
            <input
              id="onb-name"
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-11 rounded-xl bg-[#070C10] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-teal-400"
            />
          </div>

          {/* Viewing Interest Selector: Mulheres / Homens / Ambos */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-teal-300" />
              <span>{t.interestedInLabel}</span>
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {INTEREST_OPTIONS.map((option) => {
                const selected = interestedIn === option.id;
                const label =
                  option.id === 'women'
                    ? t.interestWomen
                    : option.id === 'men'
                      ? t.interestMen
                      : t.interestBoth;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setInterestedIn(option.id)}
                    aria-pressed={selected}
                    className={`h-12 rounded-2xl border text-sm font-semibold transition-all ${
                      selected
                        ? 'bg-gradient-to-r from-teal-400 to-cyan-400 border-teal-300 text-[#041214] shadow-lg shadow-teal-500/20'
                        : 'bg-[#070C10] border-white/10 text-slate-200 hover:border-teal-400/50'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Own Gender Selector */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <UserRound className="w-3.5 h-3.5 text-cyan-300" />
              <span>{t.myGenderLabel}</span>
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {GENDER_OPTIONS.map((option) => {
                const selected = gender === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setGender(option.id)}
                    aria-pressed={selected}
                    className={`h-10 rounded-xl border text-xs font-medium transition-all ${
                      selected
                        ? 'bg-teal-400/20 border-teal-400 text-teal-200'
                        : 'bg-[#070C10] border-white/10 text-[#8FA5B5] hover:text-white hover:border-white/25'
                    }`}
                  >
                    {option.label[locale]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date of Birth (Mandatory 18+ for ALL countries) + Country + Language */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="onb-dob"
                className="text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-amber-300" />
                <span>{t.birthDateLabel}</span>
              </label>
              <input
                id="onb-dob"
                type="date"
                required
                min="1900-01-01"
                max={new Date().toISOString().slice(0, 10)}
                value={birthDate}
                onChange={(e) => {
                  setBirthDate(e.target.value);
                  setErrorMsg(null);
                }}
                className={`w-full h-11 rounded-xl bg-[#070C10] border px-3 text-sm text-white focus:outline-none ${
                  isUnderage
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-white/10 focus:border-teal-400'
                }`}
              />
              {detectedAge !== null && (
                <p
                  className={`mt-1 text-[11px] font-medium ${
                    isUnderage ? 'text-rose-400' : 'text-teal-300'
                  }`}
                >
                  {detectedAge} anos {isUnderage ? '· Acesso não permitido (<18)' : '· 18+ OK'}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="onb-country"
                className="text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-teal-300" />
                <span>{t.countryLabel}</span>
              </label>
              <select
                id="onb-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full h-11 rounded-xl bg-[#070C10] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-teal-400"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name[locale]} (18+)
                  </option>
                ))}
              </select>
              <div className="mt-1 flex items-center gap-1.5">
                {(['pt', 'en', 'es'] as SupportedLocale[]).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      setLanguage(loc);
                      onLocaleChange(loc);
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${
                      language === loc
                        ? 'bg-teal-400 text-[#041214]'
                        : 'bg-[#15222D] text-[#8FA5B5] hover:text-white'
                    }`}
                  >
                    {loc.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="rounded-xl bg-[#070C10] border border-amber-400/20 px-3.5 py-2.5 text-[11px] text-amber-200/90 leading-relaxed flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {t.ageRuleGlobalNotice} <span className="text-[#8FA5B5]">(Ex.: nascimento até {maxAdultDate})</span>
            </span>
          </p>

          {/* 18+ Mandatory Checkbox */}
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmed18Plus}
              onChange={(e) => {
                setConfirmed18Plus(e.target.checked);
                setErrorMsg(null);
              }}
              className="mt-0.5 h-4 w-4 rounded accent-teal-400 shrink-0"
            />
            <span className="text-xs text-slate-200 leading-relaxed">{t.confirm18PlusLabel}</span>
          </label>

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={submitting || isUnderage}
              className="w-full h-12 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-sm font-bold text-[#041214] shadow-lg shadow-teal-500/25 transition-all disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {submitting ? 'Verificando...' : t.completeRegistrationBtn}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
