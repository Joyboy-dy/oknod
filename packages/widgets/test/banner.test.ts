import "./dom";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { init, type Oknod, type OknodConfig } from "@oknod/core";
import { defineWidgets, mountWidgets } from "../src/banner.ts";
import { holdExit } from "./dom";
import { resetOknod } from "./reset.ts";

const w = window as unknown as Record<string, unknown>;
const cfg: OknodConfig = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  privacyPolicyUrl: "/privacy",
  categories: { analytics: {}, marketing: {} },
};
const realFetch = globalThis.fetch;
let fetchMock: ReturnType<typeof mock>;
let warn: ReturnType<typeof spyOn>;
let info: ReturnType<typeof spyOn>;

beforeEach(() => {
  resetOknod();
  document.body.innerHTML = "";
  for (const c of document.cookie.split(";"))
    document.cookie = `${c.split("=")[0]?.trim()}=; Max-Age=0; Path=/`;
  fetchMock = mock(async () => new Response("{}"));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  w.requestIdleCallback = (f: () => void) => {
    f();
    return 0;
  };
  warn = spyOn(console, "warn").mockImplementation(() => {});
  info = spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  resetOknod();
  globalThis.fetch = realFetch;
  warn.mockRestore();
  info.mockRestore();
});

const mount = (
  c: OknodConfig = cfg,
  v: "banner" | "corner" | "modal" = "banner",
  position?: string,
) => {
  const o = init(c);
  mountWidgets(o, { variant: v, position, trigger: false });
  return o;
};
const banner = () => document.querySelector("oknod-banner") as HTMLElement;
const btn = (label: string) =>
  Array.from(banner().querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === label,
  ) as HTMLButtonElement;
const lastBody = () =>
  JSON.parse(
    (fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit])[1]
      .body as string,
  );

test("new visitor sees the banner; a valid cookie renders nothing", () => {
  mount();
  expect(banner().querySelector("button")).not.toBeNull();
  resetOknod();
  document.body.innerHTML = "";
  const o = init(cfg);
  o.acceptAll();
  resetOknod();
  document.body.innerHTML = "";
  mountWidgets(init(cfg), { trigger: false });
  expect(banner()?.children.length ?? 0).toBe(0);
});

for (const v of ["banner", "corner", "modal"] as const) {
  test(`${v}: refuse and accept share the same className, policy link set`, () => {
    mount(cfg, v);
    expect(btn("Tout refuser").className).toBe(btn("Tout accepter").className);
    expect(btn("Tout refuser").className).toContain("ok-btn--primary");
    expect(banner().querySelector("a")?.getAttribute("href")).toBe("/privacy");
  });
  test(`${v}: accept stores consent, sends method banner, removes the banner`, () => {
    const o = mount(cfg, v);
    btn("Tout accepter").click();
    expect(o.getConsent().analytics).toBe(true);
    expect(lastBody().method).toBe("banner");
    expect(banner()?.children.length ?? 0).toBe(0);
  });
}

test("modal: Escape and 'Continuer sans accepter' reject with method banner", () => {
  mount(cfg, "modal");
  const d = banner().querySelector("dialog") as HTMLDialogElement;
  d.dispatchEvent(new Event("cancel", { cancelable: true }));
  expect(lastBody()).toMatchObject({ action: "reject_all", method: "banner" });
  resetOknod();
  document.body.innerHTML = "";
  document.cookie = "oknod=; Max-Age=0; Path=/";
  mount(cfg, "modal");
  btn("Continuer sans accepter").click();
  expect(lastBody()).toMatchObject({ action: "reject_all", method: "banner" });
});

test("modal: Escape keydown also rejects when showModal is missing", () => {
  const proto = HTMLDialogElement.prototype as unknown as {
    showModal?: unknown;
  };
  const real = proto.showModal;
  proto.showModal = undefined;
  try {
    mount(cfg, "modal");
    const d = banner().querySelector("dialog") as HTMLDialogElement;
    expect(d.getAttribute("aria-modal")).toBe("true");
    d.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(lastBody().action).toBe("reject_all");
  } finally {
    proto.showModal = real;
  }
});

