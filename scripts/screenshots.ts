// Usage: bun run screenshots   (node scripts/screenshots.ts)
// Captures the README images into docs/images. Manual, not CI. Uses the installed Chromium only.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch } from "../packages/widgets/e2e/launch.ts";

const root = join(import.meta.dirname, "..");
const out = join(root, "docs", "images");
mkdirSync(out, { recursive: true });
const tmp = join(mkdtempSync(join(tmpdir(), "oknod-shots-")), "bundle.js");
execFileSync(
  "bun",
  [
    "build",
    join(root, "packages/widgets/e2e/entry.ts"),
    "--outfile",
    tmp,
    "--format",
    "iife",
  ],
  { stdio: "pipe" },
);
const bundle = readFileSync(tmp, "utf8");

const cfg = {
  cookiePolicyVersion: "1",
  endpoint: "/api/oknod",
  locale: "en",
  privacyPolicyUrl: "/privacy",
  categories: { analytics: {}, marketing: {} },
  services: [
    { id: "ga4", category: "analytics", cookies: ["_ga", "_ga_*"] },
    { id: "plausible", category: "analytics", cookies: ["plausible_ignore"] },
    { id: "meta-pixel", category: "marketing", cookies: ["_fbp"] },
  ],
  texts: {
    "service:ga4:duration": "13 months",
    "service:plausible:duration": "Session",
    "service:meta-pixel:duration": "3 months",
    "doc:terms": "Terms of service",
    "doc:privacy": "Privacy policy",
    "doc:newsletter": "newsletter terms",
  },
  documents: {
    terms: { version: "3", url: "/terms" },
    privacy: { version: "2", url: "/privacy" },
    newsletter: { version: "1", type: "marketing" },
  },
};

const sk = (w: string, h = 12) =>
  `<div style="width:${w};height:${h}px;border-radius:6px;background:var(--sk)"></div>`;
const hostPage = (dark: boolean, form: boolean) => `<!doctype html>
<html lang="en"${dark ? ' class="dark"' : ""}><title>Demo</title>
<style>
:root{--sk:#e4e4e7;--page:#f4f4f5;--card:#fff}
html.dark{--sk:#2a2a2e;--page:#0f0f11;--card:#18181b}
body{margin:0;background:var(--page);font-family:system-ui,sans-serif}
.nav{display:flex;gap:16px;align-items:center;padding:20px 40px;background:var(--card)}
.main{max-width:960px;margin:40px auto;padding:0 20px;display:grid;gap:16px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.box{background:var(--card);border-radius:12px;padding:20px;display:grid;gap:12px}
form{max-width:420px;margin:60px auto;background:var(--card);border-radius:12px;padding:24px;display:grid;gap:14px;font-size:14px}
form input[name]{height:40px;border:1px solid #d4d4d8;border-radius:8px;padding:0 12px;background:transparent}
form button{height:44px;border:0;border-radius:10px;background:#18181b;color:#fff;font-weight:500}
h1{margin:0;font-size:20px}
</style><body>
<div class="nav">${sk("90px", 20)}${sk("60px")}${sk("60px")}${sk("60px")}</div>
${
  form
    ? `<form id="f"><h1>Create an account</h1><input name="email" placeholder="Email"><input name="password" type="password" placeholder="Password">
<oknod-policy-acceptance documents="terms,privacy"></oknod-policy-acceptance>
<oknod-policy-acceptance documents="newsletter" optional></oknod-policy-acceptance>
<button type="button">Sign up</button></form>`
    : `<div class="main">${sk("40%", 24)}${sk("80%")}${sk("70%")}
<div class="grid">${[0, 1, 2].map(() => `<div class="box">${sk("60%", 16)}${sk("100%")}${sk("85%")}</div>`).join("")}</div>
<div class="box">${sk("30%", 16)}${sk("100%")}${sk("100%")}${sk("55%")}</div></div>`
}</body>`;

const browser = await launch();
try {
  const shot = async (
    name: string,
    opts: {
      widget?: object;
      dark?: boolean;
      form?: boolean;
      size?: { width: number; height: number };
      after?: (p: import("playwright").Page) => Promise<void>;
      wait: string;
    },
  ) => {
    const ctx = await browser.newContext({
      viewport: opts.size ?? { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    await page.route("https://oknod.test/**", (r) => {
      const home = r.request().url().endsWith("/");
      return r.fulfill({
        contentType: home ? "text/html" : "application/json",
        body: home ? hostPage(!!opts.dark, !!opts.form) : "{}",
      });
    });
    await page.goto("https://oknod.test/");
    await page.addScriptTag({ content: bundle });
    await page.evaluate(
      ([c, w]) => {
        const e = (
          window as unknown as {
            oknodE2E: {
              init(c: unknown): unknown;
              mountWidgets(o: unknown, opts: object): void;
            };
          }
        ).oknodE2E;
        e.mountWidgets(e.init(c), w);
      },
      [cfg, opts.widget ?? {}] as const,
    );
    await page.waitForSelector(opts.wait);
    await opts.after?.(page);
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(out, `${name}.png`) });
    await ctx.close();
    console.log(`docs/images/${name}.png`);
  };

  const banner = "oknod-banner [data-act=accept]";
  await shot("banner", { widget: { variant: "banner" }, wait: banner });
  await shot("corner", { widget: { variant: "corner" }, wait: banner });
  await shot("modal", { widget: { variant: "modal" }, wait: banner });
  await shot("banner-dark", {
    widget: { variant: "banner" },
    dark: true,
    wait: banner,
  });
  await shot("mobile", {
    widget: { variant: "banner" },
    size: { width: 390, height: 844 },
    wait: banner,
  });
  await shot("preferences", {
    widget: { variant: "banner" },
    wait: banner,
    after: async (p) => {
      await p.click("oknod-banner [data-act=custom]");
      await p.waitForSelector("oknod-preferences dialog[open]");
      await p.locator("oknod-preferences summary").first().click();
    },
  });
  await shot("policy", {
    widget: { trigger: false },
    form: true,
    size: { width: 640, height: 520 },
    wait: "oknod-policy-acceptance input[type=checkbox]",
    after: async (p) => {
      await p.evaluate(() => document.querySelector("oknod-banner")?.remove());
      await p.check("oknod-policy-acceptance >> nth=0 >> input[type=checkbox]");
    },
  });
} finally {
  await browser.close();
}
