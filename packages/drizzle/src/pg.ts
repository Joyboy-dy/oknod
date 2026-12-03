import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const oknodProofs = pgTable(
  "oknod_proofs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    kind: text("kind").notNull(),
    subjectId: text("subject_id").notNull(),
    subjectType: text("subject_type", {
      enum: ["user", "anonymous"],
    }).notNull(),
    documentId: text("document_id").notNull(),
    documentVersion: text("document_version").notNull(),
    documentHash: text("document_hash"),
    action: text("action").notNull(),
    choices: jsonb("choices").$type<Record<string, boolean>>(),
    method: text("method").notNull(),
    locale: text("locale"),
    userAgent: text("user_agent"),
    ipHash: text("ip_hash"),
    createdAt: timestamp("created_at", {
      precision: 3,
      withTimezone: true,
      mode: "date",
    }).notNull(),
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
