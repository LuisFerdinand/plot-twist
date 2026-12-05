import "server-only";
import { bundledContentProvider, libraryContentProvider, type ContentProvider, type LibraryRow, type MissionRow } from "@/lib/content";
import { db, schema } from "@/lib/db";
import type { ContentLanguage } from "@/lib/engine/settings";

/**
 * The admin-managed content library, cached per server instance. Admin edits
 * clear this instance's cache at once; other instances pick them up within
 * CACHE_MS. Running games are unaffected either way: they copy prompt text
 * into their state when they draw it.
 */
export const CONTENT_CACHE_MS = 30_000;

interface Snapshot {
  at: number;
  rows: LibraryRow[];
  missions: MissionRow[];
}

const g = globalThis as unknown as { __ptContent?: Snapshot; __ptContentLoading?: Promise<Snapshot> };

async function loadSnapshot(): Promise<Snapshot> {
  const d = db();
  const [rows, missions] = await Promise.all([
    d
      .select({
        id: schema.contentLibrary.id,
        kind: schema.contentLibrary.kind,
        category: schema.contentLibrary.category,
        intensity: schema.contentLibrary.intensity,
        translations: schema.contentLibrary.translations,
        active: schema.contentLibrary.active,
      })
      .from(schema.contentLibrary),
    d
      .select({
        id: schema.secretMissions.id,
        category: schema.secretMissions.category,
        translations: schema.secretMissions.translations,
        active: schema.secretMissions.active,
      })
      .from(schema.secretMissions),
  ]);
  return { at: Date.now(), rows, missions };
}

async function snapshot(): Promise<Snapshot> {
  const cached = g.__ptContent;
  if (cached && Date.now() - cached.at < CONTENT_CACHE_MS) return cached;
  // One in-flight load per instance, however many requests arrive together.
  g.__ptContentLoading ??= loadSnapshot().finally(() => {
    g.__ptContentLoading = undefined;
  });
  g.__ptContent = await g.__ptContentLoading;
  return g.__ptContent;
}

/** Content for a party in the given language. Falls back to the bundled library if the database can't be read. */
export async function contentProvider(lang: ContentLanguage): Promise<ContentProvider> {
  try {
    const s = await snapshot();
    return libraryContentProvider(lang, s.rows, s.missions);
  } catch (err) {
    console.error("[content] library unavailable, using bundled content:", err instanceof Error ? err.message : "unknown");
    return bundledContentProvider(lang);
  }
}

/** Call after any admin write to the library. */
export function invalidateContentCache() {
  g.__ptContent = undefined;
}
