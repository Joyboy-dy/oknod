import { describe, expect, test } from "bun:test";
import { runStorageContract } from "@oknod/server/testing";
import { prismaStorage } from "../src/index.ts";

type Row = Record<string, unknown> & { id: string; createdAt: Date };

const FIELDS = [
  "id",
  "kind",
  "subjectId",
  "subjectType",
  "documentId",
  "documentVersion",
  "documentHash",
  "action",
  "choices",
  "method",
  "locale",
  "userAgent",
  "ipHash",
  "createdAt",
  "keyId",
  "signature",
];

// In-memory stand-in for the generated Prisma client (Date createdAt, null choices).
// It honours the query shape: a wrong where/orderBy/take in the adapter must fail.
function fakePrisma() {
  const rows: Row[] = [];
  // Fresh objects each time, like real Prisma (Json is not shared by reference).
  const copy = (r: Row) => ({
    ...structuredClone(r),
    choices: structuredClone(r.choices ?? null),
  });
  return {
    oknodProof: {
      async create({ data }: { data: Row }) {
        // Real Prisma rejects a plain null for a nullable Json field.
        if (data.choices === null)
          throw new Error("choices: use Prisma.JsonNull");
        const row = structuredClone({
          ...data,
          createdAt: new Date(data.createdAt),
        });
        rows.push(row);
        return copy(row);
      },
      async findMany(a: {
        where: Record<string, unknown>;
        orderBy: unknown;
        take: unknown;
      }) {
        for (const k of Object.keys(a.where))
          if (!FIELDS.includes(k))
            throw new Error(`unknown field in where: ${k}`);
        if (!Number.isInteger(a.take) || (a.take as number) <= 0)
          throw new Error("take must be a positive integer");
        if (!Array.isArray(a.orderBy))
          throw new Error("orderBy must be an array");
        const order = a.orderBy.map((o: unknown) => {
          const e = o && typeof o === "object" ? Object.entries(o) : [];
          const [k = "", d] = e[0] ?? [];
          if (
            e.length !== 1 ||
            !FIELDS.includes(k) ||
            (d !== "asc" && d !== "desc")
          )
            throw new Error(`bad orderBy entry: ${JSON.stringify(o)}`);
          return [k, d === "asc" ? 1 : -1] as const;
        });
        const val = (v: unknown) =>
          v instanceof Date ? v.getTime() : (v as string | number);
        return rows
          .filter((r) => Object.entries(a.where).every(([k, v]) => r[k] === v))
          .sort((x, y) => {
            for (const [k, dir] of order) {
              const xv = val(x[k]);
              const yv = val(y[k]);
              if (xv !== yv) return (xv < yv ? -1 : 1) * dir;
            }
            return 0;
          })
          .slice(0, a.take as number)
          .map(copy);
      },
    },
  };
}

runStorageContract("prisma-fake", async () => prismaStorage(fakePrisma()));

describe("prismaStorage safety", () => {
  test("list rejects an empty or missing subjectId", async () => {
    const st = prismaStorage(fakePrisma());
    // biome-ignore lint/suspicious/noExplicitAny: deliberately invalid input
    await expect(st.list({ subjectId: undefined as any })).rejects.toThrow();
    await expect(st.list({ subjectId: "" })).rejects.toThrow();
  });

  test("list returns exactly the proof fields, not extra app columns", async () => {
    const fake = fakePrisma();
    const find = fake.oknodProof.findMany;
    fake.oknodProof.findMany = async (a) =>
      (await find(a)).map((r) => ({ ...r, tenantId: "t1", updatedAt: 1 }));
    const st = prismaStorage(fake);
    await st.insert({
      id: "01",
      kind: "cookies",
      subjectId: "s",
      subjectType: "anonymous",
      documentId: "cookies",
      documentVersion: "1",
      documentHash: null,
      action: "accept_all",
      choices: { necessary: true },
      method: "banner",
      locale: null,
      userAgent: null,
      ipHash: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      keyId: "k",
      signature: "sig",
    });
    const [p] = await st.list({ subjectId: "s" });
    expect(Object.keys(p ?? {}).sort()).toEqual([...FIELDS].sort());
  });
});
