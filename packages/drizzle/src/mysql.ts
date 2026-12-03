import {
  datetime,
  index,
  json,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";

// varchar (not text) where MySQL needs a bounded type: PK and indexed columns.
export const oknodProofs = mysqlTable(
  "oknod_proofs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    kind: varchar("kind", { length: 64 }).notNull(),
    subjectId: varchar("subject_id", { length: 255 }).notNull(),
    subjectType: varchar("subject_type", {
      length: 16,
      enum: ["user", "anonymous"],
    }).notNull(),
    documentId: varchar("document_id", { length: 255 }).notNull(),
    documentVersion: varchar("document_version", { length: 64 }).notNull(),
    documentHash: text("document_hash"),
    action: varchar("action", { length: 64 }).notNull(),
    choices: json("choices").$type<Record<string, boolean>>(),
    method: varchar("method", { length: 64 }).notNull(),
    locale: varchar("locale", { length: 35 }),
    userAgent: text("user_agent"),
    ipHash: text("ip_hash"),
    createdAt: datetime("created_at", { fsp: 3, mode: "date" }).notNull(),
    keyId: varchar("key_id", { length: 255 }).notNull(),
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
