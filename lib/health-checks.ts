/**
 * Live checks of every external service the app uses. Pure functions of their
 * config (no env access, no "server-only"), so both the admin panel and the
 * `pnpm services:check` CLI share them. Secrets are only ever sent to the
 * service they belong to, and never included in results.
 */
export type CheckStatus = "ok" | "warn" | "error" | "off";

export interface CheckResult {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
  ms?: number;
}

export interface HealthConfig {
  appUrl: string;
  databaseUrl?: string;
  upstashUrl?: string;
  upstashToken?: string;
  cloudinaryCloud?: string;
  cloudinaryKey?: string;
  cloudinarySecret?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  cronSecret?: string;
  authSecret?: string;
}

async function timed<T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const t0 = performance.now();
  const value = await fn();
  return { value, ms: Math.round(performance.now() - t0) };
}

function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 8000) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(ms), cache: "no-store" });
}

export async function checkUpstash(c: HealthConfig): Promise<CheckResult> {
  const base = { id: "upstash", label: "Upstash Redis (rate limits)" };
  if (!c.upstashUrl || !c.upstashToken) return { ...base, status: "warn", detail: "Not configured: rate limits fall back to per-instance memory." };
  try {
    const { value: res, ms } = await timed(() => fetchWithTimeout(`${c.upstashUrl!.replace(/\/$/, "")}/ping`, { headers: { Authorization: `Bearer ${c.upstashToken}` } }));
    const body = (await res.json().catch(() => ({}))) as { result?: string; error?: string };
    if (res.ok && body.result === "PONG") return { ...base, status: "ok", detail: "PING → PONG", ms };
    return { ...base, status: "error", detail: `HTTP ${res.status}: ${body.error ?? "unexpected reply"}`, ms };
  } catch (e) {
    return { ...base, status: "error", detail: e instanceof Error ? e.message : "unreachable" };
  }
}

export async function checkCloudinary(c: HealthConfig): Promise<CheckResult> {
  const base = { id: "cloudinary", label: "Cloudinary (photo avatars)" };
  if (!c.cloudinaryCloud || !c.cloudinaryKey || !c.cloudinarySecret) return { ...base, status: "off", detail: "Not configured: photo uploads hidden, bundled avatars still work." };
  try {
    const auth = Buffer.from(`${c.cloudinaryKey}:${c.cloudinarySecret}`).toString("base64");
    const { value: res, ms } = await timed(() => fetchWithTimeout(`https://api.cloudinary.com/v1_1/${encodeURIComponent(c.cloudinaryCloud!)}/ping`, { headers: { Authorization: `Basic ${auth}` } }));
    const body = (await res.json().catch(() => ({}))) as { status?: string; error?: { message?: string } };
    if (res.ok && body.status === "ok") return { ...base, status: "ok", detail: "Admin API ping ok (key + secret valid)", ms };
    return { ...base, status: "error", detail: `HTTP ${res.status}: ${body.error?.message ?? "unexpected reply"}`, ms };
  } catch (e) {
    return { ...base, status: "error", detail: e instanceof Error ? e.message : "unreachable" };
  }
}

/**
 * Verifies the Google OAuth client id + secret without a user: exchanging a
 * deliberately invalid code returns `invalid_grant` for a valid client and
 * `invalid_client` / `unauthorized_client` for bad credentials. It cannot see
 * the console's redirect URI list; the expected callback is reported instead.
 */
export async function checkGoogle(c: HealthConfig): Promise<CheckResult> {
  const base = { id: "google", label: "Google sign-in" };
  if (!c.googleClientId || !c.googleClientSecret) return { ...base, status: "off", detail: "Not configured: the Google button is hidden." };
  const callback = `${c.appUrl.replace(/\/$/, "")}/api/auth/callback/google`;
  try {
    const { value: res, ms } = await timed(() =>
      fetchWithTimeout("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: c.googleClientId!, client_secret: c.googleClientSecret!, code: "plot-twist-health-check", grant_type: "authorization_code", redirect_uri: callback }),
      }),
    );
    const body = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string };
    if (body.error === "invalid_grant") return { ...base, status: "ok", detail: `Client id + secret accepted. Authorised redirect URI must include ${callback}`, ms };
    if (body.error === "redirect_uri_mismatch") return { ...base, status: "warn", detail: `Client valid, but ${callback} is not an authorised redirect URI in Google Cloud Console.`, ms };
    return { ...base, status: "error", detail: `${body.error ?? `HTTP ${res.status}`}${body.error_description ? `: ${body.error_description}` : ""}`, ms };
  } catch (e) {
    return { ...base, status: "error", detail: e instanceof Error ? e.message : "unreachable" };
  }
}

export function checkSecrets(c: HealthConfig): CheckResult[] {
  const out: CheckResult[] = [];
  out.push(
    c.authSecret && c.authSecret.length >= 32
      ? { id: "auth-secret", label: "BETTER_AUTH_SECRET", status: "ok", detail: "Set (≥ 32 chars)" }
      : { id: "auth-secret", label: "BETTER_AUTH_SECRET", status: "error", detail: "Missing or shorter than 32 characters" },
  );
  out.push(
    c.cronSecret && c.cronSecret.length >= 16
      ? { id: "cron", label: "CRON_SECRET (daily cleanup)", status: "ok", detail: "Set; Vercel Cron sends it as a Bearer token" }
      : { id: "cron", label: "CRON_SECRET (daily cleanup)", status: "warn", detail: "Missing: the daily retention job will be rejected" },
  );
  const local = /localhost|127\.0\.0\.1/.test(c.appUrl);
  out.push({
    id: "app-url",
    label: "NEXT_PUBLIC_APP_URL",
    status: local ? "warn" : "ok",
    detail: local ? `${c.appUrl}: fine locally, must be your Vercel domain in production (invites, CSRF, OAuth callback)` : c.appUrl,
  });
  out.push({ id: "realtime", label: "Realtime", status: "ok", detail: "Long-poll over Postgres (no paid service needed)" });
  return out;
}
