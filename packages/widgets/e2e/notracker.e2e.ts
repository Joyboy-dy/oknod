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
  oknod: { openPreferences(): void };
  oknodE2E: {
    init(c: unknown): G["oknod"];
    mountWidgets(o: G["oknod"], opts: object): void;
  };
};

// A site with no tracker: only the necessary category.
const cfg = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  privacyPolicyUrl: "/privacy",
  categories: { necessary: {} },
};

const browser = await launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 700 },
  });
  const api: string[] = [];
  await page.route("https://oknod.test/**", (r) => {
    const url = r.request().url();
    if (url.includes("/api")) api.push(url);
    return r.fulfill({
      contentType: url.endsWith("/") ? "text/html" : "application/json",
      body: url.endsWith("/")
        ? "<!doctype html><title>t</title><body><p>page</p>"
        : "{}",
    });
  });
  await page.goto("https://oknod.test/");
  await page.addScriptTag({ content: bundle });
  await page.evaluate((c) => {
    const e = (window as unknown as G).oknodE2E;
    (window as unknown as G).oknod = e.init(c);
    e.mountWidgets((window as unknown as G).oknod, { variant: "modal" });
  }, cfg);
  await page.waitForSelector("oknod-preferences", { state: "attached" });
  assert.equal(await page.locator("oknod-banner").count(), 0, "no banner");
  assert.equal(await page.locator("oknod-trigger").count(), 0, "no trigger");

  await page.evaluate(() => (window as unknown as G).oknod.openPreferences());
  await page.waitForSelector("oknod-preferences dialog[open]");
  const buttons = page.locator("oknod-preferences dialog button");
  assert.equal(await buttons.count(), 1, "a single button");
  assert.equal(
    (await buttons.first().textContent())?.trim(),
    "Fermer sans enregistrer",
  );
  assert.equal(
    await buttons
      .first()
      .evaluate((b) => b.classList.contains("ok-btn--primary")),
    true,
    "the close button is primary",
  );
  assert.equal(
    await page.evaluate(() =>
      document.activeElement?.matches("oknod-preferences button"),
    ),
    true,
    "focus is on the close button",
  );
  assert.match(
    (await page.locator("oknod-preferences dialog").textContent()) ?? "",
    /n'utilise que des cookies nécessaires à son fonctionnement/,
  );
  assert.equal(
    await page.locator("oknod-preferences input").count(),
    0,
    "no switch",
  );

  await buttons.first().click();
  await page.waitForFunction(
    () => !document.querySelector("oknod-preferences dialog[open]"),
    undefined,
    { timeout: 3000 },
  );
  // Escape closes it too.
  await page.evaluate(() => (window as unknown as G).oknod.openPreferences());
  await page.waitForSelector("oknod-preferences dialog[open]");
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => !document.querySelector("oknod-preferences dialog[open]"),
    undefined,
    { timeout: 3000 },
  );
  assert.deepEqual(api, [], "nothing sent to the server");
  const cookies = await page.context().cookies();
  assert.equal(
    cookies.some((c) => c.name === "oknod"),
    false,
    "no consent cookie",
  );
  await page.close();
  console.log("no-tracker e2e ok");
} finally {
  await browser.close();
}
