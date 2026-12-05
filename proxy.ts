import { NextResponse, type NextRequest } from "next/server";

/**
 * Shields the admin console.
 *
 * - With `ADMIN_PATH` set (8-64 chars of a-z, 0-9 and "-"), the console is
 *   only served at `/<ADMIN_PATH>`: requests there are rewritten to the
 *   internal `/admin` route, and `/admin` itself answers 404 like any
 *   unknown page. Without it, the console stays at `/admin` (local dev).
 * - Requests without a session cookie get a real 404 before anything renders.
 *
 * This only hides the console. Access control is the server-side admin check
 * in the admin layout and in every /api/admin route, which also answer 404.
 */
const SLUG = /^[a-z0-9][a-z0-9-]{7,63}$/i;
const INTERNAL = "/admin";
/** Better Auth session cookie (cookiePrefix "pt" in lib/auth.ts; "__Secure-" prefixed over HTTPS). */
const SESSION_COOKIE = /(^|__Secure-)pt\.session_token$/;

function secretPath(): string | null {
  const raw = process.env.ADMIN_PATH?.trim().replace(/^\/+|\/+$/g, "");
  return raw && SLUG.test(raw) && raw.toLowerCase() !== "admin" ? raw : null;
}

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

function notFound(request: NextRequest) {
  // Rewriting to a route that doesn't exist renders the app's regular 404 page with a 404 status.
  const url = request.nextUrl.clone();
  url.pathname = "/_not-found-admin";
  url.search = "";
  return NextResponse.rewrite(url);
}

function adminResponse(request: NextRequest, internalPath: string) {
  if (!request.cookies.getAll().some((c) => SESSION_COOKIE.test(c.name))) return notFound(request);
  const url = request.nextUrl.clone();
  url.pathname = internalPath;
  const res = internalPath === request.nextUrl.pathname ? NextResponse.next() : NextResponse.rewrite(url);
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const secret = secretPath();

  if (!secret) return under(pathname, INTERNAL) ? adminResponse(request, pathname) : NextResponse.next();
  if (under(pathname, `/${secret}`)) return adminResponse(request, INTERNAL + pathname.slice(secret.length + 1));
  if (under(pathname, INTERNAL)) return notFound(request);
  return NextResponse.next();
}

export const config = {
  // Every page route (the private path can't be listed statically); never API, assets or Next internals.
  matcher: ["/((?!api/|_next/|assets/|favicon\.ico|manifest\.webmanifest|robots\.txt|sitemap\.xml|.*\.(?:png|jpg|jpeg|webp|svg|ico|mp3|ogg|wav|woff2?|txt|xml|js|css|map)$).*)"],
};
