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
