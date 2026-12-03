import { expect, test } from "bun:test";

test("core module loads", async () => {
  expect(typeof (await import("../src/index.ts"))).toBe("object");
});
