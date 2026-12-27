export type SupportedLocale = 'pt' | 'en' | 'es';
export type StreamCategory = 'music' | 'gaming' | 'talk' | 'travel' | 'lifestyle';
export type QualityPreset = 'auto' | '1080p' | '720p' | '480p';
export type UserGender = 'female' | 'male' | 'other';
export type ViewingInterest = 'women' | 'men' | 'both';

export const MINIMUM_SIGNUP_AGE = 18;

export const GENDER_OPTIONS: { id: UserGender; label: Record<SupportedLocale, string> }[] = [
  { id: 'female', label: { pt: 'Mulher', en: 'Woman', es: 'Mujer' } },
  { id: 'male', label: { pt: 'Homem', en: 'Man', es: 'Hombre' } },
  { id: 'other', label: { pt: 'Outro', en: 'Other', es: 'Otro' } },
];

export const INTEREST_OPTIONS: { id: ViewingInterest; label: Record<SupportedLocale, string> }[] = [
  { id: 'women', label: { pt: 'Mulheres', en: 'Women', es: 'Mujeres' } },
  { id: 'men', label: { pt: 'Homens', en: 'Men', es: 'Hombres' } },
  { id: 'both', label: { pt: 'Ambos', en: 'Both', es: 'Ambos' } },
];

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Calculates exact calendar age in full years for any YYYY-MM-DD birth date.
 * Applies identically across all countries (no regional age waivers).
 */
