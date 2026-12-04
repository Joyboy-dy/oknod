export interface OkTheme {
  bg: string;
  fg: string;
  muted: string;
  border: string;
  surface: string;
  primary: string;
  primaryFg: string;
  radius: string;
  font: string;
}

type Token = Exclude<keyof OkTheme, "font">;
// token -> [shadcn variable, light default, dark default]
const MAP: Record<Token, [string, string, string]> = {
  bg: ["--background", "#ffffff", "#18181b"],
  fg: ["--foreground", "#18181b", "#fafafa"],
  muted: ["--muted-foreground", "#52525b", "#a1a1aa"],
  border: ["--border", "#e4e4e7", "#3f3f46"],
  surface: ["--muted", "#fafafa", "#27272a"],
  primary: ["--primary", "#18181b", "#fafafa"],
  primaryFg: ["--primary-foreground", "#ffffff", "#18181b"],
  radius: ["--radius", "10px", "10px"],
};
const BARE_HSL = /^-?[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%(\s*\/\s*[\d.]+%?)?$/;

export function resolveTheme(doc: Document = document): OkTheme {
  const html = doc.documentElement;
  const view = doc.defaultView;
  const cs = view?.getComputedStyle(html);
  // The OS preference only counts when the page says it supports dark (color-scheme), so a light-only site never gets a dark banner.
  const optsIn = /dark/.test(
    `${cs?.colorScheme ?? ""} ${doc.querySelector('meta[name="color-scheme"]')?.getAttribute("content") ?? ""}`,
  );
  const dark =
    html.classList.contains("dark") ||
    html.getAttribute("data-theme") === "dark" ||
    (optsIn && !!view?.matchMedia?.("(prefers-color-scheme: dark)").matches);
  const read = (name: string) => cs?.getPropertyValue(name).trim() ?? "";
  const theme = { font: "inherit" } as OkTheme;
  for (const k of Object.keys(MAP) as Token[]) {
    const [shadcn, light, night] = MAP[k];
    const raw =
      read(`--oknod-${k === "primaryFg" ? "primary-fg" : k}`) || read(shadcn);
    theme[k] = raw
      ? BARE_HSL.test(raw)
        ? `hsl(${raw})`
        : raw
      : dark
        ? night
        : light;
  }
  return theme;
}

export function applyTheme(el: HTMLElement, theme: OkTheme): void {
  const v: Record<string, string> = {
    bg: theme.bg,
    fg: theme.fg,
    muted: theme.muted,
    border: theme.border,
    surface: theme.surface,
    primary: theme.primary,
    "primary-fg": theme.primaryFg,
    radius: theme.radius,
    font: theme.font,
    ring: theme.primary,
  };
  for (const k in v) el.style.setProperty(`--ok-${k}`, v[k] as string);
}
