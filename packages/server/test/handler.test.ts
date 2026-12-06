import { beforeEach, expect, spyOn, test } from "bun:test";
import {
  createOknodServer,
  encodeAcceptanceToken,
  generateKeyPair,
  memoryStorage,
  OknodBadRequest,
  OknodMethodNotAllowed,
  type OknodServer,
  type OknodServerOptions,
  type OknodStorage,
  OknodVersionMismatch,
} from "../src/index.ts";
import { truncateIp } from "../src/validate.ts";

const B = "http://x/api/oknod";
const config = {
  cookiePolicyVersion: "5",
  categories: { analytics: {} },
  documents: {
    terms: { version: "3", text: "terms text" },
    newsletter: { version: "1", type: "marketing" as const, text: "nl" },
  },
};
let storage: OknodStorage;
let key: string;
let user: string | null;
let server: OknodServer;

async function make(extra: Partial<OknodServerOptions> = {}) {
  return createOknodServer({
    config,
    storage,
    signingKey: key,
    getSubject: () => user,
    ...extra,
  });
}
beforeEach(async () => {
  storage = memoryStorage();
  key = (await generateKeyPair()).privateKeyPkcs8;
  user = null;
  server = await make();
});

const consent = {
  anonymousId: "a1",
  action: "custom",
  method: "banner",
  choices: { analytics: true },
  policyVersion: "5",
  locale: "fr",
};
const post = (
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  server.handler(
    new Request(B + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const get = (path: string) => server.handler(new Request(B + path));
const all = async (id: string) => storage.list({ subjectId: id });

test("consent: anonymous proof, server-decided fields", async () => {
  const r = await post("/consent", {
    ...consent,
    createdAt: "2000-01-01T00:00:00Z",
    userId: "hacker",
  });
  expect(r.status).toBe(201);
  expect(r.headers.get("content-type")).toContain("application/json");
  const [p] = await all("a1");
  expect(p).toMatchObject({
    kind: "cookies",
    documentId: "cookies",
    documentVersion: "5",
    documentHash: null,
    subjectId: "a1",
    subjectType: "anonymous",
    ipHash: null,
    choices: { necessary: true, analytics: true },
  });
  expect(p?.createdAt.startsWith("2000")).toBe(false);
  expect(await server.verify(p as never)).toBe(true);
});

test("consent: getSubject wins over body", async () => {
  user = "u1";
  await post("/consent", { ...consent, userId: "hacker" });
  expect((await all("u1"))[0]).toMatchObject({
    subjectId: "u1",
    subjectType: "user",
  });
  expect(await all("hacker")).toEqual([]);
});

test("consent: missing choices become false, necessary forced true", async () => {
  await post("/consent", { ...consent, choices: { necessary: false } });
  expect((await all("a1"))[0]?.choices).toEqual({
    necessary: true,
    analytics: false,
  });
});

test("consent: stale policyVersion -> 409, nothing stored", async () => {
  const r = await post("/consent", { ...consent, policyVersion: "4" });
  expect(r.status).toBe(409);
  expect(await r.json()).toEqual({ error: "version_mismatch" });
  expect(await all("a1")).toEqual([]);
});

test("consent: 413 via header and via body", async () => {
  const big = JSON.stringify({ ...consent, locale: "x".repeat(5000) });
  const r1 = await post("/consent", big, { "content-length": "5000" });
  expect(r1.status).toBe(413);
  const r2 = await server.handler(
    new Request(`${B}/consent`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: big,
    }),
  );
  expect(r2.status).toBe(413);
  expect(await r2.json()).toEqual({ error: "payload_too_large" });
});

test("consent: 400 invalid json / unknown category / bad shape", async () => {
  const r1 = await post("/consent", "{nope");
  expect(r1.status).toBe(400);
  expect(await r1.json()).toEqual({ error: "invalid_json" });
  expect((await post("/consent", "[1]")).status).toBe(400);
  const r2 = await post("/consent", { ...consent, choices: { ads: true } });
  expect(r2.status).toBe(400);
  expect(await r2.json()).toEqual({ error: "unknown_category" });
  const r3 = await post("/consent", { ...consent, action: "nope" });
  expect(await r3.json()).toEqual({ error: "invalid_payload" });
  const r4 = await post("/consent", { ...consent, choices: { analytics: 1 } });
  expect(r4.status).toBe(400);
});

test("rateLimit false -> 429", async () => {
  server = await make({ rateLimit: () => false });
  const r = await post("/consent", consent);
  expect(r.status).toBe(429);
  expect(await r.json()).toEqual({ error: "rate_limited" });
});

test("404 and 405", async () => {
  expect((await get("/nope")).status).toBe(404);
  expect((await server.handler(new Request("http://x/other"))).status).toBe(
    404,
  );
  const r = await get("/consent");
  expect(r.status).toBe(405);
  expect(await r.json()).toEqual({ error: "method_not_allowed" });
  expect((await post("/keys", {})).status).toBe(405);
  expect((await get("/keys/")).status).toBe(200);
});

test("500 when storage throws, no leak", async () => {
  server = await make({
    storage: {
      insert: async () => {
        throw new Error("secret db details");
      },
      list: async () => [],
    },
  });
  const log = spyOn(console, "error").mockImplementation(() => {});
  const r = await post("/consent", consent);
  expect(r.status).toBe(500);
  expect(await r.text()).toBe('{"error":"internal"}');
  // the cause goes to the server log only, with what to check
  expect(log).toHaveBeenCalledTimes(1);
  expect(String(log.mock.calls[0]?.[0])).toMatch(
    /^\[oknod\] POST .*secret db details.*: check that the oknod_proofs table exists/,
  );
  log.mockRestore();
});

test("500 log: path only, first line of the message, cause message", async () => {
  server = await make({
    storage: {
      insert: async () => {
        throw new Error("insert failed\nparams: a@b.c", {
          cause: new Error("relation missing\nmore"),
        });
      },
      list: async () => [],
    },
  });
  const log = spyOn(console, "error").mockImplementation(() => {});
  await server.handler(
    new Request(`${B}/consent?email=a@b.c`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(consent),
    }),
  );
  const line = String(log.mock.calls[0]?.[0]);
  log.mockRestore();
  expect(line).toStartWith(
    "[oknod] POST /api/oknod/consent failed with insert failed (cause: relation missing): ",
  );
  expect(line).not.toContain("a@b.c");
  expect(line).not.toContain("more");
});

test("a missing or invalid signing key fails with an [oknod] error", async () => {
  for (const signingKey of [undefined as unknown as string, "", "not-a-key"])
    await expect(make({ signingKey })).rejects.toThrow(
      /^\[oknod\] .*OKNOD_SIGNING_KEY/,
    );
});

const cookie = (c: object) =>
  `oknod=${btoa(JSON.stringify(c)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;

test("identify: 401 without session, 201 with cookie", async () => {
  expect((await post("/identify", {})).status).toBe(401);
  user = "u1";
  const c = cookie({
    v: 1,
    id: "a1",
    c: { necessary: true, analytics: true },
    p: "5",
    t: Math.floor(Date.now() / 1000),
  });
  const ir = await post("/identify", "", { cookie: c });
  expect(ir.status).toBe(201);
  expect((await all("u1"))[0]).toMatchObject({
    kind: "cookies",
    subjectType: "user",
    choices: { necessary: true, analytics: true },
  });
  expect(await server.verify((await all("u1"))[0] as never)).toBe(true);
  const r = await post("/identify", "");
  expect(r.status).toBe(400);
  expect(await r.json()).toEqual({ error: "no_consent" });
});

test("recordAcceptance", async () => {
  const ps = await server.recordAcceptance({
    subjectId: "u1",
    token: encodeAcceptanceToken({
      d: [["terms", "3"]],
      m: "checkbox",
      l: "fr",
    }),
  });
  expect(ps[0]).toMatchObject({
    kind: "document",
    action: "accept",
    method: "checkbox",
    documentId: "terms",
    documentVersion: "3",
    choices: null,
    locale: "fr",
  });
  expect(ps[0]?.documentHash).toMatch(/^[0-9a-f]{64}$/);
  expect(await server.verify((await all("u1"))[0] as never)).toBe(true);
  const t = (d: [string, string][], m: "checkbox" | "implicit_continue") =>
    server.recordAcceptance({
      subjectId: "u1",
      token: encodeAcceptanceToken({ d, m }),
    });
  await expect(t([["terms", "2"]], "checkbox")).rejects.toBeInstanceOf(
    OknodVersionMismatch,
  );
  await expect(
    t([["newsletter", "1"]], "implicit_continue"),
  ).rejects.toBeInstanceOf(OknodMethodNotAllowed);
  // all-or-nothing: valid then invalid stores nothing
  const before = (await all("u1")).length;
  await expect(
    t(
      [
        ["terms", "3"],
        ["newsletter", "2"],
      ],
      "checkbox",
    ),
  ).rejects.toBeInstanceOf(OknodVersionMismatch);
  expect((await all("u1")).length).toBe(before);
  await expect(
    server.recordAcceptance({
      subjectId: "u1",
      token: encodeAcceptanceToken({
        d: [["terms", "3"]],
        m: "checkbox",
        l: "x".repeat(17),
      }),
    }),
  ).rejects.toBeInstanceOf(OknodBadRequest);
  await expect(t([["ghost", "1"]], "checkbox")).rejects.toThrow();
  await expect(
    server.recordAcceptance({ subjectId: "u1", token: "!!" }),
  ).rejects.toThrow();
});

test("checkAcceptance validates without storing", async () => {
  const tok = (d: [string, string][], m: "checkbox" | "implicit_continue") =>
    encodeAcceptanceToken({ d, m });
  const terms = tok([["terms", "3"]], "checkbox");
  expect(
    server.checkAcceptance([terms], { require: ["terms"] }),
  ).toBeUndefined();
  expect(server.checkAcceptance([terms])).toBeUndefined();
  expect(() => server.checkAcceptance([], { require: ["terms"] })).toThrow(
    OknodBadRequest,
  );
  const nl = tok([["newsletter", "1"]], "checkbox");
  expect(() => server.checkAcceptance([nl], { require: ["terms"] })).toThrow(
    /\[oknod\] .*terms.*:/,
  );
  expect(() =>
    server.checkAcceptance([tok([["terms", "2"]], "checkbox")]),
  ).toThrow(OknodVersionMismatch);
  expect(() =>
    server.checkAcceptance([tok([["newsletter", "1"]], "implicit_continue")]),
  ).toThrow(OknodMethodNotAllowed);
  expect(() => server.checkAcceptance(["!!"])).toThrow(OknodBadRequest);
  expect((await all("u1")).length).toBe(0);
  expect(
    (await storage.list({ subjectId: "u1", subjectType: "user" })).length,
  ).toBe(0);
});

test("accept route", async () => {
  const token = encodeAcceptanceToken({ d: [["terms", "3"]], m: "checkbox" });
  expect((await post("/accept", { token })).status).toBe(401);
  user = "u1";
  const r = await post("/accept", { token });
  expect(r.status).toBe(201);
  expect(((await r.json()) as { ids: string[] }).ids.length).toBe(1);
  expect((await post("/accept", {})).status).toBe(400);
  const bad = encodeAcceptanceToken({ d: [["terms", "2"]], m: "checkbox" });
  expect((await post("/accept", { token: bad })).status).toBe(409);
  const mk = encodeAcceptanceToken({
    d: [["newsletter", "1"]],
    m: "implicit_continue",
  });
  const r2 = await post("/accept", { token: mk });
  expect(r2.status).toBe(400);
  expect(await r2.json()).toEqual({ error: "method_not_allowed_for_document" });
  const r3 = await post("/accept", { token: "!!" });
  expect(await r3.json()).toEqual({ error: "bad_request" });
});

test("withdraw + latest", async () => {
  expect((await post("/withdraw", { documentId: "newsletter" })).status).toBe(
    401,
  );
  user = "u1";
  await server.recordAcceptance({
    subjectId: "u1",
    token: encodeAcceptanceToken({ d: [["newsletter", "1"]], m: "checkbox" }),
  });
  expect((await post("/withdraw", { documentId: "newsletter" })).status).toBe(
    201,
  );
  const l = await server.latest("u1", "newsletter");
  expect(await server.verify(l as never)).toBe(true);
  expect(l).toMatchObject({ action: "withdraw", method: "api", choices: null });
  expect(l?.documentHash).toMatch(/^[0-9a-f]{64}$/);
  expect(await server.latest("u1", "terms")).toBeNull();
  const r = await post("/withdraw", { documentId: "terms" });
  expect(r.status).toBe(400);
  expect(await r.json()).toEqual({ error: "not_withdrawable" });
  expect(await (await post("/withdraw", { documentId: "zz" })).json()).toEqual({
    error: "unknown_document",
  });
});

test("keys and me/proofs", async () => {
  const k = (await (await get("/keys")).json()) as {
    keys: Record<string, string>;
  };
  expect(k.keys).toEqual(server.publicKeys());
  expect(Object.keys(k.keys).length).toBe(1);
  server.publicKeys().x = "y";
  expect(Object.keys(server.publicKeys()).length).toBe(1);
  expect((await get("/me/proofs")).status).toBe(401);
  user = "u1";
  await post("/consent", consent);
  const res = await get("/me/proofs");
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  const r = (await res.json()) as { proofs: unknown[] };
  expect(r.proofs.length).toBe(1);
});

test("userAgent truncated to 256", async () => {
  await post("/consent", consent, { "user-agent": "u".repeat(400) });
  expect((await all("a1"))[0]?.userAgent?.length).toBe(256);
});

test("previousPublicKeys are merged", async () => {
  const old = await generateKeyPair();
  server = await make({
    previousPublicKeys: { [old.keyId]: old.publicKeySpki },
  });
  expect(Object.keys(server.publicKeys()).length).toBe(2);
});

test("hashIp", async () => {
  const run = async (opts: Partial<OknodServerOptions>, ip?: string) => {
    storage = memoryStorage();
    server = await make(opts);
    await post("/consent", consent, ip ? { "x-forwarded-for": ip } : {});
    return (await all("a1"))[0]?.ipHash;
  };
  const a = await run({ hashIp: true }, "203.0.113.5, 10.0.0.1");
  expect(a).toMatch(/^[0-9a-f]{64}$/);
  expect(await run({ hashIp: true }, "203.0.113.99")).toBe(a);
  expect(await run({ hashIp: true }, "203.0.114.5")).not.toBe(a);
  const v6 = await run({ hashIp: true }, "2001:db8:1::1");
  expect(await run({ hashIp: true }, "2001:db8:1:ffff::2")).toBe(v6);
  expect(await run({ hashIp: true }, "2001:db8:2::1")).not.toBe(v6);
  expect(await run({ hashIp: true })).toBeNull();
  expect(await run({}, "203.0.113.5")).toBeNull();
});

test("anonymousId spoofing cannot read a user's proofs", async () => {
  await post("/consent", { ...consent, anonymousId: "u1" });
  expect((await all("u1"))[0]?.subjectType).toBe("anonymous");
  user = "u1";
  const r = (await (await get("/me/proofs")).json()) as { proofs: unknown[] };
  expect(r.proofs).toEqual([]);
  expect(await server.latest("u1", "cookies")).toBeNull();
  await server.recordAcceptance({
    subjectId: "u1",
    token: encodeAcceptanceToken({ d: [["terms", "3"]], m: "checkbox" }),
  });
  user = null;
  await post("/consent", { ...consent, anonymousId: "u1" }); // newer spoof
  expect((await server.latest("u1", "terms"))?.action).toBe("accept");
});

test("body cap: stream without content-length, and lying header", async () => {
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode(`{"a":"${"x".repeat(3000)}`));
      c.enqueue(new TextEncoder().encode(`${"x".repeat(3000)}"}`));
      c.close();
    },
  });
  const r = await server.handler(
    new Request(`${B}/consent`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit),
  );
  expect(r.status).toBe(413);
  expect(await all("a1")).toEqual([]);
  const r2 = await post("/consent", consent, { "content-length": "5000" });
  expect(r2.status).toBe(413);
  expect(await all("a1")).toEqual([]);
  const r3 = await post("/consent", consent, { "content-length": "abc" });
  expect(r3.status).toBe(400);
});

