import type { NormalizedConfig } from "./config.ts";

export interface StoredConsent {
  v: 1;
  id: string;
  c: Record<string, boolean>;
  p: string;
  t: number; // epoch seconds
}

export const COOKIE = "oknod";

export function encodeConsent(s: StoredConsent): string {
  const bin = String.fromCharCode(
    ...new TextEncoder().encode(JSON.stringify(s)),
  );
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeConsent(raw: string | undefined): StoredConsent | null {
  try {
    if (!raw) return null;
    const bin = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    const s = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))),
    );
    const c = s?.c;
    if (
      s?.v !== 1 ||
      typeof s.id !== "string" ||
      !s.id ||
      typeof s.p !== "string" ||
      !Number.isFinite(s.t) ||
      !c ||
      typeof c !== "object" ||
      Array.isArray(c) ||
      !Object.values(c).every((x) => typeof x === "boolean")
    )
      return null;
    return s;
  } catch {
    return null;
  }
}

/** Single validity rule shared by the browser store and the server. */
export function isFresh(
  s: StoredConsent,
  config: NormalizedConfig,
  now: number,
): boolean {
  return (
    s.p === config.cookiePolicyVersion &&
    now / 1000 - s.t <= config.consentMaxAgeDays * 86400
  );
}

/** Raw value of the oknod cookie in a Cookie header / document.cookie. */
export function cookieValue(
  header: string | null | undefined,
): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (part.slice(0, i).trim() === COOKIE) {
      const v = part.slice(i + 1).trim();
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
}
