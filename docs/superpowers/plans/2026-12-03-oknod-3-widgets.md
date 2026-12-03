# oknod, plan 3 : widgets et React

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** livrer `@oknod/widgets` (Web Components : bandeau en 3 formats, préférences, bouton de réouverture, acceptation de documents) et `@oknod/react` (provider, hooks, composants), fidèles aux maquettes validées, et qui prennent le thème de l'application hôte.

**Architecture:** les widgets sont des custom elements en light DOM, liés à l'instance `Oknod` du plan 1 par `defineWidgets(oknod)`. Le comportement (dialogue modal, interrupteurs, cases, panneaux dépliables, focus) vient du UI SDK de Vercel Labs (`@ui-sdk/web`, éléments `ui-*`). Le style vient d'une feuille unique, préfixée `ok-`, pilotée par des variables `--ok-*` qu'un petit résolveur remplit à partir des variables de l'app (`--oknod-*`, sinon celles de shadcn). `@oknod/react` est une couche fine au-dessus.

**Tech Stack:** Bun workspaces, TypeScript 5.9, tsdown, `@ui-sdk/web` + `@ui-sdk/core` en version **exacte** `0.1.0-beta.24`, happy-dom (tests), React 19 (`react`, `react-dom` en peer).

**Spec:** `docs/superpowers/specs/2026-12-03-oknod-design.md` (§7, §8, §9, §10).
**Maquettes validées (formats A, B et C retenus) :** https://claude.ai/artifact/L99uL447gy4vHLUchwtrBj (privées au propriétaire). Les textes, tailles et couleurs à reprendre sont recopiés dans ce plan.
**Suivis du plan 1 traités ici :** `docs/superpowers/notes/2026-12-03-plan-1-suivis.md`, section « Plan 3 ».

## Global Constraints

- Licence MIT, ESM, React **19 seulement** pour `@oknod/react`.
- Version du UI SDK figée exactement (`"@ui-sdk/web": "0.1.0-beta.24"`, `"@ui-sdk/core": "0.1.0-beta.24"`), jamais de `^`.
- Poids : `@oknod/core` reste ≤ 5120 o gzip. core + widgets + UI SDK chargés par `defineWidgets` ≤ **20 480 o** gzip, avec un plafond absolu de 25 600 o si la PR le justifie (spec §10).
- Les widgets ne bloquent jamais le premier rendu : `mountWidgets` attend `requestIdleCallback` (repli : `setTimeout(…, 1)`).
- Conformité (spec §8), à tester : « Tout refuser » et « Tout accepter » ont exactement les mêmes classes, au même niveau ; aucune case précochée ; « Nécessaires » verrouillée ; un lien vers la politique sur le premier écran ; fermer ou « Continuer sans accepter » enregistre un refus (`rejectAll("banner")`), jamais une acceptation.
- Méthode de la preuve : clic sur le bandeau → `"banner"`, depuis les préférences → `"preferences"`.
- Accessibilité : vrais `<button>`, `<a href>` et `<input>` ; cibles de 44 px minimum (48 px sur mobile) ; contraste AA ; les bandeaux A et B ne volent pas le focus au chargement ; le format C et les préférences sont des dialogues modaux (focus piégé, Échap = refuser pour C, Échap = fermer sans enregistrer pour les préférences) ; `prefers-reduced-motion` respecté.
- Textes en `fr` (défaut) et `en`, chaque clé remplaçable par `config.texts`.
- Pas d'emoji, pas de logo oknod, pas de mention « propulsé par ».
- Pensé pour les agents IA : chaque erreur levée et chaque `console.warn`/`console.error` des paquets commence par `[oknod]`, dit ce qui ne va pas **et** quoi faire, en une phrase (ex. `[oknod] privacyPolicyUrl is missing: add it to oknod.json so the banner can link to your policy.`). Les messages sont en anglais.
- Commandes : `bun run test`, `bun run check`, `bun run build` (le script racine compile core et server avant les tests, et lance les tests DOM à part).
- Commits : messages conventionnels, avec la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. On n'ajoute aux commits que ses propres fichiers (`git add <chemins>`, jamais `-A`).

## Review Focus

1. **Visiteur qui revient avec un choix valide :** aucun bandeau ne s'affiche, seul le bouton de réouverture apparaît. → test dans la tâche 4.
2. **App sans aucune variable de thème, puis app shadcn v3 (valeurs HSL nues comme `0 0% 100%`) :** les widgets restent lisibles et contrastés. → test dans la tâche 3.
3. **Double `init()` (React StrictMode, hot reload) :** une seule instance, un seul `flush()`, une seule preuve par clic. → tests dans les tâches 1 et 8.
4. **Formulaire envoyé avec la case newsletter décochée :** aucun jeton marketing n'est envoyé, et le jeton CGU reste seul. → test dans la tâche 7.
5. **Clavier seul :** Tab atteint les trois boutons du bandeau dans l'ordre visuel, Échap sur le format C enregistre un refus, et le focus revient où il était à la fermeture des préférences. → tests dans les tâches 4 et 5.

