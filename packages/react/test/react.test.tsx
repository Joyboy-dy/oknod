import "../../widgets/test/dom.ts";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { init, type OknodConfig } from "@oknod/core";
import { act, StrictMode, Suspense } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";

// The custom-element registry is per process: load widgets from source (like the widgets tests) so the built copy never claims the tags first.
mock.module("@oknod/widgets", () => require("../../widgets/src/index.ts"));
const { defineWidgets } = await import("@oknod/widgets");
const {
  AcceptanceGate,
  ConsentGate,
  CookieBanner,
  OknodProvider,
  PolicyAcceptance,
  useConsent,
  useOknod,
  usePolicyAcceptance,
} = await import("../src/index.tsx");

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const cfg: OknodConfig = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  categories: { analytics: {} },
  privacyPolicyUrl: "/privacy",
  documents: {
    terms: { version: "1", url: "/t" },
    privacy: { version: "1", url: "/p" },
  },
};
const realFetch = globalThis.fetch;
const g = globalThis as unknown as {
  requestIdleCallback: (f: () => void) => number;
};
const realRic = g.requestIdleCallback;
let fetchMock: ReturnType<typeof mock>;
let root: Root;
let host: HTMLElement;

const reset = () => {
  delete (globalThis as { __oknod?: unknown }).__oknod;
};
beforeEach(() => {
  reset();
  sessionStorage.clear();
  document.cookie = "oknod=; max-age=0; path=/";
  document.body.innerHTML = "";
  fetchMock = mock(async () => new Response("{}"));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  (
    globalThis as unknown as { requestIdleCallback: (f: () => void) => number }
  ).requestIdleCallback = (f) => {
    f();
    return 0;
  };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  globalThis.fetch = realFetch;
  g.requestIdleCallback = realRic;
  document.body.innerHTML = "";
  reset();
});

const seen: Record<string, boolean>[] = [];
let inst: { acceptAll(): void } | null = null;
const Probe = () => {
  seen.push(useConsent());
  inst = useOknod();
  return null;
};
const Json = () => <u>{JSON.stringify(useConsent())}</u>;

const Show = ({ show }: { show: boolean }) => (
  <OknodProvider config={cfg} widgets={false}>
    <Probe />
    {show && <CookieBanner />}
  </OknodProvider>
);

const render = (ui: React.ReactNode) => act(() => root.render(ui));
const proofs = () =>
  fetchMock.mock.calls.filter((c) => String(c[0]).endsWith("/consent"));

test("StrictMode: one instance, one proof per accept click, no re-init warning", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  await render(
    <StrictMode>
      <OknodProvider config={cfg}>
        <p>app</p>
      </OknodProvider>
    </StrictMode>,
  );
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  expect((globalThis as { __oknod?: unknown }).__oknod).toBeDefined();
  expect(document.querySelectorAll("oknod-banner").length).toBe(1);
  const btn = Array.from(document.querySelectorAll("oknod-banner button")).find(
    (b) => b.textContent?.trim() === "Tout accepter",
  ) as HTMLElement;
  await act(async () => {
    btn.click();
    await new Promise((r) => setTimeout(r, 10));
  });
  expect(proofs().length).toBe(1);
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
});

test("useConsent: stable reference, updates after acceptAll; useOknod exposes the instance", async () => {
  seen.length = 0;
  await render(
    <OknodProvider config={cfg} widgets={false}>
      <Probe />
    </OknodProvider>,
  );
  expect(inst).not.toBeNull();
  const first = seen.at(-1) as Record<string, boolean>;
  expect(first).toEqual({ necessary: true, analytics: false });
  await render(
    <OknodProvider config={cfg} widgets={false}>
      <Probe />
    </OknodProvider>,
  );
  expect(seen.at(-1)).toBe(first);
  await act(async () => {
    (inst as { acceptAll(): void }).acceptAll();
  });
  expect(seen.at(-1)).toEqual({ necessary: true, analytics: true });
  expect(seen.at(-1)).not.toBe(first);
});

test("ConsentGate shows fallback, then children once granted", async () => {
  await render(
    <OknodProvider config={cfg} widgets={false}>
      <Probe />
      <ConsentGate category="analytics" fallback={<i>no</i>}>
        <b>yes</b>
      </ConsentGate>
    </OknodProvider>,
  );
  expect(host.innerHTML).toContain("<i>no</i>");
  await act(async () => {
    (inst as unknown as { acceptAll(): void }).acceptAll();
  });
  expect(host.innerHTML).toContain("<b>yes</b>");
  expect(host.innerHTML).not.toContain("<i>no</i>");
});

test("renderToString is safe and leaks no gated children", () => {
  const html = renderToString(
    <OknodProvider config={cfg}>
      <ConsentGate category="analytics">x-secret</ConsentGate>
    </OknodProvider>,
  );
  expect(html).not.toContain("x-secret");
  expect((globalThis as { __oknod?: unknown }).__oknod).toBeUndefined();
});

