import {
  init,
  type NormalizedConfig,
  normalizeConfig,
  type Oknod,
  type OknodConfig,
} from "@oknod/core";
import {
  defineWidgets,
  mountWidgets,
  type PolicyDoc,
  policyDocs,
} from "@oknod/widgets";
import {
  createContext,
  type DetailedHTMLProps,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

type Variant = "banner" | "corner" | "modal";
type Consent = Record<string, boolean>;
type WidgetOptions = {
  variant?: Variant;
  position?: string;
  trigger?: boolean;
};

interface Ctx {
  oknod: Oknod | null;
  server: Consent;
}

type El<P> = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & P;

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "oknod-banner": El<{ variant?: string; position?: string }>;
      "oknod-preferences": El<unknown>;
      "oknod-trigger": El<{ position?: string }>;
      "oknod-policy-acceptance": El<{
        documents: string;
        mode?: string;
        optional?: string;
      }>;
      "oknod-acceptance-gate": El<{ require: string }>;
    }
  }
}

const OknodContext = createContext<Ctx | undefined>(undefined);
const OUTSIDE: Consent = { necessary: true };
let warned = false;

const serverSnapshot = (config: NormalizedConfig): Consent =>
  Object.fromEntries(
    Object.keys(config.categories).map((k) => [k, k === "necessary"]),
  );

export function OknodProvider(props: {
  config: OknodConfig;
  widgets?: false | WidgetOptions;
  children: ReactNode;
}): ReactElement {
  const { config, children } = props;
  const first = useRef(props);
  const started = useRef(false);
  const [oknod, setOknod] = useState<Oknod | null>(null);
  const [server] = useState(() => serverSnapshot(normalizeConfig(config)));
  const value = useMemo(() => ({ oknod, server }), [oknod, server]);

  useEffect(() => {
    // StrictMode re-runs effects: start once, init() itself is idempotent.
    if (started.current) return;
    started.current = true;
    const { config: c, widgets: w } = first.current;
    // Reuse the page instance on remount (Fast Refresh): init() would warn.
    const o = (globalThis as { __oknod?: Oknod }).__oknod ?? init(c);
    defineWidgets(o);
    if (w !== false) mountWidgets(o, w);
    setOknod(o);
  }, []);

  return <OknodContext value={value}>{children}</OknodContext>;
}

export function useOknod(): Oknod | null {
  return useContext(OknodContext)?.oknod ?? null;
}

const shallowEqual = (a: Consent, b: Consent) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

const noop = () => () => {};

// Custom elements upgrade and fill themselves, so React must not hydrate them: render after hydration only.
const useClient = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

export function useConsent(): Consent {
  const ctx = useContext(OknodContext);
  const oknod = ctx?.oknod ?? null;
  const server = ctx?.server ?? OUTSIDE;
  if (!ctx && !warned) {
    warned = true;
    console.warn(
      "[oknod] useConsent() was called outside <OknodProvider>: wrap your app in <OknodProvider config={…}>.",
    );
  }
  const store = useMemo(() => {
    if (!oknod) return { subscribe: noop, get: () => server };
    let cache: Consent = { ...oknod.getConsent() };
    return {
      subscribe: (cb: () => void) => oknod.on("change", cb),
      get: () => {
        const next = oknod.getConsent();
        if (!shallowEqual(cache, next)) cache = { ...next };
        return cache;
      },
    };
  }, [oknod, server]);
  return useSyncExternalStore(store.subscribe, store.get, () => server);
}

export function ConsentGate(props: {
  category: string;
  children: ReactNode;
  fallback?: ReactNode;
}): ReactElement | null {
  const granted = useConsent()[props.category] === true;
  return <>{granted ? props.children : (props.fallback ?? null)}</>;
}

export function CookieBanner(props: {
  variant?: Variant;
  position?: string;
}): ReactElement | null {
  return useClient() ? (
    <oknod-banner variant={props.variant} position={props.position} />
  ) : null;
}

export function CookiePreferences(): ReactElement | null {
  return useClient() ? <oknod-preferences /> : null;
}

export function ConsentTrigger(props: {
  position?: string;
}): ReactElement | null {
  return useClient() ? <oknod-trigger position={props.position} /> : null;
}

export function PolicyAcceptance(props: {
  documents: string[];
  mode?: "checkbox" | "implicit";
  optional?: boolean;
}): ReactElement | null {
  const client = useClient();
  return client ? (
    <oknod-policy-acceptance
      documents={props.documents.join(",")}
      mode={props.mode}
      optional={props.optional ? "" : undefined}
    />
  ) : null;
}

/**
 * Headless acceptance for your own checkbox, with the same rules as `<PolicyAcceptance>`.
 * Send `token` with the form (it is "" while unchecked); `validate()` sets `invalid` when a required box is unchecked.
 */
export function usePolicyAcceptance(opts: {
  documents: string[];
  mode?: "checkbox" | "implicit";
  optional?: boolean;
}): {
  checked: boolean;
  setChecked: (checked: boolean) => void;
  token: string;
  docs: PolicyDoc[];
  invalid: boolean;
  validate: () => boolean;
} {
  const oknod = useOknod();
  const [checked, setRaw] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const key = opts.documents.join(",");
  const implicit = opts.mode === "implicit";
  const optional = !!opts.optional;
  const r = useMemo(
    () => oknod && policyDocs(oknod.config, key.split(","), implicit, optional),
    [oknod, key, implicit, optional],
  );
  useEffect(() => {
    if (typeof r === "string") console.error(`[oknod] ${r}`);
  }, [r]);
  const ok = r && typeof r !== "string" ? r : null;
  const valid = optional || (!!ok && (implicit || checked));
  return {
    checked,
    setChecked: useCallback((v: boolean) => {
      setRaw(v);
      if (v) setInvalid(false);
    }, []),
    token: ok && (implicit || checked) ? ok.token : "",
    docs: ok?.docs ?? NO_DOCS,
    invalid,
    validate: () => {
      setInvalid(!valid);
      return valid;
    },
  };
}
const NO_DOCS: PolicyDoc[] = [];

/** Blocks a signed-in user who has no valid proof for `require` until they accept or sign out. */
export function AcceptanceGate(props: {
  require: string[];
  onSignOut: () => void;
  onAccepted?: () => void;
}): ReactElement | null {
  const client = useClient();
  const { onSignOut, onAccepted } = props;
  // React 19 callback ref with cleanup: listeners follow the element and the latest callbacks.
  const ref = useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      const accepted = () => onAccepted?.();
      el.addEventListener("oknod-signout", onSignOut);
      el.addEventListener("oknod-accepted", accepted);
      return () => {
        el.removeEventListener("oknod-signout", onSignOut);
        el.removeEventListener("oknod-accepted", accepted);
      };
    },
    [onSignOut, onAccepted],
  );
  return client ? (
    <oknod-acceptance-gate ref={ref} require={props.require.join(",")} />
  ) : null;
}
