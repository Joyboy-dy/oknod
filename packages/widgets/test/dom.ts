import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (!("document" in globalThis))
  GlobalRegistrator.register({
    url: "https://example.com/",
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
    },
  });

/** Makes every `.ok-out` exit report a running CSS animation; `finish()` ends it, else the timeout fallback (endTime + 100 ms) does. */
export function holdExit(endTime = 20) {
  const proto = Element.prototype as unknown as { getAnimations: unknown };
  const real = proto.getAnimations;
  let finish = () => {};
  const finished = new Promise<void>((r) => {
    finish = r;
  });
  proto.getAnimations = function (this: Element) {
    return this.classList.contains("ok-out")
      ? [{ finished, effect: { getComputedTiming: () => ({ endTime }) } }]
      : [];
  };
  return {
    finish: () => finish(),
    restore: () => {
      proto.getAnimations = real;
    },
  };
}
