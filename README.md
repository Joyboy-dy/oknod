# oknod

Open-source cookie consent with signed proofs of acceptance. The browser library gates your scripts by category. Your server records each choice as an Ed25519-signed, append-only proof in your own database. No dashboard, no third-party service: the data stays with you.

Status: this first release contains `@oknod/core`, `@oknod/server` and the Drizzle and Prisma storage adapters. The banner widgets, the React package and a CLI are coming later. Until then, build your own UI on top of `acceptAll`, `rejectAll` and `set`.

| Package                              | Purpose                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| [`@oknod/core`](packages/core)       | Browser library: consent state, script gating, Google Consent Mode |
| [`@oknod/server`](packages/server)   | Fetch-API handler, signing, proof verification                     |
| [`@oknod/drizzle`](packages/drizzle) | Storage for Drizzle (pg, mysql, sqlite)                            |
| [`@oknod/prisma`](packages/prisma)   | Storage for Prisma                                                 |

## Install

```sh
bun add @oknod/core @oknod/server @oknod/drizzle   # or @oknod/prisma
```

## Browser

```ts
import { init } from "@oknod/core";

const oknod = init({
  endpoint: "/api/oknod",
  cookiePolicyVersion: "2026-12-01",
  categories: { analytics: {}, marketing: {} },
  services: [
    {
      id: "ga4",
      category: "analytics",
      cookies: ["_ga", "_ga_*"],
      googleConsentMode: ["analytics_storage"],
    },
  ],
});

oknod.on("analytics", () => console.log("analytics granted"));
oknod.acceptAll("banner"); // call from your own button
```

Gate a script by giving it `type="text/plain"` and a `data-oknod` category. It runs once that category is granted:

```html
<script type="text/plain" data-oknod="analytics" src="https://example.com/tracker.js"></script>
```

`necessary` is always declared and always `true`. Every other category is `false` until the visitor chooses. Withdrawing a category deletes the cookies listed in its services.

For Google Consent Mode, inline the default (it denies the ad and analytics signals) before loading gtag. `init` then sends the `update` call for you:

```ts
import { gcmDefaultSnippet } from "@oknod/core";
// put the string in an inline <script> in <head>, before the gtag script
const snippet = gcmDefaultSnippet();
```

## Server

Generate a signing key once and store the private part as `OKNOD_SIGNING_KEY`:

```ts
import { generateKeyPair } from "@oknod/server";
const { privateKeyPkcs8, publicKeySpki, keyId } = await generateKeyPair();
console.log(privateKeyPkcs8); // -> OKNOD_SIGNING_KEY (keep secret)
```

Create the server once and reuse it:

```ts
import { createOknodServer } from "@oknod/server";
import { drizzleStorage } from "@oknod/drizzle";
import { oknodProofs } from "@oknod/drizzle/pg";
import { db } from "./db";

export const oknod = await createOknodServer({
  config: {
    cookiePolicyVersion: "2026-12-01",
    categories: { analytics: {}, marketing: {} },
    documents: {
      terms: { version: "3", source: "./legal/terms.md" },
      newsletter: {
        version: "1",
        type: "marketing",
        text: "I agree to receive the newsletter.",
      },
    },
  },
  storage: drizzleStorage(db, oknodProofs),
  signingKey: process.env.OKNOD_SIGNING_KEY!,
  // Return the user id from YOUR session, never from the request body.
  getSubject: async (req) => (await getSession(req))?.userId ?? null,
});
```

Other options: `basePath` (default `/api/oknod`), `previousPublicKeys` (after rotating a key), `rateLimit(req)` (return `false` to answer 429; POST routes only), `hashIp`.

In `source`, a path resolves against the process working directory.

Without `endpoint` in the browser config, no proof is recorded: `init` logs one `console.info` and consent stays local to the cookie.

Routes: `POST /consent`, `POST /identify`, `POST /accept`, `POST /withdraw`, `GET /keys`, `GET /me/proofs` (the latest 100 proofs of the signed-in user at most).

POST routes only accept `Content-Type: application/json` and answer 415 otherwise. This blocks cross-site HTML forms from forging proofs.

### Next.js

```ts
// app/api/oknod/[...path]/route.ts
import { oknod } from "@/lib/oknod";

export const GET = (req: Request) => oknod.handler(req);
export const POST = (req: Request) => oknod.handler(req);
```

### Elysia

