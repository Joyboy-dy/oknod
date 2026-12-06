import { expect, test } from "bun:test";
import {
  hasOptional,
  normalizeConfig,
  OknodConfigError,
} from "../src/index.ts";

const base = { cookiePolicyVersion: "1", categories: { analytics: {} } };

test("defaults and necessary category", () => {
  const c = normalizeConfig(base);
  expect(c.categories.necessary).toEqual({ required: true });
  expect(c.categories.analytics).toEqual({});
  expect(c.consentMaxAgeDays).toBe(390);
  expect(c.locale).toBe("fr");
  expect(c.services).toEqual([]);
  expect(c.reloadOnWithdraw).toBe(false);
  expect(c.tone).toBe("formal");
  expect(normalizeConfig({ ...base, tone: "informal" }).tone).toBe("informal");
});

test("hasOptional: only a category other than necessary counts", () => {
  expect(hasOptional({ categories: {} })).toBe(false);
  expect(hasOptional({ categories: { necessary: {} } })).toBe(false);
  expect(hasOptional(normalizeConfig({ ...base, categories: {} }))).toBe(false);
  expect(hasOptional(base)).toBe(true);
  expect(hasOptional(normalizeConfig(base))).toBe(true);
});

test("necessary is forced required", () => {
  const c = normalizeConfig({ ...base, categories: { necessary: {} } });
  expect(c.categories.necessary?.required).toBe(true);
});

test("document type defaults to legal", () => {
  const c = normalizeConfig({ ...base, documents: { cgu: { version: "1" } } });
  expect(c.documents.cgu?.type).toBe("legal");
});

test("invalid configs throw OknodConfigError", () => {
  const bad = (o: object) =>
    expect(() => normalizeConfig({ ...base, ...o } as never)).toThrow(
      OknodConfigError,
    );
  bad({ consentMaxAgeDays: 396 });
  bad({ consentMaxAgeDays: 0 });
  bad({ consentMaxAgeDays: 1.5 });
  bad({ cookiePolicyVersion: "" });
  bad({ services: [{ id: "ga", category: "ads" }] });
  bad({ services: [{ id: "x", category: "constructor" }] });
  bad({ services: [{ id: "x", category: "toString" }] });
  bad({ documents: { cgu: {} } });
  bad({ documents: { cgu: { version: "1", type: "x" } } });
  bad({ locale: "de" });
  bad({ tone: "casual" });
  bad({ widget: { variant: "x" } });
});

test("schema.json requires cookiePolicyVersion and categories", async () => {
  const s = JSON.parse(
    await Bun.file(new URL("../schema.json", import.meta.url)).text(),
  );
  expect(s.required).toEqual(
    expect.arrayContaining(["cookiePolicyVersion", "categories"]),
  );
  expect(s.properties.consentMaxAgeDays.maximum).toBe(395);
  expect(s.properties.tone.enum).toEqual(["formal", "informal"]);
});

test("__proto__ document key stays an own key", () => {
  const documents = JSON.parse('{"__proto__":{"version":"1"}}');
  const c = normalizeConfig({ ...base, documents });
  expect(Object.hasOwn(c.documents, "__proto__")).toBe(true);
  expect(Object.getPrototypeOf(c.documents)).toBe(Object.prototype);
});

test("endpoint loses trailing slashes", () => {
  const c = (endpoint?: string) =>
    normalizeConfig({ cookiePolicyVersion: "1", categories: {}, endpoint });
  expect(c("/api/oknod/").endpoint).toBe("/api/oknod");
  expect(c("/api/oknod//").endpoint).toBe("/api/oknod");
  expect(c("/api/oknod").endpoint).toBe("/api/oknod");
  expect(c().endpoint).toBeUndefined();
});
