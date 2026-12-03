import { readdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

// Playwright 1.65.2 wants a newer build than the one installed; reuse the newest installed Chromium instead of downloading.
const base = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const dir = readdirSync(base)
  .filter((d) => /^chromium-\d+$/.test(d))
  .sort()
  .pop();
const executablePath =
  process.env.OKNOD_CHROMIUM ??
  (dir ? join(base, dir, "chrome-win64", "chrome.exe") : undefined);

export const launch = () => chromium.launch({ executablePath });
