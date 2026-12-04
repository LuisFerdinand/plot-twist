"use client";
import { Copy, Link2, QrCode, RefreshCw, Share2, Tv } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { PartyRoomCode } from "./party-room-code";

function absolute(url: string) {
  if (typeof window === "undefined") return url;
  return new URL(url, window.location.origin).toString();
}

export function QRCodeImage({ value, size = 240, label }: { value: string; size?: number; label: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    // Loaded on demand: the QR encoder isn't needed by players mid-game.
    import("qrcode")
      .then(({ default: QRCode }) => QRCode.toDataURL(absolute(value), { width: size * 2, margin: 1, color: { dark: "#100D1C", light: "#FAF9FF" }, errorCorrectionLevel: "M" }))
      .then((d) => alive && setSrc(d))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [value, size]);
  return (
    <div className="grid place-items-center rounded-3xl border-2 border-black bg-fg p-3 shadow-hard" style={{ width: size + 24, height: size + 24 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- generated data URI */}
      {src ? <img src={src} alt={label} width={size} height={size} /> : <QrCode className="size-16 text-ink/30" aria-hidden />}
    </div>
  );
}

async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error("Couldn't copy to clipboard.");
  }
}

/** Invite panel for the host: code, link, QR, share sheet, rotate link, display link. */
export function InviteDialog({
  code,
  inviteUrl,
  displayUrl,
  partyName,
  onRotate,
  children,
}: {
  code: string;
  inviteUrl: string | null;
  displayUrl: string | null;
  partyName: string;
  onRotate?: () => Promise<void>;
  children: React.ReactNode;
}) {
  const [rotating, setRotating] = useState(false);
  const joinUrl = inviteUrl ?? `/join/${code}`;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent title="Invite friends" description="Share the code, the link or the QR code. Guests don't need an account.">
        <div className="flex flex-col items-center gap-5">
          <PartyRoomCode code={code} size="lg" />
          <QRCodeImage value={joinUrl} label={`QR code to join ${partyName}`} />
          <div className="grid w-full gap-2 sm:grid-cols-2">
            <Button variant="info" onClick={() => copyText(absolute(joinUrl), "Invite link")}>
              <Link2 /> Copy link
            </Button>
            {canShare ? (
              <Button
                variant="accent"
                onClick={() => navigator.share({ title: `Join ${partyName} on Plot Twist`, text: `Room code ${code}`, url: absolute(joinUrl) }).catch(() => {})}
              >
                <Share2 /> Share
              </Button>
            ) : (
              <Button variant="accent" onClick={() => copyText(code, "Room code")}>
                <Copy /> Copy code
              </Button>
            )}
          </div>
          {onRotate && (
            <Button
              variant="surface"
              size="sm"
              disabled={rotating}
              onClick={async () => {
                setRotating(true);
                try {
                  await onRotate();
                  toast.success("New invite link created. The old one no longer works.");
                } finally {
                  setRotating(false);
                }
              }}
            >
              <RefreshCw /> Revoke &amp; create new link
            </Button>
          )}
          {displayUrl && (
            <div className="w-full rounded-2xl border-2 border-line bg-elevated p-3 text-sm">
              <p className="flex items-center gap-2 font-display font-bold">
                <Tv className="size-4 text-info" /> Public display
              </p>
              <p className="mt-1 text-muted">Open this on a TV or laptop for everyone to watch. It only shows public info.</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="surface" onClick={() => copyText(absolute(displayUrl), "Display link")}>
                  <Copy /> Copy
                </Button>
                <Button size="sm" variant="surface" asChild>
                  <a href={displayUrl} target="_blank" rel="noopener noreferrer">
                    <Tv /> Open
                  </a>
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