test("hooks outside a provider return the server snapshot and warn once", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const html = renderToString(
    <>
      <Json />
      <Json />
    </>,
  );
  expect(html).toContain("{&quot;necessary&quot;:true}");
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0]?.[0])).toStartWith(
    "[oknod] useConsent() was called outside <OknodProvider>",
  );
  warn.mockRestore();
});

test("PolicyAcceptance renders nothing on the server and the element with string attributes on the client", async () => {
  expect(
    renderToString(<PolicyAcceptance documents={["terms"]} />),
  ).not.toContain("oknod-");
  await render(<PolicyAcceptance documents={["terms", "privacy"]} optional />);
  const el = host.querySelector("oknod-policy-acceptance") as HTMLElement;
  expect(el.getAttribute("documents")).toBe("terms,privacy");
  expect(el.getAttribute("optional")).toBe("");
});

test("hydration inside Suspense with an upgraded element logs no error", async () => {
  const hcfg = { ...cfg, documents: { terms: { version: "1", url: "/t" } } };
  const tree = (
    <OknodProvider config={hcfg} widgets={false}>
      <Suspense fallback={null}>
        <CookieBanner />
        <PolicyAcceptance documents={["terms"]} />
      </Suspense>
    </OknodProvider>
  );
  const html = renderToString(tree);
  const err = spyOn(console, "error").mockImplementation(() => {});
  act(() => root.unmount());
  // Self-contained: the tags are defined and upgraded before React hydrates.
  defineWidgets(init(hcfg));
  host.innerHTML = html;
  const probe = document.createElement("oknod-policy-acceptance");
  probe.setAttribute("documents", "terms");
  document.body.appendChild(probe);
  expect(probe.children.length).toBeGreaterThan(0);
  let r: Root | undefined;
  const errors: unknown[] = [];
  try {
    await act(async () => {
      r = hydrateRoot(host, tree, {
        onRecoverableError: (e) => errors.push(e),
      });
      await new Promise((x) => setTimeout(x, 30));
    });
    expect(errors).toEqual([]);
    expect(err).not.toHaveBeenCalled();
    expect(host.querySelector("oknod-banner")).not.toBeNull();
  } finally {
    probe.remove();
    act(() => r?.unmount());
    err.mockRestore();
    root = createRoot(host);
  }
});

test("unmounting a CookieBanner after accept does not throw", async () => {
  await render(<Show show />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 10));
  });
  await act(async () => {
    (inst as { acceptAll(): void } | null)?.acceptAll();
  });
  await render(<Show show={false} />);
  expect(host.querySelector("oknod-banner")).toBeNull();
});

test("inline config objects keep useConsent referentially stable", async () => {
  seen.length = 0;
  await render(
    <OknodProvider config={{ ...cfg }} widgets={false}>
      <Probe />
    </OknodProvider>,
  );
  await render(
    <OknodProvider config={{ ...cfg }} widgets={false}>
      <Probe />
    </OknodProvider>,
  );
  expect(seen.at(-1)).toBe(seen.at(-2));
});

test("widgets={false} still injects the styles; remount does not warn", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  await render(
    <OknodProvider config={cfg} widgets={false}>
      <p />
    </OknodProvider>,
  );
  expect(document.getElementById("oknod-styles")).not.toBeNull();
  await render(null);
  await render(
    <OknodProvider config={cfg} widgets={false}>
      <p />
    </OknodProvider>,
  );
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
});

let h!: ReturnType<typeof usePolicyAcceptance>;
const Field = (p: { documents: string[]; optional?: boolean }) => {
  h = usePolicyAcceptance(p);
  return null;
};
const decodeToken = (s: string) =>
  JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

test("usePolicyAcceptance: headless state, token only when checked, validate sets invalid", async () => {
  await render(
    <OknodProvider config={cfg} widgets={false}>
      <Field documents={["terms", "privacy"]} />
    </OknodProvider>,
  );
  expect(h.docs).toEqual([
    { id: "terms", name: "terms", url: "/t" },
    { id: "privacy", name: "privacy", url: "/p" },
  ]);
  expect(h.checked).toBe(false);
  expect(h.token).toBe("");
  let ok = true;
  await act(async () => {
    ok = h.validate();
  });
  expect(ok).toBe(false);
  expect(h.invalid).toBe(true);
  await act(async () => h.setChecked(true));
  expect(h.invalid).toBe(false);
  expect(decodeToken(h.token)).toEqual({
    d: [
      ["terms", "1"],
      ["privacy", "1"],
    ],
    m: "checkbox",
    l: "fr",
  });
  await act(async () => {
    ok = h.validate();
  });
  expect(ok).toBe(true);
  await act(async () => h.setChecked(false));
  expect(h.token).toBe("");
});

