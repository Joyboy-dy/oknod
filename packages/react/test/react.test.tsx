import "../../widgets/test/dom.ts";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import type { OknodConfig } from "@oknod/core";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";

// The custom-element registry is per process: load widgets from source (like the widgets tests) so a built copy never claims the tags first.
mock.module("@oknod/widgets", () => require("../../widgets/src/index.ts"));
const { ConsentGate, OknodProvider, PolicyAcceptance, useConsent, useOknod } =
  await import("../src/index.tsx");

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const cfg: OknodConfig = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  categories: { analytics: {} },
  privacyPolicyUrl: "/privacy",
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

const render = (ui: React.ReactNode) => act(() => root.render(ui));
const proofs = () =>
  fetchMock.mock.calls.filter((c) => String(c[0]).endsWith("/consent"));

test("StrictMode: one instance, one proof per accept click", async () => {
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

test("PolicyAcceptance renders the element with string attributes", () => {
  const html = renderToString(
    <PolicyAcceptance documents={["terms", "privacy"]} optional />,
  );
  expect(html).toContain("<oknod-policy-acceptance");
  expect(html).toContain('documents="terms,privacy"');
  expect(html).toMatch(/optional(=""|\s|>)/);
});

test("built dist starts with use client", async () => {
  const js = await Bun.file(
    new URL("../dist/index.js", import.meta.url),
  ).text();
  expect(js.startsWith('"use client"')).toBe(true);
});
