import "./dom.ts";
import { beforeEach, expect, test } from "bun:test";
import { normalizeConfig } from "../src/config.ts";
import { activateScripts, deleteCookies, onCategory } from "../src/gate.ts";
import { createConsentStore } from "../src/state.ts";

const w = window as unknown as Record<string, unknown>;
const config = normalizeConfig({
  cookiePolicyVersion: "1",
  categories: { analytics: {} },
});

beforeEach(() => {
  document.body.innerHTML = "";
  for (const c of document.cookie.split(";"))
    document.cookie = `${c.split("=")[0]?.trim()}=; Max-Age=0; Path=/`;
  w.__a = undefined;
});

test("activateScripts swaps granted blocked scripts, once", () => {
  document.body.innerHTML = `<script type="text/plain" data-oknod="analytics" src="/a.js" async defer>window.__a=1</script>`;
  expect(activateScripts({ analytics: false })).toBe(0);
  expect(w.__a).toBeUndefined();
  expect(activateScripts({ analytics: true })).toBe(1);
  const s = document.querySelector("script") as HTMLScriptElement;
  expect(s.getAttribute("type")).toBeNull();
  expect(s.getAttribute("src")).toBe("/a.js");
  expect(s.hasAttribute("async") && s.hasAttribute("defer")).toBe(true);
  expect(s.text).toBe("window.__a=1");
  expect(activateScripts({ analytics: true })).toBe(0);
});

test("activateScripts runs inline code and honours data-oknod-type", () => {
  document.body.innerHTML = `<script type="text/plain" data-oknod="analytics">window.__a=1</script><script type="text/plain" data-oknod="analytics" data-oknod-type="module"></script>`;
  activateScripts({ analytics: true });
  expect(w.__a).toBe(1);
  expect(document.querySelectorAll("script")[1]?.getAttribute("type")).toBe(
    "module",
  );
});

test("onCategory fires now if granted, else once on grant", () => {
  const store = createConsentStore(config);
  let n = 0;
  onCategory(store, "analytics", () => n++);
  expect(n).toBe(0);
  store.acceptAll();
  store.rejectAll();
  store.acceptAll();
  expect(n).toBe(1);
  onCategory(store, "analytics", () => n++);
  expect(n).toBe(2);
});

test("deleteCookies handles exact, wildcard, and spares oknod", () => {
  for (const c of ["_ga=1", "_ga_ABC=1", "oknod=x", "session=1"])
    document.cookie = `${c}; Path=/`;
  deleteCookies(["_ga", "_ga_*", "oknod", "oknod*"]);
  expect(document.cookie).toContain("oknod=x");
  expect(document.cookie).toContain("session=1");
  // happy-dom leaves an empty-valued cookie on Max-Age=0 without Domain; browsers drop it
  expect(document.cookie).not.toMatch(/_gaw*=[^;]/);
});
