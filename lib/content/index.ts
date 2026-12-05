import type { ContentCategory, ContentLanguage, Intensity } from "@/lib/engine/settings";
import { DARES, IMPOSTOR_WORDS, MISSIONS, MOST_LIKELY, SENTENCES, TRUTHS, type ContentSeed, type Localized, type MissionSeed } from "./data";

export type ContentKind = "truth" | "dare" | "statement" | "sentence";
export const CONTENT_KINDS: readonly ContentKind[] = ["truth", "dare", "statement", "sentence"];

/** A prompt resolved to one language: what the engine sees. */
export interface ContentItem {
  id: string;
  text: string;
  category: ContentCategory;
  intensity: Intensity;
}

export interface WordCategory {
  id: string;
  name: string;
  words: string[];
}

export interface Mission {
  id: string;
  text: string;
  category: string;
}

export interface ContentProvider {
  items(kind: ContentKind, intensities: readonly Intensity[]): ContentItem[];
  words(): WordCategory[];
  missions(): Mission[];
}

const prefix: Record<ContentKind, string> = { truth: "t", dare: "d", statement: "s", sentence: "f" };
const source: Record<ContentKind, ContentSeed[]> = {
  truth: TRUTHS,
  dare: DARES,
  statement: MOST_LIKELY,
  sentence: SENTENCES,
};

/** Stable ids so seeded content_library rows match engine content ids. */
export function systemContent(kind: ContentKind): (ContentSeed & { id: string })[] {
  return source[kind].map((s, i) => ({ ...s, id: `sys-${prefix[kind]}${String(i + 1).padStart(3, "0")}` }));
}

export function systemMissions(): MissionSeed[] {
  return MISSIONS;
}

/* ------------------------------------------------------------------ */
/* Bundled provider                                                     */
/* ------------------------------------------------------------------ */

interface Resolved {
  items: Record<ContentKind, ContentItem[]>;
  words: WordCategory[];
  missions: Mission[];
}

const bundledCache = new Map<ContentLanguage, Resolved>();

function resolveBundled(lang: ContentLanguage): Resolved {
  let r = bundledCache.get(lang);
  if (!r) {
    const items = Object.fromEntries(
      CONTENT_KINDS.map((k) => [k, systemContent(k).map((s) => ({ id: s.id, text: s.text[lang], category: s.category, intensity: s.intensity }))]),
    ) as Record<ContentKind, ContentItem[]>;
    r = {
      items,
      words: IMPOSTOR_WORDS.map((c) => ({ id: c.id, name: c.name[lang], words: c.words[lang] })),
      missions: MISSIONS.map((m) => ({ id: m.id, text: m.text[lang], category: m.category })),
    };
    bundledCache.set(lang, r);
  }
  return r;
}

function providerFrom(r: Resolved): ContentProvider {
  return {
    items: (kind, intensities) => r.items[kind].filter((i) => intensities.includes(i.intensity)),
    words: () => r.words,
    missions: () => r.missions,
  };
}

/** The bundled system library in one language. */
export function bundledContentProvider(lang: ContentLanguage): ContentProvider {
  return providerFrom(resolveBundled(lang));
}

/** English bundled library (tests and code paths that never draw content). */
export const systemContentProvider: ContentProvider = bundledContentProvider("en");

/* ------------------------------------------------------------------ */
/* Admin-managed library                                                */
/* ------------------------------------------------------------------ */

export type Translations = Partial<Localized>;

export interface LibraryRow {
  id: string;
  kind: string;
  category: string;
  intensity: string;
  translations: Translations;
  active: boolean;
}

export interface MissionRow {
  id: string;
  category: string;
  translations: Translations;
  active: boolean;
}

const textIn = (t: Translations, lang: ContentLanguage) => t[lang]?.trim() || null;

/**
 * Builds the provider a party uses from the admin-managed tables.
 *
 * - Only active rows with text in the party's language are drawn: a party
 *   never mixes languages.
 * - When the library has nothing usable for a kind in that language (tables
 *   not seeded yet, or everything disabled), that kind falls back to the
 *   bundled library so games never start with an empty deck.
 * - Impostor words always come from the bundled library.
 */
export function libraryContentProvider(lang: ContentLanguage, rows: readonly LibraryRow[], missionRows: readonly MissionRow[]): ContentProvider {
  const bundled = resolveBundled(lang);
  const items = {} as Record<ContentKind, ContentItem[]>;
  for (const kind of CONTENT_KINDS) {
    const usable: ContentItem[] = [];
    for (const r of rows) {
      if (r.kind !== kind || !r.active) continue;
      const text = textIn(r.translations, lang);
      if (text) usable.push({ id: r.id, text, category: r.category as ContentCategory, intensity: r.intensity as Intensity });
    }
    items[kind] = usable.length ? usable : bundled.items[kind];
  }
  const missions: Mission[] = [];
  for (const r of missionRows) {
    const text = r.active ? textIn(r.translations, lang) : null;
    if (text) missions.push({ id: r.id, text, category: r.category });
  }
  return providerFrom({ items, words: bundled.words, missions: missions.length ? missions : bundled.missions });
}

/* ------------------------------------------------------------------ */
/* Seed rows                                                            */
/* ------------------------------------------------------------------ */

export const GAME_FOR_KIND: Record<ContentKind, string> = {
  truth: "truth-or-dare",
  dare: "truth-or-dare",
  statement: "most-likely-to",
  sentence: "finish-the-sentence",
};

/** The bundled library as content_library rows (every language). */
export function systemLibraryRows() {
  return CONTENT_KINDS.flatMap((kind) =>
    systemContent(kind).map((c) => ({
      id: c.id,
      gameType: GAME_FOR_KIND[kind],
      kind,
      translations: c.text as Translations,
      category: c.category,
      intensity: c.intensity,
      source: "system",
    })),
  );
}

/** The bundled missions as secret_missions rows (every language). */
export function systemMissionRows() {
  return MISSIONS.map((m) => ({ id: m.id, translations: m.text as Translations, category: m.category, source: "system" }));
}
