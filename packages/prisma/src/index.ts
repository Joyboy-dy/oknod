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
        throw new Error(
          "[oknod] subjectId is empty or not a string: pass the user id as a non-empty string, for example String(user.id).",
        );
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
        // Explicit mapping: extra app columns on the row must not reach verify().
        (r): Proof => ({
          id: r.id,
          kind: r.kind,
          subjectId: r.subjectId,
          subjectType: r.subjectType,
          documentId: r.documentId,
          documentVersion: r.documentVersion,
          documentHash: r.documentHash ?? null,
          action: r.action,
          choices: r.choices ?? null,
          method: r.method,
          locale: r.locale ?? null,
          userAgent: r.userAgent ?? null,
          ipHash: r.ipHash ?? null,
          createdAt: r.createdAt.toISOString(),
          keyId: r.keyId,
          signature: r.signature,
        }),
      );
    },
  };
}
