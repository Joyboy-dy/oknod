import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const oknodProofs = sqliteTable(
  "oknod_proofs",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    subjectId: text("subject_id").notNull(),
    subjectType: text("subject_type", {
      enum: ["user", "anonymous"],
    }).notNull(),
    documentId: text("document_id").notNull(),
    documentVersion: text("document_version").notNull(),
    documentHash: text("document_hash"),
    action: text("action").notNull(),
    choices: text("choices", { mode: "json" }).$type<Record<string, boolean>>(),
    method: text("method").notNull(),
    locale: text("locale"),
    userAgent: text("user_agent"),
    ipHash: text("ip_hash"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    keyId: text("key_id").notNull(),
    signature: text("signature").notNull(),
  },
  (t) => [
    index("oknod_proofs_subject_doc_created").on(
      t.subjectId,
      t.documentId,
      t.createdAt,
    ),
  ],
);
