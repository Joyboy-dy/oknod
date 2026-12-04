import type { Oknod } from "@oknod/core";

// The page-wide instance wins over the one bound at define time (duplicate module copies, replaced instance).
export const live = (bound?: Oknod): Oknod | undefined =>
  (globalThis as { __oknod?: Oknod }).__oknod ?? bound;

const active = new Map<string, Element>();
const warned = new Set<string>();
/** True when `el` is the page's only live instance of its tag; a second one renders nothing and warns once. */
export function claim(el: Element): boolean {
  const tag = el.localName;
  const a = active.get(tag);
  if (a && a !== el && a.isConnected) {
    if (!warned.has(tag)) {
      warned.add(tag);
      console.warn(
        `[oknod] ${tag} is already on the page: render it once (mountWidgets already inserts banner, preferences and trigger).`,
      );
    }
    return false;
  }
  active.set(tag, el);
  return true;
}
export function release(el: Element): void {
  if (active.get(el.localName) !== el) return;
  active.delete(el.localName);
  warned.delete(el.localName);
}

/** Gives focus back to the opener, or to the trigger button when the opener is gone or leaving. */
export function refocus(a?: HTMLElement | null): void {
  (a?.isConnected && !a.closest(".ok-out")
    ? a
    : document.querySelector<HTMLElement>("oknod-trigger button")
  )?.focus();
}

/** Plays the `.ok-out` CSS exit of `el`, then runs `done` once. Instant without the Web Animations API or under reduced motion. */
export function leave(el: Element | null, done: () => void): void {
  let left = false;
  const end = () => {
    if (!left) {
      left = true;
      done();
    }
  };
  el?.classList.add("ok-out");
  const a = el?.getAnimations?.() ?? [];
  if (!a.length) {
    end();
    return;
  }
  // A finish that never comes (cancelled, throttled tab) must not keep the widget on screen.
  // The margin covers the frames before the animation starts, so a dropped one cannot cut the exit.
  setTimeout(
    end,
    Math.max(
      ...a.map((x) => Number(x.effect?.getComputedTiming().endTime) || 0),
    ) + 100,
  );
  Promise.all(a.map((x) => x.finished)).then(end, end);
}

export const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] as string,
  );

const FOCUSABLE =
  "button:not([disabled]),a[href],input:not([disabled]),summary";

/** Shows `d` as a modal. `onEscape` runs on native `cancel` (default prevented) or, without showModal, on the Escape key. */
export function openModal(
  d: HTMLDialogElement,
  onEscape: (e: Event) => void,
): void {
  const native = typeof d.showModal === "function";
  d.addEventListener("cancel", (e) => {
    e.preventDefault();
    onEscape(e);
  });
  if (native) d.showModal();
  else {
    d.setAttribute("aria-modal", "true");
    d.show();
  }
  // Engines let Tab leave a native modal for the browser UI, and WebKit skips links, so its
  // last stop is not ours to know: every Tab moves focus itself, in DOM order, wrapping.
  d.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !native) return onEscape(e);
    if (e.key !== "Tab") return;
    e.preventDefault();
    const f = Array.from(d.querySelectorAll<HTMLElement>(FOCUSABLE));
    const n = f.length;
    let i = f.indexOf(document.activeElement as HTMLElement);
    if (i < 0) i = e.shiftKey ? 0 : -1; // from the dialog itself: first or last
    f[(i + (e.shiftKey ? n - 1 : 1)) % n]?.focus();
  });
}

// Only http(s), absolute-path, hash and scheme-less relative URLs; javascript:, data: etc. are dropped.
// biome-ignore lint/suspicious/noControlCharactersInRegex: browsers ignore control chars inside a scheme
const CTRL = /[\u0000-\u0020]/g;
export function safeUrl(u: string | undefined): string | undefined {
  if (!u) return undefined;
  const probe = u.replace(CTRL, "");
  return /^[a-z][a-z0-9+.-]*:/i.test(probe) && !/^https?:/i.test(probe)
    ? undefined
    : u;
}
