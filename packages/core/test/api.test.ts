import "./dom.ts";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { normalizeConfig } from "../src/config.ts";
import { startDevWatch } from "../src/dev.ts";
import { init } from "../src/index.ts";
import { resetOknod } from "./reset.ts";

const w = window as unknown as Record<string, unknown>;
const base = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  categories: { analytics: {} },
  services: [
    {
      id: "ga",
      category: "analytics",
      cookies: ["_ga*"],
      googleConsentMode: ["analytics_storage" as const],
    },
  ],
};
let fetchMock: ReturnType<typeof mock>;
let info: ReturnType<typeof spyOn>;
const realFetch = globalThis.fetch;
const reset = resetOknod;
beforeEach(() => {
  reset();
  document.body.innerHTML = "";
  for (const c of document.cookie.split(";"))
    document.cookie = `${c.split("=")[0]?.trim()}=; Max-Age=0; Path=/`;
  sessionStorage.clear();
  w.__a = undefined;
  w.gtag = undefined;
  fetchMock = mock(async () => {
    throw new Error("offline");
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  info = spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  reset();
  globalThis.fetch = realFetch;
  info.mockRestore();
});

test("acceptAll writes the cookie, activates scripts and updates gtag even if fetch rejects", () => {
  document.body.innerHTML = `<script type="text/plain" data-oknod="analytics">window.__a=1</script>`;
  const gtag = mock(() => {});
  w.gtag = gtag;
  init(base).acceptAll();
  expect(document.cookie).toContain("oknod=");
  expect(w.__a).toBe(1);
  expect(gtag).toHaveBeenCalledWith(
    "consent",
    "update",
    expect.objectContaining({ analytics_storage: "granted" }),
  );
});

test("withdrawal deletes cookies; reload only if reloadOnWithdraw", async () => {
  const reload = mock(() => {});
  Object.defineProperty(window.location, "reload", {
    value: reload,
    configurable: true,
  });
  const o = init(base);
  o.acceptAll();
  document.cookie = "_ga_X=1; Path=/";
  o.rejectAll();
  await Bun.sleep(5); // happy-dom: Max-Age=0 is not yet expired within the same ms
  expect(document.cookie).not.toContain("_ga_X");
  expect(reload).not.toHaveBeenCalled();
  reset();
  const o2 = init({ ...base, reloadOnWithdraw: true });
  o2.acceptAll();
  o2.rejectAll();
  expect(reload).toHaveBeenCalledTimes(1);
});

test("no endpoint: one console.info, no fetch", () => {
  const { endpoint: _, ...c } = base;
  init(c).acceptAll();
  expect(info).toHaveBeenCalledTimes(1);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("init flushes the queue at start", () => {
  sessionStorage.setItem(
    "oknod:queue",
    JSON.stringify([{ p: { anonymousId: "a" }, attempts: 1 }]),
  );
  init(base);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("on() routes change, open-preferences and categories", () => {
  const o = init(base);
  const ch = mock(() => {});
  const op = mock(() => {});
  const an = mock(() => {});
  const offs = [
    o.on("change", ch),
    o.on("open-preferences", op),
    o.on("analytics", an),
  ];
  o.openPreferences();
  o.acceptAll();
  expect([
    ch.mock.calls.length,
    op.mock.calls.length,
    an.mock.calls.length,
  ]).toEqual([1, 1, 1]);
  for (const off of offs) expect(typeof off).toBe("function");
});

test("identify posts with credentials and never throws", async () => {
  await init(base).identify();
  const [url, opts] = fetchMock.mock.calls.at(-1) as unknown as [
    string,
    RequestInit,
  ];
  expect(url).toBe("/api/identify");
  expect(opts.credentials).toBe("include");
  expect(opts.headers).toEqual({ "content-type": "application/json" });
  expect(opts.body).toBe("{}");
});

test("reject after a policy change still deletes tracker cookies", async () => {
  init(base).acceptAll();
  reset();
  const o = init({ ...base, cookiePolicyVersion: "2" }); // old consent is outdated: all false
  expect(o.status()).toBe("unknown");
  document.cookie = "_ga_X=1; Path=/";
  o.rejectAll();
  await Bun.sleep(5);
  expect(document.cookie).not.toContain("_ga_X");
});

test("reloadOnWithdraw persists the proof in the queue before reloading", () => {
  Object.defineProperty(window.location, "reload", {
    value: () => {},
    configurable: true,
  });
  const o = init({ ...base, reloadOnWithdraw: true });
  o.acceptAll();
  fetchMock.mockClear();
  sessionStorage.clear();
  o.rejectAll();
  const q = JSON.parse(sessionStorage.getItem("oknod:queue") ?? "[]");
  expect(q.map((i: { p: { action: string } }) => i.p.action)).toEqual([
    "reject_all",
  ]);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("returning visitor: valid consent cookie activates scripts and updates gtag at init", () => {
  init(base).acceptAll();
  document.body.innerHTML = `<script type="text/plain" data-oknod="analytics">window.__a=2</script>`;
  const gtag = mock(() => {});
  w.gtag = gtag;
  reset();
  init(base);
  expect(w.__a).toBe(2);
  expect(gtag).toHaveBeenCalledWith(
    "consent",
    "update",
    expect.objectContaining({ analytics_storage: "granted" }),
  );
});

test("startDevWatch warns once per undeclared cookie and for foreign scripts", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const stop = startDevWatch(normalizeConfig(base), 10);
  document.cookie = "_hj=1; Path=/";
  document.cookie = "_ga_ok=1; Path=/";
  const s = document.createElement("script");
  s.type = "text/plain"; // keeps happy-dom from fetching
  s.src = "https://cdn.other.com/x.js";
  document.body.append(s);
  await new Promise((r) => setTimeout(r, 60));
  stop();
  const msgs = warn.mock.calls.map((c) => String(c[0]));
  warn.mockRestore();
  expect(
    msgs.filter((m) => m.includes("_hj") && m.includes("services[].cookies"))
      .length,
  ).toBe(1);
  expect(msgs.every((m) => m.startsWith("[oknod] "))).toBe(true);
  expect(msgs.some((m) => m.includes("_ga_ok"))).toBe(false);
  expect(msgs.some((m) => m.includes("cdn.other.com"))).toBe(true);
});

test("init sends the expected payload; method is carried through", async () => {
  const f = mock(async () => new Response("", { status: 200 }));
  globalThis.fetch = f as unknown as typeof fetch;
  init({ ...base, locale: "en" }).acceptAll("banner");
  const call = (f.mock.calls as unknown as [string, RequestInit][]).find((c) =>
    c[0].endsWith("/consent"),
  ) as [string, RequestInit];
  const body = JSON.parse(String(call[1].body));
  const id = document.cookie.match(/oknod=([^;]+)/)?.[1] ?? "";
  expect(JSON.parse(atob(id)).id).toBe(body.anonymousId);
  expect(body).toEqual({
    anonymousId: body.anonymousId,
    action: "accept_all",
    method: "banner",
    choices: { necessary: true, analytics: true },
    policyVersion: "1",
    locale: "en",
  });
});

test("init is idempotent: same instance and store, one warning, one proof sent", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  fetchMock = mock(async () => new Response("", { status: 200 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  const a = init(base);
  const b = init(base);
  expect(b).toBe(a);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]?.[0]).toBe(
    "[oknod] init() was called again and the new config was ignored: the first instance is reused; call init() once at app start, or reload the page to apply config changes.",
  );
  a.acceptAll();
  await Promise.resolve();
  expect(b.getConsent().analytics).toBe(true);
  const posts = fetchMock.mock.calls.filter((c) =>
    String(c[0]).endsWith("/consent"),
  );
  expect(posts.length).toBe(1);
  warn.mockRestore();
});

test("oknod.config is the normalized config", () => {
  expect(init(base).config.categories.necessary?.required).toBe(true);
});

test("openPreferences warns once per call when nothing listens", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const o = init(base);
  o.openPreferences();
  expect(warn).toHaveBeenCalledWith(
    "[oknod] openPreferences() found no preferences dialog: add <CookiePreferences/> (React) or <oknod-preferences>, or call mountWidgets().",
  );
  warn.mockClear();
  const off = o.on("open-preferences", () => {});
  o.openPreferences();
  expect(warn).not.toHaveBeenCalled();
  off();
  warn.mockRestore();
});
