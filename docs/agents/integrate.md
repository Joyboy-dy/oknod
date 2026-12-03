# Integrate oknod

You are an AI coding agent adding oknod to the user's project. Run the nine steps in order. Each step says what to look at, what to write and when it is done. Stop and ask the user only where a step tells you to.

oknod shows a cookie banner that blocks trackers until the visitor chooses. It records each choice, and each terms acceptance at signup, as an Ed25519-signed proof in the project's own database. Background: [README](https://github.com/Joyboy-dy/oknod/blob/main/README.md).

## 1. Detect

Read every `package.json` (all workspaces), the lockfile and the files named below. Write down one answer per row: the next steps use them.

| Question | How to decide |
| --- | --- |
| Package manager | `bun.lock` or `bun.lockb`: bun. `pnpm-lock.yaml`: pnpm. `yarn.lock`: yarn. `package-lock.json`: npm. |
| Framework | `next` and an `app/` or `src/app/` folder: Next.js App Router. `next` and only `pages/` or `src/pages/`: Next.js Pages Router. `@tanstack/react-start`: TanStack Start. `elysia`: Elysia. Anything else: Other. |
| React | `react` 19: use `@oknod/react`. React 18 or no React: use `@oknod/widgets` directly. |
| ORM | `drizzle-orm`: Drizzle. Its dialect is `dialect` in `drizzle.config.*` (`postgresql`, `mysql`, `sqlite`, `turso` = sqlite) or the schema imports (`drizzle-orm/pg-core`, `mysql-core`, `sqlite-core`). `prisma` and a `schema.prisma`: Prisma. Else: Other. |
| Session | The call the app's protected pages and API routes already make to get the signed-in user: `auth()` (Auth.js v5, `@clerk/nextjs`), `auth.api.getSession` (`better-auth`), `supabase.auth.getUser` (`@supabase/ssr`), or a helper in `lib/`, `src/lib/`, `server/`. |
| Trackers | Dependencies listed in the table of step 3, plus a search of the source (not `node_modules`) for `gtag(`, `googletagmanager`, `fbq(`, `connect.facebook.net`, `hotjar` and `posthog`. |
| Language | `<html lang>` in the root layout or `index.html`: `locale` is `"fr"` or `"en"`. |
| Legal pages | The URLs of the privacy policy and the terms (routes or files named privacy, confidentialite, terms, cgu, legal), and the files holding their text, if any. |
| Signup | The signup form, the server code that creates the user, and whether the form already has a newsletter opt-in. |

Then pick the files from these tables:

| Framework | Server route (step 5) | Client root (step 6) |
| --- | --- | --- |
| Next.js App Router | `app/api/oknod/[...path]/route.ts` (`src/app/…` if the app lives in `src/`) | `app/layout.tsx` |
| Next.js Pages | the same `app/api/oknod/[...path]/route.ts`, in an `app/` folder next to `pages/` | `pages/_app.tsx` |
| TanStack Start | `src/routes/api/oknod/$.ts` | `src/routes/__root.tsx` |
| Elysia | one `.all("/api/oknod/*", …)` on the existing app | the front-end entry (see Other) |
| Other | a catch-all `/api/oknod/*` route that passes a Fetch `Request` and returns the `Response` | the browser entry that runs once per page (`src/main.ts`) |

