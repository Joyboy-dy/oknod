import type { Oknod } from "@oknod/core";

// The page-wide instance wins over the one bound at define time (duplicate module copies, replaced instance).
export const live = (bound?: Oknod): Oknod | undefined =>
  (globalThis as { __oknod?: Oknod }).__oknod ?? bound;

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
  // Chromium lets Tab leave a native modal dialog for the browser UI: wrap focus ourselves.
  d.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !native) return onEscape(e);
    if (e.key !== "Tab") return;
    const f = Array.from(d.querySelectorAll<HTMLElement>(FOCUSABLE));
    const edge = f[e.shiftKey ? 0 : f.length - 1];
    if (document.activeElement === edge || document.activeElement === d) {
      e.preventDefault();
      f[e.shiftKey ? f.length - 1 : 0]?.focus();
    }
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