test("body cap: endless stream is cancelled, even if cancel rejects", async () => {
  for (const cancelFails of [false, true]) {
    let cancelled = false;
    let sent = 0;
    const stream = new ReadableStream({
      pull(c) {
        sent++;
        c.enqueue(new TextEncoder().encode("x".repeat(1000)));
      },
      cancel() {
        cancelled = true;
        if (cancelFails) throw new Error("boom");
      },
    });
    const r = await server.handler(
      new Request(`${B}/consent`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: stream,
        duplex: "half",
      } as RequestInit),
    );
    expect(r.status).toBe(413);
    expect(cancelled).toBe(true);
    expect(sent).toBeLessThan(50);
    expect(await all("a1")).toEqual([]);
  }
});

test("getSubject resolved once per request, never for /keys", async () => {
  let n = 0;
  server = await make({
    getSubject: () => {
      n++;
      return null;
    },
  });
  await post("/consent", consent);
  expect(n).toBe(1);
  await get("/keys");
  expect(n).toBe(1);
});

test("truncateIp handles mapped v4 and ports", () => {
  expect(truncateIp("::ffff:203.0.113.5")).toBe("203.0.113.0");
  expect(truncateIp("203.0.113.5:8080")).toBe("203.0.113.0");
  expect(truncateIp("[2001:db8:1::1]:443")).toBe(truncateIp("2001:db8:1::1"));
  expect(truncateIp("2001:db8:1::1")).toBe("2001:db8:1::");
  expect(truncateIp("garbage")).toBeNull();
});

