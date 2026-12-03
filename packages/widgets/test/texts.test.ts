import "./dom";
import { expect, test } from "bun:test";
import { normalizeConfig, type OknodConfig } from "@oknod/core";
import { categoryText, TEXTS, t } from "../src/texts.ts";

const cfg = (extra: Partial<OknodConfig> = {}) =>
  normalizeConfig({ cookiePolicyVersion: "1", categories: {}, ...extra });

test("fr and en define the same keys, all non-empty", () => {
  const fr = Object.keys(TEXTS.fr).sort();
  expect(fr.length).toBe(36);
  expect(Object.keys(TEXTS.en).sort()).toEqual(fr);
  for (const l of ["fr", "en"] as const)
    for (const [k, v] of Object.entries(TEXTS[l]))
      expect(v, `${l}.${k}`).not.toBe("");
});

test("placeholders match between fr and en", () => {
  for (const [k, v] of Object.entries(TEXTS.fr))
    expect(
      TEXTS.en[k as keyof typeof TEXTS.en].match(/\{\w+\}/g) ?? [],
    ).toEqual(v.match(/\{\w+\}/g) ?? []);
});

test("t reads the locale, config.texts wins, vars are replaced", () => {
  expect(t(cfg(), "rejectAll")).toBe("Tout refuser");
  expect(t(cfg({ locale: "en" }), "rejectAll")).toBe("Reject all");
  expect(t(cfg({ texts: { rejectAll: "Non merci" } }), "rejectAll")).toBe(
    "Non merci",
  );
  expect(t(cfg(), "services", { count: "3" })).toBe("les 3 services");
  expect(
    t(cfg({ texts: { acceptDocs: "{docs} et {docs}" } }), "acceptDocs", {
      docs: "CGU",
    }),
  ).toBe("CGU et CGU");
});

test("categoryText: built-ins, free category, overrides", () => {
  expect(categoryText(cfg(), "necessary").name).toBe("Nécessaires");
  expect(categoryText(cfg(), "analytics").desc).toBe(TEXTS.fr.catAnalyticsDesc);
  expect(categoryText(cfg(), "videos")).toEqual({ name: "videos", desc: "" });
  expect(
    categoryText(
      cfg({ texts: { "cat:videos": "Vidéos", "cat:videos:desc": "Lecteurs" } }),
      "videos",
    ),
  ).toEqual({
    name: "Vidéos",
    desc: "Lecteurs",
  });
});
