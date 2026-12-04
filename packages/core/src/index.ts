import {
  type NormalizedConfig,
  normalizeConfig,
  type OknodConfig,
} from "./config.ts";
import { activateScripts, deleteCookies, onCategory } from "./gate.ts";
import { gcmUpdate } from "./gcm.ts";
import { type ConsentPayload, createSender } from "./sender.ts";
import {
  type ConsentMethod,
  type ConsentStatus,
  createConsentStore,
} from "./state.ts";

export * from "./config.ts";
export * from "./gate.ts";
export * from "./gcm.ts";
export type { ConsentPayload } from "./sender.ts";
export type { ConsentStatus } from "./state.ts";
export * from "./token.ts";

export interface Oknod {
  getConsent(): Record<string, boolean>;
  status(): ConsentStatus;
  acceptAll(method?: ConsentMethod): void;
  rejectAll(method?: ConsentMethod): void;
  set(c: Record<string, boolean>, method?: ConsentMethod): void;
  // biome-ignore lint/suspicious/noExplicitAny: callback shape depends on the event
  on(categoryOrChange: string, cb: (...a: any[]) => void): () => void;
  openPreferences(): void;
  identify(): Promise<void>;
  readonly config: NormalizedConfig;
}

export function init(input: OknodConfig): Oknod {
  const g = globalThis as { __oknod?: Oknod };
  if (g.__oknod) {
    console.warn(
      "[oknod] init() was called again and the new config was ignored: the first instance is reused; call init() once at app start, or reload the page to apply config changes.",
    );
    return g.__oknod;
  }
  g.__oknod = create(input);
  return g.__oknod;
}

function create(input: OknodConfig): Oknod {
  const config = normalizeConfig(input);
  const store = createConsentStore(config);
  const sender = createSender(config.endpoint);
  const open = new Set<() => void>();
  const apply = (granted: Record<string, boolean>) => {
    activateScripts(granted);
    const g = (window as unknown as { gtag?: unknown }).gtag;
    if (typeof g === "function")
      g("consent", "update", gcmUpdate(granted, config.services));
  };
  void sender.flush();
  if (!config.endpoint)
    console.info(
      '[oknod] no endpoint is configured, so consent proofs are not recorded: set endpoint (for example "/api/oknod") to record them, or ignore this on a site without a backend.',
    );
  let prev = store.get();
  if (store.status() === "decided") apply(prev);
  store.on("change", (choices, action, method) => {
    apply(choices);
    // Delete every refused service's cookies, even if `prev` was already all false
    // (outdated or expired consent); only a real withdrawal reloads the page.
    const refused = config.services.filter((s) => !choices[s.category]);
    const withdrawn = refused.some((s) => prev[s.category]);
    prev = choices;
    deleteCookies(refused.flatMap((s) => s.cookies ?? []));
    const payload: ConsentPayload = {
      anonymousId: store.anonymousId(),
      action: action as ConsentPayload["action"],
      method: method as ConsentPayload["method"],
      choices,
      policyVersion: config.cookiePolicyVersion,
      locale: config.locale,
    };
    if (withdrawn && config.reloadOnWithdraw) {
      // the reload would cancel the request: queue it, flush() sends it on the next page
      sender.enqueue(payload);
      location.reload();
    } else void sender.send(payload);
  });
  return {
    config,
    getConsent: store.get,
    status: store.status,
    acceptAll: (m = "api") => store.acceptAll(m),
    rejectAll: (m = "api") => store.rejectAll(m),
    set: (c, m = "api") => store.set(c, "custom", m),
    on(name, cb) {
      if (name === "change") return store.on("change", cb);
      if (name === "open-preferences") {
        open.add(cb);
        return () => open.delete(cb);
      }
      return onCategory(store, name, cb);
    },
    openPreferences: () => {
      if (!open.size)
        console.warn(
          "[oknod] openPreferences() found no preferences dialog: add <CookiePreferences/> (React) or <oknod-preferences>, or call mountWidgets().",
        );
      for (const cb of [...open]) cb();
    },
    async identify() {
      if (!config.endpoint) return;
      try {
        await fetch(`${config.endpoint}/identify`, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: "{}",
        });
      } catch {}
    },
  };
}
