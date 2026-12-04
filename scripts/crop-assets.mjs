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

// Party stickers
const STICKERS = ["heart", "crown", "dice", "question", "exclaim", "sparkle", "party-popper", "fire", "thumbs-up"];
const stickerX = [370, 485, 627, 750, 862, 970, 1098, 1225, 1355];
STICKERS.forEach((s, i) =>
  add("sticker-emote-sheet.png", `stickers/${s}.webp`, stickerX[i] - 54, 718, stickerX[i] + 54, 816, 216),
);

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
