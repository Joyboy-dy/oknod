import "./dom";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { init, type OknodConfig } from "@oknod/core";
import { defineWidgets } from "../src/banner.ts";
import { resetOknod } from "./reset.ts";

const cfg: OknodConfig = {
  cookiePolicyVersion: "1",
  endpoint: "/api/oknod",
  categories: {},
  documents: {
    terms: { version: "3", url: "/terms" },
    privacy: { version: "2", url: "/privacy" },
    newsletter: { version: "1", type: "marketing" },
  },
  texts: { "doc:terms": "CGU", "doc:privacy": "politique" },
};
const realFetch = globalThis.fetch;
let fetchMock: ReturnType<typeof mock>;
let err: ReturnType<typeof spyOn>;
let warn: ReturnType<typeof spyOn>;
let pending: { documentId: string; version: string }[];
let acceptStatus = 201;

beforeEach(() => {
  resetOknod();
  document.body.innerHTML = "";
  pending = [{ documentId: "terms", version: "3" }];
  acceptStatus = 201;
  fetchMock = mock(async (url: string) =>
    String(url).includes("/pending")
      ? Response.json({ pending })
      : new Response("{}", { status: acceptStatus }),
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  err = spyOn(console, "error").mockImplementation(() => {});
  warn = spyOn(console, "warn").mockImplementation(() => {});
  defineWidgets(init(cfg));
});
afterEach(() => {
  document.body.innerHTML = "";
  resetOknod();
  globalThis.fetch = realFetch;
  err.mockRestore();
  warn.mockRestore();
});

const tick = () => new Promise((r) => setTimeout(r, 5));
const mountGate = async (require = "terms,privacy") => {
  const el = document.createElement("oknod-acceptance-gate");
  el.setAttribute("require", require);
  document.body.appendChild(el);
  await tick();
  return el;
};
const dlg = (el: Element) => el.querySelector("dialog");
const btn = (el: Element, act: string) =>
  el.querySelector(`[data-act=${act}]`) as HTMLButtonElement;
const check = (el: Element) => {
  const b = el.querySelector("input") as HTMLInputElement;
  b.checked = true;
  b.dispatchEvent(new Event("change", { bubbles: true }));
};
const decode = (s: string) =>
  JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

test("pending documents: fetches with credentials, opens a modal with links, accept disabled until checked", async () => {
  pending = [
    { documentId: "terms", version: "3" },
    { documentId: "privacy", version: "2" },
  ];
  const el = await mountGate();
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toBe("/api/oknod/pending?require=terms%2Cprivacy");
  expect(init.credentials).toBe("include");
  const d = dlg(el) as HTMLDialogElement;
  expect(d.open).toBe(true);
  expect(d.querySelector("h2")?.textContent).toBe("Avant de continuer");
  expect(d.textContent).toContain(
    "Pour continuer à utiliser l'application, vous devez accepter les documents ci-dessous.",
  );
  expect(
    Array.from(d.querySelectorAll("a")).map((a) => a.getAttribute("href")),
  ).toEqual(["/terms", "/privacy"]);
  expect(d.querySelector("input")?.required).toBe(true);
  // no close button
  expect(d.querySelectorAll("button").length).toBe(2);
  expect(btn(el, "accept").className).toContain("ok-btn--primary");
  expect(btn(el, "accept").textContent).toBe("Accepter");
  expect(btn(el, "signout").className).toContain("ok-btn--outline");
  expect(btn(el, "signout").textContent).toBe("Se déconnecter");
  expect(btn(el, "accept").disabled).toBe(true);
  check(el);
  expect(btn(el, "accept").disabled).toBe(false);
});

test("nothing pending, or 401: nothing shown", async () => {
  pending = [];
  expect((await mountGate()).children.length).toBe(0);
  document.body.innerHTML = "";
  fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
  expect((await mountGate()).children.length).toBe(0);
});

test("accept: POSTs a checkbox token for the config versions, closes, emits oknod-accepted", async () => {
  pending = [
    { documentId: "privacy", version: "2" },
    { documentId: "terms", version: "3" },
  ];
  const el = await mountGate();
  const accepted = mock(() => {});
  document.addEventListener("oknod-accepted", accepted);
  check(el);
  btn(el, "accept").click();
  await tick();
  const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
  expect(url).toBe("/api/oknod/accept");
  expect(init.method).toBe("POST");
  expect(init.credentials).toBe("include");
  expect((init.headers as Record<string, string>)["content-type"]).toBe(
    "application/json",
  );
  expect(decode(JSON.parse(init.body as string).token)).toEqual({
    d: [
      ["privacy", "2"],
      ["terms", "3"],
    ],
    m: "checkbox",
    l: "fr",
  });
  expect(accepted).toHaveBeenCalledTimes(1);
  expect(dlg(el)).toBeNull();
  document.removeEventListener("oknod-accepted", accepted);
});

test("409 or network error: inline alert, the dialog stays", async () => {
  acceptStatus = 409;
  const el = await mountGate();
  check(el);
  btn(el, "accept").click();
  await tick();
  const alert = el.querySelector("[role=alert]") as HTMLElement;
  expect(alert.textContent).toBe(
    "L'enregistrement a échoué. Rechargez la page et réessayez.",
  );
  expect(String(warn.mock.calls[0]?.[0])).toStartWith("[oknod] ");
  expect(dlg(el)?.open).toBe(true);
  expect(btn(el, "accept").disabled).toBe(false);
  fetchMock.mockImplementation(async () => {
    throw new TypeError("offline");
  });
  btn(el, "accept").click();
  await tick();
  expect(alert.textContent).not.toBe("");
  expect(dlg(el)?.open).toBe(true);
});

test("Escape does not close it; sign out emits a bubbling, composed oknod-signout", async () => {
  const el = await mountGate();
  const d = dlg(el) as HTMLDialogElement;
  const cancel = new Event("cancel", { cancelable: true });
  d.dispatchEvent(cancel);
  expect(cancel.defaultPrevented).toBe(true);
  const key = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
  d.dispatchEvent(key);
  expect(key.defaultPrevented).toBe(true);
  // closed anyway by the browser: it comes back
  d.close();
  await tick();
  expect(d.open).toBe(true);
  let ev: Event | undefined;
  document.addEventListener("oknod-signout", (e) => {
    ev = e;
  });
  btn(el, "signout").click();
  expect(ev?.bubbles).toBe(true);
  expect(ev?.composed).toBe(true);
  expect(d.open).toBe(true);
});

test("marketing, unknown or empty require: one [oknod] console.error, no request", async () => {
  for (const r of ["terms,newsletter", "nope", ""]) {
    err.mockClear();
    fetchMock.mockClear();
    document.body.innerHTML = "";
    const el = await mountGate(r);
    expect(el.children.length).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(err).toHaveBeenCalledTimes(1);
    expect(String(err.mock.calls[0]?.[0])).toStartWith("[oknod] ");
  }
});

test("/pending fails (500, network): one [oknod] console.warn, nothing shown; 401 stays silent", async () => {
  fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));
  expect((await mountGate()).children.length).toBe(0);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0]?.[0])).toMatch(/^\[oknod\] .*500.*: /);
  document.body.innerHTML = "";
  warn.mockClear();
  fetchMock.mockImplementation(async () => {
    throw new TypeError("offline");
  });
  expect((await mountGate()).children.length).toBe(0);
  expect(warn).toHaveBeenCalledTimes(1);
  document.body.innerHTML = "";
  warn.mockClear();
  fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
  await mountGate();
  expect(warn).not.toHaveBeenCalled();
});

test("require set after insertion opens the dialog; a change re-checks", async () => {
  const el = document.createElement("oknod-acceptance-gate");
  document.body.appendChild(el);
  await tick();
  expect(dlg(el)).toBeNull();
  el.setAttribute("require", "terms");
  await tick();
  expect(dlg(el)?.open).toBe(true);
  expect(String(fetchMock.mock.calls.at(-1)?.[0])).toBe(
    "/api/oknod/pending?require=terms",
  );
  pending = [{ documentId: "privacy", version: "2" }];
  el.setAttribute("require", "privacy");
  await tick();
  expect(dlg(el)?.textContent).toContain("politique");
  expect(el.querySelectorAll("dialog").length).toBe(1);
});

test("createElement then setAttribute before append: one request", async () => {
  await mountGate();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("a misconfigured gate does not block a correct second gate", async () => {
  await mountGate("nope");
  expect(err).toHaveBeenCalledTimes(1);
  const el = await mountGate("terms");
  expect(dlg(el)?.open).toBe(true);
  expect(warn).not.toHaveBeenCalled();
});
