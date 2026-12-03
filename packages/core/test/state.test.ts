import "./dom.ts";
import { beforeEach, expect, spyOn, test } from "bun:test";
import { normalizeConfig } from "../src/config.ts";
import { decodeConsent, encodeConsent } from "../src/cookie.ts";
import { createConsentStore } from "../src/state.ts";

const config = normalizeConfig({
  cookiePolicyVersion: "1",
  categories: { analytics: {} },
});
const raw = () => /(?:^|; )oknod=([^;]*)/.exec(document.cookie)?.[1];
const put = (o: object) => {
  document.cookie = `oknod=${encodeConsent(o as never)}; Path=/`;
};
const base = {
  v: 1,
  id: "id1",
  c: { necessary: true, analytics: true },
  p: "1",
};
const nowS = () => Math.floor(Date.now() / 1000);

beforeEach(() => {
  document.cookie = "oknod=; Max-Age=0; Path=/";
});

test("fresh store is unknown", () => {
  const s = createConsentStore(config);
  expect(s.status()).toBe("unknown");
  expect(s.get()).toEqual({ necessary: true, analytics: false });
});

test("acceptAll writes cookie", () => {
  const s = createConsentStore(config);
  let ev: unknown[] = [];
  s.on("change", (...a) => {
    ev = a;
  });
  s.acceptAll();
  expect(s.status()).toBe("decided");
  const c = decodeConsent(raw());
  expect(c?.p).toBe("1");
  expect(c?.c).toEqual({ necessary: true, analytics: true });
  expect(ev).toEqual([
    { necessary: true, analytics: true },
    "accept_all",
    "banner",
  ]);
});

test("set forces necessary, ignores unknown keys, unsubscribe works", () => {
  const s = createConsentStore(config);
  let n = 0;
  const off = s.on("change", () => n++);
  s.set({ necessary: false, analytics: true, evil: true }, "custom", "api");
  expect(s.get()).toEqual({ necessary: true, analytics: true });
  off();
  s.rejectAll();
  expect(n).toBe(1);
});

test("outdated policy, expired and corrupt cookies are unknown", () => {
  put({ ...base, p: "ancienne", t: nowS() });
  expect(createConsentStore(config).status()).toBe("unknown");
  put({ ...base, t: nowS() - 391 * 86400 });
  expect(createConsentStore(config).status()).toBe("unknown");
  document.cookie = "oknod=%%%garbage; Path=/";
  expect(createConsentStore(config).status()).toBe("unknown");
  put({ ...base, t: nowS() });
  expect(createConsentStore(config).status()).toBe("decided");
});

test("anonymous id kept across decisions and reused from stale cookie", () => {
  const s = createConsentStore(config);
  s.acceptAll();
  const id = s.anonymousId();
  s.rejectAll();
  expect(decodeConsent(raw())?.id).toBe(id);
  put({ ...base, p: "old", t: nowS() });
  expect(createConsentStore(config).anonymousId()).toBe("id1");
});

test("a throwing change listener does not stop the next one nor set()", () => {
  const err = spyOn(console, "error").mockImplementation(() => {});
  const s = createConsentStore(config);
  let called = 0;
  s.on("change", () => {
    throw new Error("boom");
  });
  s.on("change", () => {
    called++;
  });
  expect(() => s.acceptAll()).not.toThrow();
  expect(called).toBe(1);
  expect(String(err.mock.calls[0]?.[0])).toStartWith("[oknod] ");
  err.mockRestore();
});