test("usePolicyAcceptance enforces the element's rules: marketing must be optional, unknown ids refused", async () => {
  const err = spyOn(console, "error").mockImplementation(() => {});
  const mcfg = {
    ...cfg,
    documents: {
      ...cfg.documents,
      news: { version: "1", type: "marketing" as const },
    },
  };
  for (const [documents, optional] of [
    [["news"], false],
    [["nope"], false],
    [["terms", "news"], true],
  ] as const) {
    err.mockClear();
    await render(
      <OknodProvider config={mcfg} widgets={false}>
        <Field documents={[...documents]} optional={optional} />
      </OknodProvider>,
    );
    expect(h.docs).toEqual([]);
    expect(h.token).toBe("");
    expect(String(err.mock.calls[0]?.[0])).toStartWith("[oknod] ");
    await render(null);
    reset();
  }
  // a refusable marketing box is valid unchecked and has no token
  await render(
    <OknodProvider config={mcfg} widgets={false}>
      <Field documents={["news"]} optional />
    </OknodProvider>,
  );
  let ok = false;
  await act(async () => {
    ok = h.validate();
  });
  expect(ok).toBe(true);
  expect(h.token).toBe("");
  err.mockRestore();
});

test("AcceptanceGate: nothing on the server; on the client wires oknod-signout and oknod-accepted", async () => {
  expect(
    renderToString(<AcceptanceGate require={["terms"]} onSignOut={() => {}} />),
  ).not.toContain("oknod-");
  fetchMock.mockImplementation(async (url: string) =>
    String(url).includes("/pending")
      ? Response.json({ pending: [{ documentId: "terms", version: "1" }] })
      : new Response("{}", { status: 201 }),
  );
  const out = mock(() => {});
  const accepted = mock(() => {});
  await render(
    <OknodProvider config={cfg} widgets={false}>
      <AcceptanceGate
        require={["terms", "privacy"]}
        onSignOut={out}
        onAccepted={accepted}
      />
    </OknodProvider>,
  );
  await act(async () => {
    await new Promise((r) => setTimeout(r, 10));
  });
  const el = host.querySelector("oknod-acceptance-gate") as HTMLElement;
  expect(el.getAttribute("require")).toBe("terms,privacy");
  expect(el.querySelector("dialog")?.open).toBe(true);
  (el.querySelector("[data-act=signout]") as HTMLElement).click();
  expect(out).toHaveBeenCalledTimes(1);
  const box = el.querySelector("input") as HTMLInputElement;
  box.checked = true;
  box.dispatchEvent(new Event("change", { bubbles: true }));
  await act(async () => {
    (el.querySelector("[data-act=accept]") as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 10));
  });
  expect(accepted).toHaveBeenCalledTimes(1);
  expect(el.querySelector("dialog")).toBeNull();
});

test("usePolicyAcceptance text: locale, tone, optional and config.texts", async () => {
  const cases: [Partial<OknodConfig>, boolean, object][] = [
    [
      {},
      false,
      {
        before: "J'accepte les ",
        and: "et",
        after: ".",
        error: "Cochez la case pour continuer.",
      },
    ],
    [
      { tone: "informal" },
      false,
      {
        before: "J'accepte les ",
        and: "et",
        after: ".",
        error: "Coche la case pour continuer.",
      },
    ],
    [
      { locale: "en" },
      true,
      {
        before: "I accept the ",
        and: "and",
        after: " (optional).",
        error: "Check the box to continue.",
      },
    ],
    [
      {
        texts: { acceptDocs: "Lu : {docs} !", and: "&", acceptRequired: "Non" },
      },
      false,
      { before: "Lu : ", and: "&", after: " !", error: "Non" },
    ],
  ];
  for (const [extra, optional, text] of cases) {
    await render(
      <OknodProvider config={{ ...cfg, ...extra }} widgets={false}>
        <Field documents={["terms"]} optional={optional} />
      </OknodProvider>,
    );
    expect(h.text).toEqual(text as never);
    await render(null);
    reset();
  }
});

const Label = () => {
  const p = usePolicyAcceptance({ documents: ["terms", "privacy"] });
  return (
    <span>
      {p.text.before}
      {p.docs.map((d) => d.name).join(` ${p.text.and} `)}
      {p.text.after}
    </span>
  );
};

test("usePolicyAcceptance renders its label on the server", () => {
  expect(
    renderToString(
      <OknodProvider config={cfg} widgets={false}>
        <Label />
      </OknodProvider>,
    ),
  ).toBe("<span>J&#x27;accepte les <!-- -->terms et privacy<!-- -->.</span>");
});

test("AcceptanceGate: a require change after mount re-checks", async () => {
  fetchMock.mockImplementation(async (url: string) =>
    Response.json({
      pending: String(url).includes("privacy")
        ? [{ documentId: "privacy", version: "1" }]
        : [],
    }),
  );
  const ui = (require: string[]) => (
    <OknodProvider config={cfg} widgets={false}>
      <AcceptanceGate require={require} onSignOut={() => {}} />
    </OknodProvider>
  );
  const wait = () =>
    act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  await render(ui(["terms"]));
  await wait();
  const el = host.querySelector("oknod-acceptance-gate") as HTMLElement;
  expect(el.querySelector("dialog")).toBeNull();
  await render(ui(["terms", "privacy"]));
  await wait();
  expect(el.querySelector("dialog")?.open).toBe(true);
});
