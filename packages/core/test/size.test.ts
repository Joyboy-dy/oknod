import { expect, test } from "bun:test";

test("core bundle is at most 5120 bytes gzipped", async () => {
  const r = await Bun.build({
    entrypoints: [
      new URL("../src/index.ts", import.meta.url).pathname.replace(
        /^\/(\w:)/,
        "$1",
      ),
    ],
    minify: true,
  });
  const text = (await r.outputs[0]?.text()) ?? "";
  const size = Bun.gzipSync(new TextEncoder().encode(text)).length;
  console.log("gzip bytes:", size);
  expect(size).toBeLessThanOrEqual(5120);
});
