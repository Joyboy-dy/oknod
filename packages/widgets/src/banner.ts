import { hasOptional, type NormalizedConfig, type Oknod } from "@oknod/core";
import {
  claim,
  esc,
  leave,
  live,
  openModal,
  refocus,
  release,
  safeUrl,
} from "./dom.ts";
import { defineGate } from "./gate.ts";
import { ICONS } from "./icons.ts";
import { definePolicy } from "./policy.ts";
import { definePreferences } from "./preferences.ts";
import { injectStyles } from "./styles.ts";
import { categoryText, retention, type TextKey, t } from "./texts.ts";
import { applyTheme, resolveTheme } from "./theme.ts";
import { defineTrigger } from "./trigger.ts";

let bound: Oknod | undefined;
const warned = new WeakSet<NormalizedConfig>();
let uid = 0;

const CAT_ICON: Record<string, keyof typeof ICONS> = {
  analytics: "chart",
  marketing: "speaker",
  preferences: "settings",
};

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

class OknodBanner extends Base {
  #off?: () => void;
  #o?: Oknod;

  constructor() {
    super();
    this.addEventListener("click", (e) => {
      const o = this.#o;
      const b = (e.target as Element).closest?.<HTMLElement>("[data-act]");
      const act = b?.getAttribute("data-act");
      if (act === "accept") o?.acceptAll("banner");
      else if (act === "reject") o?.rejectAll("banner");
      else if (act === "custom") {
        // WebKit does not focus a clicked button: focus it so preferences hand focus back here.
        b?.focus();
        o?.openPreferences();
      }
    });
  }

  connectedCallback() {
    const o = live(bound);
    // No optional category: there is no consent to ask for.
    if (
      o?.status() !== "unknown" ||
      !hasOptional(o.config) ||
      this.#off ||
      !claim(this)
    )
      return;
    this.#o = o;
    const c = o.config;
    const url = safeUrl(c.privacyPolicyUrl);
    if (!url && !warned.has(c)) {
      warned.add(c);
      console.warn(
        "[oknod] privacyPolicyUrl is missing or not a safe URL: set an http(s) or relative URL so the banner can link to your privacy policy.",
      );
    }
    const variant = this.getAttribute("variant") ?? c.widget?.variant;
    const pos = this.getAttribute("position") ?? c.widget?.position;
    const months = retention(c);
    const x = (k: TextKey, v: Record<string, string> = {}) =>
      esc(t(c, k, { months, ...v }));
    const link = url ? `<a href="${esc(url)}">${x("policyLink")}</a>` : "";
    const id = `ok-t${++uid}`;
    const btn = (act: string, cls: string, key: TextKey) =>
      `<button type="button" class="ok-btn ${cls}" data-act="${act}">${x(key)}</button>`;
    const refuse = btn("reject", "ok-btn--primary", "rejectAll");
    const accept = btn("accept", "ok-btn--primary", "acceptAll");
    const custom = (key: TextKey) => btn("custom", "ok-btn--outline", key);

    let html: string;
    if (variant === "modal") {
      const cats = Object.keys(c.categories).filter((k) => k !== "necessary");
      html = `<dialog class="ok-root ok-dialog ok-dialog--c" aria-labelledby="${id}">
<div class="ok-head"><h2 id="${id}">${x("modalTitle")}</h2><button type="button" class="ok-btn ok-btn--link" data-act="reject">${x("continueWithout")}</button></div>
<p>${x(cats.length === 1 ? "modalBodyOne" : "modalBody", { count: String(cats.length) })}</p>
<ul class="ok-cats">${cats
        .map((k) => {
          const { name, desc } = categoryText(c, k);
          return `<li class="ok-row">${ICONS[Object.hasOwn(CAT_ICON, k) ? (CAT_ICON[k] as keyof typeof ICONS) : "cookie"]}<div><div class="ok-cat-name">${esc(name)}</div><p>${esc(desc)}</p></div></li>`;
        })
        .join("")}</ul>
<div class="ok-actions ok-actions--2">${refuse}${accept}${custom("chooseByCategory")}</div>
<p class="ok-foot">${x("keptFor")} ${link}</p></dialog>`;
    } else if (variant === "corner") {
      const more = url ? `<a href="${esc(url)}">${x("learnMore")}</a>` : "";
      html = `<section class="ok-root ok-card${pos === "bottom-right" ? " ok-card--right" : ""}" aria-labelledby="${id}">
<h2 class="ok-title" id="${id}">${ICONS.cookie}${x("title")}</h2>
<p>${x("bodyShort")} ${more}</p>
<div class="ok-actions ok-actions--2">${refuse}${accept}${custom("customizeLong")}</div></section>`;
    } else {
      html = `<section class="ok-root ok-bar${pos === "top" ? " ok-bar--top" : ""}" aria-labelledby="${id}"><div class="ok-bar-in">
<div class="ok-bar-text">${ICONS.cookie}<div><h2 id="${id}">${x("title")}</h2><p>${x("body")} ${link}</p></div></div>
<div class="ok-actions">${custom("customize")}${refuse}${accept}</div></div></section>`;
    }
    this.innerHTML = html;
    const root = this.firstElementChild as HTMLElement;
    applyTheme(root, resolveTheme());
    this.#off = o.on("change", () => this.#clear());
    if (variant === "modal") this.#openDialog(root as HTMLDialogElement);
  }

