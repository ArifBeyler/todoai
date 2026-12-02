// DayFrame Pro: what is premium, how much of each paid action a user gets, and
// which plans the paywall sells. Rationale and unit economics live in
// docs/PREMIUM-PLANI.md; change numbers there and here together.
//
// The client limits below are for UX (showing "2 hak kaldı", disabling buttons).
// The real guard is server-side: every paid edge function (stylize-photo,
// animate-frame, parse-todo) must check the same quotas per user before calling
// fal / Anthropic.
import {
  Archive,
  ChatCircleText,
  ClockCountdown,
  FilmStrip,
  Images,
  UserFocus,
  type Icon,
} from "phosphor-react-native";

/** Actions that cost money per use and are therefore counted. */
export type MeteredAction = "photoConversion" | "motionPhoto" | "aiParse" | "characterRedo";

export type FeatureId =
  | "motionPhotos"
  | "morePhotoConversions"
  | "smartQuickAdd"
  | "longerStories"
  | "unlimitedArchive"
  | "characterStudio";

export type PremiumFeature = {
  id: FeatureId;
  title: string;
  description: string;
  icon: Icon;
  /** Name of the phosphor icon, for places that cannot take a component. */
  iconName: string;
  /** Metered action this feature unlocks or raises, if any. */
  action?: MeteredAction;
};

export const PREMIUM_FEATURES: readonly PremiumFeature[] = [
  {
    id: "motionPhotos",
    title: "Hareketli kareler",
    description: "Piksel karelerin 3 saniyelik, sonsuz dönen kısa animasyonlara dönüşür.",
    icon: FilmStrip,
    iconName: "FilmStrip",
    action: "motionPhoto",
  },
  {
    id: "morePhotoConversions",
    title: "Daha fazla fotoğraf karesi",
    description: "Günde 3 fotoğrafını piksel kareye çevir; ücretsizde ayda 2.",
    icon: Images,
    iconName: "Images",
    action: "photoConversion",
  },
  {
    id: "smartQuickAdd",
    title: "Akıllı hızlı ekleme",
    description: "Yazdığın cümleyi AI görevlere, saatlere ve listelere ayırır.",
    icon: ChatCircleText,
    iconName: "ChatCircleText",
    action: "aiParse",
  },
  {
    id: "longerStories",
    title: "48 saatlik hikâyeler",
    description: "Hikâyelerin arkadaşlarında iki gün boyunca kalır.",
    icon: ClockCountdown,
    iconName: "ClockCountdown",
  },
  {
    id: "unlimitedArchive",
    title: "Sınırsız arşiv",
    description: "Tüm günlerin ve karelerin hiç silinmeden saklanır.",
    icon: Archive,
    iconName: "Archive",
  },
  {
    id: "characterStudio",
    title: "Karakter stüdyosu",
    description: "Karakterini ayda 5 kez yeniden oluştur, görünümünü güncel tut.",
    icon: UserFocus,
    iconName: "UserFocus",
    action: "characterRedo",
  },
] as const;

export type Tier = "free" | "pro";

export type TierLimits = {
  /** Photo → pixel art conversions (fal image edit). */
  photoConversionsPerDay: number;
  photoConversionsPerMonth: number;
  /** 3 s looping motion photos (fal image-to-video). Rerolls count. */
  motionPhotosPerDay: number;
  motionPhotosPerMonth: number;
  /** Claude quick-add parses; beyond this the on-device parser is used. */
  aiParsesPerDay: number;
  aiParsesPerMonth: number;
  /** Re-creating the selfie character (the first one at onboarding is free). */
  characterRedosPerMonth: number;
  storyLengthHours: number;
  /** Days of history kept; Infinity = unlimited. */
  archiveDays: number;
};

export const LIMITS: { readonly free: TierLimits; readonly pro: TierLimits } = {
  free: {
    photoConversionsPerDay: 1,
    photoConversionsPerMonth: 2,
    motionPhotosPerDay: 0,
    motionPhotosPerMonth: 0,
    aiParsesPerDay: 1,
    aiParsesPerMonth: 5,
    characterRedosPerMonth: 1,
    storyLengthHours: 24,
    archiveDays: 30,
  },
  pro: {
    photoConversionsPerDay: 3,
    photoConversionsPerMonth: 20,
    motionPhotosPerDay: 2,
    motionPhotosPerMonth: 10,
    aiParsesPerDay: 20,
    aiParsesPerMonth: 100,
    characterRedosPerMonth: 5,
    storyLengthHours: 48,
    archiveDays: Number.POSITIVE_INFINITY,
  },
};

