# Changelog

All packages share one version.

## 0.2.0

Feedback from the first production integration ([#1](https://github.com/Joyboy-dy/oknod/issues/1)). Backward compatible with 0.1.0 at runtime, except the no-tracker change below. Upgrade all `@oknod/*` packages together: they share one version and the widgets need the 0.2 core.

- Sites without trackers: no banner and no reopen button when only `necessary` is declared (by design: a site with only `necessary` declared now loses the banner and trigger it showed in 0.1.0); the preferences show a "necessary cookies only" notice with one close button. `mountWidgets(oknod, { trigger: true })` or a hand-placed `<oknod-trigger>` still shows a reopen button. `hasOptional(config)` in `@oknod/core`.
- `tone: "informal"`: French texts that say "tu".
- Server: `pendingAcceptance(subjectId, { require })` and `GET /pending` (marketing documents refused: `OknodBadRequest`, 400 `marketing_not_required`); `recordAcceptance({ headers })` for hooks without a `Request` (Better Auth). `GET /pending` and `GET /me/proofs` answer with `cache-control: private, no-store`.
- `<oknod-acceptance-gate>` and React `<AcceptanceGate>`: a dialog that cannot be dismissed, for OAuth sign-ups, accounts created before oknod and new document versions.
- React `usePolicyAcceptance`: headless acceptance for your own checkbox, with localized `text` (`before`, `and`, `after`, `error`). `<oknod-policy-acceptance>` gains `checkValidity()` and `reportValidity()` for `noValidate` forms. `policyDocs` exported from `@oknod/widgets`.
- New text keys: `onlyNecessary`, `done`, `acceptRequired`, `gateTitle`, `gateBody`, `gateAccept`, `signOut`, `gateError`.
- Type-level additions, which break code that implements these types itself (mocks, wrappers): `OknodServer.pendingAcceptance`, `NormalizedConfig.tone` (required), and the `TextKey` union grew with the keys above (an exhaustive `Record<TextKey, string>` must add them).
- Agent guide: Better Auth recipe, acceptance gate, seed accounts, custom checkbox, proof retention and account deletion.

## 0.1.0

First release: `@oknod/core`, `@oknod/server`, `@oknod/widgets`, `@oknod/react`, `@oknod/drizzle`, `@oknod/prisma`. Cookie banner in three formats with script gating and Google Consent Mode, Ed25519-signed append-only proofs of consent and of document acceptance at signup, stored in your own database, and an integration guide for coding agents.
