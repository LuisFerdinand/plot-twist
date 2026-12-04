import type { Intensity } from "@/lib/engine/settings";
import {
  DARES,
  IMPOSTOR_WORDS,
  MISSIONS,
  MOST_LIKELY,
  SENTENCES,
  TRUTHS,
  type ContentSeed,
  type MissionSeed,
  type WordCategory,
} from "./data";

export type ContentKind = "truth" | "dare" | "statement" | "sentence";

export interface ContentItem extends ContentSeed {
  id: string;
}

export interface ContentProvider {
  items(kind: ContentKind, intensities: readonly Intensity[]): ContentItem[];
  words(): WordCategory[];
  missions(): MissionSeed[];
}

const prefix: Record<ContentKind, string> = { truth: "t", dare: "d", statement: "s", sentence: "f" };
const source: Record<ContentKind, ContentSeed[]> = {
  truth: TRUTHS,
  dare: DARES,
  statement: MOST_LIKELY,
  sentence: SENTENCES,
};

/** Stable ids so seeded content_library rows match engine content ids. */
export function systemContent(kind: ContentKind): ContentItem[] {
  return source[kind].map((s, i) => ({ ...s, id: `sys-${prefix[kind]}${String(i + 1).padStart(3, "0")}` }));
}

const cache = new Map<ContentKind, ContentItem[]>();

/**
 * Default provider backed by the bundled system library. Player-created
 * prompts can be merged via `withExtraContent`.
 */
export const systemContentProvider: ContentProvider = {
  items(kind, intensities) {
    let all = cache.get(kind);
    if (!all) {
      all = systemContent(kind);
      cache.set(kind, all);
    }
    return all.filter((i) => intensities.includes(i.intensity));
  },
  words: () => IMPOSTOR_WORDS,
  missions: () => MISSIONS,
};

export function withExtraContent(base: ContentProvider, extra: ContentItem[], kindOf: (i: ContentItem) => ContentKind): ContentProvider {
  return {
    ...base,
    items(kind, intensities) {
      return [...base.items(kind, intensities), ...extra.filter((e) => kindOf(e) === kind && intensities.includes(e.intensity))];
    },
  };
}

export type { WordCategory, MissionSeed };
