import "./dom";
import { expect, test } from "bun:test";
import { CSS, injectStyles } from "../src/styles.ts";

test("injectStyles twice leaves one #oknod-styles", () => {
  injectStyles();
  injectStyles();
  expect(document.querySelectorAll("style#oknod-styles").length).toBe(1);
});

test("CSS has the primary button and every selector is under .ok-root", () => {
  expect(CSS).toContain(".ok-root .ok-btn--primary");
  const flat = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  // selector lists: text before each "{" that is not an at-rule or keyframe step
  for (const m of flat.matchAll(/(^|[}{])\s*([^{}@]+)\{/g)) {
    for (const sel of (m[2] ?? "").split(/,(?![^(]*\))/).map((s) => s.trim())) {
      if (!sel || /^(from|to|\d+%)$/.test(sel)) continue;
      expect(sel.startsWith(".ok-root"), sel).toBe(true);
    }
  }
});

test("CSS honours the spec values", () => {
  expect(CSS).toContain("rgba(9,9,11,.45)");
  expect(CSS).toContain("calc(var(--ok-radius) + 6px)");
  expect(CSS).toContain("calc(var(--ok-radius) + 8px)");
  expect(CSS).toMatch(/all:\s*revert/);
  expect(CSS).toContain("prefers-reduced-motion:reduce");
  expect(CSS).toContain("focus-visible");
});

test("CSS avoids pitfalls: font shorthand with var(), structural selectors on buttons", () => {
  expect(CSS).not.toMatch(/(^|[;{])font:[^;}]*var\(/);
  expect(CSS).toMatch(/\.ok-btn\{box-sizing:border-box/);
  expect(CSS).not.toMatch(
    /\.ok-btn[^{]*:(first|last|nth)-child|:(first|last|nth)-child[^{]*\.ok-btn/,
  );
});

test("CSS styles the preferences dialog: 600px, 720px max, scrolling body, footer, mobile columns", () => {
  expect(CSS).toContain("min(600px,calc(100vw - 32px))");
  expect(CSS).toContain("min(720px,calc(100vh - 32px))");
  expect(CSS).toMatch(/\.ok-prefs-body\{[^}]*overflow-y:auto/);
  expect(CSS).toMatch(/\.ok-dialog--p\[open\]\{display:flex/);
  expect(CSS).toMatch(/\.ok-prefs-foot\{[^}]*border-top/);
  expect(CSS).toMatch(/\.ok-services li\{display:grid;grid-template-columns/);
  expect(CSS).toMatch(
    /max-width:479px\)\{[^@]*\.ok-prefs-foot\{display:grid;grid-template-columns:1fr 1fr\}/,
  );
});

test("close icon button grows to 48px on mobile", () => {
  expect(CSS).toMatch(
    /max-width:479px\)\{[^@]*\.ok-icon-btn\{width:48px;height:48px\}/,
  );
});

test("motion: shared host-tunable timings, opacity and transform only, nothing under reduced motion", () => {
  expect(CSS).toContain(
    "--ok-enter:var(--oknod-enter,.2s cubic-bezier(.16,1,.3,1))",
  );
  expect(CSS).toContain(
    "--ok-exit:var(--oknod-exit,.14s cubic-bezier(.4,0,1,1))",
  );
  for (const k of CSS.matchAll(/@keyframes [\w-]+\{(.*?)\}\}/g))
    for (const p of (k[1] ?? "").matchAll(/([a-z-]+):/g))
      expect(["opacity", "transform"]).toContain(p[1] as string);
  expect(CSS).toMatch(
    /\.ok-root\.ok-out\{animation:oknod-out var\(--ok-exit\)/,
  );
  expect(CSS).toContain(
    "prefers-reduced-motion:reduce){.ok-root,.ok-root *,.ok-root *::before,.ok-root *::after{transition:none!important;animation:none!important}.ok-root::backdrop{animation:none!important}.ok-root :is(.ok-btn,.ok-icon-btn):active{transform:none}}",
  );
  // Older engines do not let ::backdrop inherit the timings from the dialog.
  expect(CSS).toMatch(
    /\.ok-dialog::backdrop\{[^}]*--ok-enter:var\(--oknod-enter,[^}]*--ok-exit:var\(--oknod-exit,/,
  );
  // Buttons share the 150 ms of the switch and chevron.
  expect(CSS).toMatch(/\.ok-btn\{[^}]*transition:[^}]*transform \.15s\}/);
  expect(CSS).toMatch(/\.ok-icon-btn\{[^}]*transition:[^}]*transform \.15s\}/);
});