test("CSRF: non-JSON content-type -> 415 on every POST route, nothing stored", async () => {
  user = "u1";
  const token = encodeAcceptanceToken({ d: [["terms", "3"]], m: "checkbox" });
  const bodies: [string, unknown][] = [
    ["/consent", consent],
    ["/accept", { token }],
    ["/withdraw", { documentId: "newsletter" }],
    ["/identify", {}],
  ];
  for (const ct of ["text/plain", "application/x-www-form-urlencoded", ""]) {
    for (const [path, body] of bodies) {
      const r = await server.handler(
        new Request(B + path, {
          method: "POST",
          headers: ct ? { "content-type": ct } : {},
          body: JSON.stringify(body),
        }),
      );
      expect(r.status).toBe(415);
      expect(await r.json()).toEqual({ error: "unsupported_media_type" });
    }
  }
  expect(await all("a1")).toEqual([]);
  expect(await all("u1")).toEqual([]);
  const ok = await post("/consent", consent, {
    "content-type": "Application/JSON; charset=utf-8",
  });
  expect(ok.status).toBe(201);
});

test("acceptance: marketing cannot be bundled with another document", async () => {
  const before = (await all("u1")).length;
  await expect(
    server.recordAcceptance({
      subjectId: "u1",
      token: encodeAcceptanceToken({
        d: [
          ["terms", "3"],
          ["newsletter", "1"],
        ],
        m: "checkbox",
      }),
    }),
  ).rejects.toBeInstanceOf(OknodBadRequest);
  expect((await all("u1")).length).toBe(before);
  const alone = await server.recordAcceptance({
    subjectId: "u1",
    token: encodeAcceptanceToken({ d: [["newsletter", "1"]], m: "checkbox" }),
  });
  expect(alone.length).toBe(1);
});

