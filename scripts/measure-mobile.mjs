// Mobile page-weight check against a running server (use a production build: pnpm build && pnpm start).
//   node scripts/measure-mobile.mjs [baseUrl=http://localhost:3000]   (PW_CHANNEL=chrome to use installed Chrome)
import { chromium, devices } from "@playwright/test";
const base = process.argv[2] ?? "http://localhost:3000";
const pages = ["/", "/join", "/sign-in", "/party/00000000-0000-4000-8000-000000000000"];
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
for (const path of pages) {
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  let js = 0, css = 0, img = 0, font = 0, n = 0;
  page.on("response", async (r) => {
    const t = r.request().resourceType();
    const len = Number((await r.allHeaders())["content-length"] ?? 0) || (await r.body().catch(() => Buffer.alloc(0))).length;
    if (t === "script") { js += len; n++; } else if (t === "stylesheet") css += len; else if (t === "image") img += len; else if (t === "font") font += len;
  });
  await page.goto(base + path, { waitUntil: "networkidle" });
  const lcp = await page.evaluate(() => new Promise((res) => { new PerformanceObserver((l) => { const e = l.getEntries().at(-1); res(Math.round(e.startTime)); }).observe({ type: "largest-contentful-paint", buffered: true }); setTimeout(() => res(-1), 3000); }));
  console.log(`${path.padEnd(52)} js ${(js / 1024).toFixed(0)}K (${n} files) css ${(css / 1024).toFixed(0)}K img ${(img / 1024).toFixed(0)}K font ${(font / 1024).toFixed(0)}K  LCP ${lcp}ms`);
  await ctx.close();
}
await browser.close();
