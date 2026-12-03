import type { GcmSignal, OknodService } from "./config.ts";

const SIGNALS: GcmSignal[] = [
  "ad_storage",
  "ad_user_data",
  "ad_personalization",
  "analytics_storage",
  "functionality_storage",
  "personalization_storage",
];

export function gcmDefaultSnippet(): string {
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{"ad_storage":"denied","ad_user_data":"denied","ad_personalization":"denied","analytics_storage":"denied","wait_for_update":500});`;
}

export function gcmUpdate(
  granted: Record<string, boolean>,
  services: OknodService[],
): Record<GcmSignal, "granted" | "denied"> {
  const on = new Set(
    services
      .filter((s) => granted[s.category])
      .flatMap((s) => s.googleConsentMode ?? []),
  );
  return Object.fromEntries(
    SIGNALS.map((k) => [k, on.has(k) ? "granted" : "denied"]),
  ) as Record<GcmSignal, "granted" | "denied">;
}
