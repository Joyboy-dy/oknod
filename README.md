# oknod

Open-source cookie consent with signed proofs of acceptance. The browser library gates your scripts by category. Your server records each choice as an Ed25519-signed, append-only proof in your own database. No dashboard, no third-party service: the data stays with you.

![Format A: bottom bar](docs/images/banner.png)

| Format B: corner card                  | Format C: centered modal        |
| -------------------------------------- | ------------------------------- |
| ![Corner card](docs/images/corner.png) | ![Modal](docs/images/modal.png) |

Status: `@oknod/core`, `@oknod/server`, the Drizzle and Prisma storage adapters, the widgets (`@oknod/widgets`) and the React bindings (`@oknod/react`) are available. Core plus all widgets weigh about 15.1 KB gzip. A CLI is coming later. You can also skip the widgets and build your own UI on top of `acceptAll`, `rejectAll` and `set`.

| Package                              | Purpose                                                                                                  |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| [`@oknod/core`](packages/core)       | Browser library: consent state, script gating, Google Consent Mode                                       |
| [`@oknod/server`](packages/server)   | Fetch-API handler, signing, proof verification                                                           |
| [`@oknod/widgets`](packages/widgets) | Web Components: banner (3 formats), preferences, reopen button, signup acceptance field, acceptance gate |
| [`@oknod/react`](packages/react)     | React 19 provider, hooks and components, SSR-safe                                                        |
| [`@oknod/drizzle`](packages/drizzle) | Storage for Drizzle (pg, mysql, sqlite)                                                                  |
| [`@oknod/prisma`](packages/prisma)   | Storage for Prisma                                                                                       |

## Using an AI agent?

