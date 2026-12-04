import { createAvatar } from "@dicebear/core";
import { funEmoji } from "@dicebear/collection";

/** Split out so DiceBear is only downloaded when a generated avatar is shown. */
export function diceDataUri(seed: string): string {
  return createAvatar(funEmoji, { seed, radius: 50 }).toDataUri();
}
