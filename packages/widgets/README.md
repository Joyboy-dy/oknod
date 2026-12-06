> AI agents: read `node_modules/@oknod/core/integrate.md`

# @oknod/widgets

Cookie consent widgets for [oknod](../../README.md), as Web Components built on `@oknod/core`: a banner in three formats, a preferences dialog, a reopen button and a document-acceptance field for signup forms. Plain DOM, no framework. For React, use [`@oknod/react`](../react).

![Banner (format A)](../../docs/images/banner.png)

| Corner card (B)                              | Centered modal (C)                    |
| -------------------------------------------- | ------------------------------------- |
| ![Corner card](../../docs/images/corner.png) | ![Modal](../../docs/images/modal.png) |

## Install

```sh
bun add @oknod/core @oknod/widgets
```

## Quick start

```ts
import { init } from "@oknod/core";
import { mountWidgets } from "@oknod/widgets";

const oknod = init({
  endpoint: "/api/oknod", // same-origin path; use a full origin if the route is mounted at "/"
  cookiePolicyVersion: "2026-12-01",
  privacyPolicyUrl: "/privacy",
  locale: "en",
  categories: { analytics: {}, marketing: {} },
  services: [{ id: "ga4", category: "analytics", cookies: ["_ga", "_ga_*"] }],
  documents: {
    terms: { version: "3", url: "/terms" },
    privacy: { version: "2", url: "/privacy" },
    newsletter: {
      version: "1",
      type: "marketing",
      text: "I agree to receive the newsletter.",
    },
  },
  widget: { variant: "banner", position: "bottom" },
});

mountWidgets(oknod);
```

`mountWidgets(oknod, opts?)` defines the elements, then waits for `requestIdleCallback` (`setTimeout(…, 1)` as a fallback) so it never blocks the first render. It then inserts, once each:

- `<oknod-banner>`, only while the visitor has not chosen;
- `<oknod-preferences>`;
- `<oknod-trigger>`, which only shows after a choice (pass `trigger: false` to skip it).

**No tracker.** When `categories` declares nothing besides `necessary` (`hasOptional(config)` from `@oknod/core` is `false`), there is no consent to ask for: no banner, no trigger, nothing recorded. `openPreferences()` (a footer link) then shows a "necessary cookies only" notice with a single close button. For a reopen button anyway, pass `mountWidgets(oknod, { trigger: true })` or place `<oknod-trigger>` yourself: it shows at once and opens that notice.

`mountWidgets` adds only the elements that are not already in the page. A second `<oknod-banner>`, `<oknod-preferences>` or `<oknod-trigger>` renders nothing and logs one `[oknod]` warning: render each once. Options: `variant` (`"banner" | "corner" | "modal"`), `position`, `trigger`. They default to `config.widget`, then to `banner` at the `bottom`.

In a real app, keep this config in one module and import it in both `init` and `createOknodServer({ config })`: both sides must declare the same documents and versions (a version mismatch is refused with `OknodVersionMismatch`, HTTP 409).

`init` runs once per page: reload the page to apply a config change.

A footer link can reopen the preferences with `oknod.openPreferences()`.

### Manual placement

`defineWidgets(oknod)` registers the five elements and injects the styles, without inserting anything. Use it when you want the tags where you write them:

```ts
import { defineWidgets } from "@oknod/widgets";

defineWidgets(oknod);
```

```html
<oknod-banner variant="corner" position="bottom-right"></oknod-banner>
<oknod-preferences></oknod-preferences>
<oknod-trigger position="bottom-right"></oknod-trigger>
```

## Elements

| Element                     | Attribute   | Values                                                                          | Default                                                               |
| --------------------------- | ----------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `<oknod-banner>`            | `variant`   | `banner` (A, a bar), `corner` (B, a card), `modal` (C, a dialog)                | `config.widget.variant`, then `banner`                                |
|                             | `position`  | `bottom` or `top` for `banner`; `bottom-left` or `bottom-right` for `corner`    | `config.widget.position`, else `bottom` (bar) or `bottom-left` (card) |
| `<oknod-preferences>`       | none        | Opens on `oknod.openPreferences()` (banner "Customize", trigger, your own link) |                                                                       |
| `<oknod-trigger>`           | `position`  | `bottom-left`, `bottom-right`                                                   | `bottom-left`                                                         |
| `<oknod-policy-acceptance>` | `documents` | Comma-separated ids declared in `config.documents`, e.g. `terms,privacy`        | required                                                              |
|                             | `mode`      | `checkbox` (a required box) or `implicit` ("By continuing, you accept…")        | `checkbox`                                                            |
|                             | `optional`  | Boolean attribute: the box is not `required`                                    | absent                                                                |
| `<oknod-acceptance-gate>`   | `require`   | Comma-separated legal document ids the signed-in user must have accepted        | required                                                              |

The banner removes its content once the visitor chooses. The trigger appears after a choice and reopens the preferences.

![Preferences with the services of one category expanded](../../docs/images/preferences.png)

### Compliance defaults

