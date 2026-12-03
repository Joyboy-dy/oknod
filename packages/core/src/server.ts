import type { NormalizedConfig } from "./config.ts";
import {
  cookieValue,
  decodeConsent,
  isFresh,
  type StoredConsent,
} from "./cookie.ts";

export function readConsent(
  cookieHeader: string | null,
  config: NormalizedConfig,
  now: number = Date.now(),
): StoredConsent | null {
  const s = decodeConsent(cookieValue(cookieHeader));
  return s && isFresh(s, config, now) ? s : null;
}
export { uuidv7 } from "./uuid.ts";
