import { runStorageContract } from "@oknod/server/testing";
import { prismaStorage } from "../src/index.ts";

type Row = Record<string, unknown> & { id: string; createdAt: Date };

// In-memory stand-in for the generated Prisma client (Date createdAt, null choices).
function fakePrisma() {
  const rows: Row[] = [];
  const copy = (r: Row) => ({
    ...r,
    createdAt: new Date(r.createdAt),
    choices: r.choices ?? null,
  });
  return {
    oknodProof: {
      async create({ data }: { data: Row }) {
        // Real Prisma rejects a plain null for a nullable Json field.
        if (data.choices === null)
          throw new Error("choices: use Prisma.JsonNull");
        const row = { ...data, createdAt: new Date(data.createdAt) };
        rows.push(row);
        return copy(row);
      },
      async findMany(a: {
        where: Record<string, unknown>;
        orderBy: { createdAt?: "desc"; id?: "desc" }[];
        take: number;
      }) {
        const cmp = (x: string | number, y: string | number) =>
          x < y ? -1 : x > y ? 1 : 0;
        return rows
          .filter((r) => Object.entries(a.where).every(([k, v]) => r[k] === v))
          .sort(
            (x, y) =>
              cmp(y.createdAt.getTime(), x.createdAt.getTime()) ||
              cmp(y.id, x.id),
          )
          .slice(0, a.take)
          .map(copy);
      },
    },
  };
}

runStorageContract("prisma-fake", async () => prismaStorage(fakePrisma()));
