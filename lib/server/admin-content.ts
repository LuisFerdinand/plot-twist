import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { GAME_FOR_KIND, systemLibraryRows, systemMissionRows, type ContentKind } from "@/lib/content";
import { MISSION_CATEGORIES } from "@/lib/content/data";
import { db, schema } from "@/lib/db";
import { CONTENT_CATEGORIES, CONTENT_LANGUAGES, INTENSITIES } from "@/lib/engine/settings";
import { invalidateContentCache } from "./content";
import { AppError, errors } from "./http";

/**
 * Admin management of the question library (truths, dares, most-likely-to
 * statements, sentence starters) and the secret-mission library.
 */

export const LIBRARY_KINDS = ["truth", "dare", "statement", "sentence", "mission"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

const text = z.string().trim().max(280);
const translationsSchema = z
  .object(Object.fromEntries(CONTENT_LANGUAGES.map((l) => [l, text.optional()])) as Record<(typeof CONTENT_LANGUAGES)[number], z.ZodOptional<typeof text>>)
  .transform((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v && v.length > 0)) as Partial<Record<(typeof CONTENT_LANGUAGES)[number], string>>)
  .refine((t) => Object.keys(t).length > 0, "Write the text in at least one language.");

const fields = z.discriminatedUnion("kind", [
  z.object({
    kind: z.enum(["truth", "dare", "statement", "sentence"]),
    category: z.enum(CONTENT_CATEGORIES),
    intensity: z.enum(INTENSITIES),
    translations: translationsSchema,
  }),
  z.object({
    kind: z.literal("mission"),
    category: z.enum(MISSION_CATEGORIES),
    translations: translationsSchema,
  }),
]);

const idSchema = z.string().min(1).max(80);

export const contentCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), item: fields }),
  z.object({ action: z.literal("update"), id: idSchema, item: fields }),
  z.object({ action: z.literal("toggle"), id: idSchema, kind: z.enum(LIBRARY_KINDS), active: z.boolean() }),
  z.object({ action: z.literal("delete"), id: idSchema, kind: z.enum(LIBRARY_KINDS) }),
  z.object({ action: z.literal("import-defaults") }),
]);
export type ContentCommand = z.infer<typeof contentCommandSchema>;

export interface LibraryEntry {
  id: string;
  kind: LibraryKind;
  category: string;
  intensity: string | null;
  translations: Partial<Record<(typeof CONTENT_LANGUAGES)[number], string>>;
  active: boolean;
  source: string;
  updatedAt: number;
}

export async function listLibrary(): Promise<LibraryEntry[]> {
  const d = db();
  const [prompts, missions] = await Promise.all([
    d.select().from(schema.contentLibrary).orderBy(desc(schema.contentLibrary.updatedAt)),
    d.select().from(schema.secretMissions).orderBy(desc(schema.secretMissions.updatedAt)),
  ]);
  return [
    ...prompts.map((p) => ({
      id: p.id,
      kind: p.kind as LibraryKind,
      category: p.category,
      intensity: p.intensity,
      translations: p.translations,
      active: p.active,
      source: p.source,
      updatedAt: p.updatedAt.getTime(),
    })),
    ...missions.map((m) => ({
      id: m.id,
      kind: "mission" as const,
      category: m.category,
      intensity: null,
      translations: m.translations,
      active: m.active,
      source: m.source,
      updatedAt: m.updatedAt.getTime(),
    })),
  ];
}

async function assertKind(id: string, kind: LibraryKind) {
  const d = db();
  if (kind === "mission") {
    const [row] = await d.select({ source: schema.secretMissions.source }).from(schema.secretMissions).where(eq(schema.secretMissions.id, id)).limit(1);
    if (!row) throw errors.notFound("That mission no longer exists.");
    return row;
  }
  const [row] = await d.select({ source: schema.contentLibrary.source, kind: schema.contentLibrary.kind }).from(schema.contentLibrary).where(eq(schema.contentLibrary.id, id)).limit(1);
  if (!row) throw errors.notFound("That question no longer exists.");
  return row;
}

export async function runContentCommand(cmd: ContentCommand, adminUserId: string): Promise<{ id?: string; imported?: number }> {
  const d = db();
  try {
    switch (cmd.action) {
      case "create": {
        const id = `adm-${crypto.randomUUID()}`;
        const it = cmd.item;
        if (it.kind === "mission") {
          await d.insert(schema.secretMissions).values({ id, translations: it.translations, category: it.category, source: "admin" });
        } else {
          await d.insert(schema.contentLibrary).values({
            id,
            gameType: GAME_FOR_KIND[it.kind as ContentKind],
            kind: it.kind,
            translations: it.translations,
            category: it.category,
            intensity: it.intensity,
            source: "admin",
            createdByUserId: adminUserId,
          });
        }
        return { id };
      }
      case "update": {
        const it = cmd.item;
        await assertKind(cmd.id, it.kind);
        if (it.kind === "mission") {
          await d.update(schema.secretMissions).set({ translations: it.translations, category: it.category }).where(eq(schema.secretMissions.id, cmd.id));
        } else {
          await d
            .update(schema.contentLibrary)
            .set({ kind: it.kind, gameType: GAME_FOR_KIND[it.kind as ContentKind], translations: it.translations, category: it.category, intensity: it.intensity })
            .where(eq(schema.contentLibrary.id, cmd.id));
        }
        return { id: cmd.id };
      }
      case "toggle": {
        await assertKind(cmd.id, cmd.kind);
        if (cmd.kind === "mission") await d.update(schema.secretMissions).set({ active: cmd.active }).where(eq(schema.secretMissions.id, cmd.id));
        else await d.update(schema.contentLibrary).set({ active: cmd.active }).where(eq(schema.contentLibrary.id, cmd.id));
        return { id: cmd.id };
      }
      case "delete": {
        const row = await assertKind(cmd.id, cmd.kind);
        // Built-in content comes back on every re-seed, so it is disabled rather than deleted.
        if (row.source === "system") throw new AppError("Built-in questions can't be deleted. Disable it instead.");
        if (cmd.kind === "mission") await d.delete(schema.secretMissions).where(eq(schema.secretMissions.id, cmd.id));
        else await d.delete(schema.contentLibrary).where(eq(schema.contentLibrary.id, cmd.id));
        return { id: cmd.id };
      }
      case "import-defaults": {
        // Adds missing built-in rows and missing languages; never overwrites admin edits.
        const rows = systemLibraryRows();
        const missions = systemMissionRows();
        await d
          .insert(schema.contentLibrary)
          .values(rows)
          .onConflictDoUpdate({ target: schema.contentLibrary.id, set: { translations: sql`excluded.translations || ${schema.contentLibrary.translations}` } });
        await d
          .insert(schema.secretMissions)
          .values(missions)
          .onConflictDoUpdate({ target: schema.secretMissions.id, set: { translations: sql`excluded.translations || ${schema.secretMissions.translations}` } });
        return { imported: rows.length + missions.length };
      }
    }
  } finally {
    invalidateContentCache();
  }
}
