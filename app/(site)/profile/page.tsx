import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SectionLabel } from "@/components/ui/panel";
import { getUser } from "@/lib/server/actor";
import { features } from "@/lib/env";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Profile" };

async function Profile() {
  const user = await getUser();
  if (!user) redirect("/sign-in?next=/profile");
  return <ProfileForm name={user.name} email={user.email} avatar={user.avatar ?? "char:chaos-host:laughing"} uploads={features.cloudinary} />;
}

export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <SectionLabel>Profile</SectionLabel>
      <h1 className="mt-3 font-display text-5xl font-bold">You</h1>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-surface" />}>
        <Profile />
      </Suspense>
    </div>
  );
}
