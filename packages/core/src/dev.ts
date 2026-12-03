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
    console.warn(msg);
  };
  const poll = () => {
    for (const part of document.cookie.split(";")) {
      const n = part.split("=")[0]?.trim();
      if (n && !ok(n))
        warn(
          `c:${n}`,
          `oknod: undeclared cookie "${n}". Run \`npx oknod scan\` to find its source.`,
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
              `oknod: third-party script not gated: ${s.src}. Run \`npx oknod scan\`.`,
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
