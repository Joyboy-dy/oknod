> AI agents: read `node_modules/@oknod/core/integrate.md`

# @oknod/server

Fetch-API handler for [oknod](../../README.md): records consent and acceptance as Ed25519-signed, append-only proofs.

```sh
bun add @oknod/server
```

## Main exports

- `createOknodServer({ config, storage, signingKey, getSubject, ... })` returns `{ handler, recordAcceptance, latest, verify, publicKeys }`.
- `generateKeyPair()`, `importSigningKey`, `keyIdOf`.
- `encodeAcceptanceToken`, `verifyProof`, `canonicalJson`, `hashDocuments`, `memoryStorage`.
- Error classes `OknodBadRequest`, `OknodVersionMismatch`, `OknodMethodNotAllowed`.
- `@oknod/server/testing`: `runStorageContract` to test a custom `OknodStorage` (needs Bun: it imports `bun:test`).

```ts
import { createOknodServer, memoryStorage } from "@oknod/server";

const oknod = await createOknodServer({
  config: { cookiePolicyVersion: "1", categories: { analytics: {} } },
  storage: memoryStorage(), // use @oknod/drizzle or @oknod/prisma in production
  signingKey: process.env.OKNOD_SIGNING_KEY!,
  getSubject: () => null, // user id from your session
});
export const POST = (req: Request) => oknod.handler(req);
```

Framework wiring, proof format and operational notes: see the [root README](../../README.md).