  #openDialog(d: HTMLDialogElement) {
    openModal(d, () => {
      // Escape on a preferences dialog stacked over C must not refuse here.
      if (document.querySelector("oknod-preferences dialog[open]")) return;
      this.#o?.rejectAll("banner");
      this.#clear();
    });
    d.querySelector("button")?.focus();
  }

  // Emptied, not removed: a framework that owns the node must still be able to unmount it.
  #clear() {
    if (!this.#off) return;
    this.#off();
    this.#off = undefined;
    this.#o = undefined; // a click or Escape during the exit records nothing
    const root = this.firstElementChild as HTMLElement | null;
    const modal = root?.localName === "dialog";
    // The trigger renders in the same change: wait a tick before looking for its button.
    const back = () =>
      queueMicrotask(() => {
        const a = document.activeElement;
        if (a === document.body || this.contains(a)) refocus();
      });
    // A and B are not modal: focus moves on now and they go inert. C keeps focus until it closes.
    if (root && !modal) {
      if (this.contains(document.activeElement)) back();
      root.inert = true;
    }
    leave(root, () => {
      if (modal) (root as HTMLDialogElement).close();
      this.replaceChildren();
      if (modal) back();
    });
  }

  disconnectedCallback() {
    this.#off?.();
    this.#off = undefined;
    release(this);
  }
}

export function defineWidgets(oknod: Oknod): void {
  bound = oknod;
  injectStyles();
  definePreferences(oknod);
  defineTrigger(oknod);
  definePolicy(oknod);
  defineGate(oknod);
  if (!customElements.get("oknod-banner"))
    customElements.define("oknod-banner", OknodBanner);
}

export function mountWidgets(
  oknod: Oknod,
  opts: {
    variant?: "banner" | "corner" | "modal";
    position?: string;
    trigger?: boolean;
  } = {},
): void {
  defineWidgets(oknod);
  const w = oknod.config.widget;
  const variant = opts.variant ?? w?.variant ?? "banner";
  const position = opts.position ?? w?.position ?? "bottom";
  const mount = () => {
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", mount, { once: true });
      return;
    }
    const add = (tag: string, attrs: Record<string, string> = {}) => {
      if (document.querySelector(tag)) return;
      const el = document.createElement(tag);
      for (const k in attrs) el.setAttribute(k, attrs[k] as string);
      document.body.appendChild(el);
    };
    const opt = hasOptional(oknod.config);
    if (opt && oknod.status() === "unknown")
      add("oknod-banner", { variant, position });
    add("oknod-preferences");
    // Without trackers only an explicit trigger: true adds it (it then opens the "necessary only" notice).
    if (opts.trigger ?? opt)
      add("oknod-trigger", {
        position: position === "bottom-right" ? "bottom-right" : "bottom-left",
      });
  };
  const idle = (globalThis as { requestIdleCallback?: (f: () => void) => void })
    .requestIdleCallback;
  if (idle) idle(mount);
  else setTimeout(mount, 1);
}