---

## Structure des fichiers

```
packages/core/src/            (modifié) state.ts, sender.ts, index.ts, token.ts (nouveau)
packages/server/src/          (modifié) validate.ts : utilise encodeAcceptanceToken du cœur
packages/widgets/
  package.json, tsconfig.json
  src/index.ts          defineWidgets(), mountWidgets()
  src/theme.ts          resolveTheme()
  src/texts.ts          TEXTS fr/en, t()
  src/styles.ts         CSS (chaîne) + injectStyles()
  src/banner.ts         <oknod-banner>
  src/preferences.ts    <oknod-preferences>
  src/trigger.ts        <oknod-trigger>
  src/policy.ts         <oknod-policy-acceptance>
  src/icons.ts          SVG en chaînes (cookie, croix, chevron, graphique, haut-parleur, réglages)
  test/*.test.ts        (happy-dom, via test/dom.ts)
packages/react/
  package.json, tsconfig.json
  src/index.ts          OknodProvider, useOknod, useConsent, ConsentGate, CookieBanner, CookiePreferences, ConsentTrigger, PolicyAcceptance
  test/*.test.tsx
docs/images/            captures des formats A, B, C, préférences, mobile
```

---

### Task 1 : prérequis dans le cœur (suivis du plan 1)

**Files:**
- Create: `packages/core/src/token.ts`
- Modify: `packages/core/src/state.ts`, `packages/core/src/sender.ts`, `packages/core/src/index.ts`, `packages/server/src/validate.ts`, `packages/server/src/index.ts`
- Test: `packages/core/test/token.test.ts`, `packages/core/test/api.test.ts`, `packages/core/test/sender.test.ts`, `packages/core/test/state.test.ts`

**Interfaces:**
- Produces :
```ts
// @oknod/core
export interface AcceptanceToken { d: [string, string][]; m: "checkbox" | "implicit_continue"; l?: string }
export function encodeAcceptanceToken(t: AcceptanceToken): string   // base64url sans padding du JSON (UTF-8)
export interface Oknod { /* existant */ readonly config: NormalizedConfig }
export function init(config: OknodConfig): Oknod   // idempotent par page : 2e appel → même instance + un console.warn
```
`@oknod/server` importe `encodeAcceptanceToken` depuis `@oknod/core`, garde son décodeur, et continue de le réexporter (même nom, même comportement).

