import { encodeAcceptanceToken, type Oknod } from "@oknod/core";
import { esc, safeUrl } from "./dom.ts";
import { t } from "./texts.ts";
import { applyTheme, resolveTheme } from "./theme.ts";

let bound: Oknod | undefined;
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

class OknodPolicy extends Base {
  static observedAttributes = ["documents", "mode", "optional"];
  #key = "";
  #checked = false;

  constructor() {
    super();
    this.addEventListener("change", (e) => {
      if (!(e.target as Element).matches?.("input[type=checkbox]")) return;
      this.#checked = (e.target as HTMLInputElement).checked;
      this.#sync();
    });
  }

  connectedCallback() {
    this.#render();
  }

  attributeChangedCallback() {
    if (this.isConnected) this.#render();
  }

  #sync() {
    const h = this.querySelector<HTMLInputElement>("input[type=hidden]");
    if (h) h.value = this.#checked ? this.#token : "";
  }

  #token = "";

  #render() {
    const o = bound;
    this.textContent = "";
    if (!o) return;
    const c = o.config;
    const implicit = this.getAttribute("mode") === "implicit";
    const ids = (this.getAttribute("documents") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const fail = (msg: string) => console.error(`[oknod] ${msg}`);
    if (!ids.length)
      return fail(
        'documents is empty on <oknod-policy-acceptance>: list document ids declared in config.documents, e.g. documents="terms,privacy".',
      );
    const docs = [];
    for (const id of ids) {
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

    const key = `${ids.join(",")}`;
    if (key !== this.#key) this.#checked = false;
    this.#key = key;
    this.#token = encodeAcceptanceToken({
      d: docs.map((d) => [d.id, d.version]),
      m: implicit ? "implicit_continue" : "checkbox",
      l: c.locale,
    });
    const optional = this.hasAttribute("optional");
    const hidden = `<input type="hidden" name="oknod_acceptance" value="${implicit ? this.#token : ""}">`;
    this.innerHTML = `<div class="ok-root ok-policy">${
      implicit
        ? `<p class="ok-policy-text">${text("implicitPrefix")}</p>`
        : `<label class="ok-policy-label"><input type="checkbox" class="ok-policy-check"${optional ? "" : " required"}${this.#checked ? " checked" : ""}><span>${text("acceptDocs")}${optional ? ` ${esc(t(c, "optional"))}` : ""}</span></label>`
    }${hidden}</div>`;
    applyTheme(this.querySelector(".ok-root") as HTMLElement, resolveTheme());
    if (!implicit) this.#sync();
  }
}

export function definePolicy(oknod: Oknod): void {
  bound = oknod;
  if (!customElements.get("oknod-policy-acceptance"))
    customElements.define("oknod-policy-acceptance", OknodPolicy);
}
