import "./dom";
import { expect, test } from "bun:test";
import { normalizeConfig, type OknodConfig } from "@oknod/core";
import {
  categoryText,
  retention,
  TEXTS,
  TEXTS_FR_INFORMAL,
  t,
} from "../src/texts.ts";

const cfg = (extra: Partial<OknodConfig> = {}) =>
  normalizeConfig({ cookiePolicyVersion: "1", categories: {}, ...extra });

const tables = { ...TEXTS, frInformal: TEXTS_FR_INFORMAL };

test("fr, fr informal and en define the same keys, all non-empty", () => {
  const fr = Object.keys(TEXTS.fr).sort();
  expect(fr.length).toBe(45);
  expect(fr).not.toContain("readDocs");
  expect(fr).not.toContain("required");
  for (const k of [
    "onlyNecessary",
    "acceptRequired",
    "gateTitle",
    "gateBody",
    "gateAccept",
    "signOut",
    "gateError",
    "done",
  ])
    expect(fr).toContain(k);
  for (const [l, table] of Object.entries(tables)) {
    expect(Object.keys(table).sort(), l).toEqual(fr);
    for (const [k, v] of Object.entries(table))
      expect(v, `${l}.${k}`).not.toBe("");
  }
});

test("placeholders match across the three tables", () => {
  for (const [k, v] of Object.entries(TEXTS.fr))
    for (const table of [TEXTS.en, TEXTS_FR_INFORMAL])
      expect(table[k as keyof typeof table].match(/\{\w+\}/g) ?? []).toEqual(
        v.match(/\{\w+\}/g) ?? [],
      );
});