| ORM | Storage package | Schema |
| --- | --- | --- |
| Drizzle | `@oknod/drizzle` and `@oknod/drizzle/pg`, `/mysql` or `/sqlite` | re-export the `oknodProofs` table, then migrate |
| Prisma | `@oknod/prisma` | copy the `OknodProof` model, then migrate |
| Other | ask the user | a custom `OknodStorage`, see [@oknod/server](https://github.com/Joyboy-dy/oknod/blob/main/packages/server/README.md) |

Stop and ask the user when:

- a consent tool is already there (`react-cookie-consent`, `vanilla-cookieconsent`, `tarteaucitron`, Cookiebot, OneTrust, Axeptio, Didomi): ask whether to replace it;
- there is no privacy policy page: the banner must link to one;
- no tracker was found: ask whether they still want the banner (if not, pass `widgets={false}` to the provider, or call `defineWidgets(oknod)` instead of `mountWidgets`, and skip the gating);
- the framework only has Node `req`/`res` (Express, Fastify) and no Fetch `Request` adapter, or the ORM is Other.

## 2. Install

Always `@oknod/core @oknod/server @oknod/widgets`, plus `@oknod/react` for React 19, plus `@oknod/drizzle` or `@oknod/prisma`. Example for React 19 and Drizzle:

| Package manager | Command |
| --- | --- |
| bun | `bun add @oknod/core @oknod/server @oknod/widgets @oknod/react @oknod/drizzle` |
| pnpm | `pnpm add @oknod/core @oknod/server @oknod/widgets @oknod/react @oknod/drizzle` |
| npm | `npm install @oknod/core @oknod/server @oknod/widgets @oknod/react @oknod/drizzle` |
| yarn | `yarn add @oknod/core @oknod/server @oknod/widgets @oknod/react @oknod/drizzle` |

In a monorepo, run it in the app's folder (or `pnpm add --filter <app> …`). Done when `node_modules/@oknod/core/integrate.md` exists.

## 3. Configure

Create `oknod.json` at the project root. It is the only config: the browser and the server both read it, so documents and versions always match (a mismatch is refused with HTTP 409).

```json
{
  "$schema": "./node_modules/@oknod/core/schema.json",
  "endpoint": "/api/oknod",
  "locale": "en",
  "privacyPolicyUrl": "/privacy",
  "cookiePolicyVersion": "2026-12-01",
  "categories": { "analytics": {}, "marketing": {} },
  "services": [],
  "documents": {
    "terms": { "version": "1", "url": "/terms" },
    "privacy": { "version": "1", "url": "/privacy" },
    "newsletter": {
      "version": "1",
      "type": "marketing",
      "text": "I agree to receive the newsletter by email."
    }
  },
  "texts": {
    "doc:terms": "terms of service",
    "doc:privacy": "privacy policy",
    "doc:newsletter": "email newsletter"
  }
}
```

Fill it from step 1:

- `locale` and `privacyPolicyUrl`: the values found. `cookiePolicyVersion`: today's date. Change it whenever categories or services change: every visitor is asked again.
- `services`: one entry per tracker found, from the table below. `categories`: only the categories those services use. `necessary` is always declared for you.
- `documents`: only if the project has a signup form. `url` is the page linked from the checkbox. Add `"source": "./legal/terms.md"` when the repository holds the text: the server hashes it into each proof (the path resolves against the server's working directory). `source` and `text` are read on the server only; on an edge runtime use `text`. Change a document's `version` whenever its text changes.
- `newsletter` (`"type": "marketing"`): only if the signup form has a newsletter opt-in. Otherwise remove it and its `texts` key.
- `texts["doc:<id>"]`: the name shown in the checkbox label, in the site's language ("I accept the terms of service and privacy policy.").
- `$schema` gives editor autocompletion; adjust the path if `node_modules` is not next to `oknod.json`.

| Found in the project | Entry in `services` | How to gate it (step 6) |
| --- | --- | --- |
| `@vercel/analytics` | `{ "id": "vercel-analytics", "category": "analytics" }` (sets no cookie) | `<ConsentGate>` around `<Analytics />` |
| `posthog-js` | `{ "id": "posthog", "category": "analytics", "cookies": ["ph_*"] }` | `posthog.init` inside `oknod.on("analytics")` |
| `@sentry/*` | `{ "id": "sentry", "category": "necessary" }` (error monitoring, sets no cookie) | none; with `replayIntegration`, ask the user |
| `react-ga4`, `gtag(`, `googletagmanager.com/gtag/js`, `GoogleAnalytics` from `@next/third-parties` | `{ "id": "google-analytics", "category": "analytics", "cookies": ["_ga", "_ga_*"], "googleConsentMode": ["analytics_storage"] }` | script tags, `<ConsentGate>` or `oknod.on`; plus the Consent Mode default |
| Meta Pixel: `fbq(`, `connect.facebook.net`, `react-facebook-pixel` | `{ "id": "meta-pixel", "category": "marketing", "cookies": ["_fbp", "_fbc"] }` | script tag, or `ReactPixel.init` inside `oknod.on("marketing")` |
| Hotjar: `static.hotjar.com`, `@hotjar/browser` | `{ "id": "hotjar", "category": "analytics", "cookies": ["_hj*"] }` | script tag, or `Hotjar.init` inside `oknod.on("analytics")` |
| anything else that sets cookies or tracks visitors | ask the user for its category and cookie names | by how it loads |

Then create the one module that both sides import:

```ts
// lib/oknod-config.ts: imported by the browser AND the server, never duplicated
import type { OknodConfig } from "@oknod/core";
import config from "../oknod.json"; // the path from this file to the project root

export const oknodConfig = config as OknodConfig;
```

If TypeScript cannot import the JSON, set `"resolveJsonModule": true` in `tsconfig.json`. Plain Node ESM without a bundler needs `with { type: "json" }` on the import. Done when the project typechecks.

## 4. Keys

Proofs are signed with an Ed25519 key that lives in `OKNOD_SIGNING_KEY`. If that variable already exists in an env file, keep it and skip this step.

Put the key in the env file that already holds the project's server secrets (where `DATABASE_URL` or the auth secret is): usually `.env.local` for Next.js, `.env` otherwise. This command appends the line without printing the key (replace `.env.local` if needed; use `node --input-type=module -e` instead of `bun -e` without Bun):

```sh
bun -e "import { appendFileSync } from 'node:fs'; import { generateKeyPair } from '@oknod/server'; appendFileSync('.env.local', '\nOKNOD_SIGNING_KEY=' + (await generateKeyPair()).privateKeyPkcs8 + '\n')"
```

Then:

- `git check-ignore .env.local` must print the file name. If it prints nothing, add the file to `.gitignore` before anything else.
- If the project has an `.env.example`, add an empty `OKNOD_SIGNING_KEY=` line to it.
- Tell the user to set `OKNOD_SIGNING_KEY` in production (hosting secrets) with a key generated the same way, and to keep it: rotating needs `previousPublicKeys` ([README](https://github.com/Joyboy-dy/oknod/blob/main/README.md#server)).

## 5. Server

**Storage.** Drizzle: in the schema file that `drizzle.config.*` points to (or a new file in its schema folder), add the line below with the dialect from step 1. Prisma: copy the `OknodProof` model from `node_modules/@oknod/prisma/schema.prisma` into the project's `schema.prisma` without renaming it (MySQL: add `@db.Text` to `userAgent` and `signature`).

```ts
export { oknodProofs } from "@oknod/drizzle/pg"; // or "@oknod/drizzle/mysql", "@oknod/drizzle/sqlite"
```

Then run the project's own migration scripts if `package.json` has them, else `npx drizzle-kit generate` and `npx drizzle-kit migrate`, or `npx prisma migrate dev --name oknod` and `npx prisma generate`. Done when the database has an `oknod_proofs` table.

**Server instance.** Create `lib/oknod.ts` next to `lib/oknod-config.ts`. It is server-only: never import it from client code.

```ts
// lib/oknod.ts
import { drizzleStorage } from "@oknod/drizzle";
import { oknodProofs } from "@oknod/drizzle/pg"; // same dialect as above
import { createOknodServer } from "@oknod/server";
import { db } from "@/db"; // the project's Drizzle instance
import { oknodConfig } from "@/lib/oknod-config";

export const oknod = await createOknodServer({
  config: oknodConfig,
  storage: drizzleStorage(db, oknodProofs),
  signingKey: process.env.OKNOD_SIGNING_KEY!,
  // The signed-in user's id from the project's session, or null; never from the request body.
  // Replace getSession with the project's call (table below).
  getSubject: async (req) => (await getSession(req))?.user.id ?? null,
});
```

With Prisma, replace the two Drizzle imports and the `storage` line:

```ts
import { prismaStorage } from "@oknod/prisma";
import { prisma } from "@/lib/prisma"; // the project's PrismaClient instance

// in createOknodServer({ … }):
//   storage: prismaStorage(prisma),
```

Write `getSubject` with the session call found in step 1. It receives the incoming `Request` and returns the user id as a string (`String(id)` for numbers), or `null` for a visitor. The usual forms, to match against the project's code:

| Session library | `getSubject` |
| --- | --- |
| Auth.js v5 (`auth` from `auth.ts`) | `async () => (await auth())?.user?.id ?? null` (if `user.id` is undefined, set `session.user.id = token.sub` in the Auth.js `session` callback) |
| Clerk (`@clerk/nextjs/server`) | `async () => (await auth()).userId` |
| better-auth | `async (req) => (await auth.api.getSession({ headers: req.headers }))?.user.id ?? null` |
| Supabase (`@supabase/ssr`) | `async () => (await (await createClient()).auth.getUser()).data.user?.id ?? null` |
| Custom | the helper the protected routes use, called with `req` or its cookies |

Use the imports and aliases the project already uses (`@/`, `~/` or relative paths). `await` at the top level is fine in Next.js, TanStack Start and Bun. Keep the Node.js runtime: do not add `export const runtime = "edge"` unless every document uses `text`.

**Route.** Create the file chosen in step 1:

```ts
// Next.js (App or Pages Router): app/api/oknod/[...path]/route.ts
import { oknod } from "@/lib/oknod";

export const GET = (req: Request) => oknod.handler(req);
export const POST = (req: Request) => oknod.handler(req);
```

```ts
// TanStack Start: src/routes/api/oknod/$.ts
import { createFileRoute } from "@tanstack/react-router";
import { oknod } from "~/lib/oknod";

export const Route = createFileRoute("/api/oknod/$")({
  server: {
    handlers: {
      GET: ({ request }) => oknod.handler(request),
      POST: ({ request }) => oknod.handler(request),
    },
  },
});
```

```ts
// Elysia: on the existing app
app.all("/api/oknod/*", ({ request }) => oknod.handler(request));
```

Other frameworks: any catch-all route that passes the Fetch `Request` and returns the `Response` works (Hono: `app.all("/api/oknod/*", (c) => oknod.handler(c.req.raw))`). The route must be `/api/oknod/*`, the same path as `endpoint`; otherwise set both `endpoint` and the `basePath` option.

If a middleware (`middleware.ts`, or `proxy.ts` in Next.js 16) requires sign-in on `/api/*`, let `/api/oknod/` through: anonymous visitors post their cookie choice there, and the handler checks the session itself where needed. Done when `GET /api/oknod/keys` answers (step 8).

## 6. Client

**React 19.** Edit the existing root (step 1) and wrap what is inside `<body>` with the provider. Keep everything else. It runs `init` once in the browser and mounts the banner, the preferences dialog and the reopen button after hydration:

```tsx
// app/layout.tsx (a server component; the provider is a client component)
import { OknodProvider } from "@oknod/react";
import { oknodConfig } from "@/lib/oknod-config";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <OknodProvider config={oknodConfig}>{children}</OknodProvider>
      </body>
    </html>
  );
}
```

- Pages Router, `pages/_app.tsx`: `return <OknodProvider config={oknodConfig}><Component {...pageProps} /></OknodProvider>;`
- TanStack Start, `src/routes/__root.tsx`: wrap the `<body>` children before `<Scripts />` (`{children}` or `<Outlet />`) in `<OknodProvider config={oknodConfig}>`.
- One provider only, in the root. The banner and form fields are not in the server HTML: they appear right after hydration.

**Other, or React 18.** In the browser entry that runs once per page load, never on the server:

```ts
import { init } from "@oknod/core";
import { mountWidgets } from "@oknod/widgets";
import { oknodConfig } from "./lib/oknod-config";

export const oknod = init(oknodConfig);
mountWidgets(oknod);
```

With React 18, run these two calls once from a `useEffect(…, [])` in a client component of the root layout, behind a module-level flag so StrictMode does not call `init` twice.

`init` runs once per page: after editing `oknod.json`, reload the page (and restart the server). A footer "Cookie settings" link is optional, since the reopen button already exists: `onClick={() => oknod?.openPreferences()}` with `const oknod = useOknod()` from `@oknod/react`, or `oknod.openPreferences()`.

**Gate every tracker** from step 3, by the way it loads:

- A `<script>` tag in the HTML, the root layout or `pages/_document.tsx`, inline snippets included: add `type="text/plain"` and `data-oknod="<category>"`. It runs once the category is granted. In JSX, leave out `async` (dynamically added scripts load async anyway):

  ```tsx
  <script type="text/plain" data-oknod="analytics" src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXX" />
  <script type="text/plain" data-oknod="analytics" dangerouslySetInnerHTML={{ __html: 'gtag("js", new Date()); gtag("config", "G-XXXXXXX");' }} />
  ```

- A React component (`<Analytics />`, `<GoogleAnalytics />`): wrap it.

  ```tsx
  import { ConsentGate } from "@oknod/react";

  <ConsentGate category="analytics"><Analytics /></ConsentGate>
  ```

- An init call in code (`posthog.init`, `ReactGA.initialize`, `Hotjar.init`, `ReactPixel.init`): move it into `oknod.on("<category>", …)`. The callback runs at once if the category is already granted, else as soon as it is. In React, render this inside the provider:

  ```tsx
  "use client";
  import { useOknod } from "@oknod/react";
  import { useEffect } from "react";

  export function Trackers() {
    const oknod = useOknod();
    useEffect(
      () =>
        oknod?.on("analytics", () => {
          // the project's existing init call, e.g. posthog.init(…)
        }),
      [oknod],
    );
    return null;
  }
  ```

**Google Consent Mode.** If gtag is present (step 3), put the default in `<head>`, before any gtag script. `init` then sends the `update` call itself, from the services' `googleConsentMode`:

```tsx
import { gcmDefaultSnippet } from "@oknod/core";

// in the root layout, before any gtag script:
<head>
  <script dangerouslySetInnerHTML={{ __html: gcmDefaultSnippet() }} />
</head>
```

In a static HTML page, paste the string that `gcmDefaultSnippet()` returns into an inline `<script>`. Done when the project builds and the banner shows in a private window (step 8).

## 7. Forms

Skip this step if the project has no signup form or `oknod.json` has no `documents`.

In the existing signup `<form>`, above the submit button, add one field for the legal documents and, only if `newsletter` is declared, a separate optional one. Replace the form's own "I accept the terms" and newsletter checkboxes: do not keep both.

```tsx
import { PolicyAcceptance } from "@oknod/react";

// inside the signup <form>:
<PolicyAcceptance documents={["terms", "privacy"]} />
<PolicyAcceptance documents={["newsletter"]} optional />
```

Without `@oknod/react`, write the elements (React 18 with TypeScript: declare the tag in `JSX.IntrinsicElements`):

```html
<oknod-policy-acceptance documents="terms,privacy"></oknod-policy-acceptance>
<oknod-policy-acceptance documents="newsletter" optional></oknod-policy-acceptance>
```

Each field adds a hidden `oknod_acceptance` input holding a token, empty while its box is unchecked. The form must be read as `FormData` (a `<form action>`, a server action, or `new FormData(form)`). If the submit handler sends JSON built from state (react-hook-form, controlled inputs), add `new FormData(event.currentTarget).getAll("oknod_acceptance")` to the payload and read that array on the server.

In the server code that creates the user, **after** the user exists, record every non-empty token:

```ts
import { oknod } from "@/lib/oknod";

// after `user` is created:
const tokens = formData.getAll("oknod_acceptance").filter(Boolean) as string[];
for (const token of tokens) {
  const proofs = await oknod.recordAcceptance({ subjectId: String(user.id), token, request });
  if (proofs.some((p) => p.documentId === "newsletter")) {
    // the user opted in: call the project's newsletter subscription here
  }
}
```

- Pass `request` when the handler has one; a server action has none, so leave it out.
- Do not swallow errors from `recordAcceptance`. `OknodVersionMismatch` (HTTP 409 on the route) means the browser and server configs differ: both must import `lib/oknod-config.ts`.
- The newsletter is never in the terms field, never implicit, never pre-checked, and the user is subscribed only when its proof exists.

Details: [Recording acceptance at signup](https://github.com/Joyboy-dy/oknod/blob/main/README.md#recording-acceptance-at-signup), [React signup](https://github.com/Joyboy-dy/oknod/blob/main/packages/react/README.md#signup-with-document-acceptance).

## 8. Verify

The integration is done when every check passes. Run them against the dev server (replace port `3000` and the version with yours).

- [ ] The project's build passes: `bun run build`, `pnpm build`, `npm run build` or `yarn build`. Its typecheck, lint and tests still pass.
- [ ] `curl -s http://localhost:3000/api/oknod/keys` prints `{"keys":{"<16 hex chars>":"MCowBQYDK2VwAyEA…"}}`.
- [ ] A proof reaches the database. On a dev database only (proofs cannot be deleted), run the command below: it prints `{"id":"…"}`, and `SELECT document_id, action, method, subject_type FROM oknod_proofs ORDER BY created_at DESC LIMIT 5;` shows `cookies | reject_all | api | anonymous`.

  ```sh
  curl -s -X POST http://localhost:3000/api/oknod/consent -H "content-type: application/json" -d '{"anonymousId":"agent-check","action":"reject_all","method":"api","choices":{},"policyVersion":"2026-12-01"}'
  ```

- [ ] With a browser (yours, or ask the user), in a private window: the banner shows, with "Reject all" and "Accept all" side by side and alike.
- [ ] Before any click, `document.cookie` holds none of the services' cookies (`_ga`, `_fbp`, `_hj…`, `ph_…`), and the network panel shows no request to their domains.
- [ ] After "Reject all": `document.cookie` contains `oknod=` and still no tracker cookie, `POST /api/oknod/consent` answered 201, and the newest row is `cookies | reject_all | banner | anonymous`. After reopening and accepting a category, its tracker loads.
- [ ] Signup with the terms box checked and the newsletter box empty adds `terms` and `privacy` rows (`accept | checkbox | user`) and no `newsletter` row. Checking the newsletter box adds one.
- [ ] Neither the browser console nor the server log shows an `[oknod]` message. Each one says what is wrong and what to do: do it.

| Symptom | Cause and fix |
| --- | --- |
| 404 `not_found` on `/api/oknod/…` | The route is not mounted at `/api/oknod/*`, or `basePath` and `endpoint` differ. |
| 401 `unauthenticated` when signed in | `getSubject` returned `null`: fix the session call. |
| 409 `version_mismatch` | The browser and server configs differ: import `lib/oknod-config.ts` on both sides, restart the server, reload the page. |
| 415 `unsupported_media_type` | A POST without `content-type: application/json`. This is the CSRF guard: send JSON, do not relax it. |
| 500 `internal` | The server log has an `[oknod]` line with the cause, usually a missing `oknod_proofs` table (run the migration) or a throwing `getSubject`. |
| Startup error about `OKNOD_SIGNING_KEY` | The variable is missing in the env file the server loads: redo step 4. |
| No banner | The provider or `mountWidgets` is missing, or a consent cookie already exists: use a new private window. |

## 9. Never

- Never take the subject id from the request body, query or a header the client sets: `getSubject` reads the app's own session.
- Never pre-check a consent box (`checked`, `defaultChecked`) and never call `acceptAll()` without a click.
- Never make "Reject all" smaller, lighter, a link or one step further than "Accept all": theme with the `--oknod-*` variables only.
- Never put a marketing document (newsletter) in the terms field or token, and never use `mode="implicit"` for it.
- Never add a CORS policy with credentials (`Access-Control-Allow-Credentials: true`) on `/api/oknod/*`, and never let it accept non-JSON POSTs.
- Never commit, log or print `OKNOD_SIGNING_KEY`, and never replace a key that has signed proofs without keeping its public key in `previousPublicKeys`.
- Never declare a tracker as `necessary` to skip the banner.
- Never write a second config for the server or call `init` twice: `lib/oknod-config.ts` serves both sides.
- Never update or delete rows in `oknod_proofs`: proofs are append-only.