test("pendingAcceptance: new user, accept, new version, withdraw", async () => {
  const require = ["terms"];
  const accept = (d: [string, string][]) =>
    server.recordAcceptance({
      subjectId: "u1",
      token: encodeAcceptanceToken({ d, m: "checkbox" }),
    });
  expect(await server.pendingAcceptance("u1", { require })).toEqual([
    { documentId: "terms", version: "3" },
  ]);
  // An anonymous proof under the same id does not count.
  await post("/consent", { ...consent, anonymousId: "u1" });
  await accept([["terms", "3"]]);
  expect(await server.pendingAcceptance("u1", { require })).toEqual([]);
  expect(
    await server.pendingAcceptance("u1", { require: ["terms", "terms"] }),
  ).toEqual([]);
  // A withdraw counts as not accepted: the newest proof wins.
  await storage.insert({
    ...(await server.latest("u1", "terms")),
    id: "w1",
    action: "withdraw",
  } as never);
  expect(await server.pendingAcceptance("u1", { require })).toEqual([
    { documentId: "terms", version: "3" },
  ]);
  server = await make({
    config: {
      ...config,
      documents: { ...config.documents, terms: { version: "4", text: "v4" } },
    },
  });
  expect(await server.pendingAcceptance("u1", { require })).toEqual([
    { documentId: "terms", version: "4" },
  ]);
  // Marketing stays refusable: it cannot be required.
  await expect(
    server.pendingAcceptance("u1", { require: ["terms", "newsletter"] }),
  ).rejects.toThrow(/^\[oknod\] .*"newsletter".*: /);
  await expect(
    server.pendingAcceptance("u1", { require: ["terms", "ghost"] }),
  ).rejects.toThrow(/^\[oknod\] .*"ghost".*: /);
  await expect(
    server.pendingAcceptance("u1", { require: ["ghost"] }),
  ).rejects.toBeInstanceOf(OknodBadRequest);
});

