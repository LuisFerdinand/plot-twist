/**
 * Client-safe avatar helpers. DiceBear (~25 KB gz) is loaded on demand only
 * when a `dice:` avatar is actually shown; the Zod schema lives in
 * lib/avatar-schema.ts so it stays out of client bundles.
 */

export const CHARACTERS = [
  { id: "chaos-host", name: "The Chaos Host" },
  { id: "secret-keeper", name: "The Secret-Keeper" },
  { id: "hype-friend", name: "The Hype Friend" },
  { id: "trickster", name: "The Trickster" },
  { id: "detective", name: "The Detective Friend" },
  { id: "wildcard", name: "The Wildcard" },
] as const;

export const EXPRESSIONS = [
  "laughing",
  "shocked",
  "suspicious",
  "crying-laughing",
  "cool",
  "blushing",
  "thinking",
  "cheering",
  "facepalm",
  "evil-grin",
] as const;

export type CharacterId = (typeof CHARACTERS)[number]["id"];
export type Expression = (typeof EXPRESSIONS)[number];

export function defaultAvatar(seed: string): string {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = CHARACTERS[h % CHARACTERS.length].id;
  return `char:${c}:laughing`;
}

const diceCache = new Map<string, string>();
const DICE_PLACEHOLDER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'%3E%3Crect width='1' height='1' fill='%23292337'/%3E%3C/svg%3E";

export function isDiceAvatar(key: string | null | undefined): key is string {
  return Boolean(key?.startsWith("dice:")) && !diceCache.has(key!.slice(5));
}

/** Generates (once) the DiceBear image for a `dice:` key, loading the library on first use. */
export async function loadDiceAvatar(key: string): Promise<string> {
  const seed = key.slice(5);
  const hit = diceCache.get(seed);
  if (hit) return hit;
  const { diceDataUri } = await import("./dicebear");
  const uri = diceDataUri(seed);
  diceCache.set(seed, uri);
  return uri;
}

export function avatarSrc(key: string | null | undefined, size = 128): string {
  if (!key) return "/assets/avatars/hype-friend/laughing.webp";
  if (key.startsWith("char:")) {
    const [, c, e] = key.split(":");
    return `/assets/avatars/${c}/${e}.webp`;
  }
  if (key.startsWith("dice:")) {
    // Cached data URI once loaded; a neutral placeholder until then (see loadDiceAvatar).
    return diceCache.get(key.slice(5)) ?? DICE_PLACEHOLDER;
  }
  if (key.startsWith("cld:")) {
    const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    if (!cloud) return "/assets/avatars/hype-friend/laughing.webp";
    return `https://res.cloudinary.com/${cloud}/image/upload/c_fill,g_face,w_${size * 2},h_${size * 2},f_auto,q_auto/${key.slice(4)}`;
  }
  return "/assets/avatars/hype-friend/laughing.webp";
}