test("A and B do not take focus; C focuses its first button", () => {
  for (const v of ["banner", "corner"] as const) {
    mount(cfg, v);
    expect(banner().contains(document.activeElement)).toBe(false);
    resetOknod();
    document.body.innerHTML = "";
  }
  mount(cfg, "modal");
  expect(document.activeElement).toBe(banner().querySelector("button"));
});

test("C: Tab and Shift+Tab move focus in DOM order and wrap, link included", () => {
  mount(cfg, "modal");
  const d = banner().querySelector("dialog") as HTMLDialogElement;
  const stops = Array.from(d.querySelectorAll("button,a"));
  const tab = (shiftKey = false) => {
    const e = new KeyboardEvent("keydown", {
      key: "Tab",
      shiftKey,
      bubbles: true,
      cancelable: true,
    });
    (document.activeElement ?? d).dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    return stops.indexOf(document.activeElement as Element);
  };
  expect(stops.map((x) => x.localName).at(-1)).toBe("a");
  expect(stops.map(() => tab())).toEqual([1, 2, 3, 4, 0]);
  expect(tab(true)).toBe(4);
  expect(tab(true)).toBe(3);
  d.focus();
  expect(tab(true)).toBe(4);
});

test("closing preferences gives focus back to a clicked Personnaliser (WebKit focuses no clicked button)", () => {
  mount();
  btn("Personnaliser").click();
  document
    .querySelector<HTMLButtonElement>("oknod-preferences [data-act=close]")
    ?.click();
  expect(document.activeElement === btn("Personnaliser")).toBe(true);
});

test("A tab order: Personnaliser, Tout refuser, Tout accepter", () => {
  mount();
  expect(
    Array.from(banner().querySelectorAll("button")).map((b) =>
      b.textContent?.trim(),
    ),
  ).toEqual(["Personnaliser", "Tout refuser", "Tout accepter"]);
});

test("B and C order: refuse, accept, then the outline button", () => {
  for (const v of ["corner", "modal"] as const) {
    mount(cfg, v);
    const labels = Array.from(
      banner().querySelectorAll(".ok-actions button"),
    ).map((b) => b.textContent?.trim());
    expect(labels.slice(0, 2)).toEqual(["Tout refuser", "Tout accepter"]);
    expect(labels).toHaveLength(3);
    resetOknod();
    document.body.innerHTML = "";
  }
});

test("Personnaliser emits open-preferences", () => {
  const o = mount();
  const cb = mock(() => {});
  o.on("open-preferences", cb);
  btn("Personnaliser").click();
  expect(cb).toHaveBeenCalledTimes(1);
});

test("config strings are escaped and javascript: URLs are refused", () => {
  mount({
    ...cfg,
    privacyPolicyUrl: "javascript:alert(1)",
    texts: { title: '<img src=x onerror="1">' },
  });
  expect(banner().querySelector("img")).toBeNull();
  expect(banner().textContent).toContain("<img");
  expect(banner().querySelector("a")).toBeNull();
  resetOknod();
  document.body.innerHTML = "";
  mount({ ...cfg, privacyPolicyUrl: 'https://x.test/a"b' });
  expect(banner().querySelector("a")?.getAttribute("href")).toBe(
    'https://x.test/a"b',
  );
});

test("missing privacyPolicyUrl: no link and one warning", () => {
  const { privacyPolicyUrl: _, ...c } = cfg;
  mount(c);
  expect(banner().querySelector("a")).toBeNull();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]?.[0]).toBe(
    "[oknod] privacyPolicyUrl is missing or not a safe URL: set an http(s) or relative URL so the banner can link to your privacy policy.",
  );
});

test("banner empties itself after a change from elsewhere and unsubscribes", () => {
  const o = mount();
  const el = banner();
  o.set({ analytics: true });
  expect(document.querySelector("oknod-banner")?.children.length ?? 0).toBe(0);
  expect(el.isConnected).toBe(true);
  expect(el.children.length).toBe(0);
});

