import { z } from "zod";
import { CHARACTERS, EXPRESSIONS, type CharacterId } from "./avatars";

/**
 * Avatar keys:
 *  - char:<character>:<expression>  bundled Plot Twist character art
 *  - dice:<seed>                    DiceBear generated locally (no network)
 *  - cld:<publicId>                 uploaded Cloudinary image
 */
const charIds = CHARACTERS.map((c) => c.id) as [CharacterId, ...CharacterId[]];

export const avatarKeySchema = z.union([
  z.string().regex(new RegExp(`^char:(${charIds.join("|")}):(${EXPRESSIONS.join("|")})$`)),
  z.string().regex(/^dice:[A-Za-z0-9_-]{1,32}$/),
  z.string().regex(/^cld:[A-Za-z0-9_\-/]{1,160}$/),
]);

