import {
  encodeAcceptanceToken,
  type NormalizedConfig,
  type Oknod,
} from "@oknod/core";
import { esc, live, safeUrl } from "./dom.ts";
import { t } from "./texts.ts";
import { applyTheme, resolveTheme } from "./theme.ts";

let bound: Oknod | undefined;
let uid = 0;
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

export interface PolicyDoc {
  id: string;
  name: string;
  url?: string;
}

/**
 * The acceptance rules shared by `<oknod-policy-acceptance>`, the gate and `usePolicyAcceptance`:
 * the documents with their token, or the problem to log after `[oknod] `.
 */
export function policyDocs(
  c: NormalizedConfig,
  ids: string[],
  implicit: boolean,
  optional: boolean,
): { docs: PolicyDoc[]; token: string } | string {
  const unique = [...new Set(ids.map((s) => s.trim()).filter(Boolean))];
  if (!unique.length)
    return 'documents is empty on <oknod-policy-acceptance>: list document ids declared in config.documents, e.g. documents="terms,privacy".';
  for (const id of unique)
    if (!Object.hasOwn(c.documents, id))
      return `${id} is not declared in config.documents: add it to init({ documents }) or fix the documents attribute.`;
  const marketing = unique.filter(
    (id) => c.documents[id]?.type === "marketing",
  );
  if (marketing.length && implicit)
    return `${marketing[0]} is a marketing document and cannot use mode="implicit": use mode="checkbox" in its own <oknod-policy-acceptance optional>.`;
  if (marketing.length && !optional)
    return `${marketing[0]} is a marketing document and must be refusable: add the optional attribute.`;
  if (marketing.length && marketing.length < unique.length)
    return `documents mixes marketing (${marketing[0]}) with other types: put each marketing document in its own <oknod-policy-acceptance optional>.`;
  return {
    docs: unique.map((id) => {
      const url = safeUrl(c.documents[id]?.url);
      return { id, name: c.texts[`doc:${id}`] ?? id, ...(url ? { url } : {}) };
    }),
    token: encodeAcceptanceToken({
      d: unique.map((id) => [id, c.documents[id]?.version as string]),
      m: implicit ? "implicit_continue" : "checkbox",
      l: c.locale,
    }),
  };
}

