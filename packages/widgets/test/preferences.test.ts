import "./dom";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { init, type OknodConfig } from "@oknod/core";
import { mountWidgets } from "../src/banner.ts";
import { holdExit } from "./dom";
import { resetOknod } from "./reset.ts";

const w = window as unknown as Record<string, unknown>;
const cfg: OknodConfig = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  privacyPolicyUrl: "/privacy",
  categories: { analytics: {}, marketing: {} },
  services: [
    { id: "ga", category: "analytics", cookies: ["_ga", "_gid"] },
    { id: "pixel", category: "analytics" },
  ],
  texts: { "service:ga:duration": "13 mois" },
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

const mount = (c: OknodConfig = cfg, v: "banner" | "modal" = "banner") => {
  const o = init(c);
  mountWidgets(o, { variant: v, trigger: false });
  return o;
};
const prefs = () => document.querySelector("oknod-preferences") as HTMLElement;
const dlg = () => prefs().querySelector("dialog") as HTMLDialogElement;
const btn = (label: string) =>
  Array.from(prefs().querySelectorAll("button")).find(
    (b) =>
      b.textContent?.trim() === label || b.getAttribute("aria-label") === label,
  ) as HTMLButtonElement;
const sw = (name: string) => {
  const l = Array.from(prefs().querySelectorAll("label")).find(
    (x) => x.textContent?.trim() === name,
  ) as HTMLLabelElement;
  return document.getElementById(l.htmlFor) as HTMLInputElement;
};
const lastBody = () =>
  JSON.parse(
    (fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit])[1]
      .body as string,
  );
const cancel = (d: Element) =>
  d.dispatchEvent(new Event("cancel", { cancelable: true, bubbles: true }));

test("closed by default, opened by openPreferences", () => {
  const o = mount();
  expect(prefs().querySelector("dialog[open]")).toBeNull();
  o.openPreferences();
  expect(dlg().hasAttribute("open")).toBe(true);
  expect(dlg().querySelector("h2")?.textContent).toBe("Préférences de cookies");
  expect(document.activeElement).toBe(btn("Fermer sans enregistrer"));
});

test("new visitor: no switch checked; necessary has no switch, shows Toujours actifs", () => {
  mount().openPreferences();
  const boxes = Array.from(
    prefs().querySelectorAll<HTMLInputElement>("input[type=checkbox]"),
  );
  expect(boxes).toHaveLength(2);
  for (const b of boxes) {
    expect(b.checked).toBe(false);
    expect(b.getAttribute("role")).toBe("switch");
    expect(b.className).toContain("ok-switch");
  }
  const rows = Array.from(prefs().querySelectorAll(".ok-row"));
  expect(rows.map((r) => r.querySelector(".ok-cat-name")?.textContent)).toEqual(
    ["Nécessaires", "Statistiques", "Marketing"],
  );
  expect(rows[0]?.querySelector("input")).toBeNull();
  expect(rows[0]?.textContent).toContain("Toujours actifs");
  const described = sw("Statistiques").getAttribute("aria-describedby") ?? "";
  expect(document.getElementById(described)?.textContent).toContain(
    "comprendre",
  );
});

test("toggle Statistiques then save: preferences/custom/analytics, closes", () => {
  const o = mount();
  o.openPreferences();
  sw("Statistiques").click();
  btn("Enregistrer mes choix").click();
  const b = lastBody();
  expect(b).toMatchObject({ method: "preferences", action: "custom" });
  expect(b.choices.analytics).toBe(true);
  expect(b.choices.marketing).toBe(false);
  expect(o.getConsent().analytics).toBe(true);
  expect(dlg().hasAttribute("open")).toBe(false);
  expect(document.querySelector("oknod-banner")?.children.length ?? 0).toBe(0);
});

test("refuse all / accept all use method preferences and have identical classes", () => {
  const o = mount();
  o.openPreferences();
  expect(btn("Tout refuser").className).toBe(btn("Tout accepter").className);
  expect(btn("Tout refuser").className).toContain("ok-btn--outline");
  expect(btn("Enregistrer mes choix").className).toContain("ok-btn--primary");
  btn("Tout accepter").click();
  expect(lastBody()).toMatchObject({
    action: "accept_all",
    method: "preferences",
  });
  expect(dlg().hasAttribute("open")).toBe(false);
  resetOknod();
  document.body.innerHTML = "";
  document.cookie = "oknod=; Max-Age=0; Path=/";
  mount().openPreferences();
  btn("Tout refuser").click();
  expect(lastBody()).toMatchObject({
    action: "reject_all",
    method: "preferences",
  });
});

test("Escape and the close button record nothing; focus returns to the opener", () => {
  const o = mount();
  const opener = document.createElement("button");
  document.body.appendChild(opener);
  opener.focus();
  o.openPreferences();
  expect(document.activeElement).not.toBe(opener);
  cancel(dlg());
  expect(dlg().hasAttribute("open")).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(opener);
  o.openPreferences();
  btn("Fermer sans enregistrer").click();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(opener);
  expect(o.status()).toBe("unknown");
});

test("services panel lists id, cookies, duration; none for a category without services", () => {
  mount().openPreferences();
  const rows = Array.from(prefs().querySelectorAll(".ok-cat"));
  const stats = rows.find((r) => r.textContent?.includes("Statistiques"));
  const det = stats?.querySelector("details.ok-services") as HTMLDetailsElement;
  expect(det.querySelector("summary")?.textContent?.trim()).toBe(
    "Voir les 2 services",
  );
  const items = Array.from(det.querySelectorAll("li"));
  expect(items[0]?.textContent).toContain("ga");
  expect(items[0]?.textContent).toContain("_ga, _gid");
  expect(items[0]?.textContent).toContain("13 mois");
  expect(items[1]?.textContent).not.toContain("mois");
  for (const r of rows.filter((x) => x !== stats))
    expect(r.querySelector("details")).toBeNull();
  det.open = true;
  det.dispatchEvent(new Event("toggle"));
  expect(det.querySelector("summary")?.textContent?.trim()).toBe(
    "Masquer les 2 services",
  );
});

