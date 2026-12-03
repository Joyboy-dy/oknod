import { expect, test } from "bun:test";
import { hashDocuments } from "../src/index.ts";

test("hashDocuments normalizes line endings and returns null for url-only", async () => {
  const h = await hashDocuments({
    a: { version: "1", text: "x\r\ny" },
    b: { version: "1", text: "x\ny" },
    c: { version: "1", url: "/c" },
  });
  expect(h.a).toMatch(/^[0-9a-f]{64}$/);
  expect(h.a).toBe(h.b);
  expect(h.c).toBeNull();
});

test("hashDocuments reads source through readFile and agrees with text", async () => {
  const h = await hashDocuments(
    { a: { version: "1", source: "a.md" }, b: { version: "1", text: "x\ny" } },
    async () => "x\r\ny",
  );
  expect(h.a).toBe(h.b);
});

test("hashDocuments reads source with the default readFile", async () => {
  const path = `${import.meta.dir}/fixture.txt`;
  const h = await hashDocuments({
    a: { version: "1", source: path },
    b: { version: "1", text: "hello\n" },
  });
  expect(h.a).toBe(h.b);
});

test("hashDocuments fails loudly on unreadable source", async () => {
  await expect(
    hashDocuments({ terms: { version: "1", source: "/nope/missing.md" } }),
  ).rejects.toThrow(/missing.md.*terms|terms.*missing.md/);
});
