> AI agents: read `node_modules/@oknod/core/integrate.md`

# @oknod/react

React 19 bindings for [oknod](../../README.md): a provider, hooks and components over `@oknod/core` and [`@oknod/widgets`](../widgets). Safe under SSR, hydration and StrictMode.

![Banner](../../docs/images/banner.png)

## Install

```sh
bun add @oknod/core @oknod/widgets @oknod/react
```

Peer dependencies: `react` and `react-dom` 19.

## Exports

| Export                                                 | Purpose                                                                                                    |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `<OknodProvider config widgets?>`                      | Calls `init(config)` once in the browser and, by default, `mountWidgets`                                   |
| `useOknod()`                                           | The `Oknod` instance, or `null` on the server and before the first effect                                  |
| `useConsent()`                                         | `Record<string, boolean>`, every declared category as true or false, updated on every change               |
| `<ConsentGate category fallback?>`                     | Renders its children only once the category is granted                                                     |
| `<CookieBanner variant? position?>`                    | `<oknod-banner>`                                                                                           |
| `<CookiePreferences />`                                | `<oknod-preferences>`                                                                                      |
| `<ConsentTrigger position? />`                         | `<oknod-trigger>`                                                                                          |
| `<PolicyAcceptance documents mode? optional?>`         | `<oknod-policy-acceptance>`; `documents` is a `string[]`                                                   |
| `usePolicyAcceptance({ documents, mode?, optional? })` | Headless acceptance for your own checkbox: `{ checked, setChecked, token, docs, text, invalid, validate }` |
| `<AcceptanceGate require onSignOut onAccepted?>`       | `<oknod-acceptance-gate>`: asks a signed-in user without a valid proof to accept or sign out               |

`widgets` on the provider is `false` (mount nothing) or `{ variant?, position?, trigger? }`, the same options as `mountWidgets`. Without it, the provider mounts the banner, the preferences and the trigger at idle, and the `variant` defaults to `config.widget`.

## Next.js (App Router)

```tsx
// lib/oknod-config.ts, imported by the provider AND by createOknodServer
import type { OknodConfig } from "@oknod/core";

export const oknodConfig: OknodConfig = {
  endpoint: "/api/oknod",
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
};
```

Both sides must declare the same documents and versions: the server (`createOknodServer({ config: oknodConfig, … })`, see the root README) refuses a token whose version differs (`OknodVersionMismatch`, HTTP 409), and `<PolicyAcceptance>` logs a `[oknod]` error for a document the config does not declare.

```tsx
// app/layout.tsx (a server component)
import { OknodProvider } from "@oknod/react";
import { oknodConfig } from "@/lib/oknod-config";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <OknodProvider config={oknodConfig}>{children}</OknodProvider>
      </body>
    </html>
  );
}
```

`@oknod/react` ships a `"use client"` entry, so the provider can be imported straight into a server layout. The config must be serializable (no functions).

Gate a script or a component on a category:

```tsx
"use client";
import { ConsentGate } from "@oknod/react";

export function Analytics() {
  return (
    <ConsentGate category="analytics" fallback={null}>
      <script async src="https://example.com/tracker.js" />
    </ConsentGate>
  );
}
```

Reopen the preferences from a footer link:

```tsx
"use client";
import { useOknod } from "@oknod/react";

export function CookieSettings() {
  const oknod = useOknod();
  return (
    <button type="button" onClick={() => oknod?.openPreferences()}>
      Cookie settings
    </button>
  );
}
```

### Signup with document acceptance

```tsx
// app/signup/form.tsx
"use client";
import { PolicyAcceptance } from "@oknod/react";
import { signup } from "./actions";

export function SignupForm() {
  return (
    <form action={signup}>
      <input name="email" type="email" required />
      <input name="password" type="password" required />
      <PolicyAcceptance documents={["terms", "privacy"]} />
      <PolicyAcceptance documents={["newsletter"]} optional />
      <button type="submit">Sign up</button>
    </form>
  );
}
```

```ts
// app/signup/actions.ts
"use server";
import { OknodVersionMismatch } from "@oknod/server";
import { getOknod } from "@/lib/oknod"; // lazy createOknodServer({ config: oknodConfig, … }), see the root README

export async function signup(formData: FormData) {
  // One token per <PolicyAcceptance>; an unchecked optional box sends an empty value.
  const tokens = formData
    .getAll("oknod_acceptance")
    .filter(Boolean) as string[];
  // Validates and stores nothing; a form sent before the fields rendered has no token.
  const oknod = await getOknod();
  try {
    oknod.checkAcceptance(tokens, { require: ["terms", "privacy"] });
  } catch (e) {
    throw new Error(
      e instanceof OknodVersionMismatch
        ? "The terms changed: reload the page and accept them again."
        : "Accept the terms of service to create an account.",
    );
  }
  const user = await createUser({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
  });
  for (const token of tokens)
    await oknod.recordAcceptance({ subjectId: user.id, token });
}
```

