---
name: oknod
description: Add cookie consent, GDPR banner, terms acceptance or consent proofs to a web app with oknod (@oknod/* packages). Use when the user asks for a cookie banner, cookie consent, gating analytics or ads until consent, terms or newsletter acceptance at signup, or signed proofs of consent.
---

# oknod

Before writing any code, read the full guide and follow it step by step: `node_modules/@oknod/core/integrate.md` once `@oknod/core` is installed, else [docs/agents/integrate.md](https://github.com/Joyboy-dy/oknod/blob/main/docs/agents/integrate.md). It has the exact commands, files and code for each step.

## Steps

1. Detect: backend or not, package manager, framework, React version, ORM and dialect, session call, lib folder, trackers, language, legal pages, signup form.
2. Install: `@oknod/core @oknod/server @oknod/widgets`, plus `@oknod/react` (React 19) and `@oknod/drizzle` or `@oknod/prisma`.
3. Configure: `oknod.json` at the root, and `lib/oknod-config.ts`, the one module both the browser and the server import.
4. Keys: generate `OKNOD_SIGNING_KEY` once into the git-ignored env file.
5. Server: storage table and migration, `lib/oknod.ts` with a lazy `getOknod()` (`createOknodServer` with `getSubject` on the app's session), the `/api/oknod/*` route; tell the user how long proofs are kept and what happens on account deletion (not legal advice).
6. Client: `OknodProvider` in the root layout (or `init` + `mountWidgets`, or an import map without a bundler), gate every tracker, Consent Mode default if gtag is present. No tracker: empty `categories`, no banner, a footer link to `openPreferences()`.
7. Forms: `PolicyAcceptance` in the signup form, newsletter in its own optional field; `checkAcceptance(tokens, { require: ["terms", "privacy"] })` before creating the user (stores nothing; show a form error on failure), then `recordAcceptance` for each token. Own checkbox: `usePolicyAcceptance`. Better Auth: tokens in a header, checked in the `before` hook, recorded in the `after` hook with `headers`. OAuth and existing accounts: `<AcceptanceGate>` (or `pendingAcceptance`).
8. Verify: run the checklist of the guide.
9. Never: the list below.

## Never

- Never take the subject id from the request body, query or a header the client sets: `getSubject` reads the app's own session.
- Never pre-check a consent box (`checked`, `defaultChecked`) and never call `acceptAll()` without a click.
- Never make "Reject all" smaller, lighter, a link or one step further than "Accept all": theme with the `--oknod-*` variables only.
- Never put a marketing document (newsletter) in the terms field or token, and never use `mode="implicit"` for it.
- Never add a CORS policy with credentials (`Access-Control-Allow-Credentials: true`) on `/api/oknod/*`, and never let it accept non-JSON POSTs.
- Never commit, log or print `OKNOD_SIGNING_KEY`, and never replace a key that has signed proofs without keeping its public key in `previousPublicKeys`.
- Never declare a tracker as `necessary` to skip the banner.
- Never write a second config for the server or call `init` twice: `lib/oknod-config.ts` serves both sides.
- Never update rows in `oknod_proofs`, and never delete them outside the retention purge agreed with the user (step 5): proofs are append-only.
