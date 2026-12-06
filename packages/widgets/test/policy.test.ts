import "./dom";
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { init, type OknodConfig } from "@oknod/core";
import { defineWidgets } from "../src/banner.ts";
import { CSS } from "../src/styles.ts";
import { resetOknod } from "./reset.ts";

const cfg: OknodConfig = {
  cookiePolicyVersion: "1",
  endpoint: "/api",
  categories: {},
  privacyPolicyUrl: "/privacy",
  documents: {
    terms: { version: "3", type: "legal", url: "/terms" },
    privacy: { version: "2", type: "legal", url: "https://example.com/p" },
    newsletter: { version: "1", type: "marketing" },
    evil: { version: "1", type: "legal", url: "javascript:alert(1)" },
  },
  texts: {
    "doc:terms": "conditions d'utilisation",
    "doc:privacy": "politique de confidentialité",
    "doc:evil": "<img src=x onerror=alert(1)>",
  },
};
let err: ReturnType<typeof spyOn>;

beforeEach(() => {
  resetOknod();
  document.body.innerHTML = "";
  defineWidgets(init(cfg));
  err = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  resetOknod();
  err.mockRestore();
});

const decode = (s: string) =>
  JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
        c.charCodeAt(0),
      ),
    ),
  );
const form = (html: string) => {
  document.body.innerHTML = `<form>${html}</form>`;
  return document.querySelector("form") as HTMLFormElement;
};
const box = (f: HTMLFormElement, i = 0) =>
  f.querySelectorAll<HTMLInputElement>("input[type=checkbox]")[
    i
  ] as HTMLInputElement;
const tokens = (f: HTMLFormElement) =>
  new FormData(f).getAll("oknod_acceptance").filter(Boolean) as string[];
const check = (c: HTMLInputElement) => {
  c.checked = true;
  c.dispatchEvent(new Event("change", { bubbles: true }));
};

test("checkbox: unchecked, required, empty value, invalid form; checked gives the token", () => {
  const f = form(
    `<oknod-policy-acceptance documents="terms,privacy"></oknod-policy-acceptance>`,
  );
  expect(box(f).checked).toBe(false);
  expect(box(f).required).toBe(true);
  expect(f.checkValidity()).toBe(false);
  expect(new FormData(f).get("oknod_acceptance")).toBe("");
  expect(f.textContent).toBe(
    "J'accepte les conditions d'utilisation et politique de confidentialité.",
  );
  check(box(f));
  expect(decode(tokens(f)[0] as string)).toEqual({
    d: [
      ["terms", "3"],
      ["privacy", "2"],
    ],
    m: "checkbox",
    l: "fr",
  });
  expect(f.querySelector(".ok-root.ok-policy")).not.toBeNull();
  box(f).checked = false;
  box(f).dispatchEvent(new Event("change", { bubbles: true }));
  expect(tokens(f)).toEqual([]);
});

test("links come from config through safeUrl; names are escaped", () => {
  const g = form(
    `<oknod-policy-acceptance documents="terms,evil,privacy"></oknod-policy-acceptance>`,
  );
  const hrefs = Array.from(g.querySelectorAll("a")).map((a) =>
    a.getAttribute("href"),
  );
  expect(hrefs).toEqual(["/terms", "https://example.com/p"]);
  expect(g.querySelector("img")).toBeNull();
  expect(g.textContent).toContain("<img src=x onerror=alert(1)>");
});

test("CGU checked + optional newsletter unchecked: exactly one token, the CGU one", () => {
  const f = form(
    `<oknod-policy-acceptance documents="terms"></oknod-policy-acceptance><oknod-policy-acceptance documents="newsletter" optional></oknod-policy-acceptance>`,
  );
  expect(box(f, 1).required).toBe(false);
  // the optional marker sits before the label's final punctuation
  expect(f.querySelectorAll("label")[1]?.textContent).toBe(
    "J'accepte les newsletter (facultatif).",
  );
  check(box(f, 0));
  const all = tokens(f);
  expect(all.length).toBe(1);
  expect(decode(all[0] as string).d).toEqual([["terms", "3"]]);
  check(box(f, 1));
  expect(tokens(f).length).toBe(2);
});

test("optional marker goes at the end of a label without final punctuation", () => {
  resetOknod();
  defineWidgets(
    init({ ...cfg, locale: "en", texts: { acceptDocs: "Send me the {docs}" } }),
  );
  const f = form(
    `<oknod-policy-acceptance documents="newsletter" optional></oknod-policy-acceptance>`,
  );
  expect(f.textContent).toBe("Send me the newsletter (optional)");
});

test("implicit: text with links, token always set with implicit_continue", () => {
  const f = form(
    `<oknod-policy-acceptance documents="terms,privacy" mode="implicit"></oknod-policy-acceptance>`,
  );
  expect(f.querySelector("input[type=checkbox]")).toBeNull();
  expect(f.textContent).toBe(
    "En continuant, vous acceptez nos conditions d'utilisation et politique de confidentialité.",
  );
  expect(decode(tokens(f)[0] as string).m).toBe("implicit_continue");
  expect(f.checkValidity()).toBe(true);
});

