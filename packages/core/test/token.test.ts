import { expect, test } from "bun:test";
import { decodeToken } from "../../server/src/validate.ts";
import { encodeAcceptanceToken } from "../src/token.ts";

test("token round-trips through the server decoder, including non-ASCII", () => {
  const t = {
    d: [["terms", "3"]] as [string, string][],
    m: "checkbox" as const,
    l: "fr",
  };
  expect(decodeToken(encodeAcceptanceToken(t))).toEqual(t);
  const u = { ...t, l: "français – 日本語" };
  expect(decodeToken(encodeAcceptanceToken(u))).toEqual(u);
  expect(encodeAcceptanceToken(u)).toMatch(/^[\w-]+$/);
});
