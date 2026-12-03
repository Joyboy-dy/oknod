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
    return page;
  };
  const same = async (
    page: Awaited<ReturnType<typeof open>>,
    width: boolean,
  ) => {
    const [a, b] = await page.$$eval(
      "oknod-banner .ok-actions button",
      (bs, width) =>
        bs
          .filter((x) => /refuser|accepter/.test(x.textContent ?? ""))
          .map((x) => {
            const c = getComputedStyle(x);
            const r = x.getBoundingClientRect();
            return [
              c.backgroundColor,
              c.color,
              c.fontSize,
              c.fontWeight,
              width ? r.width : 0,
              r.height,
            ].join("|");
          }),
      width,
    );
    assert.equal(a, b);
    assert.ok(a);
  };

  // Format A: equal refuse/accept
  let page = await open("banner");
  await same(page, false); // A: content-sized, so width follows the label
  await page.close();

  // Format C: equal buttons, focus trapped, Escape refuses
  page = await open("modal");
  await same(page);
  assert.equal(
    await page.evaluate(() => !!document.querySelector("dialog[open]")),
    true,
  );
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() => !!document.activeElement?.closest("dialog")),
      true,
      `focus escaped the dialog on Tab ${i + 1}`,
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
  assert.equal(
    await page.evaluate(() => document.querySelector("oknod-banner")),
    null,
  );
  await page.close();
  console.log("banner e2e ok");
} finally {
  await browser.close();
}
