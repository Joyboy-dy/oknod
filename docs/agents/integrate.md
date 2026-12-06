# Integrate oknod

You are an AI coding agent adding oknod to the user's project. Run the nine steps in order. Each step says what to look at, what to write and when it is done. Stop and ask the user only where a step tells you to.

oknod shows a cookie banner that blocks trackers until the visitor chooses. It records each choice, and each terms acceptance at signup, as an Ed25519-signed proof in the project's own database. Background: [README](https://github.com/Joyboy-dy/oknod/blob/main/README.md).

## 1. Detect

Read every `package.json` (all workspaces), the lockfile and the files named below. Write down one answer per row: the next steps use them.

| Question | How to decide |
| --- | --- |
| Backend | Server code exists (API routes, server actions, a server framework, a database): yes. Only HTML, CSS and browser scripts (a static site): No backend, see below. |
| Package manager | `bun.lock` or `bun.lockb`: bun. `pnpm-lock.yaml`: pnpm. `yarn.lock`: yarn. `package-lock.json`: npm. |
| Framework | `next` and an `app/` or `src/app/` folder: Next.js App Router. `next` and only `pages/` or `src/pages/`: Next.js Pages Router. `@tanstack/react-start`: TanStack Start. `elysia`: Elysia. Anything else: Other. |
| React | `react` 19: use `@oknod/react`. React 18 or no React: use `@oknod/widgets` directly. |
| ORM | `drizzle-orm`: Drizzle. Its dialect is `dialect` in `drizzle.config.*` (`postgresql`, `mysql`, `sqlite`, `turso` = sqlite) or the schema imports (`drizzle-orm/pg-core`, `mysql-core`, `sqlite-core`). `prisma` and a `schema.prisma`: Prisma. Else: Other. |
| Session | The call the app's protected pages and API routes already make to get the signed-in user: `auth()` (Auth.js v5, `@clerk/nextjs`), `auth.api.getSession` (`better-auth`), `supabase.auth.getUser` (`@supabase/ssr`), or a helper in the lib folder or `server/`. |
| Lib folder | Where the project keeps shared modules: `src/lib/` when the code lives in `src/`, else `lib/`. This guide writes it `lib/`. |
| Trackers | Dependencies listed in the table of step 3, plus a search of the source (not `node_modules`) for `gtag(`, `googletagmanager`, `fbq(`, `connect.facebook.net`, `hotjar` and `posthog`. |
| Language | `<html lang>` in the root layout or `index.html`. |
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

**No tracker.** If no tracker was found, keep `"categories": {}` and `"services": []`: there is no consent to ask for, so the widgets show no banner and no reopen button, record nothing, and `openPreferences()` opens a "necessary cookies only" notice with one close button (`mountWidgets(oknod, { trigger: true })` or `<OknodProvider widgets={{ trigger: true }}>` adds a reopen button anyway). Tell the user, skip the gating in step 6, and add the footer link of step 6. Documents and proofs work as usual.

**No backend.** Tell the user that the banner and the script blocking work, but the choice stays in the visitor's cookie and no proof is recorded. Then: install only `@oknod/core @oknod/widgets` if the site has a bundler (Vite…), else nothing; in step 3 leave out `endpoint` and `documents` (without a bundler, the config goes inline in step 6 and there is no `oknod.json`); skip steps 4, 5 and 7; in step 6 use the Other path with a bundler, or the import map without one; in step 8 only the browser checks apply.

Stop and ask the user when:

- a consent tool is already there (`react-cookie-consent`, `vanilla-cookieconsent`, `tarteaucitron`, Cookiebot, OneTrust, Axeptio, Didomi): ask whether to replace it;
- there is no privacy policy page: the banner must link to one;
- the framework only has Node `req`/`res` (Express, Fastify) and no Fetch `Request` adapter, or the ORM is Other.

## 2. Install

Add `@oknod/core @oknod/server @oknod/widgets`, plus `@oknod/react` for React 19, plus `@oknod/drizzle` or `@oknod/prisma`, with the project's manager (`bun add`, `pnpm add`, `yarn add`, `npm install`), for example `pnpm add @oknod/core @oknod/server @oknod/widgets @oknod/react @oknod/drizzle`. In a monorepo, run it in the app's folder (or `pnpm add --filter <app> …`). Done when `node_modules/@oknod/core/integrate.md` exists.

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