test("mountWidgets: idle fallback, defaults from config.widget, defineWidgets once", () => {
  w.requestIdleCallback = undefined;
  const o = init({ ...cfg, widget: { variant: "corner" } });
  mountWidgets(o);
  expect(document.querySelector("oknod-banner")).toBeNull();
  return new Promise<void>((done) =>
    setTimeout(() => {
      expect(banner().getAttribute("variant")).toBe("corner");
      expect(document.querySelector("oknod-preferences")).not.toBeNull();
      expect(document.querySelector("oknod-trigger")).not.toBeNull();
      expect(document.getElementById("oknod-styles")).not.toBeNull();
      const before = customElements.get("oknod-banner");
      defineWidgets(o as Oknod);
      expect(customElements.get("oknod-banner")).toBe(before);
      done();
    }, 20),
  );
});

test("theme is applied on the widget root", () => {
  mount();
  const root = banner().querySelector(".ok-root") as HTMLElement;
  expect(root.style.getPropertyValue("--ok-primary")).not.toBe("");
});

test("reconnecting the banner does not double the click handler", () => {
  mount();
  const el = banner();
  el.remove();
  document.body.appendChild(el);
  btn("Tout accepter").click();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("mountWidgets twice mounts one of each element", () => {
  const q: (() => void)[] = [];
  w.requestIdleCallback = (f: () => void) => q.push(f);
  const o = init(cfg);
  mountWidgets(o);
  mountWidgets(o);
  for (const f of q) f();
  for (const tag of ["oknod-banner", "oknod-preferences", "oknod-trigger"])
    expect(document.querySelectorAll(tag).length).toBe(1);
});

test("unsafe schemes are rejected and warned", () => {
  for (const u of ["data:text/html,x", "vbscript:x", "java	script:alert(1)"]) {
    resetOknod();
    document.body.innerHTML = "";
    warn.mockClear();
    mount({ ...cfg, privacyPolicyUrl: u });
    expect(banner().querySelector("a"), u).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  }
});

test("category name and description are escaped in C", () => {
  mount(
    {
      ...cfg,
      texts: {
        "cat:analytics": "<img src=x onerror=1>",
        "cat:analytics:desc": "<script>1</script>",
      },
    },
    "modal",
  );
  expect(banner().querySelector("img, script")).toBeNull();
  expect(banner().textContent).toContain("<img src=x onerror=1>");
});

test("a bare <oknod-banner> falls back to config.widget variant", () => {
  const o = init({ ...cfg, widget: { variant: "modal" } });
  defineWidgets(o);
  document.body.appendChild(document.createElement("oknod-banner"));
  expect(banner().querySelector("dialog")).not.toBeNull();
});

test("retention text follows consentMaxAgeDays (banner A and modal C)", () => {
  mount({ ...cfg, consentMaxAgeDays: 30 });
  expect(banner().textContent).toContain("gardé 1 mois.");
  expect(banner().textContent).not.toContain("13 mois");
  resetOknod();
  document.body.innerHTML = "";
  mount(cfg, "modal");
  expect(banner().textContent).toContain("Choix gardé 13 mois.");
  resetOknod();
  document.body.innerHTML = "";
  mount({ ...cfg, locale: "en", consentMaxAgeDays: 30 }, "modal");
  expect(banner().textContent).toContain("Choice kept for 1 month.");
});

test("modal: singular category", () => {
  mount({ ...cfg, categories: { analytics: {} } }, "modal");
  expect(banner().textContent).toContain("pour 1 usage.");
});

test("no optional category: no banner, no trigger, necessary-only preferences, nothing recorded", () => {
  const o = init({ ...cfg, categories: { necessary: {} } });
  mountWidgets(o, { variant: "modal" });
  expect(banner()).toBeNull();
  expect(document.querySelector("oknod-trigger")).toBeNull();
  // A banner placed by hand stays empty; a trigger placed by hand is a deliberate reopen button.
  for (const tag of ["oknod-banner", "oknod-trigger"])
    document.body.appendChild(document.createElement(tag));
  expect(banner().children.length).toBe(0);
  expect(document.querySelector("oknod-trigger button")).not.toBeNull();
  document.querySelector("oknod-trigger")?.remove();
  const prefs = document.querySelector("oknod-preferences") as HTMLElement;
  o.openPreferences();
  const buttons = Array.from(prefs.querySelectorAll("button"));
  expect(buttons.map((b) => [b.textContent, b.className])).toEqual([
    ["Fermer", "ok-btn ok-btn--primary ok-save"],
  ]);
  expect(document.activeElement).toBe(buttons[0] as Element);
  expect(prefs.textContent).toContain(
    "Ce site n'utilise que des cookies nécessaires à son fonctionnement",
  );
  expect(prefs.querySelector("input")).toBeNull();
  expect(prefs.textContent).toContain("Toujours actifs");
  buttons[0]?.click();
  expect(prefs.querySelector("dialog[open]")).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(document.cookie).not.toContain("oknod");
  expect(o.status()).toBe("unknown");
});

test("a second banner or trigger renders nothing and warns once", () => {
  const o = mount();
  const second = document.createElement("oknod-banner");
  document.body.appendChild(second);
  expect(second.children.length).toBe(0);
  document.body.appendChild(document.createElement("oknod-banner"));
  const msgs = warn.mock.calls.map((c: unknown[]) => String(c[0]));
  expect(
    msgs.filter((m: string) => m.includes("oknod-banner is already")),
  ).toEqual([
    "[oknod] oknod-banner is already on the page: render it once (mountWidgets already inserts banner, preferences and trigger).",
  ]);
  o.rejectAll("banner");
  document.body.appendChild(document.createElement("oknod-trigger"));
  document.body.appendChild(document.createElement("oknod-trigger"));
  const trs = Array.from(document.querySelectorAll("oknod-trigger"));
  expect(trs.map((x) => x.children.length)).toEqual([1, 0]);
});

test("modal closed by a choice sends focus to the trigger when the opener is gone", async () => {
  const o = init(cfg);
  mountWidgets(o, { variant: "modal" });
  banner().querySelector<HTMLButtonElement>("[data-act=accept]")?.click();
  expect(o.status()).toBe("decided");
  await Promise.resolve();
  expect(document.activeElement).toBe(
    document.querySelector("oknod-trigger button"),
  );
});

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test("exit removes immediately without the Web Animations API", () => {
  const proto = Element.prototype as unknown as { getAnimations?: unknown };
  const real = proto.getAnimations;
  proto.getAnimations = undefined;
  try {
    for (const v of ["banner", "corner", "modal"] as const) {
      resetOknod();
      document.body.innerHTML = "";
      document.cookie = "oknod=; Max-Age=0; Path=/";
      mount(cfg, v);
      btn("Tout accepter").click();
      expect(banner().children.length, v).toBe(0);
    }
  } finally {
    proto.getAnimations = real;
  }
});

test("A exit: choice recorded at once, bar inert until the animation ends, no double proof", async () => {
  const x = holdExit(1e4);
  try {
    const o = mount();
    btn("Tout accepter").click();
    btn("Tout accepter").click();
    btn("Tout refuser").click();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(o.getConsent().analytics).toBe(true);
    const root = banner().firstElementChild as HTMLElement;
    expect(root.classList.contains("ok-out")).toBe(true);
    expect(root.inert).toBe(true);
    x.finish();
    await tick();
    expect(banner().children.length).toBe(0);
  } finally {
    x.restore();
  }
});

test("C exit: Escape refuses at once; Escape or a click during the exit records nothing; closes after, focus to the trigger", async () => {
  const x = holdExit(20);
  try {
    const o = init(cfg);
    mountWidgets(o, { variant: "modal" });
    const d = banner().querySelector("dialog") as HTMLDialogElement;
    const first = banner().querySelector("button");
    const cancel = () =>
      d.dispatchEvent(new Event("cancel", { cancelable: true }));
    cancel();
    expect(lastBody()).toMatchObject({
      action: "reject_all",
      method: "banner",
    });
    cancel();
    btn("Tout accepter").click();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(d.open).toBe(true);
    expect(document.activeElement).toBe(first);
    await tick(160); // nothing finishes the animation: the timeout fallback (20 + 100 ms) must
    expect(d.open).toBe(false);
    expect(banner().children.length).toBe(0);
    expect(document.activeElement).toBe(
      document.querySelector("oknod-trigger button"),
    );
  } finally {
    x.restore();
  }
});
