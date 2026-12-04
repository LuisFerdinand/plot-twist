// Party bots over HTTP: join a room as guests and play every game through the
// public API, each with its own cookie jar (one guest session per bot).
//
//   pnpm bots <ROOMCODE> [count=3] [baseUrl=http://localhost:3000]
//   pnpm bots ABC123 4 https://your-app.vercel.app
//
// Bots use exactly the endpoints phones use, so they exercise the real auth,
// validation, rate limits and privacy rules. The decision logic is shared with
// the admin Bot Lab (lib/bots/policy.ts).
import { BOT_AVATARS, BOT_NAMES, nextBotCommands } from "../lib/bots/policy";
import type { RoomSnapshot } from "../lib/server/snapshot";

const [code, countArg = "3", base = "http://localhost:3000"] = process.argv.slice(2);
if (!code) {
  console.error("usage: pnpm bots <ROOMCODE> [count] [baseUrl]");
  process.exit(1);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Bot {
  cookies = new Map<string, string>();
  done = false;
  roomId = "";
  constructor(public name: string, public avatar: string) {}

  async req<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
    const res = await fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        Origin: base,
        Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      this.cookies.set(kv.slice(0, i), kv.slice(i + 1));
    }
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw Object.assign(new Error(data.error ?? res.statusText), { status: res.status });
    return data;
  }
  log(...a: unknown[]) {
    console.log(`[${this.name}]`, ...a);
  }
  async join() {
    const { roomId } = await this.req<{ roomId: string }>("/api/rooms/join", { code, nickname: this.name, avatar: this.avatar, excludedCategories: [], acceptRules: true });
    this.roomId = roomId;
    this.log("joined", roomId);
  }
  async tick() {
    const s = await this.req<RoomSnapshot>(`/api/rooms/${this.roomId}/state`);
    if (s.party?.phase === "PARTY_COMPLETE") {
      if (!this.done) this.log("party complete. scores:", JSON.stringify(s.party.scores));
      this.done = true;
      return;
    }
    for (const cmd of nextBotCommands(s, { name: this.name })) {
      const [path, body, label] =
        cmd.kind === "advance"
          ? [`/api/rooms/${this.roomId}/advance`, {}, "advance"]
          : cmd.kind === "lobby"
            ? [`/api/rooms/${this.roomId}/lobby`, cmd.body, cmd.body.type]
            : [`/api/rooms/${this.roomId}/action`, cmd.body, `${cmd.body.scope}:${cmd.body.action.type}`];
      try {
        await this.req(path, body);
        if (label !== "advance") this.log(label);
      } catch (e) {
        this.log("rejected", label, "-", (e as Error).message);
      }
    }
  }
}

const n = Math.min(BOT_NAMES.length, Math.max(1, Number(countArg) || 3));
const bots = Array.from({ length: n }, (_, i) => new Bot(BOT_NAMES[i], BOT_AVATARS[i % BOT_AVATARS.length]));
for (const b of bots) await b.join();
while (!bots.every((b) => b.done)) {
  for (const b of bots) {
    if (b.done) continue;
    try {
      await b.tick();
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 403 || err.status === 404) {
        b.log("lost access:", err.message);
        b.done = true;
      } else b.log("error", err.message);
    }
  }
  await sleep(1200);
}
console.log("All bots finished.");
