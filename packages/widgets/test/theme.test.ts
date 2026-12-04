import "./dom";
import { afterEach, expect, test } from "bun:test";
import { applyTheme, resolveTheme } from "../src/theme.ts";

const root = document.documentElement;
afterEach(() => {
  root.removeAttribute("class");
  root.removeAttribute("style");
  root.removeAttribute("data-theme");
});

test("no variables: light defaults", () => {
  const t = resolveTheme();
  expect(t.bg).toBe("#ffffff");
  expect(t.fg).toBe("#18181b");
  expect(t.primaryFg).toBe("#ffffff");
  expect(t.radius).toBe("10px");
  expect(t.font).toBe("inherit");
});

test("class dark or data-theme dark: dark defaults", () => {
  root.className = "dark";
  expect(resolveTheme().bg).toBe("#18181b");
  root.className = "";
  root.setAttribute("data-theme", "dark");
  expect(resolveTheme().primary).toBe("#fafafa");
});

test("shadcn v3 bare HSL is wrapped, oklch is kept", () => {
  root.style.setProperty("--background", "0 0% 100%");
  root.style.setProperty("--primary", "oklch(0.6 0.1 180)");
  const t = resolveTheme();
  expect(t.bg).toBe("hsl(0 0% 100%)");
  expect(t.primary).toBe("oklch(0.6 0.1 180)");
});

test("--oknod-* beats shadcn names", () => {
  root.style.setProperty("--primary", "#111111");
  root.style.setProperty("--oknod-primary", "#ff0000");
  expect(resolveTheme().primary).toBe("#ff0000");
});

test("applyTheme writes --ok-* including ring", () => {
  const el = document.createElement("div");
  applyTheme(el, resolveTheme());
  for (const k of [
    "bg",
    "fg",
    "muted",
    "border",
    "surface",
    "primary",
    "primary-fg",
    "radius",
    "font",
    "ring",
  ])
    expect(el.style.getPropertyValue(`--ok-${k}`), k).not.toBe("");
  expect(el.style.getPropertyValue("--ok-ring")).toBe("#18181b");
});

test("OS dark only applies when the page declares color-scheme dark", () => {
  const orig = window.matchMedia;
  window.matchMedia = ((q: string) => ({
    matches: q.includes("dark"),
  })) as typeof window.matchMedia;
  try {
    expect(resolveTheme().bg).toBe("#ffffff");
    root.style.setProperty("color-scheme", "light dark");
    expect(resolveTheme().bg).toBe("#18181b");
    root.style.removeProperty("color-scheme");
    const meta = document.createElement("meta");
    meta.name = "color-scheme";
    meta.content = "light dark";
    document.head.append(meta);
    expect(resolveTheme().bg).toBe("#18181b");
    meta.remove();
  } finally {
    window.matchMedia = orig;
  }
});

test("HSL with alpha is wrapped", () => {
  root.style.setProperty("--background", "0 0% 100% / 50%");
  expect(resolveTheme().bg).toBe("hsl(0 0% 100% / 50%)");
});
