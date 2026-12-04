"use client";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { AvatarPicker } from "@/components/party/avatar-picker";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { api, ApiError } from "@/lib/client/api";

interface SignedUpload {
  url: string;
  fields: Record<string, string | number>;
  maxBytes: number;
}

export function ProfileForm({ name: initialName, email, avatar: initialAvatar, uploads }: { name: string; email: string; avatar: string; uploads: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [avatar, setAvatar] = useState(initialAvatar);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function save() {
    setBusy(true);
    try {
      await api("/api/profile", { method: "PATCH", body: { name: name.trim(), ...(avatar.startsWith("cld:") ? {} : { avatar }) } });
      toast.success("Profile saved");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    try {
      const signed = await api<SignedUpload>("/api/uploads/sign", { body: {} });
      if (file.size > signed.maxBytes) throw new ApiError("That image is too large (max 4 MB).", 400);
      const form = new FormData();
      for (const [k, v] of Object.entries(signed.fields)) form.append(k, String(v));
      form.append("file", file);
      const res = await fetch(signed.url, { method: "POST", body: form });
      const data = (await res.json()) as { public_id?: string; version?: number; signature?: string; bytes?: number; format?: string; error?: { message: string } };
      if (!res.ok || !data.public_id) throw new ApiError(data.error?.message ?? "Upload failed.", res.status);
      const confirmed = await api<{ avatar: string }>("/api/uploads/confirm", {
        body: { publicId: data.public_id, version: data.version, signature: data.signature, bytes: data.bytes, format: data.format },
      });
      setAvatar(confirmed.avatar);
      toast.success("Photo uploaded");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <Panel className="mt-8 space-y-5">
      <div>
        <Label htmlFor="name">Display name</Label>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value.slice(0, 20))} maxLength={20} />
        <p className="mt-1 text-xs text-muted">{email}</p>
      </div>
      <AvatarPicker
        value={avatar}
        onChange={setAvatar}
        extra={
          uploads ? (
            <>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} aria-label="Upload a photo" />
              <Button type="button" variant="surface" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Upload /> Upload photo
              </Button>
            </>
          ) : null
        }
      />
      <Button onClick={save} disabled={busy || name.trim().length < 2}>
        Save profile
      </Button>
    </Panel>
  );
}
