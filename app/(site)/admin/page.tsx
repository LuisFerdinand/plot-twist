import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminConsole } from "@/components/admin/admin-console";
import { getAdmin } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Control Room", robots: { index: false, follow: false } };

async function Gate() {
  const { user, isAdmin } = await getAdmin();
  if (!user) redirect("/sign-in?next=/admin");
  if (!isAdmin) notFound();
  return <AdminConsole adminName={user.name} />;
}

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-12">
      <Suspense fallback={<div className="h-[70vh] animate-pulse rounded-3xl bg-surface" aria-busy="true" aria-label="Loading control room" />}>
        <Gate />
      </Suspense>
    </div>
  );
}
