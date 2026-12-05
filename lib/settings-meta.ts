/**
 * Client-safe party settings metadata (no Zod, no engine code). The engine
 * re-exports these from lib/engine/settings.ts.
 */
export const INTENSITIES = ["casual", "fun", "spicy", "chaos", "deep"] as const;
export type Intensity = (typeof INTENSITIES)[number];

export const INTENSITY_META: Record<Intensity, { label: string; blurb: string; emoji: string }> = {
  casual: { label: "Casual", blurb: "Light icebreakers. Safe for any crowd.", emoji: "🌙" },
  fun: { label: "Fun", blurb: "Comedy and friendly teasing.", emoji: "🎉" },
  spicy: { label: "Spicy", blurb: "Optional romantic & personal topics. 18+ friends only.", emoji: "🌶️" },
  chaos: { label: "Chaos", blurb: "Unpredictable, creative challenges.", emoji: "⚡" },
  deep: { label: "Deep Talk", blurb: "Meaningful, reflective questions.", emoji: "💜" },
};

/** Which content intensities a party atmosphere unlocks. */
export const ELIGIBLE_INTENSITIES: Record<Intensity, readonly Intensity[]> = {
  casual: ["casual"],
  fun: ["casual", "fun"],
  spicy: ["casual", "fun", "spicy"],
  chaos: ["casual", "fun", "chaos"],
  deep: ["casual", "deep"],
};

/** Categories players may opt out of regardless of host settings. */
export const SENSITIVE_CATEGORIES = [
  { id: "romance", label: "Romance & crushes" },
  { id: "personal", label: "Personal history" },
  { id: "embarrassing", label: "Embarrassing moments" },
  { id: "physical", label: "Physical dares" },
  { id: "social-media", label: "Phone & social media" },
] as const;
export type SensitiveCategory = (typeof SENSITIVE_CATEGORIES)[number]["id"];
export const SENSITIVE_CATEGORY_IDS = SENSITIVE_CATEGORIES.map((c) => c.id) as [SensitiveCategory, ...SensitiveCategory[]];

export const CONTENT_CATEGORIES = [
  "icebreaker",
  "friends",
  "what-if",
  "roleplay",
  "random",
  "food",
  "music",
  ...SENSITIVE_CATEGORY_IDS,
] as const;
export type ContentCategory = (typeof CONTENT_CATEGORIES)[number];

/** Languages the content library (questions, missions, impostor words) is written in. */
export const CONTENT_LANGUAGES = ["en", "id"] as const;
export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number];
export const DEFAULT_CONTENT_LANGUAGE: ContentLanguage = "en";

export const LANGUAGE_META: Record<ContentLanguage, { label: string; short: string; flag: string }> = {
  en: { label: "English", short: "EN", flag: "🇬🇧" },
  id: { label: "Bahasa Indonesia", short: "ID", flag: "🇮🇩" },
};