test("tone: informal French says tu, English ignores tone, config.texts still wins", () => {
  const tu = cfg({ tone: "informal" });
  expect(t(tu, "title")).toBe("Tes choix sur les cookies");
  expect(t(cfg(), "title")).toBe("Vos choix sur les cookies");
  expect(t(cfg({ tone: "formal" }), "title")).toBe("Vos choix sur les cookies");
  expect(t(cfg({ locale: "en", tone: "informal" }), "title")).toBe(
    "Your cookie choices",
  );
  expect(
    t(cfg({ tone: "informal", texts: { title: "Cookies" } }), "title"),
  ).toBe("Cookies");
  expect(categoryText(tu, "preferences").desc).toBe(
    "Retiennent tes réglages, comme la langue.",
  );
  // No "vous" left anywhere in the informal table.
  for (const [k, v] of Object.entries(TEXTS_FR_INFORMAL))
    expect(v, k).not.toMatch(/\b(vous|vos|votre|cochez)\b/i);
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

test("t ignores inherited names in vars", () => {
  expect(t(cfg({ texts: { and: "{constructor}" } }), "and", {})).toBe(
    "{constructor}",
  );
});

test("fr table is pinned to the brief", () => {
  expect(TEXTS.fr).toEqual({
    title: "Vos choix sur les cookies",
    body: "Nous utilisons des cookies pour mesurer l'audience et améliorer le site. Vous pouvez tout accepter, tout refuser ou choisir par catégorie. Votre choix est gardé {months}.",
    bodyShort:
      "Nous utilisons des cookies pour mesurer l'audience. Rien n'est déposé tant que vous n'avez pas choisi.",
    policyLink: "Politique de confidentialité",
    learnMore: "En savoir plus",
    customize: "Personnaliser",
    customizeLong: "Personnaliser mes choix",
    rejectAll: "Tout refuser",
    acceptAll: "Tout accepter",
    continueWithout: "Continuer sans accepter",
    modalTitle: "Avant de continuer",
    modalBody:
      "Ce site utilise des cookies pour {count} usages. Aucun n'est activé sans votre accord, et vous pouvez changer d'avis à tout moment depuis le pied de page.",
    modalBodyOne:
      "Ce site utilise des cookies pour 1 usage. Aucun n'est activé sans votre accord, et vous pouvez changer d'avis à tout moment depuis le pied de page.",
    modalBodyNone: "Ce site n'utilise que des cookies nécessaires.",
    chooseByCategory: "Choisir par catégorie",
    keptFor: "Choix gardé {months}.",
    prefsTitle: "Préférences de cookies",
    close: "Fermer sans enregistrer",
    alwaysOn: "Toujours actifs",
    save: "Enregistrer mes choix",
    showServices: "Voir",
    hideServices: "Masquer",
    service: "le service",
    services: "les {count} services",
    manage: "Gérer les cookies",
    catNecessary: "Nécessaires",
    catNecessaryDesc:
      "Font marcher le site : session, sécurité, mémorisation de ce choix.",
    catAnalytics: "Statistiques",
    catAnalyticsDesc:
      "Nous aident à comprendre comment le site est utilisé, de façon agrégée.",
    catMarketing: "Marketing",
    catMarketingDesc:
      "Mesurent nos campagnes et personnalisent les publicités.",
    catPreferences: "Préférences",
    catPreferencesDesc: "Retiennent vos réglages, comme la langue.",
    acceptDocs: "J'accepte les {docs}.",
    and: "et",
    implicitPrefix: "En continuant, vous acceptez nos {docs}.",
    optional: "(facultatif)",
    onlyNecessary:
      "Ce site n'utilise que des cookies nécessaires à son fonctionnement : vous n'avez rien à choisir.",
    acceptRequired: "Cochez la case pour continuer.",
    gateTitle: "Avant de continuer",
    gateBody:
      "Pour continuer à utiliser l'application, vous devez accepter les documents ci-dessous.",
    gateAccept: "Accepter",
    signOut: "Se déconnecter",
    gateError: "L'enregistrement a échoué. Rechargez la page et réessayez.",
    done: "Fermer",
  });
});

test("fr informal table is pinned", () => {
  expect(TEXTS_FR_INFORMAL).toEqual({
    title: "Tes choix sur les cookies",
    body: "Nous utilisons des cookies pour mesurer l'audience et améliorer le site. Tu peux tout accepter, tout refuser ou choisir par catégorie. Ton choix est gardé {months}.",
    bodyShort:
      "Nous utilisons des cookies pour mesurer l'audience. Rien n'est déposé tant que tu n'as pas choisi.",
    policyLink: "Politique de confidentialité",
    learnMore: "En savoir plus",
    customize: "Personnaliser",
    customizeLong: "Personnaliser mes choix",
    rejectAll: "Tout refuser",
    acceptAll: "Tout accepter",
    continueWithout: "Continuer sans accepter",
    modalTitle: "Avant de continuer",
    modalBody:
      "Ce site utilise des cookies pour {count} usages. Aucun n'est activé sans ton accord, et tu peux changer d'avis à tout moment depuis le pied de page.",
    modalBodyOne:
      "Ce site utilise des cookies pour 1 usage. Aucun n'est activé sans ton accord, et tu peux changer d'avis à tout moment depuis le pied de page.",
    modalBodyNone: "Ce site n'utilise que des cookies nécessaires.",
    chooseByCategory: "Choisir par catégorie",
    keptFor: "Choix gardé {months}.",
    prefsTitle: "Préférences de cookies",
    close: "Fermer sans enregistrer",
    alwaysOn: "Toujours actifs",
    save: "Enregistrer mes choix",
    showServices: "Voir",
    hideServices: "Masquer",
    service: "le service",
    services: "les {count} services",
    manage: "Gérer les cookies",
    catNecessary: "Nécessaires",
    catNecessaryDesc:
      "Font marcher le site : session, sécurité, mémorisation de ce choix.",
    catAnalytics: "Statistiques",
    catAnalyticsDesc:
      "Nous aident à comprendre comment le site est utilisé, de façon agrégée.",
    catMarketing: "Marketing",
    catMarketingDesc:
      "Mesurent nos campagnes et personnalisent les publicités.",
    catPreferences: "Préférences",
    catPreferencesDesc: "Retiennent tes réglages, comme la langue.",
    acceptDocs: "J'accepte les {docs}.",
    and: "et",
    implicitPrefix: "En continuant, tu acceptes nos {docs}.",
    optional: "(facultatif)",
    onlyNecessary:
      "Ce site n'utilise que des cookies nécessaires à son fonctionnement : tu n'as rien à choisir.",
    acceptRequired: "Coche la case pour continuer.",
    gateTitle: "Avant de continuer",
    gateBody:
      "Pour continuer à utiliser l'application, tu dois accepter les documents ci-dessous.",
    gateAccept: "Accepter",
    signOut: "Se déconnecter",
    gateError: "L'enregistrement a échoué. Recharge la page et réessaie.",
    done: "Fermer",
  });
});

test("en close and done", () => {
  expect(TEXTS.en.done).toBe("Close");
  expect(TEXTS.en.close).toBe("Close without saving");
});

test("retention months follow consentMaxAgeDays, singular and plural", () => {
  expect(retention(cfg())).toBe("13 mois");
  expect(retention(cfg({ consentMaxAgeDays: 30 }))).toBe("1 mois");
  expect(retention(cfg({ consentMaxAgeDays: 5 }))).toBe("1 mois");
  expect(retention(cfg({ locale: "en" }))).toBe("13 months");
  expect(retention(cfg({ locale: "en", consentMaxAgeDays: 30 }))).toBe(
    "1 month",
  );
});
