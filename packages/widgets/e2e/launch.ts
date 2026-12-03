import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

// Playwright 1.65.2 wants a newer build than the one installed: reuse the newest installed Chromium, never download.
function findChromium(): string | undefined {
  if (process.env.OKNOD_CHROMIUM) return process.env.OKNOD_CHROMIUM;
  const win = process.platform === "win32";
  const mac = process.platform === "darwin";
  const base = win
    ? join(process.env.LOCALAPPDATA ?? "", "ms-playwright")
    : join(homedir(), mac ? "Library/Caches" : ".cache", "ms-playwright");
  if (!existsSync(base)) return undefined;
  const sub = win
    ? ["chrome-win64", "chrome.exe"]
    : mac
      ? ["chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"]
      : ["chrome-linux", "chrome"];
  const dir = readdirSync(base)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(a.slice(9)) - Number(b.slice(9)))
    .pop();
  return dir ? join(base, dir, ...sub) : undefined;
}

const executablePath = findChromium();
if (!executablePath) {
  console.error(
    "[oknod] no installed Chromium found: set OKNOD_CHROMIUM to a Chromium executable or install Playwright browsers.",
  );
  process.exit(1);
}

export const launch = () => chromium.launch({ executablePath });
