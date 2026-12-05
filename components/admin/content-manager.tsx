"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DownloadCloud, Languages, Loader2, MessageSquareText, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api, ApiError } from "@/lib/client/api";
import { CONTENT_CATEGORIES, CONTENT_LANGUAGES, INTENSITIES, INTENSITY_META, LANGUAGE_META, type ContentLanguage } from "@/lib/settings-meta";
import { cn } from "@/lib/utils";
import { ago, Badge, Card, EmptyState, PageHeader, Segmented, Skeleton, type BadgeTone } from "./ui";

/* ------------------------------------------------------------------ types */

const KINDS = ["truth", "dare", "statement", "sentence", "mission"] as const;
type Kind = (typeof KINDS)[number];
type Translations = Partial<Record<ContentLanguage, string>>;

interface Entry {
  id: string;
  kind: Kind;
  category: string;
  intensity: string | null;
  translations: Translations;
  active: boolean;
  source: string;
  updatedAt: number;
}

const KIND_META: Record<Kind, { label: string; game: string; placeholder: Record<ContentLanguage, string>; hint?: string }> = {
  truth: { label: "Truths", game: "Truth or Dare", placeholder: { en: "What's the most…?", id: "Apa hal paling…?" } },
  dare: { label: "Dares", game: "Truth or Dare", placeholder: { en: "Do your best impression of…", id: "Tirukan gaya…" } },
  statement: { label: "Most likely to", game: "Most Likely To", placeholder: { en: "Who is most likely to…?", id: "Siapa yang paling mungkin…?" } },
  sentence: { label: "Sentences", game: "Finish the Sentence", placeholder: { en: "The worst thing to say is ______.", id: "Hal terburuk untuk diucapkan adalah ______." }, hint: "Mark the blank with ______ (six underscores)." },
  mission: { label: "Missions", game: "Secret Mission", placeholder: { en: "Get someone to…", id: "Buat seseorang…" } },
};

/** Mirrors MISSION_CATEGORIES in lib/content/data.ts (kept here so the data file stays out of the client bundle). */
const MISSION_CATEGORIES = ["words", "social", "group"] as const;

const INTENSITY_TONE: Record<string, BadgeTone> = { casual: "cyan", fun: "lime", spicy: "pink", chaos: "yellow", deep: "violet" };

const has = (t: Translations, l: ContentLanguage) => Boolean(t[l]?.trim());

/* -------------------------------------------------------------- component */

