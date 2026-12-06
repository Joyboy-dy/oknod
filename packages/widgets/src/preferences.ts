import { hasOptional, type Oknod } from "@oknod/core";
import { claim, esc, leave, live, openModal, refocus, release } from "./dom.ts";
import { ICONS } from "./icons.ts";
import { categoryText, type TextKey, t } from "./texts.ts";
import { applyTheme, resolveTheme } from "./theme.ts";

let bound: Oknod | undefined;
let uid = 0;

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

class OknodPreferences extends Base {
  #off?: () => void;
  #o?: Oknod;
  #opener?: HTMLElement | null;

  constructor() {
    super();
    this.addEventListener("click", (e) => {
      const act = (e.target as Element)
        .closest?.("[data-act]")
        ?.getAttribute("data-act");
      const o = this.#o;
      // During the exit a second click (double click, Escape then click) records nothing.
      if (!act || !o || this.querySelector(".ok-out")) return;
      if (act === "save") {
        const choices: Record<string, boolean> = {};
        for (const i of Array.from(
          this.querySelectorAll<HTMLInputElement>("input[data-cat]"),
        ))
          choices[i.dataset.cat as string] = i.checked;
        o.set(choices, "preferences");
      } else if (act === "accept") o.acceptAll("preferences");
      else if (act === "reject") o.rejectAll("preferences");
      this.#close();
    });
    // `toggle` does not bubble: capture it to swap "Voir" / "Masquer" in the summary.
    this.addEventListener(
      "toggle",
      (e) => {
        // Chromium also fires toggle on <dialog>: only the services panels matter.
        if (!(e.target as Element).matches?.("details.ok-services")) return;
        const d = e.target as HTMLDetailsElement;
        const s = d.querySelector("summary span");
        if (s) s.textContent = d.dataset[d.open ? "hide" : "show"] ?? "";
      },
      true,
    );
  }

  connectedCallback() {
    const o = live(bound);
    if (!o || this.#off || !claim(this)) return;
    this.#o = o;
    this.#off = o.on("open-preferences", () => this.#open());
  }

  disconnectedCallback() {
    if (this.querySelector("dialog[open]")) this.#close();
    this.#off?.();
    this.#off = undefined;
    release(this);
  }

  #open() {
    const o = this.#o;
    if (!o || this.querySelector("dialog[open]")) return;
    const c = o.config;
    const consent = o.getConsent();
    const x = (k: TextKey, v?: Record<string, string>) => esc(t(c, k, v));
    const id = `ok-p${++uid}`;
    const cats = [
      "necessary",
      ...Object.keys(c.categories).filter((k) => k !== "necessary"),
    ];
    const rows = cats
      .map((k, n) => {
        const { name, desc } = categoryText(c, k);
        const svc = c.services.filter((s) => s.category === k);
        const control =
          k === "necessary"
            ? `<span class="ok-always">${x("alwaysOn")}</span>`
            : `<input type="checkbox" role="switch" class="ok-switch" id="${id}-${n}" data-cat="${esc(k)}" aria-describedby="${id}-${n}d"${consent[k] ? " checked" : ""}>`;
        const label =
          k === "necessary"
            ? `<div class="ok-cat-name">${esc(name)}</div>`
            : `<label class="ok-cat-name" for="${id}-${n}">${esc(name)}</label>`;
        const sum = (key: TextKey) =>
          `${t(c, key)} ${svc.length === 1 ? t(c, "service") : t(c, "services", { count: String(svc.length) })}`;
        const list = svc.length
          ? `<details class="ok-services" data-show="${esc(sum("showServices"))}" data-hide="${esc(sum("hideServices"))}"><summary><span>${esc(sum("showServices"))}</span>${ICONS.chevron}</summary><ul>${svc
              .map(
                (s) =>
                  `<li><span>${esc(s.id)}</span><code>${esc((s.cookies ?? []).join(", "))}</code><span>${esc(c.texts[`service:${s.id}:duration`] ?? "")}</span></li>`,
              )
              .join("")}</ul></details>`
          : "";
        return `<div class="ok-cat"><div class="ok-row"><div>${label}<p id="${id}-${n}d">${esc(desc)}</p></div>${control}</div>${list}</div>`;
      })
      .join("");
    const btn = (act: string, cls: string, key: TextKey) =>
      `<button type="button" class="ok-btn ${cls}" data-act="${act}">${x(key)}</button>`;
    // Necessary cookies only: nothing to choose, so a single close button and nothing recorded.
    const opt = hasOptional(c);
    this.innerHTML = `<dialog class="ok-root ok-dialog ok-dialog--p" aria-labelledby="${id}">
<div class="ok-prefs-head"><h2 id="${id}">${x("prefsTitle")}</h2>${opt ? `<button type="button" class="ok-icon-btn" data-act="close" aria-label="${x("close")}">${ICONS.close}</button>` : ""}</div>
<div class="ok-prefs-body">${opt ? "" : `<p>${x("onlyNecessary")}</p>`}${rows}</div>
<div class="ok-prefs-foot">${opt ? `${btn("reject", "ok-btn--outline", "rejectAll")}${btn("accept", "ok-btn--outline", "acceptAll")}${btn("save", "ok-btn--primary ok-save", "save")}` : btn("close", "ok-btn--primary ok-save", "close")}</div></dialog>`;
    const d = this.firstElementChild as HTMLDialogElement;
    applyTheme(d, resolveTheme());
    const a = document.activeElement as HTMLElement | null;
    this.#opener = a && a !== document.body ? a : undefined;
    openModal(d, (e) => {
      e.stopPropagation();
      this.#close();
    });
    d.querySelector<HTMLElement>("[data-act=close]")?.focus();
  }

  #close() {
    const d = this.querySelector("dialog");
    if (!d || d.matches(".ok-out")) return;
    const a = this.#opener;
    this.#opener = undefined;
    leave(d, () => {
      d.close();
      refocus(a);
    });
  }
}

export function definePreferences(oknod: Oknod): void {
  bound = oknod;
  if (!customElements.get("oknod-preferences"))
    customElements.define("oknod-preferences", OknodPreferences);
}
