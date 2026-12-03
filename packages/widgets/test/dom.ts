import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (!("document" in globalThis))
  GlobalRegistrator.register({
    url: "https://example.com/",
    settings: {
      enableJavaScriptEvaluation: true,
      suppressInsecureJavaScriptEnvironmentWarning: true,
    },
  });
