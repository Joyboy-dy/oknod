import type { NormalizedConfig } from "@oknod/core";

export type TextKey =
  | "title"
  | "body"
  | "bodyShort"
  | "policyLink"
  | "learnMore"
  | "customize"
  | "customizeLong"
  | "rejectAll"
  | "acceptAll"
  | "continueWithout"
  | "modalTitle"
  | "modalBody"
  | "modalBodyOne"
  | "modalBodyNone"
  | "chooseByCategory"
  | "keptFor"
  | "prefsTitle"
  | "close"
  | "alwaysOn"
  | "save"
  | "showServices"
  | "hideServices"
  | "service"
  | "services"
  | "manage"
  | "catNecessary"
  | "catNecessaryDesc"
  | "catAnalytics"
  | "catAnalyticsDesc"
  | "catMarketing"
  | "catMarketingDesc"
  | "catPreferences"
  | "catPreferencesDesc"
  | "acceptDocs"
  | "and"
  | "implicitPrefix"
  | "optional"
  | "onlyNecessary"
  | "acceptRequired"
  | "gateTitle"
  | "gateBody"
  | "gateAccept"
  | "signOut"
  | "gateError"
  | "done";

export const TEXTS: Record<"fr" | "en", Record<TextKey, string>> = {
  fr: {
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
  },
  en: {
    title: "Your cookie choices",
    body: "We use cookies to measure audience and improve the site. You can accept all, reject all or choose by category. Your choice is kept for {months}.",
    bodyShort:
      "We use cookies to measure audience. Nothing is set until you have chosen.",
    policyLink: "Privacy policy",
    learnMore: "Learn more",
    customize: "Customize",
    customizeLong: "Customize my choices",
    rejectAll: "Reject all",
    acceptAll: "Accept all",
    continueWithout: "Continue without accepting",
    modalTitle: "Before you continue",
    modalBody:
      "This site uses cookies for {count} purposes. None is enabled without your consent, and you can change your mind at any time from the footer.",
    modalBodyOne:
      "This site uses cookies for 1 purpose. None is enabled without your consent, and you can change your mind at any time from the footer.",
    modalBodyNone: "This site only uses necessary cookies.",
    chooseByCategory: "Choose by category",
    keptFor: "Choice kept for {months}.",
    prefsTitle: "Cookie preferences",
    close: "Close without saving",
    alwaysOn: "Always active",
    save: "Save my choices",
    showServices: "Show",
    hideServices: "Hide",
    service: "the service",
    services: "the {count} services",
    manage: "Manage cookies",
    catNecessary: "Necessary",
    catNecessaryDesc:
      "Make the site work: session, security, remembering this choice.",
    catAnalytics: "Statistics",
    catAnalyticsDesc: "Help us understand how the site is used, in aggregate.",
    catMarketing: "Marketing",
    catMarketingDesc: "Measure our campaigns and personalize ads.",
    catPreferences: "Preferences",
    catPreferencesDesc: "Remember your settings, such as language.",
    acceptDocs: "I accept the {docs}.",
    and: "and",
    implicitPrefix: "By continuing, you accept our {docs}.",
    optional: "(optional)",
    onlyNecessary:
      "This site only uses cookies it needs to work: there is nothing for you to choose.",
    acceptRequired: "Check the box to continue.",
    gateTitle: "Before you continue",
    gateBody: "To keep using the app, you need to accept the documents below.",
    gateAccept: "Accept",
    signOut: "Sign out",
    gateError: "Saving failed. Reload the page and try again.",
    done: "Close",
  },
};

/** French addressing the reader with "tu", used when config.tone is "informal". */
export const TEXTS_FR_INFORMAL: Record<TextKey, string> = {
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
  catMarketingDesc: "Mesurent nos campagnes et personnalisent les publicités.",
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
};

export function t(
  config: NormalizedConfig,
  key: TextKey,
  vars: Record<string, string> = {},
): string {
  const table =
    config.locale === "fr" && config.tone === "informal"
      ? TEXTS_FR_INFORMAL
      : TEXTS[config.locale];
  const s = config.texts[key] ?? table[key];
  return s.replace(/\{(\w+)\}/g, (m, n: string) =>
    Object.hasOwn(vars, n) ? (vars[n] as string) : m,
  );
}

/** "13 mois" / "1 month": how long the choice is kept, from config.consentMaxAgeDays. */
export function retention(config: NormalizedConfig): string {
  const n = Math.max(1, Math.round(config.consentMaxAgeDays / 30));
  return config.locale === "fr"
    ? `${n} mois`
    : `${n} month${n === 1 ? "" : "s"}`;
}

const BUILTIN: Record<string, [TextKey, TextKey]> = {
  necessary: ["catNecessary", "catNecessaryDesc"],
  analytics: ["catAnalytics", "catAnalyticsDesc"],
  marketing: ["catMarketing", "catMarketingDesc"],
  preferences: ["catPreferences", "catPreferencesDesc"],
};

// Free categories fall back to their id with no description unless texts["cat:<id>"] exist.
export function categoryText(
  config: NormalizedConfig,
  id: string,
): { name: string; desc: string } {
  const b = Object.hasOwn(BUILTIN, id) ? BUILTIN[id] : undefined;
  return {
    name: config.texts[`cat:${id}`] ?? (b ? t(config, b[0]) : id),
    desc: config.texts[`cat:${id}:desc`] ?? (b ? t(config, b[1]) : ""),
  };
}
