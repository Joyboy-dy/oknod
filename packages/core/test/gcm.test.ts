import { expect, test } from "bun:test";
import { gcmDefaultSnippet, gcmUpdate } from "../src/gcm.ts";

test("gcmUpdate grants signals of granted categories only", () => {
  const r = gcmUpdate({ analytics: true, marketing: false }, [
    {
      id: "ga",
      category: "analytics",
      googleConsentMode: ["analytics_storage"],
    },
    {
      id: "ads",
      category: "marketing",
      googleConsentMode: ["ad_storage", "ad_user_data", "ad_personalization"],
    },
  ]);
  expect(r).toEqual({
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    functionality_storage: "denied",
    personalization_storage: "denied",
  });
});

test("gcmDefaultSnippet denies the four main signals", () => {
  const s = gcmDefaultSnippet();
  expect(s).toContain("'consent','default'");
  for (const k of [
    "ad_storage",
    "ad_user_data",
    "ad_personalization",
    "analytics_storage",
  ])
    expect(s).toContain(`"${k}":"denied"`);
});
