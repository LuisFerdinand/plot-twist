// Crops the Plot Twist asset sheets in design/reference into individual,
// web-optimised assets under public/assets. Re-run with `pnpm assets:crop`.
// Coordinates are in the 1448x1086 pixel space of the source sheets.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const SRC = "design/reference";
const OUT = "public/assets";

const CHARACTERS = ["chaos-host", "secret-keeper", "hype-friend", "trickster", "detective", "wildcard"];
const EXPRESSIONS = [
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
];

/** @type {Array<{ src: string; out: string; box: [number, number, number, number]; width?: number }>} */
const jobs = [];
const add = (src, out, x0, y0, x1, y1, width) =>
  jobs.push({ src, out, box: [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)], width });

// Brand
add("character-sheet.png", "brand/logo.webp", 26, 4, 308, 114, 560);
add("character-sheet.png", "brand/characters-hero.webp", 0, 86, 1448, 492, 1448);
add("ui-asset-sheet.png", "brand/wheel-badge.webp", 1262, 712, 1428, 874, 320);

// Full-body characters (overlapping sheet; boxes are approximate)
const charCols = [
  [0, 262],
  [238, 496],
  [478, 742],
  [728, 988],
  [982, 1226],
  [1204, 1448],
];
charCols.forEach(([x0, x1], i) => add("character-sheet.png", `characters/${CHARACTERS[i]}.webp`, x0, 86, x1, 492, 520));

// Game covers
const coverCols = [
  [18, 478],
  [497, 951],
  [970, 1431],
];
const coverRows = [
  [150, 566],
  [598, 1054],
];
const GAMES = [
  "anonymous-truth-or-dare",
  "most-likely-to",
  "who-said-that",
  "finish-the-sentence",
  "the-impostor",
  "secret-mission",
];
GAMES.forEach((g, i) => {
  const [x0, x1] = coverCols[i % 3];
  const [y0, y1] = coverRows[Math.floor(i / 3)];
  add("game-collection.png", `games/${g}.webp`, x0, y0, x1, y1, 720);
});

// Scene backgrounds (labels trimmed off the top)
const BG = [
  ["landing", 22, 174, 708, 420],
  ["lobby", 740, 174, 1426, 420],
  ["submission", 22, 484, 708, 734],
  ["wheel", 740, 484, 1426, 734],
  ["voting", 22, 800, 708, 1058],
  ["awards", 740, 800, 1426, 1058],
];
for (const [name, x0, y0, x1, y1] of BG) add("background-pack.png", `backgrounds/${name}.webp`, x0, y0, x1, y1, 1372);

// Character emotes: 6 rows x 10 columns
const colX = [224, 349, 479, 613, 742, 871, 993, 1117, 1242, 1364];
const rowY = [208, 297, 383, 468, 554, 640];
CHARACTERS.forEach((c, r) =>
  EXPRESSIONS.forEach((e, k) => {
    const cx = colX[k] - 4;
    const cy = rowY[r];
    add("sticker-emote-sheet.png", `avatars/${c}/${e}.webp`, cx - 46, cy - 43, cx + 46, cy + 43, 184);
  }),
);

// Party stickers: cut out of the sheet with a transparent background (see cutOutStickers below).
const STICKERS = ["heart", "crown", "dice", "question", "exclaim", "sparkle", "party-popper", "fire", "thumbs-up"];
const stickerX = [370, 493, 630, 750, 862, 983, 1095, 1225, 1342];
// Rows 712-716 and 816-821 are the panel's purple border lines; keep them out.
const STICKER_STRIP = { left: 300, top: 717, right: 1420, bottom: 816 };
const STICKER_SIZE = 256;

// Achievement badges
const BADGES = [
  "party-mvp",
  "detective",
  "chaos-agent",
  "social-butterfly",
  "secret-keeper",
  "master-of-disguise",
  "creative-genius",
];
const badgeX = [131, 333, 530, 727, 925, 1123, 1323];
BADGES.forEach((b, i) =>
  add("sticker-emote-sheet.png", `badges/${b}.webp`, badgeX[i] - 98, 866, badgeX[i] + 98, 1072, 392),
);

for (const job of jobs) {
  const [x0, y0, x1, y1] = job.box;
  const target = path.join(OUT, job.out);
  await mkdir(path.dirname(target), { recursive: true });
  let img = sharp(path.join(SRC, job.src)).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 });
  if (job.width) img = img.resize({ width: job.width, kernel: "lanczos3" });
  await img.webp({ quality: 86, effort: 5 }).toFile(target);
}
console.log(`Cropped ${jobs.length} assets into ${OUT}`);

await cutOutStickers();
console.log(`Cut out ${STICKERS.length} stickers into ${OUT}/stickers`);

