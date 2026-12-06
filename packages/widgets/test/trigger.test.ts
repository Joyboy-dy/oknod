import "./dom";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { init, type OknodConfig } from "@oknod/core";
import { mountWidgets } from "../src/banner.ts";
import { refocus } from "../src/dom.ts";
import { CSS } from "../src/styles.ts";
import { resetOknod } from "./reset.ts";

const w = window as unknown as Record<string, unknown>;
const cfg: OknodConfig = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  privacyPolicyUrl: "/privacy",
  categories: { analytics: {} },
  services: [{ id: "ga", category: "analytics" }],
};
const realFetch = globalThis.fetch;
let info: ReturnType<typeof spyOn>;

beforeEach(() => {
  resetOknod();
  document.body.innerHTML = "";
  for (const c of document.cookie.split(";"))
    document.cookie = `${c.split("=")[0]?.trim()}=; Max-Age=0; Path=/`;
  globalThis.fetch = mock(
    async () => new Response("{}"),
  ) as unknown as typeof fetch;
  w.requestIdleCallback = (f: () => void) => {
    f();
    return 0;
  };
  info = spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  resetOknod();
  globalThis.fetch = realFetch;
  info.mockRestore();
});

const mount = (position?: string) => {
  const o = init(cfg);
  mountWidgets(o, { position });
  return o;
};
const trig = () => document.querySelector("oknod-trigger") as HTMLElement;
const button = () => trig().querySelector("button") as HTMLButtonElement;

test("hidden for a new visitor: nothing rendered, no focusable element", () => {
  mount();
  expect(trig()).not.toBeNull();
  expect(trig().querySelector("button")).toBeNull();
});

test("appears right after the first choice, with aria-label and a described tooltip", () => {
  const o = mount();
  o.rejectAll("banner");
  expect(button().getAttribute("aria-label")).toBe("Gérer les cookies");
  expect(button().type).toBe("button");
  const tip = trig().querySelector("[role=tooltip]") as HTMLElement;
  expect(tip.textContent).toBe("Gérer les cookies");
  expect(tip.id).not.toBe("");
  expect(button().getAttribute("aria-describedby")).toBe(tip.id);
});

test("visible at once for a returning visitor, without the enter animation", () => {
  init(cfg).acceptAll("banner");
  resetOknod();
  mount();
  expect(button()).not.toBeNull();
  expect(trig().firstElementChild?.classList.contains("ok-in")).toBe(false);
});

test("animates in only when it appears after a choice", () => {
  mount().rejectAll("banner");
  expect(trig().firstElementChild?.classList.contains("ok-in")).toBe(true);
  expect(CSS).toMatch(
    /\.ok-root\.ok-trigger-box\.ok-in\{animation:oknod-in var\(--ok-enter\)\}/,
  );
  expect(CSS).not.toMatch(/\.ok-trigger-box\{[^}]*animation/);
});

test("refocus skips an opener that is leaving and focuses the trigger", () => {
  mount().rejectAll("banner");
  const leaving = document.createElement("div");
  leaving.className = "ok-out";
  leaving.innerHTML = "<button>x</button>";
  document.body.appendChild(leaving);
  refocus(leaving.querySelector("button"));
  expect(document.activeElement === button()).toBe(true);
});

test("click opens preferences", () => {
  const o = mount();
  o.rejectAll("banner");
  const cb = mock(() => {});
  o.on("open-preferences", cb);
  button().click();
  expect(cb).toHaveBeenCalledTimes(1);
});

test("position: bottom-right only when asked, bottom-left otherwise", () => {
  const o = mount("bottom-right");
  o.acceptAll("banner");
  expect(
    trig().firstElementChild?.classList.contains("ok-trigger-box--right"),
  ).toBe(true);
  resetOknod();
  document.body.innerHTML = "";
  mount("top").acceptAll("banner");
  expect(
    trig().firstElementChild?.classList.contains("ok-trigger-box--right"),
  ).toBe(false);
});

test("reconnect does not double the click listener or the subscription", () => {
  const o = mount();
  const el = trig();
  el.remove();
  document.body.appendChild(el);
  el.remove();
  document.body.appendChild(el);
  o.rejectAll("banner");
  const cb = mock(() => {});
  o.on("open-preferences", cb);
  button().click();
  expect(cb).toHaveBeenCalledTimes(1);
  expect(el.querySelectorAll("button").length).toBe(1);
});

test("a later change keeps the same button, so focus restore still works", () => {
  const o = mount();
  o.rejectAll("banner");
  const b = button();
  o.acceptAll("preferences");
  expect(button()).toBe(b);
});

test("CSS: fixed trigger under the dialogs, tooltip on hover and focus-visible only", () => {
  expect(CSS).toMatch(
    /\.ok-root\.ok-trigger-box\{position:fixed;[^}]*bottom:20px;left:20px/,
  );
  expect(CSS).toContain(".ok-trigger-box--right");
  expect(CSS).toMatch(
    /\.ok-root \.ok-trigger\{[^}]*border:1px solid var\(--ok-border\)/,
  );
  expect(CSS).toContain("box-shadow:0 4px 14px rgba(0,0,0,.10)");
  // Hidden by visibility, not display, so it can fade out; [hidden] (Escape) still removes it at once.
  expect(CSS).toMatch(
    /\.ok-root\.ok-trigger-box \.ok-tip\{[^}]*visibility:hidden;opacity:0/,
  );
  expect(CSS).toContain(".ok-trigger:focus-visible+.ok-tip");
  expect(CSS).toContain(".ok-trigger:hover+.ok-tip");
  const z = Number(CSS.match(/\.ok-trigger-box\{[^}]*z-index:(\d+)/)?.[1]);
  expect(z).toBeGreaterThan(0);
  expect(z).toBeLessThan(2147483000);
});

test("Escape hides the tooltip while the button keeps focus; leaving shows it again", () => {
  const o = mount();
  o.rejectAll("banner");
  const tip = trig().querySelector("[role=tooltip]") as HTMLElement;
  button().focus();
  button().dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  expect(tip.hidden).toBe(true);
  expect(document.activeElement).toBe(button());
  button().dispatchEvent(new Event("focusout", { bubbles: true }));
  expect(tip.hidden).toBe(false);
  expect(CSS).toContain(".ok-trigger:focus-visible+.ok-tip:not([hidden])");
});

test("no tracker: no trigger by default; trigger: true shows it at once and it opens the notice", () => {
  const none = { ...cfg, categories: {}, services: [] };
  mountWidgets(init(none));
  expect(trig()).toBeNull();
  document.body.innerHTML = "";
  resetOknod();
  const o = init(none);
  const open = spyOn(o, "openPreferences");
  mountWidgets(o, { trigger: true });
  expect(o.status()).not.toBe("decided");
  button().click();
  expect(open).toHaveBeenCalledTimes(1);
});