test("refuses to render with one [oknod] console.error", () => {
  for (const attrs of [
    `documents="newsletter" mode="implicit"`,
    `documents="terms,newsletter"`,
    `documents="nope"`,
    `documents="newsletter"`,
    `documents="constructor"`,
    `documents=""`,
  ]) {
    err.mockClear();
    const f = form(
      `<oknod-policy-acceptance ${attrs}></oknod-policy-acceptance>`,
    );
    expect(f.querySelector("input")).toBeNull();
    expect(f.textContent).toBe("");
    expect(err).toHaveBeenCalledTimes(1);
    expect(String(err.mock.calls[0]?.[0])).toStartWith("[oknod] ");
  }
});

test("attribute changes re-render; state kept only when documents are unchanged", () => {
  const f = form(
    `<oknod-policy-acceptance documents="terms"></oknod-policy-acceptance>`,
  );
  const el = f.querySelector("oknod-policy-acceptance") as HTMLElement;
  check(box(f));
  el.setAttribute("optional", "");
  expect(box(f).required).toBe(false);
  expect(box(f).checked).toBe(true);
  expect(tokens(f).length).toBe(1);
  el.setAttribute("documents", "terms,privacy");
  expect(box(f).checked).toBe(false);
  expect(tokens(f).length).toBe(0);
  el.setAttribute("mode", "implicit");
  expect(tokens(f).length).toBe(1);
});

test("CSS: transparent root and compact layout", () => {
  expect(CSS).toContain(
    ".ok-root.ok-policy{background:transparent;color:inherit;font-size:inherit;line-height:inherit}",
  );
  expect(CSS).toContain("accent-color:var(--ok-primary)");
});

test("live token: reset and programmatic uncheck leave no proof", async () => {
  const f = form(
    `<oknod-policy-acceptance documents="terms"></oknod-policy-acceptance>`,
  );
  check(box(f));
  expect(tokens(f).length).toBe(1);
  f.reset();
  await new Promise((r) => setTimeout(r, 5));
  expect(box(f).checked).toBe(false);
  expect(tokens(f)).toEqual([]);
  expect(
    (f.querySelector("input[type=hidden]") as HTMLInputElement).value,
  ).toBe("");
  check(box(f));
  // happy-dom's FormData fires no "formdata" event: dispatch it like a browser does.
  const submitted = () => {
    const formData = new FormData(f);
    f.dispatchEvent(Object.assign(new Event("formdata"), { formData }));
    return formData.getAll("oknod_acceptance").filter(Boolean);
  };
  box(f).checked = false;
  expect(submitted()).toEqual([]);
  box(f).checked = true;
  expect(submitted().length).toBe(1);
});

test("duplicate ids are deduped in text and token", () => {
  const f = form(
    `<oknod-policy-acceptance documents="terms, terms"></oknod-policy-acceptance>`,
  );
  expect(f.textContent).toBe("J'accepte les conditions d'utilisation.");
  check(box(f));
  expect(decode(tokens(f)[0] as string).d).toEqual([["terms", "3"]]);
});

test("a disabled foreign oknod_acceptance input cannot shift the tokens", () => {
  const f = form(
    '<input type="hidden" name="oknod_acceptance" value="foreign" disabled>' +
      '<oknod-policy-acceptance documents="terms"></oknod-policy-acceptance>' +
      '<oknod-policy-acceptance documents="privacy"></oknod-policy-acceptance>',
  );
  check(box(f, 1));
  const t = tokens(f);
  expect(t.length).toBe(1);
  expect(decode(t[0] as string).d).toEqual([["privacy", "2"]]);
});

test("checkValidity / reportValidity: inline accessible error, cleared on check", () => {
  const f = form(
    `<oknod-policy-acceptance documents="terms"></oknod-policy-acceptance><oknod-policy-acceptance documents="newsletter" optional></oknod-policy-acceptance>`,
  );
  f.noValidate = true;
  type V = HTMLElement & {
    checkValidity(): boolean;
    reportValidity(): boolean;
  };
  const [req, opt] = Array.from(
    f.querySelectorAll("oknod-policy-acceptance"),
  ) as V[];
  const errOf = (el: Element) => el.querySelector(".ok-policy-err");
  expect(opt?.checkValidity()).toBe(true);
  expect(opt?.reportValidity()).toBe(true);
  expect(req?.checkValidity()).toBe(false);
  // checkValidity shows nothing
  expect(errOf(req as V)).toBeNull();
  expect(req?.reportValidity()).toBe(false);
  const e = errOf(req as V) as HTMLElement;
  expect(e.textContent).toBe("Cochez la case pour continuer.");
  expect(e.getAttribute("role")).toBe("alert");
  expect(box(f).getAttribute("aria-invalid")).toBe("true");
  expect(box(f).getAttribute("aria-describedby")).toBe(e.id);
  expect(document.activeElement).toBe(box(f));
  // a second report does not stack messages
  req?.reportValidity();
  expect(req?.querySelectorAll(".ok-policy-err").length).toBe(1);
  check(box(f));
  expect(errOf(req as V)).toBeNull();
  expect(box(f).hasAttribute("aria-invalid")).toBe(false);
  expect(box(f).hasAttribute("aria-describedby")).toBe(false);
  expect(req?.checkValidity()).toBe(true);
  expect(req?.reportValidity()).toBe(true);
  // implicit mode is always valid
  const g = form(
    `<oknod-policy-acceptance documents="terms" mode="implicit"></oknod-policy-acceptance>`,
  );
  expect(
    (g.querySelector("oknod-policy-acceptance") as V).reportValidity(),
  ).toBe(true);
});
