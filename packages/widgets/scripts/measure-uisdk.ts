// Usage: bun packages/widgets/scripts/measure-uisdk.ts
// Bundles entries in memory (minify, browser, side effects kept) and prints gzip bytes.
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = fileURLToPath(new URL("..", import.meta.url)).replace(
  /[\\/]$/,
  "",
);
const size = async (imports: string[]) => {
  const entry = `${root}/entry-measure.tmp.ts`;
  await Bun.write(
    entry,
    `${imports.map((i, n) => `import * as m${n} from "${i}";\n(globalThis as any).m${n} = m${n};`).join("\n")}\n`,
  );
  try {
    const r = await Bun.build({
      entrypoints: [entry],
      minify: true,
      target: "browser",
    });
    if (!r.success)
      throw new Error(
        `[oknod] measurement build failed: ${r.logs.join("; ")}. Run bun install and retry.`,
      );
    const txt = await (r.outputs[0] as Blob).text();
    return `${String(gzipSync(txt).length).padStart(7)} B gzip (${txt.length} raw)  ${imports.join(" + ")}`;
  } finally {
    await Bun.file(entry).delete();
  }
};
const c = "@oknod/core";
const d = "@ui-sdk/web/dialog";
const k = "@ui-sdk/web/checkbox";
const s = "@ui-sdk/web/switch";
const o = "@ui-sdk/web/collapsible";
for (const set of [[c], [d], [k], [s], [o], [c, d, k, o], [c, d, k, s, o]])
  console.log(await size(set));