/**
 * The stickers sit on a flat dark purple panel and each has a white outline.
 * Flood-fill the panel from the strip's edges (the outline stops the fill, so
 * dark details inside a sticker survive), turn it transparent with a soft edge,
 * then give every blob to the nearest sticker so neighbours never bleed in.
 */
async function cutOutStickers() {
  const BG = [17, 1, 41];
  const { left, top, right, bottom } = STICKER_STRIP;
  const w = right - left;
  const h = bottom - top;
  const { data: rgb } = await sharp(path.join(SRC, "sticker-emote-sheet.png"))
    .extract({ left, top, width: w, height: h })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // 1. Flood-fill the background from the strip's border.
  // Background is the dark panel itself, or a blend of it into the white outline
  // (equal lift on every channel). Purple artwork like the thumbs-up sleeve is neither.
  const isBgLike = (i) => {
    const r = rgb[i * 3] - BG[0];
    const g = rgb[i * 3 + 1] - BG[1];
    const b = rgb[i * 3 + 2] - BG[2];
    const dark = r < 50 && g < 35 && b < 75;
    const outlineBlend = g < 200 && Math.abs(r - g) < 35 && Math.abs(b - g) < 35;
    return dark || outlineBlend;
  };
  const bg = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (bg[i] || !isBgLike(i)) return;
    bg[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (stack.length) {
    const i = stack.pop();
    const x = i % w;
    const y = (i - x) / w;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }

  // 2. Alpha: opaque inside the outline; on the background, estimate coverage
  //    from green (the panel has almost none) and un-mix the panel colour.
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    let a = 1;
    if (bg[i]) {
      a = (rgb[i * 3 + 1] - BG[1]) / (255 - BG[1]);
      if (a < 0.08) a = 0;
    }
    for (let c = 0; c < 3; c++) {
      const v = a > 0 && a < 1 ? (rgb[i * 3 + c] - (1 - a) * BG[c]) / a : rgb[i * 3 + c];
      rgba[i * 4 + c] = Math.max(0, Math.min(255, Math.round(v)));
    }
    rgba[i * 4 + 3] = Math.round(Math.min(1, a) * 255);
  }

  // 3. Label solid blobs and give each to the sticker whose centre is nearest.
  const owner = new Int16Array(w * h).fill(-1);
  const seen = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || rgba[start * 4 + 3] < 64) continue;
    const blob = [start];
    seen[start] = 1;
    let sumX = 0;
    let minX = w;
    let maxX = 0;
    for (let k = 0; k < blob.length; k++) {
      const i = blob[k];
      const x = i % w;
      const y = (i - x) / w;
      sumX += x;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (!seen[j] && rgba[j * 4 + 3] >= 64) {
            seen[j] = 1;
            blob.push(j);
          }
        }
    }
    if (blob.length < 12) continue; // specks
    if (maxX - minX > 160) continue; // a panel line, not a sticker
    const cx = left + sumX / blob.length;
    let best = 0;
    stickerX.forEach((sx, s) => {
      if (Math.abs(sx - cx) < Math.abs(stickerX[best] - cx)) best = s;
    });
    for (const i of blob) owner[i] = best;
  }
  // Soft edge pixels go to the blob they fringe (within 2px).
  const fringe = Int16Array.from(owner);
  for (let i = 0; i < w * h; i++) {
    if (owner[i] >= 0 || rgba[i * 4 + 3] === 0) continue;
    const x = i % w;
    const y = (i - x) / w;
    search: for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const o = owner[ny * w + nx];
        if (o >= 0) {
          fringe[i] = o;
          break search;
        }
      }
  }

  // 4. Export each sticker trimmed and centred on a transparent square.
  await mkdir(path.join(OUT, "stickers"), { recursive: true });
  for (let s = 0; s < STICKERS.length; s++) {
    const out = Buffer.alloc(w * h * 4);
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let i = 0; i < w * h; i++) {
      if (fringe[i] !== s) continue;
      rgba.copy(out, i * 4, i * 4, i * 4 + 4);
      const x = i % w;
      const y = (i - x) / w;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    // sharp always resizes before extending within one pipeline, so fit first, pad after.
    const pad = Math.round(STICKER_SIZE * 0.03);
    const inner = STICKER_SIZE - pad * 2;
    const clear = { r: 0, g: 0, b: 0, alpha: 0 };
    const trimmed = await sharp(out, { raw: { width: w, height: h, channels: 4 } })
      .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
      .resize(inner, inner, { fit: "contain", background: clear, kernel: "lanczos3" })
      .png()
      .toBuffer();
    await sharp(trimmed)
      .extend({ top: pad, bottom: pad, left: pad, right: pad, background: clear })
      .webp({ quality: 90, alphaQuality: 100, effort: 5 })
      .toFile(path.join(OUT, "stickers", `${STICKERS[s]}.webp`));
  }
}
