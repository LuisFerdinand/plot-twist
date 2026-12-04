import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3002);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

/**
 * E2E runs against a real dev server and the database in .env.local.
 * Requires `pnpm db:migrate && pnpm db:seed` (seeded dev host account).
 * Set PW_CHANNEL=chrome to use an installed Chrome instead of downloading browsers.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 8 * 60_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    ...devices["Pixel 7"],
    channel: process.env.PW_CHANNEL || undefined,
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `npx next dev --port ${PORT}`, url: baseURL, reuseExistingServer: true, timeout: 180_000 },
});
