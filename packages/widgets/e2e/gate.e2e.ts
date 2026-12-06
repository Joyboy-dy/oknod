import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createOknodServer,
  generateKeyPair,
  memoryStorage,
} from "../../server/dist/index.js";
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
  endpoint: "/api/oknod",
  categories: {},
  documents: {
    terms: { version: "3", url: "/terms", text: "Terms v3" },
    privacy: { version: "2", url: "/privacy", text: "Privacy v2" },
  },
};
// A real server, signed in as one fixed user with no proof yet.
const storage = memoryStorage();
const server = await createOknodServer({
  config: cfg,
  storage,
  signingKey: (await generateKeyPair()).privateKeyPkcs8,
  getSubject: () => "user-1",
});

type G = {
  oknodE2E: {
    init(c: unknown): unknown;
    mountWidgets(o: unknown, opts: object): void;
  };
  events: string[];
};

const browser = await launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 700 },
  });
  await page.route("https://oknod.test/**", async (r) => {
    const req = r.request();
    const url = new URL(req.url());
    if (!url.pathname.startsWith("/api/"))
      return r.fulfill({
        contentType: "text/html",
        body: `<!doctype html><title>t</title><body><main>app</main><oknod-acceptance-gate require="terms,privacy"></oknod-acceptance-gate>`,
      });
    const res = await server.handler(
      new Request(url, {
        method: req.method(),
        headers: await req.allHeaders(),
        body: req.postData() ?? undefined,
      }),
    );
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headers[k] = v;
    });
    return r.fulfill({
      status: res.status,
      headers,
      body: Buffer.from(await res.arrayBuffer()),
    });
  });
  await page.goto("https://oknod.test/");
  await page.addScriptTag({ content: bundle });
  await page.evaluate((c) => {
    const w = window as unknown as G;
    w.events = [];
    for (const t of ["oknod-signout", "oknod-accepted"])
      document.addEventListener(t, (e) => w.events.push(e.type));
    w.oknodE2E.mountWidgets(w.oknodE2E.init(c), { trigger: false });
  }, cfg);

  const dialog = page.locator("oknod-acceptance-gate dialog");
  await dialog.waitFor();
  assert.equal(await dialog.evaluate((d) => d.matches(":modal")), true);
  assert.equal(
    (await dialog.locator("h2").textContent())?.trim(),
    "Avant de continuer",
  );
  const accept = dialog.locator("[data-act=accept]");
  assert.equal(await accept.isDisabled(), true, "accept disabled unchecked");

  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await dialog.evaluate((d) => d.matches(":modal")), true);

  await dialog.locator("[data-act=signout]").click();
  assert.deepEqual(await page.evaluate(() => (window as unknown as G).events), [
    "oknod-signout",
  ]);
  assert.equal(await dialog.isVisible(), true, "sign out leaves it open");

  await dialog.locator("input[type=checkbox]").check();
  await accept.click();
  await page.waitForSelector("oknod-acceptance-gate dialog", {
    state: "detached",
  });
  assert.deepEqual(await page.evaluate(() => (window as unknown as G).events), [
    "oknod-signout",
    "oknod-accepted",
  ]);
  const proofs = await storage.list({
    subjectId: "user-1",
    subjectType: "user",
  });
  assert.deepEqual(
    proofs
      .map((p) => [p.documentId, p.documentVersion, p.action, p.method])
      .sort(),
    [
      ["privacy", "2", "accept", "checkbox"],
      ["terms", "3", "accept", "checkbox"],
    ],
  );
  assert.ok(await server.verify(proofs[0] as (typeof proofs)[number]));
  assert.deepEqual(
    await server.pendingAcceptance("user-1", { require: ["terms", "privacy"] }),
    [],
  );

  // Signed in with a valid proof: reloading shows no gate.
  await page.reload();
  await page.addScriptTag({ content: bundle });
  await page.evaluate((c) => {
    const e = (window as unknown as G).oknodE2E;
    e.mountWidgets(e.init(c), { trigger: false });
  }, cfg);
  await page.waitForTimeout(200);
  assert.equal(await page.locator("oknod-acceptance-gate dialog").count(), 0);
  await page.close();
  console.log("gate e2e ok");
} finally {
  await browser.close();
}