**Your own checkbox.** `usePolicyAcceptance` applies the same rules without rendering anything. `token` is `""` until the box is checked (put it in a hidden `oknod_acceptance` input, or in your JSON body); `docs` is `{ id, name, url? }[]` for the label links; `text` is `{ before, and, after, error }`, the label around the links and the error message in the config's locale, tone and `texts`; `validate()` returns `false` and sets `invalid` when a required box is unchecked, which also covers `noValidate` forms.

```tsx
const terms = usePolicyAcceptance({ documents: ["terms", "privacy"] });
// <MyCheckbox checked={terms.checked} onChange={terms.setChecked} invalid={terms.invalid} />
// label: {terms.text.before}<a href={d.url} target="_blank" rel="noopener noreferrer">{d.name}</a> … {terms.text.after}
// {terms.invalid && <p role="alert">{terms.text.error}</p>}
// <input type="hidden" name="oknod_acceptance" value={terms.token} />
// onSubmit: if (!terms.validate()) e.preventDefault();
```

**OAuth and existing accounts.** Render `<AcceptanceGate require={["terms", "privacy"]} onSignOut={signOut} />` in the signed-in layout. It renders nothing for visitors or when every document is accepted; otherwise it opens a dialog that cannot be dismissed until the user accepts (recorded through `POST /accept`, then `onAccepted`) or signs out (`onSignOut`, where you call your auth library). Changing `require` after mount checks again. The gate is a UI step and does not open when /pending fails. Where acceptance must be enforced, check `pendingAcceptance(user.id, …)` on the server (middleware or loader).

The `newsletter` document is `type: "marketing"` in the shared config, so give it its own `<PolicyAcceptance optional>`: a marketing document must be a checkbox the user can leave empty, and cannot share a token with another document. A server action has no `Request`: pass `request` to `recordAcceptance` from a route handler if you want the user agent and truncated IP on the proof.

## TanStack Start

```tsx
// src/routes/__root.tsx
import { OknodProvider } from "@oknod/react";
import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { oknodConfig } from "~/lib/oknod-config";

export const Route = createRootRoute({
  component: () => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <OknodProvider config={oknodConfig}>
          <Outlet />
        </OknodProvider>
        <Scripts />
      </body>
    </html>
  ),
});
```

```tsx
// src/routes/signup.tsx
import { PolicyAcceptance } from "@oknod/react";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { OknodVersionMismatch } from "@oknod/server";
import { getOknod } from "~/lib/oknod"; // lazy createOknodServer({ config: oknodConfig, … })

const signup = createServerFn({ method: "POST" })
  .inputValidator((data: FormData) => data)
  .handler(async ({ data }) => {
    const tokens = data.getAll("oknod_acceptance").filter(Boolean) as string[];
    const oknod = await getOknod();
    try {
      oknod.checkAcceptance(tokens, { require: ["terms", "privacy"] });
    } catch (e) {
      throw new Error(
        e instanceof OknodVersionMismatch
          ? "The terms changed: reload the page and accept them again."
          : "Accept the terms of service to create an account.",
      );
    }
    const user = await createUser({ email: String(data.get("email")) });
    for (const token of tokens)
      await oknod.recordAcceptance({ subjectId: user.id, token });
  });

export const Route = createFileRoute("/signup")({
  component: () => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void signup({ data: new FormData(e.currentTarget) });
      }}
    >
      <input name="email" type="email" required />
      <PolicyAcceptance documents={["terms", "privacy"]} />
      <PolicyAcceptance documents={["newsletter"]} optional />
      <button type="submit">Sign up</button>
    </form>
  ),
});
```

The server function API of TanStack Start changes between releases: check yours. What stays the same is `formData.getAll("oknod_acceptance").filter(Boolean)` and one `recordAcceptance` call per token. The `@oknod/server` route for `/api/oknod/*` is shown in the root README.

## Notes

- **Hydration.** The widgets are custom elements that fill themselves. To keep React from hydrating them, `CookieBanner`, `CookiePreferences`, `ConsentTrigger`, `PolicyAcceptance` and `AcceptanceGate` render nothing on the server and on the first client render, and put their tag in the DOM right after hydration. Do not expect the tag in the server HTML.
- **Once per page.** `init` runs once per page. The provider reads `config` and `widgets` on its first render only: changing them later has no effect until the page reloads. Passing an inline object is fine.
- **StrictMode and Fast Refresh.** The provider starts once even when effects run twice, and a remount reuses the instance already on the page instead of calling `init` again (no duplicate proof, no re-init warning).
- **On the server**, `useConsent()` returns every declared category as `false` except `necessary`, so `ConsentGate` renders its `fallback` there and during hydration, then the real state after.
- **Your own placement.** Set `widgets={false}` and place `<CookieBanner />`, `<CookiePreferences />` and `<ConsentTrigger />` yourself. The provider still defines the elements.
- **Theme and texts** are those of the widgets: see [`@oknod/widgets`](../widgets#theme).