test("a single service reads 'Voir le service'", () => {
  mount({
    ...cfg,
    services: [{ id: "ga", category: "analytics" }],
  }).openPreferences();
  expect(prefs().querySelector("summary")?.textContent?.trim()).toBe(
    "Voir le service",
  );
});

test("initial state is re-read from getConsent on every open", () => {
  const o = mount();
  o.set({ analytics: true, marketing: false });
  o.openPreferences();
  expect(sw("Statistiques").checked).toBe(true);
  expect(sw("Marketing").checked).toBe(false);
  cancel(dlg());
  o.set({ analytics: false, marketing: true });
  o.openPreferences();
  expect(sw("Statistiques").checked).toBe(false);
  expect(sw("Marketing").checked).toBe(true);
});

test("from format C: Escape on preferences closes only preferences", () => {
  const o = mount(cfg, "modal");
  const banner = document.querySelector(
    "oknod-banner dialog",
  ) as HTMLDialogElement;
  (
    Array.from(banner.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Choisir par catégorie",
    ) as HTMLButtonElement
  ).click();
  expect(dlg().hasAttribute("open")).toBe(true);
  cancel(dlg());
  expect(dlg().hasAttribute("open")).toBe(false);
  expect(banner.hasAttribute("open")).toBe(true);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(o.status()).toBe("unknown");
});

test("banner ignores its own cancel while preferences is open", () => {
  const o = mount(cfg, "modal");
  const banner = document.querySelector(
    "oknod-banner dialog",
  ) as HTMLDialogElement;
  o.openPreferences();
  cancel(banner);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(banner.hasAttribute("open")).toBe(true);
});

test("save from preferences opened over C removes the banner", () => {
  const o = mount(cfg, "modal");
  o.openPreferences();
  btn("Tout accepter").click();
  expect(document.querySelector("oknod-banner")?.children.length ?? 0).toBe(0);
});

test("reconnecting does not double listeners", () => {
  const o = mount();
  const el = prefs();
  el.remove();
  document.body.appendChild(el);
  o.openPreferences();
  btn("Tout accepter").click();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  el.remove();
  expect(() => o.openPreferences()).not.toThrow();
});

test("config strings are escaped", () => {
  mount({
    ...cfg,
    texts: {
      "cat:analytics": "<img src=x onerror=1>",
      "service:ga:duration": "<b>1</b>",
    },
  }).openPreferences();
  expect(prefs().querySelector("img, b")).toBeNull();
  expect(prefs().textContent).toContain("<img src=x onerror=1>");
});

test("without showModal: aria-modal, Escape keydown closes without saving", () => {
  const proto = HTMLDialogElement.prototype as unknown as {
    showModal?: unknown;
  };
  const real = proto.showModal;
  proto.showModal = undefined;
  try {
    mount().openPreferences();
    expect(dlg().getAttribute("aria-modal")).toBe("true");
    dlg().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(dlg().hasAttribute("open")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    proto.showModal = real;
  }
});

test("service id and cookies are escaped; removing the element closes the dialog and restores focus", () => {
  const o = mount({
    ...cfg,
    services: [
      { id: "<b>x</b>", category: "analytics", cookies: ["<b>c</b>"] },
    ],
  });
  const opener = document.createElement("button");
  document.body.appendChild(opener);
  opener.focus();
  o.openPreferences();
  expect(prefs().querySelector("li b")).toBeNull();
  expect(prefs().querySelector("li")?.textContent).toContain("<b>x</b>");
  expect(prefs().querySelector("li code")?.textContent).toBe("<b>c</b>");
  const d = dlg();
  prefs().remove();
  expect(d.hasAttribute("open")).toBe(false);
  expect(document.activeElement).toBe(opener);
});

test("two <oknod-preferences> open a single modal", () => {
  const o = mount();
  document.body.appendChild(document.createElement("oknod-preferences"));
  o.openPreferences();
  expect(
    document.querySelectorAll("oknod-preferences dialog[open]").length,
  ).toBe(1);
  expect(warn.mock.calls.map((c: unknown[]) => String(c[0]))).toContain(
    "[oknod] oknod-preferences is already on the page: render it once (mountWidgets already inserts banner, preferences and trigger).",
  );
});

test("after a save the focus goes to the trigger when the opener is gone", () => {
  const o = init(cfg);
  mountWidgets(o, { variant: "modal" });
  document
    .querySelector<HTMLButtonElement>("oknod-banner [data-act=custom]")
    ?.click();
  btn("Enregistrer mes choix").click();
  expect(document.activeElement).toBe(
    document.querySelector("oknod-trigger button"),
  );
});

test("exit: a double click or Escape during the exit records one proof; closes after, focus back to the opener", async () => {
  const x = holdExit(1e4);
  try {
    // With the trigger: a second close would send focus there instead of the opener.
    const o = init(cfg);
    mountWidgets(o);
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    o.openPreferences();
    const d = dlg();
    btn("Enregistrer mes choix").click();
    btn("Enregistrer mes choix").click();
    btn("Tout accepter").click();
    cancel(d);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(lastBody().method).toBe("preferences");
    expect(d.open).toBe(true);
    x.finish();
    await new Promise((r) => setTimeout(r, 0));
    expect(d.open).toBe(false);
    // A boolean: a failing toBe on two elements hangs while printing the diff.
    expect(document.activeElement === opener).toBe(true);
  } finally {
    x.restore();
  }
});
