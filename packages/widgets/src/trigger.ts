import { hasOptional, type Oknod } from "@oknod/core";
import { claim, esc, live, release } from "./dom.ts";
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
    // WCAG 1.4.13: Escape dismisses the tooltip without moving focus; it returns on the next focus or hover.
    this.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.#tip(true);
    });
    for (const n of ["focusout", "mouseout"]) {
      this.addEventListener(n, () => this.#tip(false));
    }
  }

  connectedCallback() {
    const o = live(bound);
    if (!o || this.#off || !claim(this)) return;
    this.#o = o;
    // Animated only when it appears after a choice, not on every load for a returning visitor.
    this.#off = o.on("change", () => this.#render(" ok-in"));
    this.#render();
  }

  disconnectedCallback() {
    this.#off?.();
    this.#off = undefined;
    release(this);
  }

  #tip(hidden: boolean) {
    const t = this.querySelector<HTMLElement>("[role=tooltip]");
    if (t) t.hidden = hidden;
  }

  // Rendered once: a later change keeps the same button so the preferences dialog can hand focus back to it.
  // Without trackers there is no choice to wait for: a trigger placed on purpose shows at once.
  #render(cls = "") {
    const o = this.#o;
    if (
      !o ||
      this.firstElementChild ||
      (hasOptional(o.config) && o.status() !== "decided")
    )
      return;
    const label = esc(t(o.config, "manage"));
    const id = `ok-tr${++uid}`;
    const right = this.getAttribute("position") === "bottom-right";
    this.innerHTML = `<div class="ok-root ok-trigger-box${right ? " ok-trigger-box--right" : ""}${cls}"><button type="button" class="ok-icon-btn ok-trigger" aria-label="${label}" aria-describedby="${id}">${ICONS.cookie}</button><span role="tooltip" class="ok-tip" id="${id}">${label}</span></div>`;
    applyTheme(this.querySelector(".ok-root") as HTMLElement, resolveTheme());
  }
}

export function defineTrigger(oknod: Oknod): void {
  bound = oknod;
  if (!customElements.get("oknod-trigger"))
    customElements.define("oknod-trigger", OknodTrigger);
}
