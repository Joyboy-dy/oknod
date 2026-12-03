import { COOKIE } from "./cookie.ts";
import type { ConsentStore } from "./state.ts";

export function activateScripts(
  granted: Record<string, boolean>,
  root: ParentNode = document,
): number {
  let n = 0;
  for (const old of Array.from(
    root.querySelectorAll<HTMLScriptElement>(
      'script[type="text/plain"][data-oknod]',
    ),
  )) {
    if (!granted[old.getAttribute("data-oknod") ?? ""]) continue;
    const s = document.createElement("script");
    for (const a of Array.from(old.attributes))
      if (a.name !== "type") s.setAttribute(a.name, a.value);
    const t = old.getAttribute("data-oknod-type");
    if (t) s.type = t;
    s.text = old.text;
    old.replaceWith(s);
    n++;
  }
  return n;
}

export function onCategory(
  store: ConsentStore,
  category: string,
  cb: () => void,
): () => void {
  if (store.get()[category]) {
    cb();
    return () => {};
  }
  const off = store.on("change", (c) => {
    if (!c[category]) return;
    off();
    cb();
  });
  return off;
}

export function deleteCookies(
  patterns: string[],
  doc: Document = document,
): void {
  const host = doc.location?.hostname ?? "";
  const labels = host.split(".");
  // Parent domains down to two labels; none for IPs and single-label hosts.
  const domains = /^[\d.]+$|:/.test(host)
    ? []
    : labels.slice(0, -1).map((_, i) => `.${labels.slice(i).join(".")}`);
  for (const part of doc.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (!name || name === COOKIE) continue;
    if (
      !patterns.some((p) =>
        p.endsWith("*") ? name.startsWith(p.slice(0, -1)) : name === p,
      )
    )
      continue;
    const kill = `${name}=; Max-Age=0; Path=/`;
    doc.cookie = kill;
    for (const d of domains) doc.cookie = `${kill}; Domain=${d}`;
  }
}
