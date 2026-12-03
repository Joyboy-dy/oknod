import type { OknodStorage, Proof } from "@oknod/server";
import { and, desc, eq } from "drizzle-orm";

// Dialect-agnostic: pg, mysql and sqlite tables/dbs share the same query API
// but have no common TS type, so db and table are `any` internally.
// biome-ignore lint/suspicious/noExplicitAny: see above
type AnyDb = any;
// biome-ignore lint/suspicious/noExplicitAny: see above
type AnyTable = any;

export function drizzleStorage(db: AnyDb, table: AnyTable): OknodStorage {
  return {
    async insert(p: Proof) {
      await db.insert(table).values({ ...p, createdAt: new Date(p.createdAt) });
    },
    async list({ subjectId, documentId, subjectType, limit }) {
      const where = and(
        eq(table.subjectId, subjectId),
        documentId === undefined ? undefined : eq(table.documentId, documentId),
        subjectType === undefined
          ? undefined
          : eq(table.subjectType, subjectType),
      );
      const rows = await db
        .select()
        .from(table)
        .where(where)
        .orderBy(desc(table.createdAt), desc(table.id))
        .limit(limit ?? 100);
      // toISOString is exact: createdAt was always produced by toISOString (UTC, ms).
      return (rows as (Omit<Proof, "createdAt"> & { createdAt: Date })[]).map(
        (r) => ({ ...r, createdAt: r.createdAt.toISOString() }),
      );
    },
  };
}