```ts
import { Elysia } from "elysia";
import { oknod } from "./oknod";

new Elysia()
  .all("/api/oknod/*", ({ request }) => oknod.handler(request))
  .listen(3000);
```

### TanStack Start

```ts
// src/routes/api/oknod/$.ts
import { createFileRoute } from "@tanstack/react-router";
import { oknod } from "~/oknod";

export const Route = createFileRoute("/api/oknod/$")({
  server: {
    handlers: {
      GET: ({ request }) => oknod.handler(request),
      POST: ({ request }) => oknod.handler(request),
    },
  },
});
```

Check the route API of your TanStack Start version: it has changed between releases. The only requirement is to pass the incoming `Request` to `oknod.handler`.

## Recording acceptance at signup

```ts
import { encodeAcceptanceToken } from "@oknod/server";

// in your signup handler, after the user exists
// 1. terms and privacy: one required checkbox
const token = encodeAcceptanceToken({
  d: [["terms", "3"]], // [documentId, version] pairs
  m: "checkbox", // or "implicit_continue" (legal documents only)
  l: "en",
});
await oknod.recordAcceptance({ subjectId: user.id, token, request });

// 2. newsletter: its own optional checkbox, its own token
if (body.newsletter) {
  const nl = encodeAcceptanceToken({ d: [["newsletter", "1"]], m: "checkbox" });
  await oknod.recordAcceptance({ subjectId: user.id, token: nl, request });
}

// latest() returns the newest proof as-is, which may be a withdrawal or an old version
const last = await oknod.latest(user.id, "newsletter"); // Proof | null
const subscribed = last?.action === "accept" && last.documentVersion === "1"; // the current version
```

The server sets `createdAt`, `documentHash` and the subject. A `type: "marketing"` document rejects `implicit_continue`, cannot share a token with another document, and a version that differs from the config is refused.

## Proof format

| Field                           | Meaning                                                                     |
| ------------------------------- | --------------------------------------------------------------------------- |
| `id`                            | UUIDv7                                                                      |
| `kind`                          | `cookies` or `document`                                                     |
| `subjectId`, `subjectType`      | `user` or `anonymous`                                                       |
| `documentId`, `documentVersion` | `cookies` plus the cookie policy version, or your document id and version   |
| `documentHash`                  | SHA-256 hex of the document text, `null` if only a `url` is known           |
| `action`                        | `accept_all`, `reject_all`, `custom`, `withdraw`, `accept`                  |
| `choices`                       | Full category map for cookie proofs, else `null`                            |
| `method`                        | `banner`, `preferences`, `checkbox`, `implicit_continue`, `api`             |
| `locale`, `userAgent`           | As sent / truncated to 256 characters, or `null`                            |
| `ipHash`                        | Truncated-IP HMAC when `hashIp: true`, else `null`. The IP is never stored. |
| `createdAt`                     | ISO 8601 UTC                                                                |
| `keyId`                         | First 16 hex chars of SHA-256 of the public key                             |
| `signature`                     | Ed25519, base64url without padding                                          |

The signature covers the canonical JSON (keys sorted, RFC 8785 style) of every field except `signature`.

### Verifying a proof

Inside your app: `await oknod.verify(proof)`. Elsewhere, fetch the public keys from `GET /api/oknod/keys` (`{ keys: { [keyId]: spkiBase64 } }`), pick the key matching `proof.keyId`, and check the Ed25519 signature over the canonical JSON of the proof without `signature`. `verifyProof(proof, keys)` and `canonicalJson` are exported from `@oknod/server`.

## Operational notes

- Run tests with `bun run test`, not bare `bun test`: core's DOM tests and the server tests must run in separate processes.
- `@oknod/core` and `@oknod/server` resolve through `dist`: build first (`bun run build`) when developing.
- `hashDocuments` reads `source` files with Bun or Node. On edge runtimes, pass `text` instead.
- The handler does no CORS handling: serve the endpoint from the same origin as your site.
- `hashIp` reads the first `x-forwarded-for` entry. A client can set it unless your proxy overwrites it.
- Proofs are append-only. If storage fails part-way through `recordAcceptance`, earlier proofs stay stored.
- `getSubject` must return the id from your own session. A `userId` sent by the client is always ignored.
- Request bodies are limited to 4096 bytes.
- `@oknod/server/testing` imports `bun:test`: it needs Bun.

## Not legal advice

oknod gives you technical building blocks. It does not make you compliant with the GDPR, the ePrivacy rules or any other law. Ask a lawyer.

## License

MIT