- "Reject all" and "Accept all" have the same classes and the same visual weight; no box is pre-checked; "Necessary" is locked.
- The privacy policy link is on the first screen (set `privacyPolicyUrl`; without it the widget logs a `[oknod]` warning and shows no link).
- Closing format C, or "Continue without accepting", records a refusal, never an acceptance. Escape on format C does the same; Escape on the preferences closes without saving.
- Proof method: a banner click is recorded as `banner`, a choice made in the preferences as `preferences`.

### Document acceptance in a form

```html
<form method="post" action="/signup">
  <input name="email" type="email" required>
  <oknod-policy-acceptance documents="terms,privacy"></oknod-policy-acceptance>
  <oknod-policy-acceptance documents="newsletter" optional></oknod-policy-acceptance>
  <button>Sign up</button>
</form>
```

![Signup form with acceptance fields](../../docs/images/policy.png)

Each element adds a hidden `oknod_acceptance` field holding a token. The token is read from the live checkbox when the form is submitted (empty when the box is unchecked), so reset and programmatic changes stay correct. On the server, call `checkAcceptance` before creating the user (it stores nothing, and throws when a required document has no valid token: a form sent before the elements render, or without JavaScript, has none), then record each non-empty token:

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
const user = await createUser(/* … */); // lazy createOknodServer, see the root README
for (const token of tokens)
  await oknod.recordAcceptance({ subjectId: user.id, token, request });
```

In a `noValidate` form the browser lets an unchecked required box through: call `el.reportValidity()` on each element in your submit handler. It returns `false`, shows the `acceptRequired` message under the box (`role="alert"`, linked with `aria-describedby`) and focuses it; checking the box clears it. `el.checkValidity()` only returns the boolean.

Rules, checked at render with a `[oknod]` console error:

- Every id must exist in `config.documents`.
- A `marketing` document must use `mode="checkbox"` and `optional`, in its own element, never mixed with other documents.
- `implicit` is for legal documents only.

`policyDocs(config, ids, implicit, optional)` applies the same rules and returns `{ docs, token }` or the error message, to build your own field (React: `usePolicyAcceptance`).

### Acceptance gate

For users who never accepted the current documents: OAuth sign-ups, accounts created before oknod, or a new terms version.

```html
<oknod-acceptance-gate require="terms,privacy"></oknod-acceptance-gate>
<script type="module">
  document.addEventListener("oknod-signout", () => signOut()); // your own sign-out
</script>
```

It calls `GET {endpoint}/pending?require=…` with the session cookie. It shows nothing when nobody is signed in or nothing is pending. Otherwise it opens a modal dialog that Escape does not close, with links to the pending documents, a required checkbox, "Accept" (disabled until checked) and "Sign out". "Accept" posts the token to `{endpoint}/accept`, closes and fires `oknod-accepted`; a network error or a 409 keeps the dialog open with the `gateError` message. "Sign out" fires `oknod-signout` (bubbles, composed). Marketing documents cannot be required. Setting or changing `require` after insertion checks again. When `/pending` answers an error other than 401, or the request fails, it logs one `[oknod]` warning.

The gate is a UI step and does not open when /pending fails. Where acceptance must be enforced, check `pendingAcceptance(user.id, …)` on the server (middleware or loader).

## Theme

Values are read once from the page when a widget renders. Order: `--oknod-*`, then the shadcn variable, then the built-in default.

| `--oknod-*`          | shadcn variable        | Light default | Dark default |
| -------------------- | ---------------------- | ------------- | ------------ |
| `--oknod-bg`         | `--background`         | `#ffffff`     | `#18181b`    |
| `--oknod-fg`         | `--foreground`         | `#18181b`     | `#fafafa`    |
| `--oknod-muted`      | `--muted-foreground`   | `#52525b`     | `#a1a1aa`    |
| `--oknod-border`     | `--border`             | `#e4e4e7`     | `#3f3f46`    |
| `--oknod-surface`    | `--muted`              | `#fafafa`     | `#27272a`    |
| `--oknod-primary`    | `--primary`            | `#18181b`     | `#fafafa`    |
| `--oknod-primary-fg` | `--primary-foreground` | `#ffffff`     | `#18181b`    |
| `--oknod-radius`     | `--radius`             | `10px`        | `10px`       |

shadcn v4 variables hold full colors (`oklch(…)`) and are used as they are. shadcn v3 variables hold bare HSL components (`222.2 47.4% 11.2%`); they are wrapped in `hsl(…)` for you. Dark mode applies when `<html>` has the `dark` class or `data-theme="dark"`, or when the browser prefers a dark scheme **and** the page declares it supports one (`color-scheme: light dark` on `html`, or `<meta name="color-scheme" content="light dark">`). A light-only site therefore never shows a dark banner. Text uses the font of the page.

```css
:root {
  --oknod-primary: #4f46e5;
  --oknod-primary-fg: #ffffff;
  --oknod-radius: 6px;
}
```

![Dark mode](../../docs/images/banner-dark.png)

### Motion

