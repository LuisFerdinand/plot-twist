import { unstable_rethrow } from "next/navigation";
import "server-only";
import type { z } from "zod";
import { env } from "@/lib/env";

/** An error whose message is safe to show to users. */
export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "bad_request",
  ) {
    super(message);
  }
}

export const errors = {
  unauthorized: () => new AppError("Please sign in to continue.", 401, "unauthorized"),
  forbidden: (msg = "You don't have access to that.") => new AppError(msg, 403, "forbidden"),
  notFound: (msg = "Not found.") => new AppError(msg, 404, "not_found"),
  conflict: (msg: string) => new AppError(msg, 409, "conflict"),
  rateLimited: () => new AppError("Slow down a little and try again in a moment.", 429, "rate_limited"),
};

export function json<T>(data: T, init?: ResponseInit) {
  return Response.json(data, { ...init, headers: { "Cache-Control": "no-store", ...init?.headers } });
}

/**
 * Wraps a route handler: maps AppError to safe JSON responses and hides
 * unexpected errors (never logs request bodies, which may hold private text).
 */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      // Let Next.js control-flow errors (prerender bail-out, redirect, notFound) propagate.
      unstable_rethrow(err);
      if (err instanceof AppError) return json({ error: err.message, code: err.code }, { status: err.status });
      console.error("[api] unexpected error:", err instanceof Error ? err.message : "unknown");
      return json({ error: "Something went wrong. Please try again.", code: "internal" }, { status: 500 });
    }
  };
}

/** CSRF defence for cookie-authenticated mutations: require a same-origin request. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const allowed = new URL(env().NEXT_PUBLIC_APP_URL).origin;
  const self = new URL(req.url).origin;
  if (!origin || (origin !== allowed && origin !== self)) throw errors.forbidden("Cross-site request blocked.");
}

export async function parseJson<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AppError("Invalid request body.");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new AppError(first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input.");
  }
  return parsed.data;
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
