# Changelog

All packages share one version.

## 0.2.0

Feedback from the first production integration ([#1](https://github.com/Joyboy-dy/oknod/issues/1)). Backward compatible with 0.1.0.

- Sites without trackers: no banner and no reopen button when only `necessary` is declared; the preferences show a "necessary cookies only" notice with one close button. `hasOptional(config)` in `@oknod/core`.
- `tone: "informal"`: French texts that say "tu".
- Server: `pendingAcceptance(subjectId, { require })` and `GET /pending`; `recordAcceptance({ headers })` for hooks without a `Request` (Better Auth).
- `<oknod-acceptance-gate>` and React `<AcceptanceGate>`: a dialog that cannot be dismissed, for OAuth sign-ups, accounts created before oknod and new document versions.
- React `usePolicyAcceptance`: headless acceptance for your own checkbox. `<oknod-policy-acceptance>` gains `checkValidity()` and `reportValidity()` for `noValidate` forms. `policyDocs` exported from `@oknod/widgets`.
- New text keys: `onlyNecessary`, `done`, `acceptRequired`, `gateTitle`, `gateBody`, `gateAccept`, `signOut`, `gateError`.
- Agent guide: Better Auth recipe, acceptance gate, seed accounts, custom checkbox, proof retention and account deletion.

## 0.1.0

First release: `@oknod/core`, `@oknod/server`, `@oknod/widgets`, `@oknod/react`, `@oknod/drizzle`, `@oknod/prisma`. Cookie banner in three formats with script gating and Google Consent Mode, Ed25519-signed append-only proofs of consent and of document acceptance at signup, stored in your own database, and an integration guide for coding agents.
