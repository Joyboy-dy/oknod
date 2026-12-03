import type { OknodStorage, Proof } from "./types.ts";

export function memoryStorage(): OknodStorage {
  const proofs: Proof[] = [];
  return {
    async insert(proof) {
      proofs.push(structuredClone(proof));
    },
    async list({ subjectId, subjectType, documentId, limit = 100 }) {
      return proofs
        .map((p, i) => ({ p, i }))
        .filter(
          ({ p }) =>
            p.subjectId === subjectId &&
            (subjectType === undefined || p.subjectType === subjectType) &&
            (documentId === undefined || p.documentId === documentId),
        )
        .sort(
          (a, b) =>
            (a.p.createdAt < b.p.createdAt
              ? 1
              : a.p.createdAt > b.p.createdAt
                ? -1
                : 0) || b.i - a.i,
        )
        .slice(0, limit)
        .map(({ p }) => structuredClone(p));
    },
  };
}
