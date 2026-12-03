import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const fail = (msg: string): never => {
  console.error(`[oknod] ${msg}`);
  process.exit(1);
};

let chromium: typeof import("playwright").chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  fail(
    "Playwright is not installed: run bun add -d playwright@1.65.2, then npx playwright install chromium.",
  );
}

const CFT =
  "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
// Candidate executables inside a chromium-N build dir (Chrome for Testing layout).
const CANDIDATES: Record<string, string[]> = {
  win32: ["chrome-win64/chrome.exe"],
  linux: ["chrome-linux64/chrome", "chrome-linux-arm64/chrome"],
  darwin: [`chrome-mac-arm64/${CFT}`, `chrome-mac-x64/${CFT}`],
};

// Playwright 1.65.2 wants a newer build than the one installed: reuse the newest installed Chromium, never download.
function findChromium(): string | undefined {
  if (process.env.OKNOD_CHROMIUM) return process.env.OKNOD_CHROMIUM;
  const base =
    process.platform === "win32"
      ? join(process.env.LOCALAPPDATA ?? "", "ms-playwright")
      : join(
          homedir(),
          process.platform === "darwin" ? "Library/Caches" : ".cache",
          "ms-playwright",
        );
  if (!existsSync(base)) return undefined;
  const dirs = readdirSync(base)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)));
  for (const d of dirs)
    for (const sub of CANDIDATES[process.platform] ?? []) {
      const exe = join(base, d, sub);
      if (existsSync(exe)) return exe;
    }
  return undefined;
}

const executablePath =
  findChromium() ??
  fail(
    "no installed Chromium found: set OKNOD_CHROMIUM to a Chromium executable, or run npx playwright install chromium.",
  );

export const launch = () => chromium.launch({ executablePath });