- [ ] **Step 1 :** écrire les tests :
  - `encodeAcceptanceToken({d:[["terms","3"]],m:"checkbox",l:"fr"})` est décodé à l'identique par le décodeur du serveur. Un texte non ASCII dans `l` fait l'aller-retour.
  - `init(c)` appelé deux fois renvoie le **même objet**, `console.warn` est appelé une fois, et `fetch` vers `/consent` n'est appelé qu'une fois après un `acceptAll()` (**Review Focus 3**).
  - `oknod.config` est la config normalisée (`categories.necessary.required === true`).
  - Store : un abonné `change` qui lève une erreur n'empêche pas l'abonné suivant d'être appelé, et `set()` ne lève pas d'erreur (l'erreur part dans `console.error`).
  - Sender : une réponse **429** est mise en file et réessayée (comme un 5xx), une 400 est jetée.
  - Sender : `enqueue` démarre à `attempts: 0`, donc la preuve a 3 vrais essais. Si `sessionStorage.setItem` lève une erreur, `enqueue` envoie directement la preuve (`fetch` appelé une fois).
- [ ] **Step 2 :** `bun run test`. Attendu : les nouveaux tests échouent.
- [ ] **Step 3 :** implémenter. L'instance unique est gardée sur `globalThis.__oknod`. Le cœur doit rester ≤ 5120 o gzip (test de taille existant).
- [ ] **Step 4 :** `bun run test && bun run check`. Attendu : tout passe.
- [ ] **Step 5 :** commit `feat(core): shared acceptance token, idempotent init, safer queue`.

---

### Task 2 : paquet `@oknod/widgets`, mesure du UI SDK et textes

**Files:**
- Create: `packages/widgets/package.json`, `packages/widgets/tsconfig.json`, `packages/widgets/src/texts.ts`, `packages/widgets/src/index.ts` (squelette), `packages/widgets/test/dom.ts`, `packages/widgets/test/texts.test.ts`, `packages/widgets/test/uisdk.test.ts`
- Modify: `package.json` racine (le script `test` lance aussi `bun test packages/widgets` dans le processus DOM, après la compilation de core)

**Interfaces:**
- Produces :
```ts
export type TextKey =
  | "title" | "body" | "policyLink" | "learnMore" | "customize" | "customizeLong" | "rejectAll" | "acceptAll"
  | "continueWithout" | "modalTitle" | "modalBody" | "chooseByCategory" | "keptFor"
  | "prefsTitle" | "close" | "alwaysOn" | "save" | "showServices" | "hideServices" | "service" | "services"
  | "manage" | "catNecessary" | "catNecessaryDesc" | "catAnalytics" | "catAnalyticsDesc"
  | "catMarketing" | "catMarketingDesc" | "catPreferences" | "catPreferencesDesc"
  | "acceptDocs" | "and" | "readDocs" | "implicitPrefix" | "optional" | "required"
export const TEXTS: Record<"fr" | "en", Record<TextKey, string>>
export function t(config: NormalizedConfig, key: TextKey, vars?: Record<string, string>): string // config.texts[key] ?? TEXTS[locale][key], {var} remplacés
```
Textes `fr` repris des maquettes, mot pour mot :
`title` « Vos choix sur les cookies » · `body` « Nous utilisons des cookies pour mesurer l'audience et améliorer le site. Vous pouvez tout accepter, tout refuser ou choisir par catégorie. Votre choix est gardé 13 mois. » · `policyLink` « Politique de confidentialité » · `learnMore` « En savoir plus » · `customize` « Personnaliser » · `customizeLong` « Personnaliser mes choix » · `rejectAll` « Tout refuser » · `acceptAll` « Tout accepter » · `continueWithout` « Continuer sans accepter » · `modalTitle` « Avant de continuer » · `modalBody` « Ce site utilise des cookies pour {count} usages. Aucun n'est activé sans votre accord, et vous pouvez changer d'avis à tout moment depuis le pied de page. » · `chooseByCategory` « Choisir par catégorie » · `keptFor` « Choix gardé 13 mois. » · `prefsTitle` « Préférences de cookies » · `close` « Fermer sans enregistrer » · `alwaysOn` « Toujours actifs » · `save` « Enregistrer mes choix » · `showServices` « Voir » · `hideServices` « Masquer » · `service` « le service » · `services` « les {count} services » · `manage` « Gérer les cookies » · catégories : Nécessaires / « Font marcher le site : session, sécurité, mémorisation de ce choix. » · Statistiques / « Nous aident à comprendre comment le site est utilisé, de façon agrégée. » · Marketing / « Mesurent nos campagnes et personnalisent les publicités. » · Préférences / « Retiennent vos réglages, comme la langue. » · `acceptDocs` « J'accepte les {docs}. » · `and` « et » · `readDocs` « J'ai lu la {docs}. » · `implicitPrefix` « En continuant, vous acceptez nos {docs}. » · `optional` « (facultatif) » · `required` « obligatoire ».
Une catégorie libre (ni necessary, analytics, marketing, preferences) prend son id comme titre, sans description, sauf si `texts["cat:<id>"]` et `texts["cat:<id>:desc"]` existent. L'anglais suit les mêmes clés.

- [ ] **Step 1 :** écrire les tests :
  - `texts.test.ts` : chaque clé existe en `fr` et en `en` ; `t(cfg, "rejectAll")` donne « Tout refuser » ; `config.texts.rejectAll` l'emporte ; `{count}` est remplacé.
  - `uisdk.test.ts` (**sonde, garde-fou**) : sous happy-dom, `import "@ui-sdk/web/dialog"`, `"@ui-sdk/web/checkbox"` et `"@ui-sdk/web/collapsible"` définissent `ui-dialog`, `ui-switch`, `ui-checkbox` et `ui-collapsible` ; un `<ui-dialog>` ouvert piège Tab dans son contenu ; un `<ui-switch>` bascule `checked` au clic ; un `<ui-collapsible>` s'ouvre au clic sur son déclencheur.
- [ ] **Step 2 :** mesurer et noter dans le rapport la taille gzip de `Bun.build({ entrypoints: [entrée qui importe ces trois modules + @oknod/core], minify: true })`.
- [ ] **Step 3 :** **règle de décision** (spec §10). Si la sonde échoue sous happy-dom ou si la mesure dépasse 15 000 o (il faut laisser ≥ 5 Ko pour nos widgets) : n'utiliser que les modules du UI SDK qui passent et tiennent dans le budget. Pour les autres, l'élément natif (`<dialog>` avec `showModal()`, `<input type="checkbox" role="switch">`, `<details>`/`<summary>`), en le notant dans le rapport. Les tâches 4 à 7 suivent ce choix, enregistré dans `packages/widgets/README.md` (section « Comportements »).
- [ ] **Step 4 :** implémenter `texts.ts`, puis `bun run test && bun run check`.
- [ ] **Step 5 :** commit `feat(widgets): package, texts, UI SDK probe`.

---

### Task 3 : thème et feuille de style

**Files:**
- Create: `packages/widgets/src/theme.ts`, `packages/widgets/src/styles.ts`, `packages/widgets/src/icons.ts`
- Test: `packages/widgets/test/theme.test.ts`, `packages/widgets/test/styles.test.ts`

**Interfaces:**
- Produces :
```ts
export interface OkTheme { bg: string; fg: string; muted: string; border: string; surface: string; primary: string; primaryFg: string; radius: string; font: string }
export function resolveTheme(doc?: Document): OkTheme
export function applyTheme(el: HTMLElement, theme: OkTheme): void   // écrit --ok-bg … --ok-radius, --ok-font, --ok-ring (= primary)
export const CSS: string
export function injectStyles(doc?: Document): void                  // une seule <style id="oknod-styles"> par document
```
Ordre de lecture sur `document.documentElement` (styles calculés), pour chaque jeton : d'abord `--oknod-<jeton>`, puis la variable shadcn, puis la valeur par défaut.

| Jeton | shadcn | clair (défaut) | sombre (défaut) |
|---|---|---|---|
| bg | `--background` | #ffffff | #18181b |
| fg | `--foreground` | #18181b | #fafafa |
| muted | `--muted-foreground` | #52525b | #a1a1aa |
| border | `--border` | #e4e4e7 | #3f3f46 |
| surface | `--muted` | #fafafa | #27272a |
| primary | `--primary` | #18181b | #fafafa |
| primaryFg | `--primary-foreground` | #ffffff | #18181b |
| radius | `--radius` | 10px | 10px |

- Le mode sombre est retenu si `<html>` a la classe `dark` ou `data-theme="dark"`, sinon selon `prefers-color-scheme: dark`.
- Une valeur HSL nue (`/^-?[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%(\s*\/\s*[\d.]+%?)?$/`, style shadcn v3) est enveloppée dans `hsl(…)`.
- `font` = `inherit`.
- `CSS` reprend les maquettes : polices héritées, boutons de 44 px (48 px sous 480 px de large), rayon `var(--ok-radius)`, cartes à `calc(var(--ok-radius) + 6px)`, dialogues à `+ 8px`, ombres des maquettes, fond du voile `rgba(9,9,11,.45)`, `:focus-visible` à 2 px `var(--ok-ring)`. Toutes les règles sont préfixées `.ok-root` et réinitialisent ce que le CSS global de l'hôte pourrait imposer aux `button`, `a`, `input`, `h2`, `p` à l'intérieur (`all: revert` puis nos propriétés) ; `@media (prefers-reduced-motion: reduce)` coupe les transitions.
- Classes des boutons : `ok-btn ok-btn--primary` (refuser et accepter, **les mêmes**) et `ok-btn ok-btn--outline`.
- `icons.ts` : les SVG des maquettes (cookie, croix, chevron, graphique, haut-parleur, réglages, info) en chaînes, avec `aria-hidden="true"`.

- [ ] **Step 1 :** écrire les tests :
  - Sans aucune variable : thème clair par défaut. Avec `class="dark"` : thème sombre par défaut.
  - Avec `--background: 0 0% 100%` (shadcn v3), `bg === "hsl(0 0% 100%)"` (**Review Focus 2**). Avec `--primary: oklch(0.6 0.1 180)`, la valeur est gardée telle quelle. `--oknod-primary` l'emporte sur `--primary`.
  - `injectStyles()` appelé deux fois laisse une seule balise `#oknod-styles`.
  - `CSS` contient `.ok-root .ok-btn--primary` et ne contient aucun sélecteur hors `.ok-root`.
- [ ] **Step 2 :** lancer les tests. Attendu : FAIL. **Step 3 :** implémenter. **Step 4 :** PASS, puis `bun run check`.
- [ ] **Step 5 :** commit `feat(widgets): theme resolver and stylesheet`.

---

### Task 4 : `<oknod-banner>` (formats A, B, C)

**Files:**
- Create: `packages/widgets/src/banner.ts`
- Modify: `packages/widgets/src/index.ts`
- Test: `packages/widgets/test/banner.test.ts`

**Interfaces:**
- Consumes: `Oknod` (avec `config`), `t`, `resolveTheme`/`applyTheme`/`injectStyles`, `icons`.
- Produces :
```ts
export function defineWidgets(oknod: Oknod): void   // définit les 4 éléments une seule fois par page, liés à oknod
export function mountWidgets(oknod: Oknod, opts?: { variant?: "banner" | "corner" | "modal"; position?: string; trigger?: boolean }): void
// mountWidgets : defineWidgets + injectStyles + à l'idle, ajoute à <body> : <oknod-banner>, <oknod-preferences>, et <oknod-trigger> si trigger !== false.
// Les options par défaut viennent de config.widget, sinon { variant: "banner", position: "bottom" }.
```
Élément `<oknod-banner variant="banner|corner|modal" position="bottom|top|bottom-left|bottom-right">`, en light DOM, racine `.ok-root` avec le thème appliqué.

- Il ne s'affiche que si `oknod.status() === "unknown"`, et disparaît dès le premier `change`.
- **A (`banner`)** : bande pleine largeur en bas (ou en haut), `section` avec `aria-labelledby`. Icône, titre et texte avec le lien vers la politique à gauche ; « Personnaliser », « Tout refuser » et « Tout accepter » à droite. Sous 640 px : les boutons passent sous le texte, refuser et accepter sur une ligne en deux colonnes égales, « Personnaliser » en dessous (maquette mobile).
- **B (`corner`)** : carte de 380 px à 24 px du coin (`bottom-left` par défaut ou `bottom-right`). Titre avec icône, texte court avec « En savoir plus », refuser et accepter en deux colonnes égales, « Personnaliser mes choix » en pleine largeur.
- **C (`modal`)** : dialogue modal centré de 520 px avec voile. Titre « Avant de continuer », bouton texte « Continuer sans accepter » en haut à droite, résumé des catégories non nécessaires (icône, nom et description courte), refuser et accepter en deux colonnes égales, « Choisir par catégorie », puis la ligne « Choix gardé 13 mois. » avec le lien vers la politique.
- Actions : refuser → `oknod.rejectAll("banner")` ; accepter → `oknod.acceptAll("banner")` ; personnaliser → `oknod.openPreferences()` ; « Continuer sans accepter » et Échap sur C → `rejectAll("banner")`.
- Les formats A et B ne prennent pas le focus au chargement. C le prend, sur son premier bouton.
- Sans `privacyPolicyUrl` dans la config, `console.warn` une fois, et le lien n'est pas rendu.

- [ ] **Step 1 :** écrire les tests (`init` avec un `fetch` simulé, puis `mountWidgets` avec un `requestIdleCallback` immédiat) :
  - Visiteur nouveau : `oknod-banner` est rendu. Cookie `oknod` valide présent : rien n'est rendu (**Review Focus 1**).
  - Pour A, B et C : les boutons « Tout refuser » et « Tout accepter » ont exactement le même `className` ; le lien de politique pointe vers `config.privacyPolicyUrl`.
  - Clic sur accepter : `getConsent().analytics === true`, le corps envoyé à `/consent` a `method:"banner"`, le bandeau a disparu.
  - C : touche Échap → `action:"reject_all"`, `method:"banner"` ; « Continuer sans accepter » fait de même.
  - A et B : `document.activeElement` n'est pas dans le bandeau après le montage. C : il est sur le premier bouton du dialogue.
  - Ordre de tabulation dans A : Personnaliser, Tout refuser, Tout accepter (**Review Focus 5**).
  - Personnaliser : l'événement `open-preferences` est émis.
- [ ] **Step 2 :** FAIL. **Step 3 :** implémenter (gabarit en chaînes, échappement HTML de tout texte venant de la config). **Step 4 :** PASS, puis `bun run check`.
- [ ] **Step 5 :** commit `feat(widgets): consent banner in three formats`.

---

### Task 5 : `<oknod-preferences>`

**Files:**
- Create: `packages/widgets/src/preferences.ts`
- Test: `packages/widgets/test/preferences.test.ts`

**Interfaces:**
- Consumes: idem tâche 4.
- Produces : élément `<oknod-preferences>`, fermé par défaut, ouvert par l'événement `open-preferences` (`oknod.on("open-preferences", …)`).

Dialogue modal de 600 px (hauteur max 720 px, contenu défilant), reprenant la maquette :
- En-tête « Préférences de cookies » et bouton icône « Fermer sans enregistrer ».
- Une ligne par catégorie de la config, dans l'ordre de déclaration avec `necessary` en premier : nom, description, interrupteur. Pour `necessary`, le texte « Toujours actifs » remplace l'interrupteur.
- Sous chaque catégorie, un panneau dépliable « Voir le service / les N services » liste les services de la catégorie : nom = `id`, cookies séparés par des virgules, durée = `texts["service:<id>:duration"]` ou rien.
- Pied : « Tout refuser » et « Tout accepter » en contour, **identiques**, à gauche ; « Enregistrer mes choix » en principal, à droite.
- L'état initial des interrupteurs est `oknod.getConsent()`, tout décoché pour un visiteur nouveau.

Actions :
- Enregistrer → `oknod.set(choix, "preferences")` puis fermeture.
- Tout refuser / Tout accepter → `rejectAll("preferences")` / `acceptAll("preferences")`, puis fermeture.
- Fermer ou Échap → fermeture sans rien enregistrer.
- Le focus revient à l'élément qui avait le focus à l'ouverture.

- [ ] **Step 1 :** écrire les tests :
  - Ouverture par `oknod.openPreferences()`.
  - Aucun interrupteur coché pour un visiteur nouveau.
  - L'interrupteur `necessary` est absent et « Toujours actifs » est affiché.
  - Activer « Statistiques » puis Enregistrer : le corps envoyé a `method:"preferences"`, `action:"custom"`, `choices.analytics:true`.
  - Échap : rien n'est envoyé, et le focus revient au bouton qui a ouvert le dialogue (**Review Focus 5**).
  - Le panneau d'une catégorie liste ses services.
- [ ] **Step 2 :** FAIL. **Step 3 :** implémenter. **Step 4 :** PASS, puis `bun run check`.
- [ ] **Step 5 :** commit `feat(widgets): preferences dialog`.

---

### Task 6 : `<oknod-trigger>`

**Files:**
- Create: `packages/widgets/src/trigger.ts`
- Test: `packages/widgets/test/trigger.test.ts`

**Interfaces:**
- Produces : `<oknod-trigger position="bottom-left|bottom-right">`. Bouton rond de 44 px avec l'icône cookie et `aria-label` = `t("manage")`, plus une info-bulle au survol et au focus.
- Il n'apparaît que quand `status() === "decided"`, et un clic appelle `openPreferences()`.

- [ ] **Step 1 :** tests : caché pour un visiteur nouveau, visible après un choix, clic → `open-preferences`, l'info-bulle a `role="tooltip"` et est reliée par `aria-describedby`.
- [ ] **Step 2 à 4 :** FAIL → implémenter → PASS, puis `bun run check`.
- [ ] **Step 5 :** commit `feat(widgets): reopen trigger`.

---

### Task 7 : `<oknod-policy-acceptance>`

**Files:**
- Create: `packages/widgets/src/policy.ts`
- Test: `packages/widgets/test/policy.test.ts`

**Interfaces:**
- Produces : `<oknod-policy-acceptance documents="terms,privacy" mode="checkbox|implicit" optional>`, placé dans un `<form>`.
  - **`checkbox` :** une case (jamais précochée) avec le texte « J'accepte les {docs}. ». Les liens viennent de `config.documents[id].url`, les noms de `texts["doc:<id>"]`, sinon l'id. Sans `optional`, la case est `required`. Une `<input type="hidden" name="oknod_acceptance">` vaut `encodeAcceptanceToken({ d: [[id, version]…], m: "checkbox", l: locale })` quand la case est cochée, et `""` sinon.
  - **`implicit` :** le texte « En continuant, vous acceptez nos {docs}. » avec les liens, et le champ caché toujours rempli avec `m: "implicit_continue"`.
  - **Règles (spec §8) :**
    - Un document de type `marketing` en mode `implicit` → l'élément ne rend rien et `console.error`.
    - Un `documents` qui mélange `marketing` et d'autres types → idem (le serveur refuse ces jetons).
    - Un document inconnu de la config → idem.
  - Pour le serveur : `formData.getAll("oknod_acceptance").filter(Boolean)` donne un jeton par élément ; chacun passe dans `recordAcceptance`.

- [ ] **Step 1 :** écrire les tests :
  - Case non cochée → valeur vide, et le formulaire est invalide (`form.checkValidity() === false`). Cochée → le jeton se décode en `d:[["terms","3"],["privacy","2"]]` et `m:"checkbox"`.
  - Formulaire avec la case CGU cochée et la case newsletter `optional` décochée : `getAll` ne donne qu'un jeton non vide, celui des CGU (**Review Focus 4**).
  - `mode="implicit"` sur `newsletter` (type marketing) → rien n'est rendu et `console.error`.
  - `documents="terms,newsletter"` → rien n'est rendu et `console.error`.
- [ ] **Step 2 à 4 :** FAIL → implémenter → PASS, puis `bun run check`.
- [ ] **Step 5 :** commit `feat(widgets): document acceptance field`.

---

### Task 8 : `@oknod/react`

**Files:**
- Create: `packages/react/package.json` (peer `react`/`react-dom` `^19`, dépendances `@oknod/core` et `@oknod/widgets` en `workspace:*`), `packages/react/tsconfig.json` (`jsx: react-jsx`), `packages/react/src/index.ts`, `packages/react/test/react.test.tsx`
- Modify: `package.json` racine (tests React dans le processus DOM)

**Interfaces:**
- Produces :
```tsx
"use client" // conservé en tête du fichier construit (bannière tsdown)
export function OknodProvider(props: { config: OknodConfig; widgets?: false | { variant?: "banner" | "corner" | "modal"; position?: string; trigger?: boolean }; children: React.ReactNode }): React.ReactElement
export function useOknod(): Oknod | null                 // null côté serveur et avant le montage
export function useConsent(): Record<string, boolean>    // useSyncExternalStore ; instantané stable (même objet tant que rien ne change) ; côté serveur, toutes les catégories à false sauf necessary
export function ConsentGate(props: { category: string; children: React.ReactNode; fallback?: React.ReactNode }): React.ReactElement | null
export function CookieBanner(props: { variant?: "banner" | "corner" | "modal"; position?: string }): React.ReactElement
export function CookiePreferences(): React.ReactElement
export function ConsentTrigger(props: { position?: string }): React.ReactElement
export function PolicyAcceptance(props: { documents: string[]; mode?: "checkbox" | "implicit"; optional?: boolean }): React.ReactElement
```
- `OknodProvider` appelle `init` (idempotent, tâche 1) et `defineWidgets` dans un `useEffect`.
- Avec `widgets` différent de `false`, il appelle `mountWidgets`. Sinon, l'app place elle-même `CookieBanner`, `CookiePreferences` et `ConsentTrigger`, qui rendent les custom elements correspondants.
- Rien n'est rendu côté serveur, donc pas d'écart d'hydratation.

- [ ] **Step 1 :** écrire les tests (`react-dom/client` + happy-dom) :
  - Sous `<StrictMode>`, `init` ne crée qu'une instance, et un clic sur accepter n'envoie qu'une preuve (**Review Focus 3**).
  - `useConsent()` se met à jour après `acceptAll`, et garde la même référence entre deux rendus sans changement.
  - `ConsentGate` rend `fallback`, puis ses enfants une fois la catégorie accordée.
  - `renderToString(<OknodProvider …><ConsentGate category="analytics">x</ConsentGate></OknodProvider>)` ne lève pas d'erreur et ne contient pas `x`.
  - `PolicyAcceptance` rend `oknod-policy-acceptance` avec l'attribut `documents="terms,privacy"`.
- [ ] **Step 2 à 4 :** FAIL → implémenter → PASS, puis `bun run check && bun run build`. Vérifier que `dist/index.js` commence par `"use client"`.
- [ ] **Step 5 :** commit `feat(react): provider, hooks and components`.

---

### Task 9 : budget de poids, captures et documentation

**Files:**
- Create: `packages/widgets/test/size.test.ts`, `packages/widgets/README.md`, `packages/react/README.md`, `docs/images/*.png`, `scripts/screenshots.ts`
- Modify: `README.md` racine, `docs/superpowers/notes/2026-12-03-plan-1-suivis.md` (cocher ce qui est traité)

- [ ] **Step 1 :** `size.test.ts` : `Bun.build` minifié d'une entrée qui appelle `defineWidgets` (core + widgets + UI SDK retenus). La taille gzip doit être ≤ 20 480 o ; sinon le test échoue avec la taille mesurée. Monter au plafond de 25 600 o seulement avec une justification écrite dans le README des widgets.
- [ ] **Step 2 :** `scripts/screenshots.ts` (Playwright, lancé à la main, pas en CI). Il sert une page de démo locale avec les widgets construits, puis capture dans `docs/images/` :
  - `banner.png` (A, 1280×800) ;
  - `corner.png` (B) ;
  - `modal.png` (C) ;
  - `preferences.png` ;
  - `banner-dark.png` (A avec `class="dark"`) ;
  - `mobile.png` (390×844).

  Playwright est une dépendance de développement. S'il n'est pas installé, le script affiche la commande à lancer.
- [ ] **Step 3 :** READMEs :
  - **Widgets :** installation, `mountWidgets`, les 4 éléments et leurs attributs, le thème (tableau des variables lues, `--oknod-*`, shadcn v3 et v4), les textes et leur remplacement, les captures, la section « Comportements » (UI SDK ou natif, d'après la tâche 2).
  - **React :** exemples Next.js App Router et TanStack Start.
  - **README racine :** captures des formats A, B et C, statut mis à jour, et les points « Plan 3 » du fichier de suivi : l'avertissement CORS avec credentials qui annule la protection CSRF, le commentaire et la variable `body` de l'exemple d'inscription, `endpoint: "/"`.
- [ ] **Step 4 :** `bun run check && bun run test && bun run build`, avec les lignes de résumé réelles collées dans le rapport.
- [ ] **Step 5 :** commit `docs: widgets and react, screenshots, size budget`.

---

### Task 10 : guide d'intégration pour les agents IA

But : un agent (Claude Code, Cursor, Codex…) qui ouvre un projet utilisateur doit pouvoir intégrer oknod correctement du premier coup, en lisant **un seul fichier**, sans deviner.

**Files:**
- Create: `llms.txt` (racine, format llmstxt.org), `docs/agents/integrate.md`, `skills/oknod/SKILL.md`, `scripts/copy-agent-docs.ts`, `packages/core/test/agent-docs.test.ts`
- Modify: `package.json` de `@oknod/core` (script `build` → copie `llms.txt` et `integrate.md` dans le paquet ; `files` les inclut), chaque `packages/*/README.md` (première ligne : « AI agents: read `node_modules/@oknod/core/integrate.md` »), toutes les sources qui émettent une erreur ou un avertissement (préfixe et forme imposés par les Global Constraints)

**Contenu imposé :**
- **`docs/agents/integrate.md`**, la source unique, en anglais, écrite comme une procédure à exécuter et pas comme une présentation :
  1. **Detect** : comment savoir quel framework (Next.js App/Pages, TanStack Start, Elysia, autre), quel ORM (Prisma, Drizzle et son dialecte, autre) et quel système de session le projet utilise, avec les fichiers à regarder.
  2. **Install** : la commande exacte par gestionnaire (bun, pnpm, npm).
  3. **Configure** : un `oknod.json` minimal valide (avec `$schema`), et comment déclarer les services trouvés dans le `package.json` (table « paquet → service → catégorie → cookies » pour les outils courants : `@vercel/analytics`, `posthog-js`, `@sentry/*`, `react-ga4`/gtag, Meta Pixel, Hotjar).
  4. **Keys** : générer la paire de clés une fois, où mettre `OKNOD_SIGNING_KEY`, ne jamais la commiter.
  5. **Server** : le fichier exact à créer par framework, le stockage par ORM (schéma à copier), et `getSubject` branché sur la session existante.
  6. **Client** : `OknodProvider` (React) ou `init` + `mountWidgets` (autre), le gating des scripts, le snippet Consent Mode si gtag est présent.
  7. **Forms** : `PolicyAcceptance` dans l'inscription, et `recordAcceptance` dans le handler après création de l'utilisateur, avec la newsletter dans un champ séparé.
  8. **Verify** : une checklist « done when » vérifiable par l'agent (le bandeau s'affiche en navigation privée ; aucun cookie non nécessaire avant le choix, vérifié dans `document.cookie` ; une ligne apparaît dans `oknod_proofs` après un clic ; `GET /api/oknod/keys` répond ; `bun run`/`npm run` build passe).
  9. **Never** : la liste courte des erreurs à ne pas faire (prendre le sujet du corps de requête, précocher une case, styler « Tout refuser » plus discrètement, mettre la newsletter dans le jeton des CGU, activer CORS avec credentials sur la route oknod, commiter la clé).
  Chaque extrait de code doit correspondre à l'API réelle (vérifié contre les sources, comme pour le README du plan 1).
- **`llms.txt`** : le titre, une ligne de résumé, puis des liens vers `docs/agents/integrate.md`, les README des paquets, la spec et `packages/core/schema.json`. Rien d'autre.
- **`skills/oknod/SKILL.md`** : une skill au format Agent Skills (frontmatter `name: oknod`, `description` qui dit quand l'utiliser : « add cookie consent, GDPR banner, terms acceptance or consent proofs to a web app »). Son corps renvoie à `integrate.md` et en reprend seulement les étapes et la section Never. Le README racine explique comment l'installer.
- **`scripts/copy-agent-docs.ts`** copie `llms.txt` et `docs/agents/integrate.md` dans `packages/core/`, au moment du build. Les copies sont dans `.gitignore` : une seule source.

- [ ] **Step 1 :** `agent-docs.test.ts` :
  - `integrate.md` contient les 9 sections dans l'ordre (titres `## 1. Detect` … `## 9. Never`).
  - Chaque import `@oknod/...` cité dans un bloc de code existe dans les `exports` du `package.json` concerné.
  - `llms.txt` ne pointe que vers des fichiers qui existent.
  - Un grep des sources (`packages/*/src`) ne trouve aucun `throw new Error(`, `console.warn(` ni `console.error(` dont le message ne commence pas par `[oknod]`.
- [ ] **Step 2 :** FAIL. **Step 3 :** écrire les fichiers et corriger les messages existants (plan 1 compris). **Step 4 :** `bun run check && bun run test && bun run build`, puis vérifier que `packages/core` contient bien les copies après le build.
- [ ] **Step 5 :** commit `docs: agent integration guide, llms.txt and skill`.

---

## Self-review

- **Couverture de la spec :**
  - §10 : les éléments, le thème, l'accessibilité, la performance et le design sont couverts par les tâches 2 à 7 et 9 ; le wrapper React par la tâche 8.
  - §8 : l'égalité des boutons, le refus par défaut, la case séparée pour le marketing et le lien de politique sont couverts par les tâches 4 et 7.
  - §9 : le jeton du formulaire est couvert par les tâches 1 et 7.
  - Les suivis « Plan 3 » sont couverts par la tâche 1 et l'étape 3 de la tâche 9.
- **Hors de ce plan :**
  - le placeholder pour les contenus intégrés (YouTube, Maps) : « plus tard », spec §13 ;
  - les wrappers Vue et Svelte ;
  - la CLI (plan 2) ;
  - NestJS, Convex et la CI (plan 4).