export function ContentManager() {
  const [items, setItems] = useState<Entry[] | null>(null);
  const [kind, setKind] = useState<Kind>("truth");
  const [q, setQ] = useState("");
  const [intensity, setIntensity] = useState<string>("all");
  const [status, setStatus] = useState<"all" | "active" | "disabled" | "missing">("all");
  const [preview, setPreview] = useState<ContentLanguage>("en");
  const [limit, setLimit] = useState(40);
  const [editing, setEditing] = useState<Entry | "new" | null>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems((await api<{ items: Entry[] }>("/api/admin/content")).items);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't load the question library.");
      setItems((cur) => cur ?? []);
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>;
    for (const i of items ?? []) c[i.kind] = (c[i.kind] ?? 0) + 1;
    return c;
  }, [items]);

  const ofKind = useMemo(() => (items ?? []).filter((i) => i.kind === kind), [items, kind]);
  const stats = useMemo(() => {
    const active = ofKind.filter((i) => i.active).length;
    const full = ofKind.filter((i) => CONTENT_LANGUAGES.every((l) => has(i.translations, l))).length;
    return { total: ofKind.length, active, full, missing: ofKind.length - full };
  }, [ofKind]);

  const query = q.trim().toLowerCase();
  const shown = useMemo(
    () =>
      ofKind.filter((i) => {
        if (intensity !== "all" && i.intensity !== intensity) return false;
        if (status === "active" && !i.active) return false;
        if (status === "disabled" && i.active) return false;
        if (status === "missing" && CONTENT_LANGUAGES.every((l) => has(i.translations, l))) return false;
        if (query && !Object.values(i.translations).some((t) => t?.toLowerCase().includes(query)) && !i.category.includes(query)) return false;
        return true;
      }),
    [ofKind, intensity, status, query],
  );

  async function toggle(e: Entry, active: boolean) {
    setItems((cur) => cur?.map((x) => (x.id === e.id ? { ...x, active } : x)) ?? null);
    try {
      await api("/api/admin/content", { body: { action: "toggle", id: e.id, kind: e.kind, active } });
    } catch (err) {
      setItems((cur) => cur?.map((x) => (x.id === e.id ? { ...x, active: !active } : x)) ?? null);
      toast.error(err instanceof ApiError ? err.message : "Couldn't update it.");
    }
  }

  async function remove(e: Entry) {
    if (!confirm("Delete this question permanently? This can't be undone.")) return;
    try {
      await api("/api/admin/content", { body: { action: "delete", id: e.id, kind: e.kind } });
      setItems((cur) => cur?.filter((x) => x.id !== e.id) ?? null);
      toast.success("Deleted.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't delete it.");
    }
  }

  async function importDefaults() {
    setImporting(true);
    try {
      const r = await api<{ imported: number }>("/api/admin/content", { body: { action: "import-defaults" } });
      toast.success(`Built-in library synced (${r.imported} entries, English + Bahasa Indonesia).`);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }

  const meta = KIND_META[kind];

  return (
    <>
      <PageHeader
        title="Questions"
        subtitle="Every prompt the games draw from, in English and Bahasa Indonesia. Each party plays in the language its host picks. A question only appears in parties of the languages it's written in. Changes reach new rounds within about 30 seconds."
        actions={
          <>
            <Button variant="surface" size="sm" onClick={importDefaults} disabled={importing} title="Adds any missing built-in questions and translations. Never overwrites your edits.">
              {importing ? <Loader2 className="animate-spin" /> : <DownloadCloud />} Sync built-ins
            </Button>
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus /> Add {kind === "mission" ? "mission" : "question"}
            </Button>
          </>
        }
      />

      {/* Kind tabs */}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Question type">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => {
              setKind(k);
              setLimit(40);
              setIntensity("all");
            }}
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors",
              kind === k ? "border-brand/50 bg-brand/15 text-fg" : "border-white/[0.07] bg-surface/70 text-muted hover:text-fg",
            )}
          >
            {KIND_META[k].label}
            <span className={cn("rounded-md px-1.5 font-mono text-[11px]", kind === k ? "bg-brand/30 text-fg" : "bg-white/5")}>{items ? counts[k] : "…"}</span>
          </button>
        ))}
      </div>

      {/* Stats */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: `${meta.label} in library`, value: stats.total, note: meta.game },
          { label: "Active", value: stats.active, note: `${stats.total - stats.active} disabled` },
          { label: "Fully translated", value: stats.full, note: stats.total ? `${Math.round((stats.full / stats.total) * 100)}% EN + ID` : "—" },
          { label: "Missing a language", value: stats.missing, note: stats.missing ? "Only shown in one language" : "All bilingual", warn: stats.missing > 0 },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xs text-muted">{s.label}</p>
            {items ? <p className={cn("mt-1 font-display text-2xl font-bold tabular-nums", s.warn && "text-reward")}>{s.value}</p> : <Skeleton className="mt-2 h-7 w-12" />}
            <p className="mt-0.5 truncate text-xs text-muted">{s.note}</p>
          </Card>
        ))}
      </div>

      <Card>
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] p-4">
          <label className="flex min-w-56 flex-1 items-center gap-2 rounded-xl border border-white/[0.07] bg-bg/60 px-3">
            <Search className="size-4 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search text or category" className="min-h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" aria-label="Search questions" />
          </label>
          {kind !== "mission" && (
            <select
              value={intensity}
              onChange={(e) => setIntensity(e.target.value)}
              aria-label="Filter by vibe"
              className="min-h-10 rounded-xl border border-white/[0.07] bg-bg/60 px-3 text-sm text-fg outline-none"
            >
              <option value="all">All vibes</option>
              {INTENSITIES.map((i) => (
                <option key={i} value={i}>
                  {INTENSITY_META[i].label}
                </option>
              ))}
            </select>
          )}
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status" className="min-h-10 rounded-xl border border-white/[0.07] bg-bg/60 px-3 text-sm text-fg outline-none">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
            <option value="missing">Missing a translation</option>
          </select>
          <div className="ml-auto">
            <Segmented label="Preview language" value={preview} onChange={setPreview} options={CONTENT_LANGUAGES.map((l) => ({ id: l, label: `${LANGUAGE_META[l].flag} ${LANGUAGE_META[l].short}` }))} />
          </div>
        </div>

        {/* List */}
        {!items ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : ofKind.length === 0 ? (
          <EmptyState icon={<MessageSquareText className="size-5" />} title={`No ${meta.label.toLowerCase()} in the library yet`}>
            Games use the built-in set until the library has some. Press <b>Sync built-ins</b> to import the bilingual starter library, or add your own.
          </EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState icon={<Search className="size-5" />} title="Nothing matches these filters" />
        ) : (
          <ul className="divide-y divide-white/[0.05]">
            {shown.slice(0, limit).map((e) => {
              const other = CONTENT_LANGUAGES.find((l) => l !== preview)!;
              const main = e.translations[preview];
              return (
                <li key={e.id} className={cn("flex items-start gap-4 px-4 py-4 sm:px-5", !e.active && "opacity-55")}>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-[15px] leading-snug", main ? "text-fg" : "italic text-muted")}>{main || `No ${LANGUAGE_META[preview].label} text yet`}</p>
                    {e.translations[other] && (
                      <p className="mt-1 text-sm leading-snug text-muted">
                        <span className="mr-1.5 font-mono text-[10px] font-bold uppercase text-muted/70">{LANGUAGE_META[other].short}</span>
                        {e.translations[other]}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {e.intensity && <Badge tone={INTENSITY_TONE[e.intensity] ?? "muted"}>{INTENSITY_META[e.intensity as keyof typeof INTENSITY_META]?.label ?? e.intensity}</Badge>}
                      <Badge>{e.category}</Badge>
                      {CONTENT_LANGUAGES.map((l) => (
                        <Badge key={l} tone={has(e.translations, l) ? "muted" : "yellow"} title={has(e.translations, l) ? `${LANGUAGE_META[l].label} ✓` : `Missing ${LANGUAGE_META[l].label}`}>
                          <Languages className="size-3" />
                          {LANGUAGE_META[l].short}
                          {!has(e.translations, l) && " missing"}
                        </Badge>
                      ))}
                      <span className="ml-1 font-mono text-[11px] text-muted/70">
                        {e.source === "system" ? "built-in" : "custom"} · edited {ago(e.updatedAt)}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Switch checked={e.active} onCheckedChange={(v) => toggle(e, v)} aria-label={e.active ? "Disable" : "Enable"} className="mr-1 h-7 w-12 [&>span]:size-5 [&>span]:data-[state=checked]:translate-x-[22px]" />
                    <button type="button" onClick={() => setEditing(e)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg" aria-label="Edit">
                      <Pencil className="size-4" />
                    </button>
                    {e.source !== "system" && (
                      <button type="button" onClick={() => remove(e)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger" aria-label="Delete">
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {shown.length > limit && (
          <div className="border-t border-white/[0.06] p-3 text-center">
            <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 40)}>
              Show more ({shown.length - limit} left)
            </Button>
          </div>
        )}
      </Card>

      {editing && (
        <Editor
          entry={editing === "new" ? null : editing}
          defaultKind={kind}
          onClose={() => setEditing(null)}
          onSaved={async (k) => {
            setEditing(null);
            setKind(k);
            await load();
          }}
        />
      )}
    </>
  );
}

/* ----------------------------------------------------------------- editor */

function Editor({ entry, defaultKind, onClose, onSaved }: { entry: Entry | null; defaultKind: Kind; onClose: () => void; onSaved: (k: Kind) => void }) {
  const [kind, setKind] = useState<Kind>(entry?.kind ?? defaultKind);
  const [category, setCategory] = useState(entry?.category ?? (kind === "mission" ? "social" : "random"));
  const [intensity, setIntensity] = useState(entry?.intensity ?? "fun");
  const [text, setText] = useState<Translations>(entry?.translations ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMission = kind === "mission";
  // A saved question keeps its table: prompts and missions live in different libraries.
  const kindOptions = entry ? (entry.kind === "mission" ? (["mission"] as Kind[]) : KINDS.filter((k) => k !== "mission")) : KINDS;
  const categories: readonly string[] = isMission ? MISSION_CATEGORIES : CONTENT_CATEGORIES;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const item = isMission ? { kind, category, translations: text } : { kind, category, intensity, translations: text };
    try {
      await api("/api/admin/content", { body: entry ? { action: "update", id: entry.id, item } : { action: "create", item } });
      toast.success(entry ? "Saved." : "Added to the library.");
      onSaved(kind);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save.");
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={entry ? "Edit question" : "New question"} description="Write it in both languages so every party can draw it." className="sm:max-w-2xl">
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="q-kind">Type</Label>
              <select
                id="q-kind"
                value={kind}
                onChange={(e) => {
                  const k = e.target.value as Kind;
                  setKind(k);
                  if ((k === "mission") !== isMission) setCategory(k === "mission" ? "social" : "random");
                }}
                className="h-11 w-full rounded-xl border-2 border-line bg-elevated px-3 text-sm text-fg outline-none focus:border-action"
              >
                {kindOptions.map((k) => (
                  <option key={k} value={k}>
                    {KIND_META[k].label} · {KIND_META[k].game}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="q-cat">Category</Label>
              <select id="q-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 w-full rounded-xl border-2 border-line bg-elevated px-3 text-sm text-fg outline-none focus:border-action">
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            {!isMission && (
              <div>
                <Label htmlFor="q-int">Vibe</Label>
                <select id="q-int" value={intensity} onChange={(e) => setIntensity(e.target.value)} className="h-11 w-full rounded-xl border-2 border-line bg-elevated px-3 text-sm text-fg outline-none focus:border-action">
                  {INTENSITIES.map((i) => (
                    <option key={i} value={i}>
                      {INTENSITY_META[i].emoji} {INTENSITY_META[i].label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {CONTENT_LANGUAGES.map((l) => (
            <div key={l}>
              <div className="flex items-baseline justify-between">
                <Label htmlFor={`q-${l}`}>
                  <span aria-hidden>{LANGUAGE_META[l].flag}</span> {LANGUAGE_META[l].label}
                </Label>
                <span className={cn("font-mono text-[11px]", (text[l]?.length ?? 0) > 280 ? "text-danger" : "text-muted")}>{text[l]?.length ?? 0}/280</span>
              </div>
              <Textarea id={`q-${l}`} value={text[l] ?? ""} maxLength={280} onChange={(e) => setText((t) => ({ ...t, [l]: e.target.value }))} placeholder={KIND_META[kind].placeholder[l]} className="min-h-20 rounded-xl text-[15px]" />
            </div>
          ))}
          {KIND_META[kind].hint && <p className="text-xs text-muted">{KIND_META[kind].hint}</p>}
          {!CONTENT_LANGUAGES.every((l) => text[l]?.trim()) && (
            <p className="rounded-xl border border-reward/30 bg-reward/10 px-3 py-2 text-xs text-reward">A question with only one language is only drawn in parties set to that language.</p>
          )}
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="surface" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={busy || !CONTENT_LANGUAGES.some((l) => text[l]?.trim())}>
              {busy && <Loader2 className="animate-spin" />} {entry ? "Save changes" : "Add to library"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

