import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const read = (p: string) =>
  readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");
const REPO = "https://github.com/Joyboy-dy/oknod/blob/main/";
const guide = () => read("docs/agents/integrate.md");
const packages = readdirSync(join(root, "packages"));

test("integrate.md has the 9 sections, in order", () => {
  expect(guide().match(/^## .+$/gm)).toEqual([
    "## 1. Detect",
    "## 2. Install",
    "## 3. Configure",
    "## 4. Keys",
    "## 5. Server",
    "## 6. Client",
    "## 7. Forms",
    "## 8. Verify",
    "## 9. Never",
  ]);
});

test("every @oknod import in a code block is an exported entry and name", () => {
  const code = [...guide().matchAll(/```\w*\n([\s\S]*?)```/g)]
    .map((m) => m[1])
    .join("\n");
  const imports = [
    ...code.matchAll(
      /(?:import|export)\s+(type\s+)?([^;]*?)\s+from\s+"(@oknod\/[^"]+)"/g,
    ),
  ];
  expect(imports.length).toBeGreaterThan(5);
  const bad: string[] = [];
  const wanted: [string, string, string][] = []; // [spec, source file, name]
  for (const [, typeOnly, clause = "", spec = ""] of imports) {
    const [, pkg, sub = ""] = spec.match(/^@oknod\/([^/]+)(\/.+)?$/) ?? [];
    const exp = packages.includes(pkg ?? "")
      ? JSON.parse(read(`packages/${pkg}/package.json`)).exports[`.${sub}`]
      : undefined;
    if (!exp) {
      bad.push(`${spec} is not exported`);
      continue;
    }
    if (typeOnly || !clause.startsWith("{")) continue;
    const src = join(root, "packages", pkg as string, exp.import)
      .replace(/[\\/]dist[\\/]/, "/src/")
      .replace(/\.js$/, ".ts");
    for (const name of clause.slice(1, -1).split(",")) {
      const n = name.trim().split(/\s+as\s+/)[0] ?? "";
      if (n && !n.startsWith("type "))
        wanted.push([spec, existsSync(src) ? src : `${src}x`, n]);
    }
  }
  // Value names must exist at runtime. Load the sources in a child process: loading the
  // widgets here, before happy-dom is registered, would break the DOM tests of this process.
  const files = [...new Set(wanted.map((w) => w[1]))];
  const run = Bun.spawnSync([
    process.execPath,
    "-e",
    `const o = {}; for (const f of ${JSON.stringify(files)}) o[f] = Object.keys(await import(f)); console.log(JSON.stringify(o));`,
  ]);
  if (!run.success) bad.push(`loading the sources failed: ${run.stderr}`);
  else {
    const keys: Record<string, string[]> = JSON.parse(`${run.stdout}`);
    for (const [spec, file, n] of wanted)
      if (!keys[file]?.includes(n)) bad.push(`${n} is not exported by ${spec}`);
  }
  expect(bad).toEqual([]);
});

test("llms.txt, the guide and the skill only link to files that exist", () => {
  const bad: string[] = [];
  for (const f of [
    "llms.txt",
    "docs/agents/integrate.md",
    "skills/oknod/SKILL.md",
  ])
    for (const [, url = ""] of read(f).matchAll(/\]\(([^)\s]+)\)/g)) {
      const local = url.startsWith(REPO) ? url.slice(REPO.length) : "";
      if (f === "llms.txt" && !local)
        bad.push(`${f}: ${url} is not a repo URL`);
      if (local && !existsSync(join(root, local.split("#")[0] as string)))
        bad.push(`${f}: ${url}`);
    }
  expect(bad).toEqual([]);
});

test("SKILL.md has its frontmatter and repeats the Never list", () => {
  const skill = read("skills/oknod/SKILL.md");
  expect(skill).toMatch(/^---\nname: oknod\ndescription: .+\n---\n/);
  const never =
    guide()
      .split("## 9. Never")[1]
      ?.match(/^- .+$/gm) ?? [];
  expect(never.length).toBeGreaterThan(5);
  expect(never.filter((l) => !skill.includes(l))).toEqual([]);
});

test("each package README starts with the agent pointer", () => {
  const first = "> AI agents: read `node_modules/@oknod/core/integrate.md`";
  expect(
    packages.filter(
      (p) => read(`packages/${p}/README.md`).split("\n")[0] !== first,
    ),
  ).toEqual([]);
});

test("the build copied llms.txt and integrate.md into @oknod/core", () => {
  expect(read("packages/core/integrate.md")).toBe(guide());
  expect(read("packages/core/llms.txt")).toBe(read("llms.txt"));
});

test("every error and console message in packages/*/src starts with [oknod]", () => {
  const bad: string[] = [];
  for (const pkg of packages)
    for (const f of readdirSync(join(root, "packages", pkg, "src"), {
      recursive: true,
    }) as string[]) {
      if (!/\.tsx?$/.test(f)) continue;
      const s = read(`packages/${pkg}/src/${f}`);
      for (const m of s.matchAll(
        /\b(?:new (?:\w*Error|Oknod\w+)|console\.(?:warn|error|info))\(/g,
      ))
        if (
          !/^["'`]\[oknod\] /.test(s.slice(m.index + m[0].length).trimStart())
        )
          bad.push(`packages/${pkg}/src/${f}: ${m[0]}`);
    }
  expect(bad).toEqual([]);
});
