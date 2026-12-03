import type { Oknod } from "@oknod/core";
import { esc, live } from "./dom.ts";
import { ICONS } from "./icons.ts";
import { t } from "./texts.ts";
import { applyTheme, resolveTheme } from "./theme.ts";

let bound: Oknod | undefined;
let uid = 0;

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

class OknodTrigger extends Base {
  #off?: () => void;
  #o?: Oknod;

  constructor() {
    super();
    this.addEventListener("click", (e) => {
      if ((e.target as Element).closest?.("button.ok-trigger"))
        this.#o?.openPreferences();
    });
  }

  connectedCallback() {
    const o = live(bound);
    if (!o || this.#off) return;
    this.#o = o;
    this.#off = o.on("change", () => this.#render());
    this.#render();
  }

  disconnectedCallback() {
    this.#off?.();
    this.#off = undefined;
  }

  // Rendered once: a later change keeps the same button so the preferences dialog can hand focus back to it.
  #render() {
    const o = this.#o;
    if (o?.status() !== "decided" || this.firstElementChild) return;
    const label = esc(t(o.config, "manage"));
    const id = `ok-tr${++uid}`;
    const right = this.getAttribute("position") === "bottom-right";
    this.innerHTML = `<div class="ok-root ok-trigger-box${right ? " ok-trigger-box--right" : ""}"><button type="button" class="ok-icon-btn ok-trigger" aria-label="${label}" aria-describedby="${id}">${ICONS.cookie}</button><span role="tooltip" class="ok-tip" id="${id}">${label}</span></div>`;
    applyTheme(this.querySelector(".ok-root") as HTMLElement, resolveTheme());
  }
}

export function defineTrigger(oknod: Oknod): void {
  bound = oknod;
  if (!customElements.get("oknod-trigger"))
    customElements.define("oknod-trigger", OknodTrigger);
}
