import type { NormalizedConfig } from "./config.ts";

export function startDevWatch(
  config: NormalizedConfig,
  intervalMs = 1000,
): () => void {
  const declared = [
    ...config.services.flatMap((s) => s.cookies ?? []),
    "oknod",
  ];
  const ok = (n: string) =>
    declared.some((p) =>
      p.endsWith("*") ? n.startsWith(p.slice(0, -1)) : n === p,
    );
  const seen = new Set<string>();
  const warn = (key: string, msg: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    console.warn(`[oknod] ${msg}`);
  };
  const poll = () => {
    for (const part of document.cookie.split(";")) {
      const n = part.split("=")[0]?.trim();
      if (n && !ok(n))
        warn(
          `c:${n}`,
          `undeclared cookie "${n}": list it in services[].cookies of the service that sets it (a service in "necessary" for your own session cookies).`,
        );
    }
  };
  const mo = new MutationObserver((muts) => {
    for (const m of muts)
      for (const el of Array.from(m.addedNodes)) {
        const s = el as HTMLScriptElement;
        if (s.tagName !== "SCRIPT" || !s.src || s.hasAttribute("data-oknod"))
          continue;
        try {
          if (new URL(s.src, location.href).host !== location.host)
            warn(
              `s:${s.src}`,
              `third-party script ${s.src} is not gated: give its tag type="text/plain" and data-oknod="<category>" so it waits for consent.`,
            );
        } catch {}
      }
  });
  mo.observe(document, { childList: true, subtree: true });
  const t = setInterval(poll, intervalMs);
  return () => {
    clearInterval(t);
    mo.disconnect();
  };
}
