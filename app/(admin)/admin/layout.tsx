import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminShell } from "@/components/admin/shell";
import { getAdmin } from "@/lib/server/admin";
import { adminBasePath } from "@/lib/server/admin-path";

// No title here: the shell sets it client-side, so a non-admin's 404 never names the console.
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

/**
 * The admin console's own layout (no public header/footer). Anyone who isn't
 * a signed-in admin gets the regular 404 page: the console isn't advertised,
 * not even with a sign-in redirect. Admins sign in at /sign-in first.
 */
async function Gate({ children }: { children: React.ReactNode }) {
  const { user, isAdmin } = await getAdmin();
  if (!user || !isAdmin) notFound();
  return (
    <AdminShell base={adminBasePath()} admin={{ name: user.name, email: user.email, avatar: user.avatar }}>
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    // Neutral fallback: nothing admin-looking renders before the check passes.
    <Suspense fallback={<div className="min-h-dvh bg-bg" aria-busy="true" />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}
