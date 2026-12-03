import { Database } from "bun:sqlite";
import { runStorageContract } from "@oknod/server/testing";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { drizzleStorage } from "../src/index.ts";
import { oknodProofs } from "../src/sqlite.ts";

runStorageContract("drizzle-sqlite", async () => {
  const sqlite = new Database(":memory:");
  sqlite.run(`CREATE TABLE oknod_proofs (
    id text PRIMARY KEY NOT NULL,
    kind text NOT NULL,
    subject_id text NOT NULL,
    subject_type text NOT NULL,
    document_id text NOT NULL,
    document_version text NOT NULL,
    document_hash text,
    action text NOT NULL,
    choices text,
    method text NOT NULL,
    locale text,
    user_agent text,
    ip_hash text,
    created_at integer NOT NULL,
    key_id text NOT NULL,
    signature text NOT NULL
  )`);
  return drizzleStorage(drizzle(sqlite), oknodProofs);
});
