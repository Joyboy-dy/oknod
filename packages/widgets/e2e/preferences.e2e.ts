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
      variant: "modal",
      trigger: false,
    });
  }, cfg);
  await page.waitForSelector("oknod-banner dialog[open]");
  const prefsOpen = () =>
    page.evaluate(
      () => !!document.querySelector("oknod-preferences dialog[open]"),
    );
  const bannerOpen = () =>
    page.evaluate(() => !!document.querySelector("oknod-banner dialog[open]"));
  const hasCookie = () =>
    page.evaluate(() => document.cookie.includes("oknod="));

  // Open from C with a real click, one Escape closes only preferences.
  await page.click("text=Choisir par catégorie");
  assert.equal(await prefsOpen(), true);
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.getAttribute("aria-label"),
    ),
    "Fermer sans enregistrer",
  );
  const sumIs = (text: string) =>
    page.waitForFunction(
      (x) =>
        document
          .querySelector("oknod-preferences summary")
          ?.textContent?.trim() === x,
      text,
      { timeout: 3000 },
    );
  await sumIs("Voir les 2 services");
  await page.click("oknod-preferences summary");
  await sumIs("Masquer les 2 services");
  await page.click("oknod-preferences summary");
  await sumIs("Voir les 2 services");
  // The dialog must not be blanked after opening: short poll, not a fixed wait.
  await page.waitForFunction(
    () =>
      !!document.querySelector("oknod-preferences dialog[open] h2")
        ?.textContent,
    undefined,
    { timeout: 1000 },
  );
  await page.keyboard.press("Escape");
  // Closed after the exit animation: wait for it, never a fixed delay.
  const prefsClosed = () =>
    page.waitForFunction(
      () => !document.querySelector("oknod-preferences dialog[open]"),
      undefined,
      { timeout: 3000 },
    );
  await prefsClosed();
  assert.equal(await bannerOpen(), true, "C stays open");
  assert.equal(await hasCookie(), false, "nothing recorded");
  assert.equal(
    await page.evaluate(() => document.activeElement?.textContent?.trim()),
    "Choisir par catégorie",
    "focus returns to the opener",
  );

  // Reopen: Tab stays inside, then toggle with Space and save.
  await page.click("text=Choisir par catégorie");
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(
        () => !!document.activeElement?.closest("oknod-preferences dialog"),
      ),
      true,
      `focus escaped preferences on Tab ${i + 1}`,
    );
  }
  await page.locator("input[data-cat=analytics]").focus();
  await page.keyboard.press("Space");
  assert.equal(
    await page.locator("input[data-cat=analytics]").isChecked(),
    true,
  );
  await page.click("text=Enregistrer mes choix");
  assert.equal(await hasCookie(), true);
  assert.equal(
    await page.evaluate(
      () => (window as unknown as G).oknod.getConsent().analytics,
    ),
    true,
  );
  await page.waitForFunction(
    () => document.querySelector("oknod-banner")?.children.length === 0,
    undefined,
    { timeout: 3000 },
  );
  await prefsClosed();
  await page.close();
  console.log("preferences e2e ok");
} finally {
  await browser.close();
}