export function calculateAgeYears(birthDate: string, now: Date = new Date()): number | null {
  const match = ISO_DATE_REGEX.exec(birthDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;

  // Reject impossible calendar dates (e.g., 2005-02-30)
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const nowYear = now.getUTCFullYear();
  const nowMonth = now.getUTCMonth() + 1;
  const nowDay = now.getUTCDate();
  if (check.getTime() > Date.UTC(nowYear, nowMonth - 1, nowDay)) {
    return null;
  }

  let age = nowYear - year;
  if (nowMonth < month || (nowMonth === month && nowDay < day)) {
    age -= 1;
  }
  return age;
}

export function isAdultAge(birthDate: string, now: Date = new Date()): boolean {
  const age = calculateAgeYears(birthDate, now);
  return age !== null && age >= MINIMUM_SIGNUP_AGE;
}

export type GiftIconKey =
  | 'sparkles'
  | 'heart'
  | 'music'
  | 'mic'
  | 'gem'
  | 'crown'
  | 'trophy'
  | 'globe';

export interface GiftItem {
  slug: string;
  name: Record<SupportedLocale, string>;
  coinCost: number;
  accentHex: string;
  icon: GiftIconKey;
  tier: 'standard' | 'premium' | 'legendary';
}

export interface CoinPack {
  id: string;
  coins: number;
  bonusCoins: number;
  priceUsdCents: number;
  discountLabel?: string;
  popular?: boolean;
}

export const GIFT_CATALOG: GiftItem[] = [
  {
    slug: 'spark_star',
    name: { pt: 'Faísca', en: 'Spark', es: 'Chispa' },
    coinCost: 1,
    accentHex: '#38BDF8',
    icon: 'sparkles',
    tier: 'standard',
  },
  {
    slug: 'pulse_heart',
    name: { pt: 'Pulso', en: 'Pulse', es: 'Pulso' },
    coinCost: 9,
    accentHex: '#14B8A6',
    icon: 'heart',
    tier: 'standard',
  },
  {
    slug: 'beat_note',
    name: { pt: 'Ritmo', en: 'Beat', es: 'Ritmo' },
    coinCost: 15,
    accentHex: '#22D3EE',
    icon: 'music',
    tier: 'standard',
  },
  {
    slug: 'studio_mic',
    name: { pt: 'Microfone', en: 'Studio Mic', es: 'Micrófono' },
    coinCost: 50,
    accentHex: '#06B6D4',
    icon: 'mic',
    tier: 'standard',
  },
  {
    slug: 'cyan_gem',
    name: { pt: 'Diamante', en: 'Gem', es: 'Diamante' },
    coinCost: 100,
    accentHex: '#2DD4BF',
    icon: 'gem',
    tier: 'premium',
  },
  {
    slug: 'aurora_crown',
    name: { pt: 'Coroa', en: 'Crown', es: 'Corona' },
    coinCost: 250,
    accentHex: '#F59E0B',
    icon: 'crown',
    tier: 'premium',
  },
  {
    slug: 'gold_trophy',
    name: { pt: 'Troféu', en: 'Trophy', es: 'Trofeo' },
    coinCost: 500,
    accentHex: '#FB923C',
    icon: 'trophy',
    tier: 'legendary',
  },
  {
    slug: 'global_orbit',
    name: { pt: 'Órbita', en: 'Orbit', es: 'Órbita' },
    coinCost: 1000,
    accentHex: '#F97316',
    icon: 'globe',
    tier: 'legendary',
  },
];

export const COIN_PACKS: CoinPack[] = [
  { id: 'pack_210', coins: 210, bonusCoins: 0, priceUsdCents: 249 },
  { id: 'pack_450', coins: 450, bonusCoins: 20, priceUsdCents: 499, discountLabel: '10% OFF' },
  { id: 'pack_800', coins: 800, bonusCoins: 60, priceUsdCents: 849, discountLabel: '15% OFF', popular: true },
  { id: 'pack_1650', coins: 1650, bonusCoins: 180, priceUsdCents: 1699, discountLabel: '20% OFF' },
  { id: 'pack_4250', coins: 4250, bonusCoins: 600, priceUsdCents: 3999, discountLabel: '25% OFF' },
  { id: 'pack_9000', coins: 9000, bonusCoins: 1500, priceUsdCents: 7999, discountLabel: '30% OFF' },
];

export const CREATOR_REVENUE_SHARE = 0.7; // 70% creator payout, 30% platform fee
export const COIN_TO_USD_CENTS = 1; // 1 coin = $0.01 USD nominal value before share

export function calculateCreatorEarningsCents(coinCost: number): number {
  if (!Number.isFinite(coinCost) || coinCost <= 0) return 0;
  return Math.floor(coinCost * COIN_TO_USD_CENTS * CREATOR_REVENUE_SHARE);
}

export const COUNTRIES = [
  { code: 'BR', flag: '🇧🇷', name: { pt: 'Brasil', en: 'Brazil', es: 'Brasil' } },
  { code: 'US', flag: '🇺🇸', name: { pt: 'EUA', en: 'USA', es: 'EE. UU.' } },
  { code: 'ES', flag: '🇪🇸', name: { pt: 'Espanha', en: 'Spain', es: 'España' } },
  { code: 'PT', flag: '🇵🇹', name: { pt: 'Portugal', en: 'Portugal', es: 'Portugal' } },
  { code: 'MX', flag: '🇲🇽', name: { pt: 'México', en: 'Mexico', es: 'México' } },
  { code: 'JP', flag: '🇯🇵', name: { pt: 'Japão', en: 'Japan', es: 'Japón' } },
  { code: 'FR', flag: '🇫🇷', name: { pt: 'França', en: 'France', es: 'Francia' } },
] as const;

export function getCountryMeta(code: string) {
  return COUNTRIES.find((c) => c.code === code) ?? {
    code,
    flag: '🌍',
    name: { pt: code, en: code, es: code },
  };
}

export const STREAM_CATEGORIES: { id: StreamCategory; label: Record<SupportedLocale, string> }[] = [
  { id: 'music', label: { pt: 'Música', en: 'Music', es: 'Música' } },
  { id: 'gaming', label: { pt: 'Games', en: 'Gaming', es: 'Juegos' } },
  { id: 'talk', label: { pt: 'Podcast & Talk', en: 'Talk & Podcast', es: 'Podcast y Charla' } },
  { id: 'travel', label: { pt: 'Viagens', en: 'Travel', es: 'Viajes' } },
  { id: 'lifestyle', label: { pt: 'Estilo de Vida', en: 'Lifestyle', es: 'Estilo de Vida' } },
];

export const GENERATED_STREAM_COVERS = {
  podcast: '/src/assets/images/live_hero_podcast_1797413723128.jpg',
  music: '/src/assets/images/live_music_dj_1797413722862.jpg',
  gaming: '/src/assets/images/live_gaming_arena_1797413723213.jpg',
  travel: '/src/assets/images/live_travel_tokyo_1797413724462.jpg',
  acoustic: '/src/assets/images/live_acoustic_session_1797413725603.jpg',
} as const;
