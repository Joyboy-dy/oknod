import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const fail = (msg: string): never => {
  console.error(`[oknod] ${msg}`);
  process.exit(1);
};

const pw: typeof import("playwright") = await import("playwright").catch(() =>
  fail(
    "Playwright is not installed: run bun add -d playwright@1.65.2, then npx playwright install chromium.",
  ),
);
const { chromium } = pw;
// OKNOD_BROWSER=firefox|webkit runs the same e2e on the other engines (WebKit = Safari's engine).
const engine = process.env.OKNOD_BROWSER ?? "chromium";
if (!["chromium", "firefox", "webkit"].includes(engine))
  fail(
    `OKNOD_BROWSER=${engine} is not supported: use chromium, firefox or webkit.`,
  );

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
  engine === "chromium"
    ? (findChromium() ??
      fail(
        "no installed Chromium found: set OKNOD_CHROMIUM to a Chromium executable, or run npx playwright install chromium.",
      ))
    : undefined;

export const launch = async () => {
  if (engine === "chromium") return chromium.launch({ executablePath });
  try {
    return await pw[engine as "firefox" | "webkit"].launch();
  } catch (e) {
    return fail(
      `${engine} could not start (${String(e).split("\n")[0]}): run npx playwright install ${engine}.`,
    );
  }
};
console.log(`e2e browser: ${engine}`);
