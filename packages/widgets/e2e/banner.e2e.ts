import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch } from "./launch.ts";

const out = join(mkdtempSync(join(tmpdir(), "oknod-e2e-")), "bundle.js");
execFileSync(
  "bun",
  [
    "build",
    join(import.meta.dirname, "entry.ts"),
    "--outfile",
    out,
    "--format",
    "iife",
  ],
  { stdio: "pipe" },
);
const bundle = readFileSync(out, "utf8");

type G = {
  oknod: { getConsent(): Record<string, boolean> };
  oknodE2E: {
    init(c: unknown): G["oknod"];
    mountWidgets(o: G["oknod"], opts: object): void;
  };
};

const cfg = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  privacyPolicyUrl: "/privacy",
  categories: { analytics: {}, marketing: {} },
};

const browser = await launch();
try {
  const open = async (variant: string) => {
    const page = await browser.newPage({
      viewport: { width: 1000, height: 700 },
    });
    await page.route("https://oknod.test/**", (r) =>
      r.fulfill({
        contentType: r.request().url().endsWith("/")
          ? "text/html"
          : "application/json",
        body: r.request().url().endsWith("/")
          ? "<!doctype html><title>t</title><body><p>page</p>"
          : "{}",
      }),
    );
    await page.goto("https://oknod.test/");
    await page.addScriptTag({ content: bundle });
    await page.evaluate(
      ([c, v]) => {
        const e = (window as unknown as G).oknodE2E;
        (window as unknown as G).oknod = e.init(c);
        e.mountWidgets((window as unknown as G).oknod, {
          variant: v,
          trigger: false,
        });
      },
      [cfg, variant] as const,
    );
    await page.waitForSelector("oknod-banner button");
    // Measure once the enter animation is over: its transform scales the boxes.
    await page.waitForFunction(
      () =>
        document.querySelector("oknod-banner .ok-root")?.getAnimations()
          .length === 0,
    );
    return page;
  };
  // Firefox lays out sub-pixel widths that differ by ~0.00002px: widths get a tolerance.
  const near = (x: number, y: number, what: string) =>
    assert.ok(Math.abs(x - y) <= 0.5, `${what}: ${x} vs ${y}`);
  const same = async (page: Awaited<ReturnType<typeof open>>) => {
    const [a, b] = await page.$$eval("oknod-banner .ok-actions button", (bs) =>
      bs
        .filter((x) => /refuser|accepter/.test(x.textContent ?? ""))
        .map((x) => {
          const c = getComputedStyle(x);
          const r = x.getBoundingClientRect();
          return {
            look: [
              c.backgroundColor,
              c.color,
              c.fontSize,
              c.fontWeight,
              r.height,
            ].join("|"),
            width: r.width,
          };
        }),
    );
    assert.ok(a && b && a.look);
    assert.equal(a.look, b.look);
    near(a.width, b.width, "refuse and accept widths");
    return `${a.look}|${a.width}`;
  };

  // Format A: equal refuse/accept
  let page = await open("banner");
  console.log("A", await same(page));
  await page.setViewportSize({ width: 375, height: 700 });
  const pos = await page.$$eval("oknod-banner .ok-actions button", (bs) =>
    bs.map((b) => b.getBoundingClientRect()),
  );
  const [cu, re, ac] = pos;
  assert.ok(cu && re && ac);
  assert.ok(cu.top >= re.bottom, "A mobile: Personnaliser sits below");
  assert.ok(cu.width > re.width * 1.8, "A mobile: Personnaliser full width");
  near(re.width, ac.width, "A mobile: refuse and accept widths");
  await page.close();

  page = await open("corner");
  console.log("B", await same(page));
  const [rb, , ob] = await page.$$eval(
    "oknod-banner .ok-actions button",
    (bs) => bs.map((b) => b.getBoundingClientRect()),
  );
  assert.ok(rb && ob && ob.width > rb.width * 1.9, "B outline full width");
  await page.close();

  // Format C: equal buttons, focus trapped, Escape refuses
  page = await open("modal");
  console.log("C", await same(page));
  assert.equal(
    await page.evaluate(() => !!document.querySelector("dialog[open]")),
    true,
  );
  for (const key of ["Tab", "Shift+Tab"])
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press(key);
      assert.equal(
        await page.evaluate(() => !!document.activeElement?.closest("dialog")),
        true,
        `focus escaped the dialog on ${key} ${i + 1}`,
      );
    }
  await page.keyboard.press("Escape");
  assert.equal(
    await page.evaluate(() => document.cookie.includes("oknod=")),
    true,
  );
  assert.equal(
    await page.evaluate(
      () => (window as unknown as G).oknod.getConsent().analytics,
    ),
    false,
  );
  // The refusal is recorded at once; the dialog leaves after its exit animation.
  await page.waitForFunction(
    () => document.querySelector("oknod-banner")?.children.length === 0,
    undefined,
    { timeout: 3000 },
  );
  await page.close();
  console.log("banner e2e ok");
} finally {
  await browser.close();
}
