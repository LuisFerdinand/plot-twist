"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/client/api";

export interface Overview {
  at: number;
  users: number;
  newUsers7d: number;
  rooms: { lobby: number; playing: number; completed: number; closed: number };
  onlinePlayers: number;
  onlineBots: number;
  eventsLastHour: number;
  eventsLastDay: number;
  openReports: number;
  completedParties: number;
  dbBytes: number;
}

export interface RoomRow {
  id: string;
  code: string;
  name: string;
  status: string;
  locked: boolean;
  host: string | null;
  players: number;
  connected: number;
  bots: number;
  version: number | null;
  phase: string | null;
  game: string | null;
  lastEventAt: number | null;
  updatedAt: string;
}

export interface AdminUser {
  name: string;
  email: string;
  avatar: string | null;
}

interface AdminState {
  /** Public base path of the console (`/admin` or the private ADMIN_PATH). */
  base: string;
  admin: AdminUser;
  overview: Overview | null;
  liveRooms: RoomRow[];
  error: string | null;
  updatedAt: number | null;
  refresh: () => Promise<void>;
  /** Opens the party inspector drawer. */
  inspect: (roomId: string | null) => void;
  inspecting: string | null;
}

const Ctx = createContext<AdminState | null>(null);

export function useAdmin() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAdmin must be used inside <AdminProvider>");
  return v;
}

/** Polls the live overview every 5s (while the tab is visible) for every admin page. */
export function AdminProvider({ base, admin, children }: { base: string; admin: AdminUser; children: React.ReactNode }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [liveRooms, setLiveRooms] = useState<RoomRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [inspecting, inspect] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ overview: Overview; rooms: RoomRow[] }>("/api/admin/live?scope=live");
      setOverview(data.overview);
      setLiveRooms(data.rooms);
      setUpdatedAt(Date.now());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reach the server.");
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refresh]);

  const value = useMemo(
    () => ({ base, admin, overview, liveRooms, error, updatedAt, refresh, inspect, inspecting }),
    [base, admin, overview, liveRooms, error, updatedAt, refresh, inspecting],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