/** `key` ("J'accepte les {docs}.") with the documents as escaped links, joined with "et" / "and". */
export function docsText(
  c: NormalizedConfig,
  docs: PolicyDoc[],
  key: "acceptDocs" | "implicitPrefix",
): string {
  const names = docs.map((d) =>
    d.url
      ? `<a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(d.name)}</a>`
      : esc(d.name),
  );
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(", ")} ${esc(t(c, "and"))} ${names.at(-1)}`
      : (names[0] as string);
  return esc(t(c, key, { docs: "\u0001" })).replace("\u0001", () => list);
}

class OknodPolicy extends Base {
  static observedAttributes = ["documents", "mode", "optional"];
  #key = "";
  #token = "";
  #form: HTMLFormElement | null = null;

  constructor() {
    super();
    this.addEventListener("change", () => {
      this.#sync();
      if (this.#box?.checked) this.#error(false);
    });
  }

  connectedCallback() {
    this.#form = this.closest("form");
    this.#form?.addEventListener("reset", this.#onReset);
    this.#form?.addEventListener("formdata", this.#onFormData);
    this.#render();
  }

  disconnectedCallback() {
    this.#form?.removeEventListener("reset", this.#onReset);
    this.#form?.removeEventListener("formdata", this.#onFormData);
    this.#form = null;
  }

  attributeChangedCallback() {
    if (this.isConnected) this.#render();
  }

  /** False while a required checkbox is unchecked. Shows nothing: see reportValidity(). */
  checkValidity(): boolean {
    const box = this.#box;
    return !box?.required || box.checked;
  }

  /** Like checkValidity(), and when invalid shows the inline message and focuses the checkbox (for noValidate forms). */
  reportValidity(): boolean {
    const ok = this.checkValidity();
    if (!ok) {
      this.#error(true);
      this.#box?.focus();
    }
    return ok;
  }

  #error(on: boolean) {
    const box = this.#box;
    const old = this.querySelector(".ok-policy-err");
    if (!box || on === !!old) return;
    if (!on) {
      old?.remove();
      box.removeAttribute("aria-invalid");
      box.removeAttribute("aria-describedby");
      return;
    }
    const p = document.createElement("p");
    p.id = `ok-e${++uid}`;
    p.className = "ok-policy-err";
    p.setAttribute("role", "alert");
    p.textContent = t((live(bound) as Oknod).config, "acceptRequired");
    box.closest("label")?.after(p);
    box.setAttribute("aria-invalid", "true");
    box.setAttribute("aria-describedby", p.id);
  }

  get #box() {
    return this.querySelector<HTMLInputElement>("input[type=checkbox]");
  }

  get #hidden() {
    return this.querySelector<HTMLInputElement>("input[type=hidden]");
  }

  // Always derived from the live checkbox, never cached.
  get #live() {
    const box = this.#box;
    return !box || box.checked ? this.#token : "";
  }

  #sync() {
    const h = this.#hidden;
    if (h) h.value = this.#live;
  }

  // reset restores the checkbox after the event: re-sync on the next tick.
  #onReset = () => setTimeout(() => this.#sync(), 0);

  // Programmatic `checked = ...` fires no event: fix this element's entry when the form data is built.
  #onFormData = (e: FormDataEvent) => {
    const h = this.#hidden;
    if (!h || h.disabled || !this.#form) return;
    const mine = Array.from(
      this.#form.querySelectorAll<HTMLInputElement>(
        'input[name="oknod_acceptance"]:not(:disabled)',
      ),
    ).indexOf(h);
    const all = e.formData.getAll("oknod_acceptance");
    this.#sync();
    if (mine < 0 || mine >= all.length) return;
    all[mine] = this.#live;
    e.formData.delete("oknod_acceptance");
    for (const v of all) e.formData.append("oknod_acceptance", v);
  };

  #render() {
    const o = live(bound);
    const wasChecked = !!this.#box?.checked;
    this.textContent = "";
    if (!o) return;
    const c = o.config;
    const implicit = this.getAttribute("mode") === "implicit";
    const optional = this.hasAttribute("optional");
    const r = policyDocs(
      c,
      (this.getAttribute("documents") ?? "").split(","),
      implicit,
      optional,
    );
    if (typeof r === "string") return console.error(`[oknod] ${r}`);
    const key = r.docs.map((d) => d.id).join(",");
    const keep = key === this.#key && wasChecked;
    this.#key = key;
    this.#token = r.token;
    // "(optional)" goes before the final punctuation: "I accept the newsletter (optional)."
    const label = optional
      ? docsText(c, r.docs, "acceptDocs").replace(
          /[.!?…]?$/,
          (end) => ` ${esc(t(c, "optional"))}${end}`,
        )
      : docsText(c, r.docs, "acceptDocs");
    const hidden = `<input type="hidden" name="oknod_acceptance" value="${implicit ? this.#token : ""}">`;
    this.innerHTML = `<div class="ok-root ok-policy">${
      implicit
        ? `<p class="ok-policy-text">${docsText(c, r.docs, "implicitPrefix")}</p>`
        : `<label class="ok-policy-label"><input type="checkbox" class="ok-policy-check"${optional ? "" : " required"}${keep ? " checked" : ""}><span>${label}</span></label>`
    }${hidden}</div>`;
    applyTheme(this.querySelector(".ok-root") as HTMLElement, resolveTheme());
    this.#sync();
  }
}

export function definePolicy(oknod: Oknod): void {
  bound = oknod;
  if (!customElements.get("oknod-policy-acceptance"))
    customElements.define("oknod-policy-acceptance", OknodPolicy);
}