[`docs/agents/integrate.md`](docs/agents/integrate.md) is a step-by-step procedure written for coding agents (Claude Code, Cursor, Codex…): detect the stack, install, configure, wire the server, the client and the signup form, then verify. It ships inside `@oknod/core`, so after install you can tell your agent: "Add oknod to this project by following `node_modules/@oknod/core/integrate.md`." [`llms.txt`](llms.txt) lists the docs in the [llms.txt](https://llmstxt.org) format.

The repository also has an Agent Skill, [`skills/oknod`](skills/oknod/SKILL.md), so your agent reaches for the guide on its own whenever you ask for a cookie banner, consent or terms acceptance. To install it, copy the `skills/oknod` folder into your project's `.claude/skills/` (Claude Code), or into your agent's skills folder.

## Install

```sh
bun add @oknod/core @oknod/server @oknod/drizzle   # or @oknod/prisma
bun add @oknod/widgets                              # banner and preferences UI
bun add @oknod/react                                # React 19 bindings
```

## Browser

```ts
import { init } from "@oknod/core";

const oknod = init({
  endpoint: "/api/oknod", // a path, or a full origin such as "https://example.com/api/oknod"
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

For the ready-made banner, add the widgets (see [`@oknod/widgets`](packages/widgets), or [`@oknod/react`](packages/react) for React):

```ts
import { mountWidgets } from "@oknod/widgets";

mountWidgets(oknod); // banner, preferences dialog and reopen button, at idle
```

`init` runs once per page: reload to apply a config change. Call `oknod.openPreferences()` from a footer link to let visitors change their mind.

Gate a script by giving it `type="text/plain"` and a `data-oknod` category. It runs once that category is granted:

```html
<script type="text/plain" data-oknod="analytics" src="https://example.com/tracker.js"></script>
```

`necessary` is always declared and always `true`. Every other category is `false` until the visitor chooses. Withdrawing a category deletes the cookies listed in its services.

No tracker at all? Leave `categories` empty: there is nothing to consent to, so the widgets show no banner and no reopen button, and `openPreferences()` (from a footer link) shows a "necessary cookies only" notice. `hasOptional(config)` tells you which case you are in. French sites that say "tu" set `tone: "informal"`.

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

Declare the config once, in a module that both the browser and the server import:

```ts
// lib/oknod-config.ts
import type { OknodConfig } from "@oknod/core";

export const oknodConfig: OknodConfig = {
  endpoint: "/api/oknod",
  cookiePolicyVersion: "2026-12-01",
  privacyPolicyUrl: "/privacy",
  categories: { analytics: {}, marketing: {} },
  documents: {
    terms: { version: "3", url: "/terms", source: "./legal/terms.md" },
    privacy: { version: "2", url: "/privacy", source: "./legal/privacy.md" },
    newsletter: {
      version: "1",
      type: "marketing",
      text: "I agree to receive the newsletter.",
    },
  },
};
```

Both sides must declare the same documents and versions: a token whose version differs from the server config is refused (`OknodVersionMismatch`, HTTP 409), and a document missing on either side is an error.

Create the server once, on first use, and reuse it. Creating it lazily keeps `next build` and Docker build stages working without `OKNOD_SIGNING_KEY`:

```ts
// lib/oknod.ts (server only)
import { drizzleStorage } from "@oknod/drizzle";
import { oknodProofs } from "@oknod/drizzle/pg";
import { createOknodServer, type OknodServer } from "@oknod/server";
import { db } from "./db";
import { oknodConfig } from "./oknod-config";

let server: Promise<OknodServer> | undefined;

export const getOknod = () =>
  (server ??= createOknodServer({
    config: oknodConfig,
    storage: drizzleStorage(db, oknodProofs),
    signingKey: process.env.OKNOD_SIGNING_KEY!,
    // Return the user id from YOUR session, never from the request body.
    getSubject: async (req) => (await getSession(req))?.userId ?? null,
  }));
```

Other options: `basePath` (default `/api/oknod`), `previousPublicKeys` (after rotating a key), `rateLimit(req)` (return `false` to answer 429; POST routes only), `hashIp`.

In `source`, a path resolves against the process working directory.

Without `endpoint` in the browser config, no proof is recorded: `init` logs one `console.info` and consent stays local to the cookie. `endpoint: "/"` counts as no endpoint (the trailing slash is trimmed, leaving an empty string): if the oknod route is mounted at the root, use the full origin, for example `"https://example.com"`.

Routes: `POST /consent`, `POST /identify`, `POST /accept`, `POST /withdraw`, `GET /keys`, `GET /me/proofs` (the latest 100 proofs of the signed-in user at most).

POST routes only accept `Content-Type: application/json` and answer 415 otherwise. This blocks cross-site HTML forms from forging proofs.

Do not add a CORS policy that allows credentials (`Access-Control-Allow-Credentials: true` with a foreign origin) on the oknod route. A credentialed cross-origin `fetch` can send `application/json` with the visitor's cookies, which undoes this protection. Keep the endpoint same-origin.

### Next.js

```ts
// app/api/oknod/[...path]/route.ts
import { getOknod } from "@/lib/oknod";

export const GET = async (req: Request) => (await getOknod()).handler(req);
export const POST = async (req: Request) => (await getOknod()).handler(req);
```

### Elysia

```ts
import { Elysia } from "elysia";
import { getOknod } from "./lib/oknod";

new Elysia()
  .all("/api/oknod/*", async ({ request }) =>
    (await getOknod()).handler(request),
  )
  .listen(3000);
```

### TanStack Start

```ts
// src/routes/api/oknod/$.ts
import { createFileRoute } from "@tanstack/react-router";
import { getOknod } from "~/lib/oknod";

export const Route = createFileRoute("/api/oknod/$")({
  server: {
    handlers: {
      GET: async ({ request }) => (await getOknod()).handler(request),
      POST: async ({ request }) => (await getOknod()).handler(request),
    },
  },
});
```

Check the route API of your TanStack Start version: it has changed between releases. The only requirement is to pass the incoming `Request` to `handler` and return its `Response`.

## Recording acceptance at signup

```ts
import { encodeAcceptanceToken } from "@oknod/server";

// in your signup handler, after the user exists
const oknod = await getOknod();

// 1. terms: one required checkbox (the token lists exactly one document)
const token = encodeAcceptanceToken({
  d: [["terms", "3"]], // [documentId, version] pairs
  m: "checkbox", // or "implicit_continue" (legal documents only)
  l: "en",
});
await oknod.recordAcceptance({ subjectId: user.id, token, request });

// 2. newsletter: its own optional checkbox, its own token
const wantsNewsletter = form.get("newsletter") === "on"; // `form` is your parsed FormData
if (wantsNewsletter) {
  const nl = encodeAcceptanceToken({ d: [["newsletter", "1"]], m: "checkbox" });
  await oknod.recordAcceptance({ subjectId: user.id, token: nl, request });
}

// latest() returns the newest proof as-is, which may be a withdrawal or an old version
const last = await oknod.latest(user.id, "newsletter"); // Proof | null
const subscribed = last?.action === "accept" && last.documentVersion === "1"; // the current version
```

With the widgets you do not build tokens by hand: each `<oknod-policy-acceptance>` (or `<PolicyAcceptance>` in React) submits a token in the `oknod_acceptance` field, and your handler records each one. The fields render in the browser after hydration, so a form sent before that (or without JavaScript) has no token: `checkAcceptance` validates the tokens and refuses it before the user is created (`OknodVersionMismatch` means a stale terms version, and `OknodVersionMismatch` and `OknodBadRequest` come from `@oknod/server`).

```ts
const tokens = formData.getAll("oknod_acceptance").filter(Boolean) as string[];
const oknod = await getOknod();
try {
  oknod.checkAcceptance(tokens, { require: ["terms", "privacy"] }); // stores nothing
} catch (e) {
  throw new Error(
    e instanceof OknodVersionMismatch
      ? "The terms changed: reload the page and accept them again."
      : "Accept the terms of service to create an account.",
  );
}
const user = await createUser(/* … */);
for (const token of tokens)
  await oknod.recordAcceptance({ subjectId: user.id, token, request });
```

No `Request` at hand, for example in a Better Auth database hook? Pass `headers` instead: `recordAcceptance({ subjectId, token, headers })` reads the user agent and IP hash from them. The [agent guide](docs/agents/integrate.md#7-forms) has a complete Better Auth recipe.

### OAuth sign-ups and existing accounts

Users who signed up with an OAuth provider, before oknod, or before a new version of the terms have no valid proof. `pendingAcceptance(userId, { require: ["terms", "privacy"] })` returns what they still have to accept (`GET /api/oknod/pending?require=terms,privacy` for the signed-in user), and the ready-made gate asks them in a dialog they cannot dismiss: accept, or sign out.

```tsx
<AcceptanceGate require={["terms", "privacy"]} onSignOut={signOut} />; // @oknod/react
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

Inside your app: `await (await getOknod()).verify(proof)`. Elsewhere, fetch the public keys from `GET /api/oknod/keys` (`{ keys: { [keyId]: spkiBase64 } }`), pick the key matching `proof.keyId`, and check the Ed25519 signature over the canonical JSON of the proof without `signature`. `verifyProof(proof, keys)` and `canonicalJson` are exported from `@oknod/server`.

## Operational notes

- Run tests with `bun run test`, not bare `bun test`: core's DOM tests and the server tests must run in separate processes.
- `@oknod/core` and `@oknod/server` resolve through `dist`: build first (`bun run build`) when developing.
- `hashDocuments` reads `source` files with Bun or Node. On edge runtimes, pass `text` instead.
- The handler does no CORS handling: serve the endpoint from the same origin as your site.
- `hashIp` reads the first `x-forwarded-for` entry. A client can set it unless your proxy overwrites it.
- Proofs are append-only. If storage fails part-way through `recordAcceptance`, earlier proofs stay stored.
- oknod never deletes a proof, and a proof cannot be pseudonymized (the signature covers `subjectId`). Retention, the privacy policy sentence and account deletion: see [the agent guide](docs/agents/integrate.md#5-server).
- `getSubject` must return the id from your own session. A `userId` sent by the client is always ignored.
- Request bodies are limited to 4096 bytes.
- `@oknod/server/testing` imports `bun:test`: it needs Bun.

## Not legal advice

oknod gives you technical building blocks. It does not make you compliant with the GDPR, the ePrivacy rules or any other law. Ask a lawyer.

## License

MIT
