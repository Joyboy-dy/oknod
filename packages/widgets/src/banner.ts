import type { NormalizedConfig, Oknod } from "@oknod/core";
import { ICONS } from "./icons.ts";
import { injectStyles } from "./styles.ts";
import { categoryText, type TextKey, t } from "./texts.ts";
import { applyTheme, resolveTheme } from "./theme.ts";

let bound: Oknod | undefined;
const warned = new WeakSet<NormalizedConfig>();
let uid = 0;

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] as string,
  );

// Only http(s), absolute-path, hash and scheme-less relative URLs; javascript:, data: etc. are dropped.
// biome-ignore lint/suspicious/noControlCharactersInRegex: browsers ignore control chars inside a scheme
const CTRL = /[\u0000-\u0020]/g;
function safeUrl(u: string | undefined): string | undefined {
  if (!u) return undefined;
  const probe = u.replace(CTRL, "");
  return /^[a-z][a-z0-9+.-]*:/i.test(probe) && !/^https?:/i.test(probe)
    ? undefined
    : u;
}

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
      const act = (e.target as Element)
        .closest?.("[data-act]")
        ?.getAttribute("data-act");
      if (act === "accept") o?.acceptAll("banner");
      else if (act === "reject") o?.rejectAll("banner");
      else if (act === "custom") o?.openPreferences();
    });
  }

  connectedCallback() {
    const o = bound;
    if (o?.status() !== "unknown" || this.#off) return;
    this.#o = o;
    const c = o.config;
    const url = safeUrl(c.privacyPolicyUrl);
    if (!url && !warned.has(c)) {
      warned.add(c);
      console.warn(
        "[oknod] privacyPolicyUrl is missing or not a safe URL: set an http(s) or relative URL so the banner can link to your privacy policy.",
      );
    }
    const variant = this.getAttribute("variant");
    const pos = this.getAttribute("position");
    const x = (k: TextKey, v?: Record<string, string>) => esc(t(c, k, v));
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
<p>${x("modalBody", { count: String(cats.length) })}</p>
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
    this.#off = o.on("change", () => this.remove());
    if (variant === "modal") this.#openDialog(root as HTMLDialogElement, o);
  }

  #openDialog(d: HTMLDialogElement, o: Oknod) {
    const reject = () => {
      o.rejectAll("banner");
      this.remove();
    };
    const native = typeof d.showModal === "function";
    d.addEventListener("cancel", (e) => {
      e.preventDefault();
      reject();
    });
    if (native) d.showModal();
    else {
      d.setAttribute("aria-modal", "true");
      d.show();
    }
    // Chromium lets Tab leave a native modal dialog for the browser UI: wrap focus ourselves.
    // Without showModal, Escape is ours too.
    d.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !native) return reject();
      if (e.key !== "Tab") return;
      const f = Array.from(d.querySelectorAll<HTMLElement>("button,a[href]"));
      const edge = f[e.shiftKey ? 0 : f.length - 1];
      if (document.activeElement === edge || document.activeElement === d) {
        e.preventDefault();
        f[e.shiftKey ? f.length - 1 : 0]?.focus();
      }
    });
    d.querySelector("button")?.focus();
  }

  disconnectedCallback() {
    this.#off?.();
    this.#off = undefined;
  }
}

export function defineWidgets(oknod: Oknod): void {
  bound = oknod;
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
  injectStyles();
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
    if (oknod.status() === "unknown")
      add("oknod-banner", { variant, position });
    add("oknod-preferences");
    if (opts.trigger !== false) add("oknod-trigger");
  };
  const idle = (globalThis as { requestIdleCallback?: (f: () => void) => void })
    .requestIdleCallback;
  if (idle) idle(mount);
  else setTimeout(mount, 1);
}
