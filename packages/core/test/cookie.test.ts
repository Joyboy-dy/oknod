import { expect, test } from "bun:test";
import { normalizeConfig } from "../src/config.ts";
import {
  decodeConsent,
  encodeConsent,
  type StoredConsent,
} from "../src/cookie.ts";
import { readConsent } from "../src/server.ts";
import { uuidv7 } from "../src/uuid.ts";

const config = normalizeConfig({
  cookiePolicyVersion: "1",
  categories: { analytics: {} },
});
const ok: StoredConsent = {
  v: 1,
  id: "abc",
  c: { necessary: true, analytics: true },
  p: "1",
  t: Math.floor(Date.now() / 1000),
};

test("decodeConsent rejects invalid input", () => {
  expect(decodeConsent("pas-du-base64")).toBeNull();
  expect(decodeConsent(undefined)).toBeNull();
  expect(decodeConsent(encodeConsent({ ...ok, v: 2 } as never))).toBeNull();
  expect(
    decodeConsent(encodeConsent({ ...ok, c: { a: "x" } } as never)),
  ).toBeNull();
  expect(decodeConsent(encodeConsent({ ...ok, t: Number.NaN }))).toBeNull();
  expect(decodeConsent(encodeConsent({ ...ok, id: "" }))).toBeNull();
});

test("encode/decode roundtrip, non-ascii safe", () => {
  const s = { ...ok, c: { é: true } };
  expect(decodeConsent(encodeConsent(s))).toEqual(s);
});

test("readConsent", () => {
  const raw = encodeConsent(ok);
  expect(readConsent(`a=1; oknod=${raw}`, config)).toEqual(ok);
  expect(readConsent(`oknod=${encodeURIComponent(raw)};b=2`, config)).toEqual(
    ok,
  );
  expect(readConsent(null, config)).toBeNull();
  expect(readConsent("a=1", config)).toBeNull();
  expect(
    readConsent(`oknod=${encodeConsent({ ...ok, p: "old" })}`, config),
  ).toBeNull();
  const now = (ok.t + 390 * 86400 + 5) * 1000;
  expect(readConsent(`oknod=${raw}`, config, now)).toBeNull();
});

test("uuidv7 shape and order", () => {
  const a = uuidv7();
  const b = uuidv7();
  expect(a).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  expect(a <= b).toBe(true);
});
