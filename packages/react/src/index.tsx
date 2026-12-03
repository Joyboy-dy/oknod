import {
  init,
  type NormalizedConfig,
  normalizeConfig,
  type Oknod,
  type OknodConfig,
} from "@oknod/core";
import { defineWidgets, mountWidgets } from "@oknod/widgets";
import {
  createContext,
  type ReactElement,
  type ReactNode,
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

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "oknod-banner": { variant?: string; position?: string };
      "oknod-preferences": Record<string, never>;
      "oknod-trigger": { position?: string };
      "oknod-policy-acceptance": {
        documents: string;
        mode?: string;
        optional?: string;
      };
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
  const server = useMemo(
    () => serverSnapshot(normalizeConfig(config)),
    [config],
  );
  const value = useMemo(() => ({ oknod, server }), [oknod, server]);

  useEffect(() => {
    // StrictMode re-runs effects: start once, init() itself is idempotent.
    if (started.current) return;
    started.current = true;
    const { config: c, widgets: w } = first.current;
    const o = init(c);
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
}): ReactElement {
  return <oknod-banner variant={props.variant} position={props.position} />;
}

export function CookiePreferences(): ReactElement {
  return <oknod-preferences />;
}

export function ConsentTrigger(props: { position?: string }): ReactElement {
  return <oknod-trigger position={props.position} />;
}

export function PolicyAcceptance(props: {
  documents: string[];
  mode?: "checkbox" | "implicit";
  optional?: boolean;
}): ReactElement {
  return (
    <oknod-policy-acceptance
      documents={props.documents.join(",")}
      mode={props.mode}
      optional={props.optional ? "" : undefined}
    />
  );
}
