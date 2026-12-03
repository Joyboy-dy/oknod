import type { NormalizedConfig } from "./config.ts";
import {
  COOKIE,
  cookieValue,
  decodeConsent,
  encodeConsent,
  isFresh,
} from "./cookie.ts";
import { uuidv7 } from "./uuid.ts";

export type ConsentStatus = "unknown" | "decided";
export type ConsentAction = "accept_all" | "reject_all" | "custom";
export type ConsentMethod = "banner" | "preferences" | "api";
type Choices = Record<string, boolean>;

export interface ConsentStore {
  status(): ConsentStatus;
  get(): Choices;
  anonymousId(): string;
  set(choices: Choices, action: ConsentAction, method: ConsentMethod): void;
  acceptAll(method?: ConsentMethod): void;
  rejectAll(method?: ConsentMethod): void;
  on(
    event: "change",
    cb: (c: Choices, action: string, method: string) => void,
  ): () => void;
}

export function createConsentStore(
  config: NormalizedConfig,
  doc: Document = document,
): ConsentStore {
  const stored = decodeConsent(cookieValue(doc.cookie));
  const valid = stored && isFresh(stored, config, Date.now()) ? stored : null;
  const names = Object.keys(config.categories);
  let id = stored?.id;
  let choices: Choices | null = valid?.c ?? null;
  const subs = new Set<(c: Choices, a: string, m: string) => void>();

  const get = (): Choices =>
    Object.fromEntries(
      names.map((k) => [k, k === "necessary" || choices?.[k] === true]),
    );
  const set: ConsentStore["set"] = (input, action, method) => {
    choices = Object.fromEntries(
      names.map((k) => [k, k === "necessary" || input[k] === true]),
    );
    id ??= uuidv7();
    const secure = doc.location?.protocol === "https:" ? "; Secure" : "";
    doc.cookie = `${COOKIE}=${encodeConsent({
      v: 1,
      id,
      c: choices,
      p: config.cookiePolicyVersion,
      t: Math.floor(Date.now() / 1000),
    })}; Max-Age=${config.consentMaxAgeDays * 86400}; Path=/; SameSite=Lax${secure}`;
    for (const cb of [...subs])
      try {
        cb(get(), action, method);
      } catch (e) {
        console.error(
          `[oknod] a "change" listener threw (${e}): fix that listener; the other listeners still ran.`,
        );
      }
  };
  const all = (v: boolean): Choices =>
    Object.fromEntries(names.map((k) => [k, v]));

  return {
    status: () => (choices ? "decided" : "unknown"),
    get,
    anonymousId: () => (id ??= uuidv7()),
    set,
    acceptAll: (m = "banner") => set(all(true), "accept_all", m),
    rejectAll: (m = "banner") => set(all(false), "reject_all", m),
    on(_event, cb) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
  };
}
