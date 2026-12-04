import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env, features } from "@/lib/env";
import { errors } from "./http";

type Rule = { limit: number; windowSec: number };

export const RULES = {
  roomLookup: { limit: 20, windowSec: 60 },
  join: { limit: 10, windowSec: 60 },
  createRoom: { limit: 10, windowSec: 3600 },
  action: { limit: 40, windowSec: 10 },
  reaction: { limit: 12, windowSec: 10 },
  report: { limit: 5, windowSec: 600 },
  upload: { limit: 10, windowSec: 600 },
} satisfies Record<string, Rule>;

export type RuleName = keyof typeof RULES;

const limiters = new Map<RuleName, Ratelimit>();
const memory = new Map<string, number[]>();

function upstashLimiter(name: RuleName): Ratelimit {
  let l = limiters.get(name);
  if (!l) {
    const e = env();
    const rule = RULES[name];
    l = new Ratelimit({
      redis: new Redis({ url: e.UPSTASH_REDIS_REST_URL!, token: e.UPSTASH_REDIS_REST_TOKEN! }),
      limiter: Ratelimit.slidingWindow(rule.limit, `${rule.windowSec} s`),
      prefix: `pt:rl:${name}`,
    });
    limiters.set(name, l);
  }
  return l;
}

/** In-memory sliding window, used only when Upstash isn't configured (local dev). */
function memoryLimit(name: RuleName, key: string): boolean {
  const rule = RULES[name];
  const now = Date.now();
  const k = `${name}:${key}`;
  const hits = (memory.get(k) ?? []).filter((t) => now - t < rule.windowSec * 1000);
  if (hits.length >= rule.limit) {
    memory.set(k, hits);
    return false;
  }
  hits.push(now);
  memory.set(k, hits);
  if (memory.size > 10_000) memory.clear();
  return true;
}

export async function rateLimit(name: RuleName, key: string): Promise<void> {
  let allowed: boolean;
  if (features.upstash) {
    try {
      allowed = (await upstashLimiter(name).limit(key)).success;
    } catch {
      allowed = memoryLimit(name, key); // fail soft to local limits if Redis is unreachable
    }
  } else {
    allowed = memoryLimit(name, key);
  }
  if (!allowed) throw errors.rateLimited();
}
