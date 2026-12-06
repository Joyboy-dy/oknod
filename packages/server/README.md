> AI agents: read `node_modules/@oknod/core/integrate.md`

# @oknod/server

Fetch-API handler for [oknod](../../README.md): records consent and acceptance as Ed25519-signed, append-only proofs.

```sh
bun add @oknod/server
```

## Main exports

- `createOknodServer({ config, storage, signingKey, getSubject, ... })` returns `{ handler, recordAcceptance, checkAcceptance, latest, pendingAcceptance, verify, publicKeys }`.
  - `recordAcceptance({ subjectId, token, request?, headers? })`: `headers` (a `Headers` or a plain object) gives the user agent and IP hash when there is no `Request`, e.g. in a Better Auth hook. `request` wins when both are given.
  - `pendingAcceptance(subjectId, { require: ["terms", "privacy"] })` returns `{ documentId, version }[]`: required documents whose newest user proof is not an `accept` of the current version (none yet, withdrawn, or older version). For OAuth sign-ups, existing accounts and new versions. Throws `OknodBadRequest` on an unknown id or a marketing document (marketing stays refusable, so it is never required).
- Routes under `basePath`: `POST /consent`, `POST /identify`, `POST /accept`, `POST /withdraw`, `GET /pending?require=terms,privacy` (session required; `{ pending: [...] }`, 400 `unknown_document` or `marketing_not_required`), `GET /keys`, `GET /me/proofs`. The session-dependent `GET /pending` and `GET /me/proofs` answer with `cache-control: private, no-store`.
- `generateKeyPair()`, `importSigningKey`, `keyIdOf`.
- `encodeAcceptanceToken`, `verifyProof`, `canonicalJson`, `hashDocuments`, `memoryStorage`.
- Types `RecordAcceptanceArgs`, `PendingDocument`, `Proof`, `OknodStorage`.
- Error classes `OknodBadRequest`, `OknodVersionMismatch`, `OknodMethodNotAllowed`.
- `@oknod/server/testing`: `runStorageContract` to test a custom `OknodStorage` (needs Bun: it imports `bun:test`).

```ts
import {
  createOknodServer,
  memoryStorage,
  type OknodServer,
} from "@oknod/server";

// Created on first use, so builds run without OKNOD_SIGNING_KEY.
let server: Promise<OknodServer> | undefined;
const getOknod = () =>
  (server ??= createOknodServer({
    config: { cookiePolicyVersion: "1", categories: { analytics: {} } },
    storage: memoryStorage(), // use @oknod/drizzle or @oknod/prisma in production
    signingKey: process.env.OKNOD_SIGNING_KEY!,
    getSubject: () => null, // user id from your session
  }));
export const POST = async (req: Request) => (await getOknod()).handler(req);
```

Framework wiring, proof format and operational notes: see the [root README](../../README.md).
