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

test("any modified field fails verification", async () => {
  const { proof, keys } = await setup();
  const bad = [
    { ...proof, choices: { necessary: true, analytics: true } },
    { ...proof, createdAt: "2026-12-04T10:00:00.000Z" },
    { ...proof, subjectId: "s2" },
    { ...proof, choices: null },
    { ...proof, locale: "en" },
    { ...proof, signature: `${proof.signature.slice(0, -2)}AA` },
  ];
  for (const p of bad) expect(await verifyProof(p, keys)).toBe(false);
});

test("keyId is covered by the signature; unknown keyId or garbage gives false", async () => {
  const { proof, keys, kp } = await setup();
  const other = await generateKeyPair();
  expect(
    await verifyProof(
      { ...proof, keyId: other.keyId },
      { ...keys, [other.keyId]: other.publicKeySpki },
    ),
  ).toBe(false);
  expect(await verifyProof({ ...proof, keyId: "unknown" }, keys)).toBe(false);
  expect(await verifyProof(proof, { [kp.keyId]: "not-a-key" })).toBe(false);
  expect(await verifyProof({ ...proof, signature: "!!!" }, keys)).toBe(false);
});
