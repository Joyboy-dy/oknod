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
  posts: number;
  oknod: { getConsent(): Record<string, boolean>; openPreferences(): void };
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
  services: [{ id: "ga", category: "analytics", cookies: ["_ga"] }],
};

const browser = await launch();
try {
  const open = async (variant: string, reducedMotion = "no-preference") => {
    const page = await browser.newPage({
      viewport: { width: 1000, height: 700 },
      reducedMotion: reducedMotion as "reduce" | "no-preference",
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
        const w = window as unknown as G;
        // Count proofs as they are sent: core keeps the fetch it finds at init.
        const f = window.fetch;
        w.posts = 0;
        window.fetch = ((u: RequestInfo | URL, i?: RequestInit) => {
          if (i?.method === "POST") w.posts++;
          return f(u, i);
        }) as typeof fetch;
        w.oknod = w.oknodE2E.init(c);
        w.oknodE2E.mountWidgets(w.oknod, { variant: v });
      },
      [cfg, variant] as const,
    );
    await page.waitForSelector("oknod-banner button");
    return page;
  };
  type Page = Awaited<ReturnType<typeof open>>;
  const anim = (page: Page, sel: string, pseudo: string | null = null) =>
    page.$eval(sel, (e, p) => getComputedStyle(e, p).animationName, pseudo);
  const gone = (page: Page, sel: string) =>
    page.waitForFunction(
      (s) => !document.querySelector(s),
      sel,
      // Exit is ~140 ms; the bound only catches a widget that never leaves.
      { timeout: 3000 },
    );
  const onTrigger = (page: Page) =>
    page.evaluate(() => !!document.activeElement?.matches("button.ok-trigger"));

  // C: panel and backdrop animate in. A choice is recorded at once; the dialog
  // stays for its exit (clicks and Escape meanwhile record nothing), then leaves.
  // Engines differ on getComputedStyle(el, "::backdrop"): checked on Chromium only.
  const chromium = (process.env.OKNOD_BROWSER ?? "chromium") === "chromium";
  let page = await open("modal");
  assert.equal(await anim(page, "oknod-banner dialog"), "oknod-in");
  if (chromium)
    assert.equal(
      await anim(page, "oknod-banner dialog", "::backdrop"),
      "oknod-in",
      "backdrop fades in",
    );
  assert.deepEqual(
    await page.evaluate(() => {
      const d = document.querySelector(
        "oknod-banner dialog",
      ) as HTMLDialogElement;
      const press = (a: string) =>
        d
          .querySelector<HTMLButtonElement>(`.ok-actions [data-act=${a}]`)
          ?.click();
      press("accept");
      press("accept");
      press("reject");
      d.dispatchEvent(new Event("cancel", { cancelable: true }));
      return {
        cookie: document.cookie.includes("oknod="),
        open: d.open,
        anim: getComputedStyle(d).animationName,
        posts: (window as unknown as G).posts,
      };
    }),
    { cookie: true, open: true, anim: "oknod-out", posts: 1 },
  );
  await gone(page, "oknod-banner dialog");
  assert.equal(await page.evaluate(() => (window as unknown as G).posts), 1);
  assert.equal(
    await page.evaluate(
      () => (window as unknown as G).oknod.getConsent().analytics,
    ),
    true,
  );
  assert.equal(await onTrigger(page), true, "focus goes to the trigger");
  assert.equal(await anim(page, "oknod-trigger .ok-root"), "oknod-in");
  await page.close();

  // A: slides in; a choice makes it inert and hands focus to the trigger at
  // once, while the bar is still leaving.
  page = await open("banner");
  assert.equal(await anim(page, "oknod-banner .ok-bar"), "oknod-in");
  assert.deepEqual(
    await page.evaluate(async () => {
      const r = document.querySelector("oknod-banner .ok-root") as HTMLElement;
      const b = r.querySelector<HTMLButtonElement>("[data-act=reject]");
      b?.focus();
      b?.click();
      await new Promise<void>((ok) => queueMicrotask(ok));
      return {
        present: r.isConnected,
        inert: r.inert,
        anim: getComputedStyle(r).animationName,
        focus: !!document.activeElement?.matches("button.ok-trigger"),
      };
    }),
    { present: true, inert: true, anim: "oknod-out", focus: true },
  );
  await gone(page, "oknod-banner .ok-root");

  // Preferences: opens animated, the services list fades in, a double save
  // during the exit records one proof, focus returns to the trigger.
  await page.click("oknod-trigger button");
  await page.waitForSelector("oknod-preferences dialog[open]");
  assert.equal(await anim(page, "oknod-preferences dialog"), "oknod-in");
  await page.click("oknod-preferences summary");
  assert.equal(
    await anim(page, "oknod-preferences .ok-services ul"),
    "oknod-in",
  );
  assert.deepEqual(
    await page.evaluate(() => {
      const d = document.querySelector(
        "oknod-preferences dialog",
      ) as HTMLDialogElement;
      const save = d.querySelector<HTMLButtonElement>("[data-act=save]");
      save?.click();
      save?.click();
      return { open: d.open, posts: (window as unknown as G).posts };
    }),
    { open: true, posts: 2 },
  );
  await gone(page, "oknod-preferences dialog[open]");
  assert.equal(await page.evaluate(() => (window as unknown as G).posts), 2);
  assert.equal(await onTrigger(page), true, "focus back on the trigger");
  await page.close();

  // Reduced motion: nothing animates and widgets leave at once.
  page = await open("modal", "reduce");
  assert.equal(await anim(page, "oknod-banner dialog"), "none");
  if (chromium)
    assert.equal(await anim(page, "oknod-banner dialog", "::backdrop"), "none");
  assert.deepEqual(
    await page.evaluate(() => {
      const d = document.querySelector(
        "oknod-banner dialog",
      ) as HTMLDialogElement;
      d.querySelector<HTMLButtonElement>("[data-act=accept]")?.click();
      return {
        open: d.open,
        children: document.querySelector("oknod-banner")?.children.length,
      };
    }),
    { open: false, children: 0 },
  );
  assert.equal(await anim(page, "oknod-trigger .ok-root"), "none");
  assert.equal(
    await page.evaluate(() => {
      (window as unknown as G).oknod.openPreferences();
      const d = document.querySelector(
        "oknod-preferences dialog",
      ) as HTMLDialogElement;
      d.querySelector<HTMLButtonElement>("[data-act=close]")?.click();
      return d.open;
    }),
    false,
    "preferences close at once",
  );
  await page.close();
  console.log("motion e2e ok");
} finally {
  await browser.close();
}
