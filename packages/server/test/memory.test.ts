import { expect, test } from "bun:test";
import { memoryStorage } from "../src/index.ts";
import { runStorageContract } from "../src/testing.ts";

runStorageContract("memory", async () => memoryStorage());

test("memoryStorage exposes no update or delete", () => {
  expect(Object.keys(memoryStorage()).sort()).toEqual(["insert", "list"]);
});
