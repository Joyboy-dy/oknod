import type { OknodStorage, Proof } from "@oknod/server";

// Structural type: no runtime dependency on @prisma/client.
// biome-ignore lint/suspicious/noExplicitAny: generated client types are app-specific
type AnyArgs = any;
export type PrismaLike = {
  oknodProof: {
    create(a: { data: AnyArgs }): Promise<AnyArgs>;
    findMany(a: AnyArgs): Promise<AnyArgs[]>;
  };
};

export function prismaStorage(prisma: PrismaLike): OknodStorage {
  return {
    async insert(p: Proof) {
      // Prisma rejects plain null for a nullable Json field: omit it (column defaults to NULL).
      const { choices, ...rest } = p;
      await prisma.oknodProof.create({
        data: {
          ...rest,
          ...(choices === null ? {} : { choices }),
          createdAt: new Date(p.createdAt),
        },
      });
    },
    async list({ subjectId, documentId, subjectType, limit }) {
      // Prisma treats `undefined` as "no filter": never fall through to all subjects.
      if (typeof subjectId !== "string" || subjectId === "")
        throw new Error("oknod: subjectId must be a non-empty string");
      const rows = await prisma.oknodProof.findMany({
        where: {
          subjectId,
          ...(documentId === undefined ? {} : { documentId }),
          ...(subjectType === undefined ? {} : { subjectType }),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit ?? 100,
      });
      // toISOString is exact: createdAt was always produced by toISOString (UTC, ms).
      return rows.map(
        (r): Proof => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
          choices: r.choices ?? null,
          documentHash: r.documentHash ?? null,
          locale: r.locale ?? null,
          userAgent: r.userAgent ?? null,
          ipHash: r.ipHash ?? null,
        }),
      );
    },
  };
}
