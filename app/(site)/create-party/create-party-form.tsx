"use client";
import { useRouter } from "next/navigation";
import { Clock, Rocket } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { estimateTotal, newItem, PlaylistBuilder, toPlaylistInput, type PlaylistDraftItem } from "@/components/party/playlist-builder";
import { SettingsForm } from "@/components/party/settings-form";
import { api, ApiError } from "@/lib/client/api";
import { defaultRoomSettings, roomSettingsSchema, type RoomSettings } from "@/lib/engine/settings";

const PRESETS: { label: string; build: () => PlaylistDraftItem[] }[] = [
  { label: "Icebreaker night", build: () => [newItem("most-likely-to"), newItem("finish-the-sentence"), newItem("truth-or-dare")] },
  { label: "Detective mode", build: () => [newItem("who-said-that"), newItem("impostor"), newItem("most-likely-to")] },
  { label: "Full chaos", build: () => [newItem("truth-or-dare"), newItem("impostor"), newItem("finish-the-sentence"), newItem("secret-mission")] },
];

export function CreatePartyForm({ hostName }: { hostName: string }) {
  const router = useRouter();
  const [settings, setSettings] = useState<RoomSettings>(() => ({ ...defaultRoomSettings(`${hostName.split(" ")[0]}'s party`.slice(0, 40)), secretMissionOverlay: false }));
  const [items, setItems] = useState<PlaylistDraftItem[]>(() => [newItem("truth-or-dare"), newItem("most-likely-to"), newItem("impostor")]);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  // The page stays mounted (hidden) after navigating to the party; don't come back to a stuck button.
  useLayoutEffect(() => () => setBusy(false), []);
  const minutes = estimateTotal(items);

  async function create() {
    setError(undefined);
    const parsed = roomSettingsSchema.safeParse(settings);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check your settings.");
    if (!items.length) return setError("Add at least one game.");
    setBusy(true);
    try {
      const room = await api<{ roomId: string }>("/api/rooms", { body: { settings: parsed.data, playlist: toPlaylistInput(items) } });
      router.push(`/party/${room.roomId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't create the party.");
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold">1. Playlist</h2>
          <span className="flex items-center gap-1.5 text-sm font-bold text-muted">
            <Clock className="size-4" /> ~{minutes} min
          </span>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button key={p.label} type="button" variant="surface" size="sm" onClick={() => setItems(p.build())}>
              {p.label}
            </Button>
          ))}
        </div>
        <PlaylistBuilder items={items} onChange={setItems} />
      </Panel>
      <Panel>
        <h2 className="mb-4 font-display text-2xl font-bold">2. Settings</h2>
        <SettingsForm value={settings} onChange={setSettings} />
      </Panel>
      <FieldError>{error}</FieldError>
      <Button size="xl" className="w-full" onClick={create} disabled={busy || !items.length}>
        <Rocket /> {busy ? "Creating…" : "Create party"}
      </Button>
    </div>
  );
}