Widgets enter in 200 ms (`cubic-bezier(.16,1,.3,1)`) and leave in 140 ms (`cubic-bezier(.4,0,1,1)`), animating only `opacity` and `transform`: the bar rises 16 px, the card 12 px, the dialogs 8 px from a 0.98 scale over a fading backdrop; the reopen button scales in when it first appears after a choice (not on later page loads); its tooltip and the services list fade. A choice is recorded at once: only the visual removal waits for the exit, and a click or Escape during it records nothing. A dialog keeps focus until it closes; the bar and the card hand focus to the reopen button at once. With `prefers-reduced-motion: reduce`, nothing moves (buttons do not shrink on press either) and widgets leave at once.

Each timing is a duration and an easing; `0s` turns that move off:

```css
:root {
  --oknod-enter: 0.3s ease-out;
  --oknod-exit: 0s;
}
```

## Texts

French is the default (`locale: "fr"`); `locale: "en"` switches to English. `tone: "informal"` switches the French strings to "tu" (no effect in English). Every string can be replaced through `config.texts`, which wins over both. Placeholders: `{count}`, `{docs}`.

```ts
init({
  // …
  texts: {
    title: "Cookies on our site",
    "doc:terms": "Terms of service", // name of a document in <oknod-policy-acceptance>
    "doc:privacy": "Privacy policy",
    "cat:analytics": "Audience", // category name
    "cat:analytics:desc": "Anonymous visit statistics.", // category description
    "service:ga4:duration": "13 months", // shown in the services list
  },
});
```

Keys:

- `body`, `modalBody*` and `keptFor` show the retention as `{months}` ("13 mois", "1 month"), computed from `consentMaxAgeDays`; `modalBody` also takes `{count}`.
- UI strings: `title`, `body`, `bodyShort`, `policyLink`, `learnMore`, `customize`, `customizeLong`, `rejectAll`, `acceptAll`, `continueWithout`, `modalTitle`, `modalBody`, `modalBodyOne`, `modalBodyNone`, `chooseByCategory`, `keptFor`, `prefsTitle`, `close`, `alwaysOn`, `save`, `showServices`, `hideServices`, `service`, `services`, `manage`, `acceptDocs`, `and`, `implicitPrefix`, `optional`, `onlyNecessary`, `done`, `acceptRequired`, `gateTitle`, `gateBody`, `gateAccept`, `signOut`, `gateError`.
- Built-in categories: `catNecessary`, `catNecessaryDesc`, `catAnalytics`, `catAnalyticsDesc`, `catMarketing`, `catMarketingDesc`, `catPreferences`, `catPreferencesDesc`.
- Free keys: `doc:<id>`, `cat:<id>`, `cat:<id>:desc`, `service:<id>:duration`. A category with no `cat:<id>` is shown by its id, with no description.

`TEXTS`, `TEXTS_FR_INFORMAL`, `t` and `categoryText` are exported if you need the defaults.

## Comportements

The widgets use native elements only. The UI SDK (`@ui-sdk/web` 0.1.0-beta.24) was probed in task 2 (`test/uisdk.test.ts`, happy-dom) and measured with `bun packages/widgets/scripts/measure-uisdk.ts` (Bun.build in memory, minified, gzip). Each module ships a shared runtime of about 25 KB gzip, so a single one blows the budget on its own.

| Behavior                             | Choice                                  | Why                                                                                        |
| ------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------ |
| Modal dialog (banner C, preferences) | native `<dialog>` + `showModal()`       | `ui-dialog` fails under happy-dom (closes itself, no focus trap); alone it weighs 60 980 B |
| Toggle (category switch)             | `<input type="checkbox" role="switch">` | `ui-switch` needs `attachInternals`, missing in happy-dom; alone 25 363 B                  |
| Acceptance checkbox                  | native `<input type="checkbox">`        | `ui-checkbox` same `attachInternals` failure; alone 28 982 B                               |
| Services list (show/hide)            | native `<details>` / `<summary>`        | `ui-collapsible` passes the probe but alone is 26 201 B                                    |
| Trigger tooltip                      | CSS, shown on hover and keyboard focus  | no JavaScript needed                                                                       |

### Weight

Budget: core plus all widgets at most 20 480 B gzip (hard ceiling 25 600 B, not used). `test/size.test.ts` bundles `init` and `mountWidgets` (every element, styles and texts) minified and fails with the measured size if it is over.

| Bundle                                        | gzip     |
| --------------------------------------------- | -------- |
| `@oknod/core` alone                           | 3 941 B  |
| core + widgets (`size.test.ts`)               | 15 115 B |
| core + UI SDK dialog + checkbox + collapsible | 71 341 B |

### Accessibility

Real `<button>`, `<a href>` and `<input>` elements; targets of at least 44 px; AA contrast. Formats A and B do not take focus on load. Format C and the preferences are modal dialogs with trapped focus: Tab and Shift+Tab cycle through every control, the policy link included, on every engine (Safari skips links by default), and closing the preferences returns focus to the control that opened them, or else to the reopen button. `prefers-reduced-motion: reduce` turns every animation off (see [Motion](#motion)).

## Development

- `bun run test` runs the DOM tests (happy-dom), including the size budget.
- `bun run test:e2e` drives the installed Chromium (set `OKNOD_CHROMIUM` to use another executable; browsers are never downloaded).
- `bun run screenshots` regenerates `docs/images`.