/** Lower caps while a free trial runs (trial users are not paying yet). */
export const TRIAL_CAPS: Readonly<Partial<Record<MeteredAction, number>>> = {
  photoConversion: 3,
  motionPhoto: 2,
};

/** Every new user gets one motion loop of their character at onboarding. */
export const ONBOARDING_FREE_MOTION = 1;

export type PlanId = "weekly" | "monthly" | "yearly";

export type Plan = {
  id: PlanId;
  title: string;
  /** Display price; the store price from RevenueCat should replace it when available. */
  priceLabel: string;
  priceTL: number;
  period: "week" | "month" | "year";
  periodLabel: string;
  /** Per-month equivalent shown under yearly/weekly prices. */
  perMonthLabel?: string;
  badge?: string;
  /** Starts with a free trial. Its length comes from useSessionStore.trialDurationDays. */
  hasTrial: boolean;
};

/** Recommended trial length (docs/PREMIUM-PLANI.md); the session store still uses 7. */
export const RECOMMENDED_TRIAL_DAYS = 3;

export const PLANS: readonly Plan[] = [
  {
    id: "yearly",
    title: "Yıllık",
    priceLabel: "2.499,99 TL",
    priceTL: 2499.99,
    period: "year",
    periodLabel: "yıllık",
    perMonthLabel: "aylık 208,33 TL",
    badge: "%31 tasarruf",
    hasTrial: true,
  },
  {
    id: "monthly",
    title: "Aylık",
    priceLabel: "299,99 TL",
    priceTL: 299.99,
    period: "month",
    periodLabel: "aylık",
    hasTrial: false,
  },
  {
    id: "weekly",
    title: "Haftalık",
    priceLabel: "99,99 TL",
    priceTL: 99.99,
    period: "week",
    periodLabel: "haftalık",
    hasTrial: false,
  },
] as const;

export const DEFAULT_PLAN: PlanId = "yearly";

const ACTION_LIMIT_KEYS: Record<
  MeteredAction,
  { day: keyof TierLimits; month: keyof TierLimits | null }
> = {
  photoConversion: { day: "photoConversionsPerDay", month: "photoConversionsPerMonth" },
  motionPhoto: { day: "motionPhotosPerDay", month: "motionPhotosPerMonth" },
  aiParse: { day: "aiParsesPerDay", month: "aiParsesPerMonth" },
  characterRedo: { day: "characterRedosPerMonth", month: "characterRedosPerMonth" },
};

export const tierOf = (isPremium: boolean): Tier => (isPremium ? "pro" : "free");

/** Daily and monthly allowance of a metered action for a tier. */
export function allowance(action: MeteredAction, isPremium: boolean) {
  const limits = LIMITS[tierOf(isPremium)];
  const keys = ACTION_LIMIT_KEYS[action];
  return {
    perDay: limits[keys.day],
    perMonth: keys.month ? limits[keys.month] : Number.POSITIVE_INFINITY,
  };
}

/** Whether a feature is available at all on this tier (ignores today's usage). */
export function canUse(feature: FeatureId | MeteredAction, isPremium: boolean): boolean {
  if (isPremium) return true;
  switch (feature) {
    case "motionPhotos":
    case "motionPhoto":
      return LIMITS.free.motionPhotosPerMonth > 0;
    case "longerStories":
    case "unlimitedArchive":
    case "characterStudio":
      return false;
    // Free users get a small allowance of these.
    case "morePhotoConversions":
    case "photoConversion":
    case "smartQuickAdd":
    case "aiParse":
    case "characterRedo":
      return true;
  }
}

export type Usage = { today: number; thisMonth: number };

/** How many uses are left right now: the smaller of the daily and monthly headroom. */
export function remaining(
  action: MeteredAction,
  isPremium: boolean,
  usage: Usage,
  options: { trial?: boolean } = {},
): number {
  const { perDay, perMonth } = allowance(action, isPremium);
  let left = Math.min(perDay - usage.today, perMonth - usage.thisMonth);
  const trialCap = options.trial ? TRIAL_CAPS[action] : undefined;
  if (trialCap !== undefined) left = Math.min(left, trialCap - usage.thisMonth);
  return Math.max(0, left);
}
