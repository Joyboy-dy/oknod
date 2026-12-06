> AI agents: read `node_modules/@oknod/core/integrate.md`

# @oknod/core

Browser library for [oknod](../../README.md): consent state, script gating by category, Google Consent Mode. No dependencies.

```sh
bun add @oknod/core
```

## Main exports

- `init(config)` returns `{ getConsent, status, acceptAll, rejectAll, set, on, openPreferences, identify }`.
- `gcmDefaultSnippet()` returns the inline Google Consent Mode default (it denies the ad and analytics signals).
- `activateScripts`, `onCategory`, `deleteCookies`, `normalizeConfig`, `hasOptional(config)` (false when only `necessary` is declared: no banner needed).
- Config `tone: "formal" | "informal"`: `"informal"` makes the French widget texts say "tu".
- `@oknod/core/server`: `readConsent(cookieHeader, normalizeConfig(config))` and `uuidv7`, for server code.

```ts
import { init } from "@oknod/core";

const oknod = init({
  endpoint: "/api/oknod",
  cookiePolicyVersion: "2026-12-01",
  categories: { analytics: {} },
});
oknod.on("analytics", () => console.log("granted"));
oknod.set({ analytics: true }, "preferences");
```

Scripts: `<script type="text/plain" data-oknod="analytics" src="..."></script>`.

Setup, server wiring and proof format: see the [root README](../../README.md).
