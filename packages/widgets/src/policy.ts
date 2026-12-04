import { encodeAcceptanceToken, type Oknod } from "@oknod/core";
import { esc, live, safeUrl } from "./dom.ts";
import { t } from "./texts.ts";
import { applyTheme, resolveTheme } from "./theme.ts";

let bound: Oknod | undefined;
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

class OknodPolicy extends Base {
  static observedAttributes = ["documents", "mode", "optional"];
  #key = "";
  #token = "";
  #form: HTMLFormElement | null = null;

  constructor() {
    super();
    this.addEventListener("change", () => this.#sync());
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
    const ids = (this.getAttribute("documents") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const unique = [...new Set(ids)];
    const fail = (msg: string) => console.error(`[oknod] ${msg}`);
    if (!unique.length)
      return fail(
        'documents is empty on <oknod-policy-acceptance>: list document ids declared in config.documents, e.g. documents="terms,privacy".',
      );
    const docs = [];
    for (const id of unique) {
      if (!Object.hasOwn(c.documents, id))
        return fail(
          `${id} is not declared in config.documents: add it to init({ documents }) or fix the documents attribute.`,
        );
      docs.push({ id, ...(c.documents[id] as (typeof c.documents)[string]) });
    }
    const marketing = docs.filter((d) => d.type === "marketing");
    if (marketing.length && implicit)
      return fail(
        `${marketing[0]?.id} is a marketing document and cannot use mode="implicit": use mode="checkbox" in its own <oknod-policy-acceptance optional>.`,
      );
    if (marketing.length && !this.hasAttribute("optional"))
      return fail(
        `${marketing[0]?.id} is a marketing document and must be refusable: add the optional attribute.`,
      );
    if (marketing.length && marketing.length < docs.length)
      return fail(
        `documents mixes marketing (${marketing[0]?.id}) with other types: put each marketing document in its own <oknod-policy-acceptance optional>.`,
      );

    const names = docs.map((d) => {
      const name = esc(c.texts[`doc:${d.id}`] ?? d.id);
      const url = safeUrl(d.url);
      return url
        ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${name}</a>`
        : name;
    });
    const list =
      names.length > 1
        ? `${names.slice(0, -1).join(", ")} ${esc(t(c, "and"))} ${names.at(-1)}`
        : (names[0] as string);
    const text = (key: "acceptDocs" | "implicitPrefix") =>
      esc(t(c, key, { docs: "\u0001" })).replace("\u0001", () => list);

    const key = unique.join(",");
    const keep = key === this.#key && wasChecked;
    this.#key = key;
    this.#token = encodeAcceptanceToken({
      d: docs.map((d) => [d.id, d.version]),
      m: implicit ? "implicit_continue" : "checkbox",
      l: c.locale,
    });
    const optional = this.hasAttribute("optional");
    // "(optional)" goes before the final punctuation: "I accept the newsletter (optional)."
    const label = optional
      ? text("acceptDocs").replace(
          /[.!?…]?$/,
          (end) => ` ${esc(t(c, "optional"))}${end}`,
        )
      : text("acceptDocs");
    const hidden = `<input type="hidden" name="oknod_acceptance" value="${implicit ? this.#token : ""}">`;
    this.innerHTML = `<div class="ok-root ok-policy">${
      implicit
        ? `<p class="ok-policy-text">${text("implicitPrefix")}</p>`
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
