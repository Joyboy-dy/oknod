import { unb64 } from "./keys.ts";

export class OknodBadRequest extends Error {
  override name = "OknodBadRequest";
}
export class OknodVersionMismatch extends Error {
  override name = "OknodVersionMismatch";
}
export class OknodMethodNotAllowed extends Error {
  override name = "OknodMethodNotAllowed";
}

export type Method = "checkbox" | "implicit_continue";
export interface AcceptanceToken {
  d: [string, string][];
  m: Method;
  l?: string;
}

const toB64url = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

export const encodeAcceptanceToken = (t: AcceptanceToken): string =>
  toB64url(JSON.stringify(t));

export function decodeToken(token: string): AcceptanceToken {
  try {
    const t = JSON.parse(
      new TextDecoder().decode(
        unb64(token.replaceAll("-", "+").replaceAll("_", "/")),
      ),
    );
    if (!t || !Array.isArray(t.d)) throw 0;
    return t;
  } catch {
    throw new OknodBadRequest("malformed token");
  }
}

/** Truncated IP bytes: IPv4 /24, IPv6 /48. null when unparseable. */
export function truncateIp(raw: string): string | null {
  raw = raw.replace(/^\[([^\]]+)\](:\d+)?$/, "$1"); // [v6]:port
  raw = raw.replace(/^::ffff:(?=\d+\.)/i, ""); // v4-mapped
  raw = raw.replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, "$1"); // v4:port
  const v4 = raw.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.0`;
  if (!/^[0-9a-f:]+$/i.test(raw) || raw.split("::").length > 2) return null;
  const [h = "", t = ""] = raw.split("::");
  const head = h ? h.split(":") : [];
  const tail = t ? t.split(":") : [];
  const fill = raw.includes("::") ? 8 - head.length - tail.length : 0;
  const groups = [...head, ...Array(Math.max(fill, 0)).fill("0"), ...tail];
  if (groups.length !== 8) return null;
  return `${groups
    .slice(0, 3)
    .map((g) => Number.parseInt(g, 16).toString(16))
    .join(":")}::`;
}
