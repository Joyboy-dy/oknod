import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

const src = (p: string) =>
  JSON.stringify(fileURLToPath(new URL(p, import.meta.url)));

test("core init + mountWidgets (all four elements) is at most 20480 bytes gzipped", async () => {
  const r = await Bun.build({
    entrypoints: ["/entry.ts"],
    files: {
      "/entry.ts": `import { init } from ${src("../../core/src/index.ts")};
import { mountWidgets } from ${src("../src/index.ts")};
(globalThis as any).oknod = { init, mountWidgets };`,
    },
    minify: true,
    target: "browser",
  });
  expect(r.success).toBe(true);
  const text = (await r.outputs[0]?.text()) ?? "";
  const size = Bun.gzipSync(new TextEncoder().encode(text)).length;
  console.log("core + widgets gzip bytes:", size);
  expect(
    size,
    `[oknod] core + widgets weigh ${size} B gzip, over the 20480 B budget: remove code or justify a raise (hard ceiling 25600 B) in packages/widgets/README.md.`,
  ).toBeLessThanOrEqual(20480);
});
