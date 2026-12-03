export interface Proof {
  id: string;
  kind: "cookies" | "document";
  subjectId: string;
  subjectType: "user" | "anonymous";
  documentId: string;
  documentVersion: string;
  documentHash: string | null;
  action: "accept_all" | "reject_all" | "custom" | "withdraw" | "accept";
  choices: Record<string, boolean> | null;
  method: "banner" | "preferences" | "checkbox" | "implicit_continue" | "api";
  locale: string | null;
  userAgent: string | null;
  ipHash: string | null;
  /** ISO 8601 UTC */
  createdAt: string;
  keyId: string;
  /** base64url, no padding */
  signature: string;
}

export type UnsignedProof = Omit<Proof, "keyId" | "signature">;

/** Append-only proof store: no update, no delete. */
export interface OknodStorage {
  insert(proof: Proof): Promise<void>;
  /** Newest first; `limit` defaults to 100. */
  list(q: {
    subjectId: string;
    /** Filter on subjectType; a client-chosen anonymousId must never read a user's proofs. */
    subjectType?: "user" | "anonymous";
    documentId?: string;
    limit?: number;
  }): Promise<Proof[]>;
}
