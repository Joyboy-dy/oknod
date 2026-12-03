const js = await Bun.file(new URL("../dist/index.js", import.meta.url)).text();
if (!js.startsWith('"use client"'))
  throw new Error(
    '[oknod] dist/index.js must start with "use client": fix the tsdown banner option in packages/react/package.json.',
  );
