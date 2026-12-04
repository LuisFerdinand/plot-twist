import "server-only";
import { createHash } from "node:crypto";
import { env } from "@/lib/env";
import { safeEqual } from "./crypto";

export const UPLOAD_RULES = {
  folder: "plot-twist/avatars",
  allowedFormats: "jpg,jpeg,png,webp",
  maxBytes: 4 * 1024 * 1024,
  transformation: "c_limit,w_1024,h_1024",
};

function sign(params: Record<string, string | number>): string {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + env().CLOUDINARY_API_SECRET!).digest("hex");
}

/**
 * Signed upload parameters. The folder, public id prefix, formats and
 * incoming transformation are fixed server-side and covered by the signature,
 * so the client cannot change them.
 */
export function signedUploadParams(userId: string) {
  const e = env();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    timestamp,
    folder: UPLOAD_RULES.folder,
    public_id: `${userId}-${timestamp}`,
    allowed_formats: UPLOAD_RULES.allowedFormats,
    transformation: UPLOAD_RULES.transformation,
  };
  return {
    url: `https://api.cloudinary.com/v1_1/${e.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME}/image/upload`,
    fields: { ...params, api_key: e.CLOUDINARY_API_KEY!, signature: sign(params) },
    maxBytes: UPLOAD_RULES.maxBytes,
  };
}

/** Verifies the signature Cloudinary returns with an upload response. */
export function verifyUploadResponse(publicId: string, version: number, signature: string): boolean {
  const expected = sign({ public_id: publicId, version });
  return safeEqual(expected, signature);
}
