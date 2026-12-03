import { expect, test } from "bun:test";
import {
  canonicalJson,
  generateKeyPair,
  importSigningKey,
  signProof,
  type UnsignedProof,
  verifyProof,
} from "../src/index.ts";

const base: UnsignedProof = {
  id: "p1",
  kind: "cookies",
  subjectId: "s1",
  subjectType: "anonymous",
  documentId: "cookies",
  documentVersion: "1",
  documentHash: null,
  action: "custom",
  choices: { necessary: true, analytics: false },
  method: "banner",
  locale: "fr",
  userAgent: null,
  ipHash: null,
  createdAt: "2026-12-03T10:00:00.000Z",
};

async function setup() {
  const kp = await generateKeyPair();
  const key = await importSigningKey(kp.privateKeyPkcs8);
  const proof = await signProof(base, key);
  return { kp, key, proof, keys: { [kp.keyId]: kp.publicKeySpki } };
}

test("canonicalJson sorts keys recursively and omits undefined", () => {
  expect(canonicalJson({ b: 1, a: { d: [2, { f: 1, e: 0 }], c: null } })).toBe(
    '{"a":{"c":null,"d":[2,{"e":0,"f":1}]},"b":1}',
  );
  expect(canonicalJson({ a: undefined, b: [undefined] })).toBe('{"b":[null]}');
  expect(() => canonicalJson({ a: Number.NaN })).toThrow();
  expect(() => canonicalJson(Number.POSITIVE_INFINITY)).toThrow();
});

test("import derives the same public key and keyId as generate", async () => {
  const { kp, key } = await setup();
  expect(key.publicKeySpki).toBe(kp.publicKeySpki);
  expect(key.keyId).toBe(kp.keyId);
  expect(kp.keyId).toMatch(/^[0-9a-f]{16}$/);
});

test("sign then verify succeeds; signature is base64url", async () => {
  const { proof, keys, kp } = await setup();
  expect(proof.keyId).toBe(kp.keyId);
  expect(proof.signature).toMatch(/^[A-Za-z0-9_-]+$/);
  expect(await verifyProof(proof, keys)).toBe(true);
});

test("every modified field fails verification", async () => {
  const { proof, keys } = await setup();
  const changed: Record<string, unknown> = {
    id: "p2",
    kind: "document",
    subjectId: "s2",
    subjectType: "user",
    documentId: "x",
    documentVersion: "2",
    documentHash: "h",
    action: "accept_all",
    choices: { necessary: true, analytics: true },
    method: "api",
    locale: "en",
    userAgent: "ua",
    ipHash: "ip",
    createdAt: "2026-12-04T10:00:00.000Z",
  };
  expect(Object.keys(changed).sort()).toEqual(Object.keys(base).sort());
  for (const [k, v] of Object.entries(changed)) {
    expect(await verifyProof({ ...proof, [k]: v }, keys)).toBe(false);
  }
  const { id: _id, ...removed } = proof;
  expect(await verifyProof(removed as never, keys)).toBe(false);
  expect(await verifyProof({ ...proof, extra: 1 } as never, keys)).toBe(false);
  expect(await verifyProof(null as never, keys)).toBe(false);
  expect(await verifyProof("x" as never, keys)).toBe(false);
});

test("tampered or non-canonical signatures fail", async () => {
  const { proof, keys } = await setup();
  const s = proof.signature;
  const flipped = `${s[0] === "A" ? "B" : "A"}${s.slice(1)}`;
  const withPlus = s.includes("-") ? s.replaceAll("-", "+") : null;
  const withSlash = s.includes("_") ? s.replaceAll("_", "/") : null;
  const bad = [
    flipped,
    `${s}=`,
    `${s.slice(0, 10)} ${s.slice(10)}`,
    `${s}
`,
    s.slice(0, -4),
    `${s}AAAA`,
    "",
    ...(withPlus ? [withPlus] : []),
    ...(withSlash ? [withSlash] : []),
  ];
  for (const sig of bad) {
    expect(await verifyProof({ ...proof, signature: sig }, keys)).toBe(false);
  }
});

test("keyId is covered by the signature; unknown keyId or garbage gives false", async () => {
  const { proof, keys, kp } = await setup();
  expect(
    await verifyProof(
      { ...proof, keyId: "alias" },
      { ...keys, alias: kp.publicKeySpki },
    ),
  ).toBe(false);
  expect(await verifyProof({ ...proof, keyId: "unknown" }, keys)).toBe(false);
  expect(await verifyProof(proof, { [kp.keyId]: "not-a-key" })).toBe(false);
});

test("re-signing a signed proof verifies", async () => {
  const { proof, keys, key } = await setup();
  expect(await verifyProof(await signProof(proof, key), keys)).toBe(true);
});

test("canonicalJson rejects Date, functions, symbols, bigint, class instances", () => {
  expect(() => canonicalJson({ a: new Date() })).toThrow();
  expect(() => canonicalJson({ a: () => 1 })).toThrow();
  expect(() => canonicalJson({ a: Symbol("x") })).toThrow();
  expect(() => canonicalJson({ a: 1n })).toThrow();
  expect(() => canonicalJson(new Map())).toThrow();
  expect(canonicalJson(Object.create(null))).toBe("{}");
});