- `locale`: `"fr"` or `"en"` (both built in). For another language, pick the closer one and translate every string through `texts` (keys in the [widgets README](https://github.com/Joyboy-dy/oknod/blob/main/packages/widgets/README.md#texts)). Add `"tone": "informal"` when the French site says "tu" to its users: every built-in string then does too (no effect in English).
- `privacyPolicyUrl`: the page found. `cookiePolicyVersion`: today's date. Change it whenever categories or services change: every visitor is asked again.
- `services`: one entry per tracker found, from the table below. `categories`: only the categories those services use. `necessary` is always declared for you.
- `documents`: only if the project has a signup form. `url` is the page linked from the checkbox. Add `"source": "./legal/terms.md"` when the repository holds the text: the server hashes it into each proof (the path resolves against the server's working directory). `source` and `text` are read on the server only; on an edge runtime use `text`. Change a document's `version` whenever its text changes.
- `newsletter` (`"type": "marketing"`): only if the signup form has a newsletter opt-in. Otherwise remove it and its `texts` key.
- `texts["doc:<id>"]`: the name shown in the checkbox label, in the site's language ("I accept the terms of service and privacy policy.").
- `$schema` gives editor autocompletion; adjust the path if `node_modules` is not next to `oknod.json`.

| Found in the project | Entry in `services` | How to gate it (step 6) |
| --- | --- | --- |
| `@vercel/analytics` | `{ "id": "vercel-analytics", "category": "analytics" }` (sets no cookie) | `<ConsentGate>` around `<Analytics />` |
| `posthog-js` | `{ "id": "posthog", "category": "analytics", "cookies": ["ph_*"] }` | `posthog.init` inside `oknod.on("analytics")` |
| `@sentry/*` | `{ "id": "sentry", "category": "necessary" }`, only without Session Replay (`replayIntegration`) and without `sendDefaultPii: true`; otherwise ask the user | none |
| `react-ga4`, `gtag(`, `googletagmanager.com/gtag/js`, `GoogleAnalytics` from `@next/third-parties` | `{ "id": "google-analytics", "category": "analytics", "cookies": ["_ga", "_ga_*"], "googleConsentMode": ["analytics_storage"] }` | script tags, `<ConsentGate>` or `oknod.on`; plus the Consent Mode default |
| Meta Pixel: `fbq(`, `connect.facebook.net`, `react-facebook-pixel` | `{ "id": "meta-pixel", "category": "marketing", "cookies": ["_fbp", "_fbc"] }` | script tag, or `ReactPixel.init` inside `oknod.on("marketing")` |
| Hotjar: `static.hotjar.com`, `@hotjar/browser` | `{ "id": "hotjar", "category": "analytics", "cookies": ["_hj*"] }` | script tag, or `Hotjar.init` inside `oknod.on("analytics")` |
| anything else that sets cookies or tracks visitors | ask the user for its category and cookie names | by how it loads |

Categories are conservative defaults, not legal advice: list your classification to the user, and ask when a row says so or you are unsure.

Then create the one module that both sides import, in the lib folder:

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
- Tell the user to set `OKNOD_SIGNING_KEY` on the production server (hosting secrets) with a key generated the same way, and to keep it: rotating needs `previousPublicKeys` ([README](https://github.com/Joyboy-dy/oknod/blob/main/README.md#server)). Builds do not need it: the server reads it on first use.

## 5. Server

**Storage.** Drizzle: in the schema file that `drizzle.config.*` points to (or a new file in its schema folder), add the line below with the dialect from step 1. Prisma: copy the `OknodProof` model from `node_modules/@oknod/prisma/schema.prisma` into the project's `schema.prisma` without renaming it (MySQL: add `@db.Text` to `userAgent` and `signature`).

```ts
export { oknodProofs } from "@oknod/drizzle/pg"; // or "@oknod/drizzle/mysql", "@oknod/drizzle/sqlite"
```

Then run the project's own migration scripts if `package.json` has them, else `npx drizzle-kit generate` and `npx drizzle-kit migrate`, or `npx prisma migrate dev --name oknod` and `npx prisma generate`. Done when the database has an `oknod_proofs` table.

**Server instance.** Create `lib/oknod.ts` next to `lib/oknod-config.ts`. It is server-only: never import it from client code. The server is created on first use, not when the module loads, so builds run without the key.

```ts
// lib/oknod.ts
import { drizzleStorage } from "@oknod/drizzle";
import { oknodProofs } from "@oknod/drizzle/pg"; // same dialect as above
import { createOknodServer, type OknodServer } from "@oknod/server";
import { db } from "@/db"; // the project's Drizzle instance
import { oknodConfig } from "@/lib/oknod-config";

let server: Promise<OknodServer> | undefined;

export const getOknod = () =>
  (server ??= createOknodServer({
    config: oknodConfig,
    storage: drizzleStorage(db, oknodProofs),
    signingKey: process.env.OKNOD_SIGNING_KEY!,
    // The signed-in user's id from the project's session, or null; never from the request body.
    // Replace getSession with the project's call (table below).
    getSubject: async (req) => (await getSession(req))?.user.id ?? null,
  }));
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

Use the imports and aliases the project already uses (`@/`, `~/` or relative paths). Keep the Node.js runtime: do not add `export const runtime = "edge"` unless every document uses `text`.

**Route.** Create the file chosen in step 1:

```ts
// Next.js (App or Pages Router): app/api/oknod/[...path]/route.ts
import { getOknod } from "@/lib/oknod";

export const GET = async (req: Request) => (await getOknod()).handler(req);
export const POST = async (req: Request) => (await getOknod()).handler(req);
```

```ts
// TanStack Start: src/routes/api/oknod/$.ts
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

TanStack Start's server route API has changed between releases: check the installed version's docs. The only requirement is to pass the incoming `Request` to `handler` and return its `Response`.

```ts
// Elysia: on the existing app
app.all("/api/oknod/*", async ({ request }) => (await getOknod()).handler(request));
```

Other frameworks: any catch-all route that passes the Fetch `Request` and returns the `Response` works (Hono: `app.all("/api/oknod/*", async (c) => (await getOknod()).handler(c.req.raw))`). The route must be `/api/oknod/*`, the same path as `endpoint`; otherwise set both `endpoint` and the `basePath` option.

The browser must reach `/api/oknod` on the page's own origin. If the front end is served from another origin than this route (a Vite dev server in front of Elysia, for example), proxy `/api/oknod` through the front-end server: Vite `server: { proxy: { "/api/oknod": "http://localhost:3000" } }`, Next.js `rewrites`, or the production reverse proxy. Never answer with credentialed CORS instead.

If a middleware (`middleware.ts`, or `proxy.ts` in Next.js 16) requires sign-in on `/api/*`, let `/api/oknod/` through: anonymous visitors post their cookie choice there, and the handler checks the session itself where needed. Done when `GET /api/oknod/keys` answers (step 8).

**Retention and account deletion.** Not legal advice: give the user these two points and let them decide; never edit the legal pages without asking.

- oknod never deletes a proof. Proofs exist to show that consent was given, so keep them while the processing they cover goes on, then for the period in which a claim can still be brought (the CNIL's recommendation). Sample sentence for the privacy policy: "We keep a record of your cookie choices and of your acceptance of our terms, signed and stored in our own database, to prove your consent. We keep it as long as you use the service and then for [5] years, after which it is deleted."
- Proofs are signed over the `subjectId`: replacing it (pseudonymizing) breaks the signature. When a user deletes their account, keep their proofs as evidence (legitimate interest, limited period), say so on the account deletion page ("We keep the record of your consents for [5] years as evidence, then delete it."), and delete them once that period ends.
- That purge is the app's job, the only delete ever run on `oknod_proofs`: a scheduled job, agreed with the user, with the chosen period (5 years above):
  - Anonymous proofs (`subject_type = 'anonymous'`): delete those whose `created_at` is older than the consent lifetime (`consentMaxAgeDays`, 390 days by default) plus the chosen period. PostgreSQL: `DELETE FROM oknod_proofs WHERE subject_type = 'anonymous' AND created_at < now() - interval '390 days' - interval '5 years';` (adapt the date arithmetic to the database).
  - User proofs (`subject_type = 'user'`), either way: keep a tombstone `(user_id, deleted_at)` in an app table when an account is deleted, and delete the proofs whose `subject_id` has a `deleted_at` older than the chosen period (then the tombstone); or, without a tombstone, delete the user proofs whose `created_at` is older than the chosen period and whose `subject_id` no longer matches an existing account.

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

**No backend, no bundler.** Put this in the `<head>` of every page, before any tracker script, with the config from step 3 inline (no `endpoint`, no `documents`). Pin the same version in both URLs (`@oknod/core@x.y.z`, `@oknod/widgets@x.y.z`). The console then shows one expected `[oknod]` info: no endpoint, no proofs.

Replace `x.y.z` with the installed version in both URLs.

```html
<script type="importmap">
  {
    "imports": {
      "@oknod/core": "https://cdn.jsdelivr.net/npm/@oknod/core@x.y.z/dist/index.js",
      "@oknod/widgets": "https://cdn.jsdelivr.net/npm/@oknod/widgets@x.y.z/dist/index.js"
    }
  }
</script>
<script type="module">
  import { init } from "@oknod/core";
  import { mountWidgets } from "@oknod/widgets";

  mountWidgets(
    init({
      locale: "en",
      privacyPolicyUrl: "/privacy.html",
      cookiePolicyVersion: "2026-12-01",
      categories: { analytics: {} },
      services: [{ id: "google-analytics", category: "analytics", cookies: ["_ga", "_ga_*"] }],
    }),
  );
</script>
```

`init` runs once per page: after editing `oknod.json`, reload the page (and restart the server). A footer "Cookie settings" link is optional, since the reopen button already exists (required without trackers, where there is no button): `onClick={() => oknod?.openPreferences()}` with `const oknod = useOknod()` from `@oknod/react`, or `oknod.openPreferences()`.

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

**Google Consent Mode.** If gtag is present (step 3), put the default in `<head>`, before any gtag script: the root layout's `<head>`, or `<Head>` in `pages/_document.tsx` with the Pages Router. `init` then sends the `update` call itself, from the services' `googleConsentMode`:

```tsx
import { gcmDefaultSnippet } from "@oknod/core";

// in the root layout, before any gtag script:
<head>
  <script dangerouslySetInnerHTML={{ __html: gcmDefaultSnippet() }} />
</head>
```

In a static HTML page, paste the string that `gcmDefaultSnippet()` returns into an inline `<script>`. Done when the project builds and the banner shows in a private window (step 8).

## 7. Forms

Skip this step if `oknod.json` has no `documents`. Without a signup form (OAuth only), do only "OAuth and existing accounts" below.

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

**The project's own checkbox.** If the design system has its own checkbox component, or forbids native controls, use `usePolicyAcceptance` instead of `<PolicyAcceptance>`: same rules, no markup. `token` is `""` while the box is unchecked; `validate()` returns `false` and sets `invalid` when a required box is unchecked. `text` holds the label around the links (`before`, `and`, `after`) and the `error` message, in the config's locale, tone and `texts`. Newsletter: a second hook with `{ documents: ["newsletter"], optional: true }`.

```tsx
"use client";
import { usePolicyAcceptance } from "@oknod/react";
import { Fragment } from "react";
import { Checkbox } from "@/components/ui/checkbox"; // the project's own component

export function SignupForm() {
  const terms = usePolicyAcceptance({ documents: ["terms", "privacy"] });
  return (
    <form
      method="post"
      noValidate
      onSubmit={(e) => {
        if (!terms.validate()) e.preventDefault();
      }}
    >
      {/* the existing fields */}
      <label>
        <Checkbox
          checked={terms.checked}
          onCheckedChange={(v) => terms.setChecked(v === true)}
          aria-invalid={terms.invalid}
        />
        {terms.text.before}
        {terms.docs.map((d, i) => (
          <Fragment key={d.id}>
            {i > 0 && (i < terms.docs.length - 1 ? ", " : ` ${terms.text.and} `)}
            <a href={d.url} target="_blank" rel="noopener noreferrer">
              {d.name}
            </a>
          </Fragment>
        ))}
        {terms.text.after}
      </label>
      {terms.invalid && <p role="alert">{terms.text.error}</p>}
      <input type="hidden" name="oknod_acceptance" value={terms.token} />
      <button type="submit">Sign up</button>
    </form>
  );
}
```

With a JSON submit, send `terms.token` instead of the hidden input.

**`noValidate` forms.** The browser then lets an unchecked required box through. With the hook, call `validate()` as above. With `<oknod-policy-acceptance>`, call `reportValidity()` on each field in the submit handler: it shows the inline error and focuses the box.

```ts
form.addEventListener("submit", (e) => {
  const fields = form.querySelectorAll<HTMLElement & { reportValidity(): boolean }>("oknod-policy-acceptance");
  if (![...fields].map((f) => f.reportValidity()).every(Boolean)) e.preventDefault();
});
```

In the server code that creates the user, validate the tokens **before** creating the user (`checkAcceptance` stores nothing, and throws when a required document has no valid token, which also covers a form sent before the fields rendered), then record every token **after** the user exists:

```ts
import { OknodVersionMismatch } from "@oknod/server";
import { getOknod } from "@/lib/oknod";

const tokens = formData.getAll("oknod_acceptance").filter(Boolean) as string[];
const oknod = await getOknod();
try {
  oknod.checkAcceptance(tokens, { require: ["terms", "privacy"] });
} catch (e) {
  throw new Error(
    e instanceof OknodVersionMismatch
      ? "The terms changed: reload the page and accept them again."
      : "Accept the terms of service to create an account.",
  ); // or the project's form error
}
const user = await createUser(/* the project's existing code */);
for (const token of tokens) {
  const proofs = await oknod.recordAcceptance({ subjectId: String(user.id), token, request });
  if (proofs.some((p) => p.documentId === "newsletter")) {
    // the user opted in: call the project's newsletter subscription here
  }
}
```

- Pass `request` when the handler has one; a server action has none, so leave it out.
- Do not swallow errors from `recordAcceptance`. `OknodVersionMismatch` (HTTP 409 on the route) means the token's document version differs from the server's: usually a tab opened before a version change, so show "The terms changed: reload the page and accept them again."; otherwise the browser and server configs differ, and both must import `lib/oknod-config.ts`. `checkAcceptance` throws the same error classes, so the account is never created without its proofs.
- After a terms bump, existing users have no proof for the new version: the gate below asks them again.
- The newsletter is never in the terms field, never implicit, never pre-checked, and the user is subscribed only when its proof exists.

**Better Auth.** The user is created inside Better Auth's `/sign-up/email` endpoint, so the tokens travel in a request header (they are base64url, so a comma joins them safely), are checked in the `before` hook and recorded in the `after` hook, with the hook's headers for the user agent and IP hash. Errors carry a `code` that the client translates. In the existing `betterAuth({ … })` options:

```ts
import { OknodVersionMismatch } from "@oknod/server";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { getOknod } from "@/lib/oknod";

const tokensOf = (headers?: Headers) =>
  headers?.get("x-oknod-acceptance")?.split(",").filter(Boolean) ?? [];

export const auth = betterAuth({
  // …the existing options
  databaseHooks: {
    user: {
      create: {
        before: async (_user, ctx) => {
          if (ctx?.path !== "/sign-up/email") return; // OAuth sign-ups go through the gate below
          const oknod = await getOknod();
          try {
            oknod.checkAcceptance(tokensOf(ctx.headers), { require: ["terms", "privacy"] });
          } catch (e) {
            const changed = e instanceof OknodVersionMismatch;
            throw new APIError("BAD_REQUEST", {
              code: changed ? "TERMS_CHANGED" : "TERMS_REQUIRED",
              message: changed ? "The terms changed: reload the page." : "Accept the terms to sign up.",
            });
          }
        },
        after: async (user, ctx) => {
          if (ctx?.path !== "/sign-up/email") return;
          const oknod = await getOknod();
          for (const token of tokensOf(ctx?.headers))
            await oknod.recordAcceptance({ subjectId: user.id, token, headers: ctx?.headers });
        },
      },
    },
  },
});
```

```ts
// the signup form's submit handler, with the tokens read as above
const { error } = await authClient.signUp.email(
  { email, password, name },
  { headers: { "x-oknod-acceptance": tokens.join(",") } },
);
if (error?.code === "TERMS_REQUIRED" || error?.code === "TERMS_CHANGED") {
  // show the project's translated message for error.code
}
```

**OAuth and existing accounts.** A user created by an OAuth provider, created before oknod, or who accepted an older version has no valid proof. Render the gate where users are signed in (the authenticated layout, inside the provider): it asks the server `GET /api/oknod/pending`, shows nothing when every document is accepted or nobody is signed in, and otherwise opens a dialog that cannot be dismissed: accept (recorded through `POST /api/oknod/accept`) or sign out.

```tsx
import { AcceptanceGate } from "@oknod/react";

<AcceptanceGate
  require={["terms", "privacy"]}
  onSignOut={() => authClient.signOut().then(() => location.assign("/"))} // the project's sign-out
/>
```

Without React: `<oknod-acceptance-gate require="terms,privacy"></oknod-acceptance-gate>` and a `document.addEventListener("oknod-signout", …)` listener (`oknod-accepted` fires after a success). `require` takes legal documents only, never `newsletter` (`GET /pending` answers 400 `marketing_not_required`, `pendingAcceptance` throws `OknodBadRequest`). For your own UI instead, call `await (await getOknod()).pendingAcceptance(userId, { require: ["terms", "privacy"] })` on the server: it returns the `{ documentId, version }` still to accept, then record with `<PolicyAcceptance>` and `recordAcceptance` as above.

The gate is a UI step and does not open when /pending fails. Where acceptance must be enforced, check `pendingAcceptance(user.id, …)` on the server (middleware or loader):

```ts
import { getOknod } from "@/lib/oknod";

// in the authenticated layout's loader or middleware, with the signed-in user
const pending = await (await getOknod()).pendingAcceptance(String(user.id), {
  require: ["terms", "privacy"],
});
if (pending.length) {
  // render the gate only, or redirect to a page that renders it; keep sign-out reachable
}
```

**Demo and seed accounts.** The gate also stops seeded users. Either do not render it for them (for example an `@example.com` email), or record their acceptance in the seed script, after creating each one. A proof states that a person accepted: do this for fake accounts only, never for real users.

```ts
import { encodeAcceptanceToken } from "@oknod/server";
import { getOknod } from "@/lib/oknod";
import { oknodConfig } from "@/lib/oknod-config";

const docs = oknodConfig.documents ?? {};
const token = encodeAcceptanceToken({
  d: [
    ["terms", docs.terms?.version ?? ""],
    ["privacy", docs.privacy?.version ?? ""],
  ],
  m: "checkbox",
});
await (await getOknod()).recordAcceptance({ subjectId: String(user.id), token }); // per seeded user
```

Details: [Recording acceptance at signup](https://github.com/Joyboy-dy/oknod/blob/main/README.md#recording-acceptance-at-signup), [React signup](https://github.com/Joyboy-dy/oknod/blob/main/packages/react/README.md#signup-with-document-acceptance).

## 8. Verify

The integration is done when every check passes. Run them against the dev server (replace port `3000` and the version with yours). Without a backend, only the browser checks apply.

- [ ] The project's build passes: `bun run build`, `pnpm build`, `npm run build` or `yarn build`. Its typecheck, lint and tests still pass.
- [ ] `curl -s http://localhost:3000/api/oknod/keys` prints `{"keys":{"<16 hex chars>":"MCowBQYDK2VwAyEA…"}}`.
- [ ] A proof reaches the database. On a dev database only (oknod never deletes proofs, and the app purges them only after its retention period), run the command below: it prints `{"id":"…"}`, and `SELECT document_id, action, method, subject_type FROM oknod_proofs ORDER BY created_at DESC LIMIT 5;` shows `cookies | reject_all | api | anonymous`.

  ```sh
  curl -s -X POST http://localhost:3000/api/oknod/consent -H "content-type: application/json" -d '{"anonymousId":"agent-check","action":"reject_all","method":"api","choices":{},"policyVersion":"2026-12-01"}'
  ```

- [ ] With a browser (yours, or ask the user), in a private window: the banner shows, with "Reject all" and "Accept all" side by side and alike. Without trackers: no banner, and the footer link opens the "necessary cookies only" notice.
- [ ] With documents: a signed-in user without proofs (a fresh OAuth account, or a new `version`) sees the gate; accepting adds `accept | checkbox | user` rows and the gate does not come back.
- [ ] Before any click, `document.cookie` holds none of the services' cookies (`_ga`, `_fbp`, `_hj…`, `ph_…`), and the network panel shows no request to their domains.
- [ ] After "Reject all": `document.cookie` contains `oknod=` and still no tracker cookie, `POST /api/oknod/consent` answered 201, and the newest row is `cookies | reject_all | banner | anonymous`. After reopening and accepting a category, its tracker loads.
- [ ] Signup with the terms box checked and the newsletter box empty adds `terms` and `privacy` rows (`accept | checkbox | user`) and no `newsletter` row. Checking the newsletter box adds one. Submitting with the terms box empty shows the form error and creates no user.
- [ ] Undeclared trackers: in development only, call `startDevWatch(oknod.config)` right after `init` (React: in an effect with `useOknod()`), browse the main pages, then remove the call. Each `[oknod] undeclared cookie` or `[oknod] third-party script … is not gated` warning is a service to declare (step 3) or a script to gate (step 6).

  ```ts
  import { startDevWatch } from "@oknod/core/dev";

  startDevWatch(oknod.config); // returns a stop function
  ```

- [ ] Neither the browser console nor the server log shows another `[oknod]` message. Each one says what is wrong and what to do: do it.

| Symptom | Cause and fix |
| --- | --- |
| 404 `not_found` on `/api/oknod/…` | The route is not mounted at `/api/oknod/*`, or `basePath` and `endpoint` differ. |
| 401 `unauthenticated` when signed in | `getSubject` returned `null`: fix the session call. |
| 409 `version_mismatch` | A tab opened before a version change: reload the page and accept again. Otherwise the browser and server configs differ: import `lib/oknod-config.ts` on both sides, restart the server, reload the page. |
| 415 `unsupported_media_type` | A POST without `content-type: application/json`. This is the CSRF guard: send JSON, do not relax it. |
| 500 `internal` | The server log has an `[oknod]` line with the cause, usually a missing `oknod_proofs` table (run the migration) or a throwing `getSubject`. |
| `[oknod] the signing key is missing…` on the first oknod request | `OKNOD_SIGNING_KEY` is not set where the running server reads its environment: redo step 4, then restart the server. |
| Signup refused with "Accept the terms" although the box is checked | `checkAcceptance` threw `OknodBadRequest`: the form was sent before the fields rendered, a token is malformed, or `require` names a document the form does not offer. Read the `[oknod]` message in the error. |
| No banner | The provider or `mountWidgets` is missing, or a consent cookie already exists: use a new private window. Expected when `categories` is empty (no tracker). |

## 9. Never

- Never take the subject id from the request body, query or a header the client sets: `getSubject` reads the app's own session.
- Never pre-check a consent box (`checked`, `defaultChecked`) and never call `acceptAll()` without a click.
- Never make "Reject all" smaller, lighter, a link or one step further than "Accept all": theme with the `--oknod-*` variables only.
- Never put a marketing document (newsletter) in the terms field or token, and never use `mode="implicit"` for it.
- Never add a CORS policy with credentials (`Access-Control-Allow-Credentials: true`) on `/api/oknod/*`, and never let it accept non-JSON POSTs.
- Never commit, log or print `OKNOD_SIGNING_KEY`, and never replace a key that has signed proofs without keeping its public key in `previousPublicKeys`.
- Never declare a tracker as `necessary` to skip the banner.
- Never write a second config for the server or call `init` twice: `lib/oknod-config.ts` serves both sides.
- Never update rows in `oknod_proofs`, and never delete them outside the retention purge agreed with the user (step 5): proofs are append-only.
