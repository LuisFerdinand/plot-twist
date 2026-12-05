import { describe, expect, it } from "vitest";
import { bundledContentProvider, CONTENT_KINDS, libraryContentProvider, systemContent, systemLibraryRows, systemMissionRows, type LibraryRow, type MissionRow } from "@/lib/content";
import { IMPOSTOR_WORDS, MISSIONS } from "@/lib/content/data";
import { roomSettingsSchema, INTENSITIES } from "@/lib/engine/settings";
import { CONTENT_LANGUAGES } from "@/lib/settings-meta";
import { mostLikelyTo } from "@/lib/games/most-likely-to";
import { makeCtx, makePlayers } from "./helpers";

describe("bilingual system library", () => {
  it("has non-empty text in every language for every prompt, mission and word list", () => {
    for (const kind of CONTENT_KINDS) {
      for (const s of systemContent(kind)) {
        for (const l of CONTENT_LANGUAGES) expect(s.text[l]?.trim(), `${s.id} ${l}`).toBeTruthy();
      }
    }
    for (const m of MISSIONS) for (const l of CONTENT_LANGUAGES) expect(m.text[l]?.trim(), `${m.id} ${l}`).toBeTruthy();
    for (const c of IMPOSTOR_WORDS) {
      for (const l of CONTENT_LANGUAGES) {
        expect(c.name[l]).toBeTruthy();
        expect(c.words[l]).toHaveLength(c.words.en.length);
        expect(new Set(c.words[l].map((w) => w.toLowerCase())).size).toBe(c.words[l].length);
      }
    }
  });

  it("keeps sentence blanks in every language", () => {
    for (const s of systemContent("sentence")) for (const l of CONTENT_LANGUAGES) expect(s.text[l]).toContain("______");
  });

  it("produces unique, stable seed ids", () => {
    const ids = [...systemLibraryRows().map((r) => r.id), ...systemMissionRows().map((r) => r.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(systemLibraryRows()[0].id).toBe("sys-t001");
  });

  it("resolves the bundled provider per language", () => {
    const en = bundledContentProvider("en").items("statement", INTENSITIES);
    const id = bundledContentProvider("id").items("statement", INTENSITIES);
    expect(en.map((i) => i.id)).toEqual(id.map((i) => i.id));
    expect(en[0].text).toMatch(/^Who is most likely/);
    expect(id[0].text).toMatch(/^Siapa yang paling mungkin/);
    expect(bundledContentProvider("id").words()[0].name).toBe("Makanan");
    expect(bundledContentProvider("id").missions()[0].text).toContain("pisang");
  });
});

describe("admin-managed library provider", () => {
  const row = (id: string, kind: string, translations: LibraryRow["translations"], active = true, intensity = "casual"): LibraryRow => ({ id, kind, category: "random", intensity, translations, active });

  it("only draws active rows written in the party's language", () => {
    const rows = [row("a", "truth", { en: "A?", id: "A id?" }), row("b", "truth", { en: "B only english?" }), row("c", "truth", { en: "C?", id: "C id?" }, false), row("d", "truth", { id: "D hanya indo?" })];
    expect(libraryContentProvider("en", rows, []).items("truth", ["casual"]).map((i) => i.text)).toEqual(["A?", "B only english?"]);
    expect(libraryContentProvider("id", rows, []).items("truth", ["casual"]).map((i) => i.text)).toEqual(["A id?", "D hanya indo?"]);
  });

  it("filters by intensity", () => {
    const rows = [row("a", "dare", { en: "Casual" }), row("b", "dare", { en: "Spicy" }, true, "spicy")];
    expect(libraryContentProvider("en", rows, []).items("dare", ["casual"]).map((i) => i.id)).toEqual(["a"]);
  });

  it("falls back to the bundled library for a kind with nothing usable", () => {
    const rows = [row("a", "truth", { en: "Only english" })];
    const p = libraryContentProvider("id", rows, []);
    // No Indonesian truths in the library: bundled Indonesian truths are used instead.
    expect(p.items("truth", INTENSITIES).length).toBe(systemContent("truth").length);
    expect(p.items("truth", INTENSITIES)[0].text).toBe(systemContent("truth")[0].text.id);
    // Other kinds with no rows at all also fall back.
    expect(p.items("sentence", INTENSITIES).length).toBe(systemContent("sentence").length);
    expect(p.missions().length).toBe(MISSIONS.length);
  });

  it("uses managed missions when present", () => {
    const missions: MissionRow[] = [
      { id: "x", category: "social", translations: { en: "Wave", id: "Lambaikan tangan" }, active: true },
      { id: "y", category: "social", translations: { en: "Off" }, active: false },
    ];
    expect(libraryContentProvider("id", [], missions).missions()).toEqual([{ id: "x", text: "Lambaikan tangan", category: "social" }]);
  });
});

describe("party language", () => {
  it("defaults to English and accepts Bahasa Indonesia", () => {
    expect(roomSettingsSchema.parse({ partyName: "Friday" }).language).toBe("en");
    expect(roomSettingsSchema.parse({ partyName: "Jumat", language: "id" }).language).toBe("id");
    expect(() => roomSettingsSchema.parse({ partyName: "Friday", language: "fr" })).toThrow();
  });

  it("draws game prompts in the party's language", () => {
    const ctx = { ...makeCtx(makePlayers(4), { settings: { language: "id" } }), content: bundledContentProvider("id") };
    const s = mostLikelyTo.init(ctx, mostLikelyTo.defaultConfig(3, ctx.settings)).state;
    const prompts = JSON.stringify(s);
    expect(prompts).toContain("Siapa yang paling mungkin");
    expect(prompts).not.toContain("Who is most likely");
  });
});
