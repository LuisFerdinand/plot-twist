import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db, schema } from "@/lib/db";
import { env, features } from "@/lib/env";

function createAuth() {
  const e = env();
  return betterAuth({
    appName: "Plot Twist",
    secret: e.BETTER_AUTH_SECRET,
    baseURL: e.BETTER_AUTH_URL ?? e.NEXT_PUBLIC_APP_URL,
    // In development the dev server may move to another port when 3000 is busy.
    trustedOrigins: e.NODE_ENV === "production" ? [e.NEXT_PUBLIC_APP_URL] : [e.NEXT_PUBLIC_APP_URL, ...[3000, 3001, 3002, 3003].map((p) => `http://localhost:${p}`)],
    database: drizzleAdapter(db(), {
      provider: "pg",
      schema: {
        users: schema.users,
        auth_sessions: schema.authSessions,
        auth_accounts: schema.authAccounts,
        auth_verifications: schema.authVerifications,
      },
    }),
    user: {
      modelName: "users",
      additionalFields: {
        // Not client-writable through Better Auth: avatars change only via
        // /api/profile (validated keys) or the signed Cloudinary upload flow.
        avatar: { type: "string", required: false, input: false },
        // user | admin. Never client-writable; set by `pnpm admin:create`.
        role: { type: "string", required: false, input: false, defaultValue: "user" },
      },
    },
    session: {
      modelName: "auth_sessions",
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    account: { modelName: "auth_accounts" },
    verification: { modelName: "auth_verifications" },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      autoSignIn: true,
    },
    socialProviders: features.google
      ? { google: { clientId: e.GOOGLE_CLIENT_ID!, clientSecret: e.GOOGLE_CLIENT_SECRET! } }
      : undefined,
    rateLimit: { enabled: true, window: 60, max: 30 },
    advanced: {
      cookiePrefix: "pt",
      useSecureCookies: e.NODE_ENV === "production",
    },
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { __ptAuth?: Auth };

export function getAuth(): Auth {
  if (!globalForAuth.__ptAuth) globalForAuth.__ptAuth = createAuth();
  return globalForAuth.__ptAuth;
}
