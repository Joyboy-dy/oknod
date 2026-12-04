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
  services: [
    { id: "ga", category: "analytics", cookies: ["_ga"] },
    { id: "ga4", category: "analytics" },
  ],
};

const browser = await launch();
try {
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
  await page.evaluate((c) => {
    const e = (window as unknown as G).oknodE2E;
    (window as unknown as G).oknod = e.init(c);
    e.mountWidgets((window as unknown as G).oknod, {
      variant: "banner",
      position: "bottom-right",
    });
  }, cfg);
  await page.waitForSelector("oknod-banner [data-act=reject]");
  assert.equal(
    await page.locator("oknod-trigger button").count(),
    0,
    "no trigger before a choice",
  );
  // A keyboard user: WebKit does not focus a clicked button, and a mouse user's focus is left alone.
  await page.focus("oknod-banner [data-act=reject]");
  await page.keyboard.press("Enter");
  const trigger = page.locator("oknod-trigger button");
  await trigger.waitFor({ timeout: 3000 });
  // Measure once the enter animation (fade + scale) is over.
  await page.waitForFunction(
    () =>
      document.querySelector("oknod-trigger .ok-root")?.getAnimations()
        .length === 0,
  );
  const box = await trigger.boundingBox();
  assert.ok(box && box.width >= 44 && box.height >= 44, "44px target");
  assert.ok(box.x > 500, "bottom-right position");
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.matches("button.ok-trigger"),
    ),
    true,
    "focus moves to the trigger once the banner is gone",
  );

  await page.mouse.click(5, 5); // a mouse user now, focus off the trigger
  await trigger.hover();
  assert.equal(
    await page.locator("oknod-trigger [role=tooltip]").isVisible(),
    true,
    "tooltip on hover",
  );
  await page.mouse.move(5, 5);
  // The tooltip fades out (~120 ms) before it is hidden.
  await page
    .locator("oknod-trigger [role=tooltip]")
    .waitFor({ state: "hidden", timeout: 3000 });
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.matches("button.ok-trigger"),
    ),
    true,
    "Tab reaches the trigger",
  );
  assert.equal(
    await page.locator("oknod-trigger [role=tooltip]").isVisible(),
    true,
    "tooltip on keyboard focus",
  );
  await page.keyboard.press("Escape");
  assert.equal(
    await page.locator("oknod-trigger [role=tooltip]").isVisible(),
    false,
    "Escape dismisses the tooltip",
  );
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.matches("button.ok-trigger"),
    ),
    true,
    "the button keeps focus after Escape",
  );

  await trigger.click();
  await page.waitForSelector("oknod-preferences dialog[open]");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => !document.querySelector("oknod-preferences dialog[open]"),
    undefined,
    { timeout: 3000 },
  );
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.classList.contains("ok-trigger"),
    ),
    true,
    "focus returns to the trigger",
  );
  await page.close();
  console.log("trigger e2e ok");
} finally {
  await browser.close();
}
