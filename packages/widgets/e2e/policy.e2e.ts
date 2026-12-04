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

const cfg = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  privacyPolicyUrl: "/privacy",
  documents: {
    terms: { version: "3", type: "legal", url: "/terms" },
    privacy: { version: "2", type: "legal", url: "/privacy" },
    newsletter: { version: "1", type: "marketing" },
  },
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
        ? `<!doctype html><title>t</title><body><form id="f"><input name="email" value="a@b.c"><input type="hidden" name="oknod_acceptance" value="foreign" disabled><oknod-policy-acceptance documents="terms,privacy"></oknod-policy-acceptance><oknod-policy-acceptance documents="newsletter" optional></oknod-policy-acceptance></form>`
        : "{}",
    }),
  );
  await page.goto("https://oknod.test/");
  await page.addScriptTag({ content: bundle });
  await page.evaluate((c) => {
    const e = (
      window as unknown as {
        oknodE2E: {
          init(c: unknown): unknown;
          mountWidgets(o: unknown, opts: object): void;
        };
      }
    ).oknodE2E;
    const o = e.init(c);
    e.mountWidgets(o, { trigger: false });
    (window as unknown as { submitted: string[][] }).submitted = [];
    const f = document.getElementById("f") as HTMLFormElement;
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      (window as unknown as { submitted: string[][] }).submitted.push(
        new FormData(f).getAll("oknod_acceptance").filter(Boolean) as string[],
      );
    });
  }, cfg);
  await page.waitForSelector("oknod-policy-acceptance input[type=checkbox]");
  const submit = () =>
    page.evaluate(() => {
      (document.getElementById("f") as HTMLFormElement).requestSubmit();
      return (window as unknown as { submitted: string[][] }).submitted;
    });
  const decode = (s: string) =>
    JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

  assert.equal((await submit()).length, 0, "blocked while terms unchecked");
  await page
    .locator("oknod-policy-acceptance >> nth=0")
    .locator("input[type=checkbox]")
    .check();
  let sent = await submit();
  assert.equal(sent.length, 1, "allowed once terms checked");
  assert.equal(sent[0]?.length, 1, "one token (newsletter not checked)");
  assert.deepEqual(decode(sent[0]?.[0] as string).d, [
    ["terms", "3"],
    ["privacy", "2"],
  ]);

  await page
    .locator("oknod-policy-acceptance >> nth=1")
    .locator("input[type=checkbox]")
    .check();
  sent = await submit();
  const last = sent.at(-1) as string[];
  assert.equal(last.length, 2, "two tokens with newsletter");
  const news = decode(last[1] as string);
  assert.equal(news.m, "checkbox");
  assert.deepEqual(news.d, [["newsletter", "1"]]);
  // programmatic uncheck and form.reset() must leave no proof
  const live = () =>
    page.evaluate(
      () =>
        new FormData(document.getElementById("f") as HTMLFormElement)
          .getAll("oknod_acceptance")
          .filter(Boolean).length,
    );
  await page.evaluate(() => {
    (
      document.querySelector(
        "oknod-policy-acceptance input[type=checkbox]",
      ) as HTMLInputElement
    ).checked = false;
  });
  assert.equal(
    await live(),
    1,
    "only newsletter left after programmatic uncheck",
  );
  await page.evaluate(() =>
    (document.getElementById("f") as HTMLFormElement).reset(),
  );
  await page.waitForTimeout(50);
  assert.equal(await live(), 0, "no token after reset");
  await page.close();
  console.log("policy e2e ok");
} finally {
  await browser.close();
}