test("pending route: 401, 400, 200", async () => {
  expect((await get("/pending?require=terms")).status).toBe(401);
  user = "u1";
  const r1 = await get("/pending?require=terms,ghost");
  expect(r1.status).toBe(400);
  expect(await r1.json()).toEqual({ error: "unknown_document" });
  expect((await get("/pending")).status).toBe(400);
  expect((await get("/pending?require=")).status).toBe(400);
  expect((await post("/pending", {})).status).toBe(405);
  const rm = await get("/pending?require=terms,%20newsletter");
  expect(rm.status).toBe(400);
  expect(await rm.json()).toEqual({ error: "marketing_not_required" });
  const r2 = await get("/pending?require=terms,%20terms");
  expect(r2.status).toBe(200);
  expect(r2.headers.get("cache-control")).toBe("private, no-store");
  expect(await r2.json()).toEqual({
    pending: [{ documentId: "terms", version: "3" }],
  });
  await server.recordAcceptance({
    subjectId: "u1",
    token: encodeAcceptanceToken({ d: [["terms", "3"]], m: "checkbox" }),
  });
  expect(await (await get("/pending?require=terms")).json()).toEqual({
    pending: [],
  });
});

test("recordAcceptance: headers fill userAgent and ipHash, request wins", async () => {
  server = await make({ hashIp: true });
  const token = encodeAcceptanceToken({ d: [["terms", "3"]], m: "checkbox" });
  const ua = { "user-agent": "hook-ua", "x-forwarded-for": "203.0.113.5" };
  const [fromObj] = await server.recordAcceptance({
    subjectId: "u1",
    token,
    headers: ua,
  });
  const [fromHeaders] = await server.recordAcceptance({
    subjectId: "u1",
    token,
    headers: new Headers(ua),
  });
  // Same reading as the handler: a Request with the same headers gives the same values.
  await post("/consent", consent, ua);
  const viaRequest = (await all("a1"))[0];
  for (const p of [fromObj, fromHeaders]) {
    expect(p?.userAgent).toBe("hook-ua");
    expect(p?.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(p?.ipHash).toBe(viaRequest?.ipHash as string);
    expect(await server.verify(p as never)).toBe(true);
  }
  const [both] = await server.recordAcceptance({
    subjectId: "u1",
    token,
    request: new Request(B, { headers: { "user-agent": "req-ua" } }),
    headers: ua,
  });
  expect(both).toMatchObject({ userAgent: "req-ua", ipHash: null });
  const [none] = await server.recordAcceptance({ subjectId: "u1", token });
  expect(none).toMatchObject({ userAgent: null, ipHash: null });
});
