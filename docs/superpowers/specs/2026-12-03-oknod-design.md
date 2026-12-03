# oknod : spécification

Date : 2026-12-03
Statut : brouillon, en attente de validation

## 1. Intention

oknod est un SDK open source qui remplace un service payant comme Axeptio pour deux besoins :

1. **Le consentement aux cookies** : afficher un widget (accepter, refuser, personnaliser), bloquer les traceurs tant que le visiteur n'a pas choisi, et garder la preuve de son choix.
2. **La preuve d'acceptation d'un document** : CGU, politique de confidentialité, newsletter, ou tout autre texte qu'un utilisateur accepte, par exemple dans un formulaire d'inscription (« J'accepte les CGU » ou « En continuant, vous acceptez… »).

Dans les deux cas, oknod produit une **preuve signée** que l'application range dans **sa propre base de données**. Il n'y a ni tableau de bord ni service hébergé : un dépôt GitHub, des paquets npm et un README illustré.

**Pour qui :** d'abord pour l'équipe (Next.js, TanStack Start, NestJS, Elysia, Prisma, Drizzle, Convex). Le projet est public pour que d'autres puissent s'en servir.

**Pourquoi :** ne plus payer pour ça, garder les données chez soi, et intégrer le tout en quelques minutes dans n'importe quel projet, en respectant le RGPD et les recommandations de la CNIL.

## 2. Objectifs, non-objectifs, anti-objectifs

### Objectifs
- Une intégration en moins de 10 minutes dans Next.js, TanStack Start, ou une page HTML simple.
- Être conforme par défaut : le développeur n'a rien à faire pour éviter les erreurs classiques (voir §8).
- Une preuve vérifiable pour chaque choix, avec une signature qui fait apparaître toute modification.
- Des widgets légers et accessibles, qui reprennent le thème de l'application.
- Une détection des cookies **en local ou en CI**, qui propose les ajouts à la config.
- Une compatibilité avec toutes les bases de données : adaptateurs Prisma, Drizzle et Convex, plus une interface simple pour les autres.

### Non-objectifs (v1)
- Tableau de bord, service hébergé, statistiques de consentement.
- Signature électronique qualifiée (eIDAS) pour de vrais contrats. oknod fournit une **preuve d'acceptation**, pas une signature légale de contrat.
- Le standard IAB TCF (régie publicitaire), car il est lourd et ne sert pas aux besoins de l'équipe.
- Un blocage automatique des scripts en production qui intercepte tout le DOM (voir §6, approches).
- Des wrappers Vue, Svelte ou Angular. Les Web Components marchent déjà partout. Les wrappers viendront plus tard si on en a besoin.

### Anti-objectifs (échec même si « ça marche »)
- Un bouton « Refuser » moins visible que « Accepter », ou toute autre forme de dark pattern.
- Un traceur qui se déclenche avant le consentement à cause d'oknod.
- Un widget qui ralentit le site (gros bundle, layout shift, blocage du rendu).
- Une preuve qu'un client malveillant peut fabriquer ou antidater.
- Des données personnelles inutiles dans les preuves, par exemple une IP en clair par défaut.
- Une apparence qui copie Axeptio (mascotte, visuels).

## 3. Contraintes

- TypeScript, ESM, licence **MIT**.
- Les widgets s'appuient sur le **UI SDK de Vercel Labs** (`@ui-sdk/core`, `@ui-sdk/web`, `@ui-sdk/react`, Apache-2.0, en **bêta 0.1.0-beta.x**). On fige la version exacte, car son API peut encore changer.
- L'identification des cookies utilise l'**Open Cookie Database** (github.com/jkwakman/Open-Cookie-Database, **Apache-2.0**). On embarque une copie datée dans la CLI, avec le fichier NOTICE d'attribution.
- Le côté serveur repose sur l'API Web standard (`Request` / `Response`) : il tourne sur Bun, Node 22+ et l'edge.
- **React 19 seulement** (App Router et Pages Router de Next.js, TanStack Start). React 18 gère mal les propriétés et les événements des custom elements : on ne le prend pas en charge.
- Rien de lourd ne doit arriver en production : la CLI et la surveillance de développement ne sont jamais dans le bundle client de production.
- Le design visuel final des widgets sera fait dans **Claude Design**. Le propriétaire choisira les formats retenus avant leur intégration.

## 4. Approches envisagées

### A. Forker c15t ou vanilla-cookieconsent
- Pour : on part de code qui marche.
- Contre : on hérite de leurs choix (stockage, API, style). c15t a déjà son propre backend, et aucun des deux ne gère la preuve d'acceptation de documents ni la signature. On passerait plus de temps à défaire qu'à faire.

### B. Écrire oknod en s'inspirant de ces projets (**retenu**)
- On reprend leurs bonnes idées : le blocage par `type="text/plain"` et les catégories de vanilla-cookieconsent et de Klaro, le côté React et backend de c15t.
- On écrit un cœur petit et maîtrisé, avec la preuve signée comme concept central, commun aux cookies et aux documents.

### Les widgets : React seulement, ou Web Components avec un wrapper React
- **Retenu : Web Components** (`@ui-sdk/web`) **plus un wrapper React fin**. Une seule implémentation marche partout : HTML, Next.js, TanStack Start, et plus tard Vue ou Svelte. React 19 gère bien les custom elements.
- Écarté : deux implémentations (React et vanilla), parce qu'il faudrait maintenir les deux.

### La détection : à l'exécution en production, ou en CLI locale et en CI
- **Retenu : CLI** lancée à la demande, en local ou en CI, avec en plus une surveillance en développement. Ça ne coûte rien en production.
- Écarté pour la v1 : le blocage et la détection automatiques en production, qui interceptent `document.createElement` ou `MutationObserver`. C'est plus lourd, ça casse plus souvent, et ça ne sert pas tant que la config est tenue à jour par la CLI.

## 5. Architecture

Un monorepo dans `open-source/oknod/`, avec des **workspaces Bun**.

| Paquet | Rôle | Dépend de |
|---|---|---|
| `@oknod/core` | config, état du consentement, cookie de consentement, blocage et déblocage des scripts, événements, Google Consent Mode v2, envoi des preuves | rien |
| `@oknod/widgets` | Web Components : bandeau, carte de coin, modale, panneau de préférences, bouton de réouverture, acceptation de document | core, `@ui-sdk/web`, `@ui-sdk/core` |
| `@oknod/react` | `<OknodProvider>`, `useConsent()`, `<ConsentGate>`, `<PolicyAcceptance>`, et wrappers des widgets | core, widgets |
| `@oknod/server` | handler HTTP générique, signature et vérification, calcul des empreintes, interface de stockage | rien (Web Crypto) |
| `@oknod/prisma` | adaptateur de stockage et modèle Prisma à copier | server |
| `@oknod/drizzle` | adaptateur et tables pour PostgreSQL, MySQL et SQLite | server |
| `@oknod/convex` | composant Convex (tables et fonctions) | server |
| `@oknod/nest` | module NestJS qui branche le handler | server |
| `oknod` (CLI) | `init`, `scan`, `scan --check`, `docs hash` | core ; Playwright en dépendance optionnelle |

Elysia, les route handlers de Next.js et les server routes de TanStack Start utilisent `@oknod/server` **directement**, sans adaptateur, puisqu'ils travaillent tous avec `Request` et `Response`.

Des exemples sont fournis dans `examples/` : `next`, `tanstack-start`, `elysia`, `nest`, `vanilla-html`. Ils servent aussi de terrain pour les tests e2e.

### Budget de poids (gzip, à mesurer en CI)
- `@oknod/core` : **5 ko** au maximum.
- core + widgets + UI SDK : **20 ko** au maximum. Les widgets sont chargés en différé, après le premier rendu.

## 6. Configuration

Un fichier **`oknod.json`** à la racine du projet, avec un `$schema` pour l'autocomplétion. Le format JSON a été choisi pour que la CLI puisse le lire et le modifier sans risque. Les callbacks restent dans le code.

```json
{
  "$schema": "https://unpkg.com/oknod/schema.json",
  "endpoint": "/api/oknod",
  "locale": "fr",
  "privacyPolicyUrl": "/confidentialite",
  "cookiePolicyVersion": "2026-12-01",
  "consentMaxAgeDays": 390,
  "widget": { "variant": "banner", "position": "bottom" },
  "categories": {
    "necessary": { "required": true },
    "analytics": {},
    "marketing": {},
    "preferences": {}
  },
  "services": [
    {
      "id": "google-analytics",
      "category": "analytics",
      "cookies": ["_ga", "_ga_*"],
      "googleConsentMode": ["analytics_storage"]
    }
  ],
  "documents": {
    "terms": { "version": "3", "url": "/cgu", "source": "./legal/cgu.md" },
    "privacy": { "version": "2", "url": "/confidentialite", "source": "./legal/confidentialite.md" },
    "newsletter": { "version": "1", "type": "marketing", "text": "Je veux recevoir la newsletter." }
  }
}
```

- `variant` vaut `banner`, `corner` ou `modal`. `position` dépend de la variante : `bottom`/`top` pour le bandeau, `bottom-left`/`bottom-right` pour la carte de coin.
- Les textes sont fournis en `fr` et en `en`. Chaque texte peut être remplacé (clé `texts`).
- Chaque document a un `type` : `legal` (par défaut : CGU, politique) ou `marketing` (newsletter, offres partenaires). Un document `marketing` impose une case séparée et décochée, et peut être retiré à tout moment.
- `consentMaxAgeDays` vaut 390 par défaut et ne peut pas dépasser 395 (13 mois, recommandation de la CNIL).
- Si `cookiePolicyVersion` change, le widget se réaffiche.

## 7. Le cœur (`@oknod/core`)

### Stockage du choix
- Un cookie first-party **`oknod`**, exempté de consentement parce qu'il est strictement nécessaire. Il contient l'identifiant anonyme (UUID v7), les choix par catégorie, la version de la politique et la date. `SameSite=Lax`, `Secure` en HTTPS, durée `consentMaxAgeDays`.
- On utilise un cookie plutôt que `localStorage` pour que **le serveur puisse le lire** pendant le SSR. Par exemple, un layout Next.js peut décider d'inclure ou non le script Google Analytics.
- Un helper `readConsent(cookieHeader)` est exporté pour le serveur.
- **C'est le navigateur qui écrit le cookie**, et le choix s'applique tout de suite, sans attendre le serveur. La preuve part ensuite vers `endpoint`. Si l'envoi échoue (hors ligne, erreur 5xx), elle est mise en file dans `sessionStorage` et renvoyée au chargement suivant (3 tentatives, puis abandon avec un avertissement dans la console). Le visiteur n'est jamais bloqué.
- **Sans backend** (`endpoint` absent), oknod marche quand même pour un site statique : widget, blocage et cookie fonctionnent, mais aucune preuve n'est enregistrée. La console et le README le disent clairement.

### Blocage des scripts
- En HTML : `<script type="text/plain" data-oknod="analytics" src="…">`. Après consentement, le script est recréé avec le bon type, ce qui marche aussi pour les scripts inline.
- En JS : `oknod.on("analytics", () => …)` s'exécute tout de suite si le consentement existe déjà, sinon dès qu'il est donné.
- En React : `<ConsentGate category="analytics">…</ConsentGate>`.
- Retrait du consentement : on supprime les cookies first-party listés dans `services[].cookies` (y compris les jokers `_ga_*`) pour cette catégorie, puis on émet l'événement `change`. Les scripts déjà chargés ne peuvent pas être « déchargés » : on recharge la page si un service le demande (option `reloadOnWithdraw`, désactivée par défaut).

### Google Consent Mode v2
- Un snippet à placer **avant** gtag définit tout à `denied` par défaut (`ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage`). Le cœur envoie ensuite `gtag('consent', 'update', …)` selon les catégories et les `services[].googleConsentMode`.

### API publique
`oknod.init(config)`, `oknod.getConsent()`, `oknod.acceptAll()`, `oknod.rejectAll()`, `oknod.set({ analytics: true })`, `oknod.openPreferences()`, `oknod.on(categorie | "change", cb)`, `oknod.identify(userId)`.

`identify` n'envoie pas l'id de l'utilisateur. Il demande au serveur de rattacher le consentement anonyme courant à la session de l'utilisateur connecté (voir §9).

### Surveillance en développement
Un point d'entrée séparé, `@oknod/core/dev`, chargé seulement quand `NODE_ENV !== "production"`. Il observe `document.cookie` (par sondage léger), `localStorage` et les nouveaux `<script>`, puis avertit dans la console de tout ce qui n'est pas déclaré dans `oknod.json`, en proposant `npx oknod scan`.

## 8. Règles de conformité appliquées par défaut

| Règle | Ce que fait oknod |
|---|---|
| Refuser doit être aussi simple qu'accepter | « Tout refuser » et « Tout accepter » ont **le même style, la même taille, au même niveau** sur le premier écran. Aucune option ne permet de les différencier. |
| Pas de case précochée | Dans les préférences, toutes les catégories sont décochées, sauf `necessary` (verrouillée). |
| Rien avant le choix | Tant qu'il n'y a pas de choix, toutes les catégories sauf `necessary` restent bloquées. Fermer le bandeau sans choisir n'accepte rien. |
| Retrait facile | Un bouton de réouverture discret (`<oknod-trigger>`), plus `oknod.openPreferences()` pour un lien « Gérer les cookies » dans le pied de page. |
| Durée limitée | 13 mois au maximum, puis on redemande. On redemande aussi quand la version de la politique change. |
| Information | Le premier écran contient un lien vers la politique, et les préférences listent les services par catégorie. |
| Preuve | Chaque choix produit une preuve signée (§9). |
| Consentement marketing (newsletter…) | Le composant d'acceptation impose une **case séparée et décochée** pour tout document de type `marketing`. Le mode implicite est refusé. |

Le README rappellera qu'oknod fournit des outils et ne remplace pas un avis juridique.

## 9. Preuves (« signatures »)

### Format d'une preuve
| Champ | Contenu |
|---|---|
| `id` | UUID v7 |
| `kind` | `cookies` ou `document` |
| `subjectId` | id de l'utilisateur (venant de la session serveur) ou id anonyme |
| `subjectType` | `user` ou `anonymous` |
| `documentId` | `cookies`, `terms`, `privacy`, ou une clé libre de `documents` |
| `documentVersion` | version déclarée |
| `documentHash` | SHA-256 du texte source (nul si le document n'a qu'une URL, ce qui est signalé comme preuve plus faible) |
| `action` | `accept_all`, `reject_all`, `custom`, `withdraw`, `accept` |
| `choices` | pour les cookies, les catégories avec `true`/`false` |
| `method` | `banner`, `preferences`, `checkbox`, `implicit_continue`, `api` |
| `locale`, `userAgent` | contexte |
| `ipHash` | **désactivé par défaut**. Si activé : HMAC de l'IP tronquée |
| `createdAt` | **heure du serveur** |
| `keyId`, `signature` | signature **Ed25519** (Web Crypto) du JSON canonique de tous les champs ci-dessus, avec la clé privée `OKNOD_SIGNING_KEY`. `keyId` permet de changer de clé |

**Pourquoi Ed25519 plutôt qu'un HMAC :** avec la clé publique, n'importe qui (l'utilisateur, un auditeur, la CNIL) peut vérifier une preuve sans connaître le secret. `oknod init` génère la paire de clés. Le serveur expose les clés publiques sur `GET {endpoint}/keys`, et `npx oknod verify proof.json` vérifie une preuve hors ligne. Limite assumée : l'exploitant, qui détient la clé privée, pourrait toujours fabriquer une preuve. Un horodatage par un tiers de confiance (RFC 3161) est hors périmètre en v1.

Les preuves sont **en ajout seul** : jamais modifiées, jamais supprimées par oknod. Un changement d'avis crée une nouvelle preuve. La purge (rétention) reste au choix de l'application.

### Règles de confiance (le serveur décide, pas le navigateur)
- Le navigateur envoie seulement : le type, le document, l'action, les choix, la méthode et l'id anonyme.
- **Le serveur** fixe `createdAt`, calcule `documentHash` à partir de `source` (une fois au démarrage, ou via `oknod docs hash`), lit l'utilisateur **depuis la session de l'application** grâce au callback `getSubject(request)`, puis signe.
- Si `getSubject` renvoie un utilisateur, la preuve lui est rattachée. Un `userId` envoyé par le client est toujours ignoré.
- Le serveur rejette une version de document qui ne correspond pas à la version déclarée (ce qui évite d'accepter une ancienne version).
- Limites : corps de 4 ko au maximum, validation stricte du schéma, et un callback `rateLimit(request)` optionnel.

### Rattachement anonyme → utilisateur
Après la connexion ou l'inscription, `oknod.identify()` appelle `POST {endpoint}/identify`. Le serveur lit le cookie `oknod` et la session, puis crée une preuve `kind: cookies` reprenant les choix courants, maintenant rattachée à l'utilisateur. Rien n'est réécrit.

### Acceptation de documents dans un formulaire
```tsx
<PolicyAcceptance documents={["terms", "privacy"]} mode="checkbox" />
<PolicyAcceptance documents={["privacy"]} mode="implicit" />
<PolicyAcceptance documents={["newsletter"]} mode="checkbox" optional />
```
- `checkbox` : une case obligatoire, conseillée pour les CGU.
- `implicit` : le texte « En continuant, vous acceptez… » avec des liens. Il convient pour *informer* de la politique de confidentialité, et il est refusé pour les documents `marketing`.
- Le composant ajoute un champ caché `oknod_acceptance` (un jeton). Le backend de l'app appelle **`oknod.recordAcceptance(request, token)`** pendant le traitement de l'inscription, une fois l'utilisateur créé. La preuve est donc créée côté serveur, dans la même requête, avec le vrai id de l'utilisateur.
- Si l'app a besoin du consentement en dehors d'un formulaire, il existe aussi `POST {endpoint}/accept`.

### Endpoints de `@oknod/server`
```ts
const oknod = createOknodServer({ config, storage, secret: process.env.OKNOD_SECRET, getSubject })
// oknod.handler: (Request) => Promise<Response>
```
- `POST /consent` : choix de cookies.
- `POST /identify` : rattachement.
- `POST /accept` : acceptation de document.
- `POST /withdraw` : retrait d'une acceptation de document `marketing`. Cela crée une preuve `action: withdraw`, et `latest()` en tient compte. Les documents `legal` ne se « retirent » pas : l'utilisateur supprime son compte.
- `GET /keys` : clés publiques de vérification.
- `GET /me/proofs` : preuves de l'utilisateur courant, pour le droit d'accès RGPD. Accessible seulement si `getSubject` renvoie un utilisateur.
- Helpers : `oknod.recordAcceptance()`, `oknod.verify(proof)` et `oknod.latest(subjectId, documentId)` (« l'utilisateur a-t-il accepté la dernière version des CGU ? »).

### Interface de stockage
```ts
interface OknodStorage {
  insert(proof: Proof): Promise<void>
  list(query: { subjectId: string; documentId?: string; limit?: number }): Promise<Proof[]>
}
```
Les adaptateurs Prisma, Drizzle et Convex l'implémentent. Le README montre un adaptateur fait main en une vingtaine de lignes. Chaque adaptateur fournit le schéma à copier (modèle Prisma, tables Drizzle, schéma Convex) avec les index `(subjectId, documentId, createdAt)`.

## 10. Widgets (`@oknod/widgets`)

| Élément | Description | Comportement natif |
|---|---|---|
| `<oknod-banner variant="banner">` | bande en haut ou en bas, non modale | `<section>` fixe, pas de vol de focus |
| `<oknod-banner variant="corner">` | carte compacte en bas à gauche ou à droite, non modale | `<section>` fixe, pas de vol de focus |
| `<oknod-banner variant="modal">` | fenêtre centrée, modale (focus piégé) | `<dialog>` + `showModal()` |
| `<oknod-preferences>` | une catégorie par ligne avec un interrupteur, et le détail des services dépliable | `<dialog>`, `<input type="checkbox" role="switch">`, `<details>` |
| `<oknod-trigger>` | petit bouton flottant pour rouvrir | `<button>` + info-bulle CSS |
| `<oknod-policy-acceptance>` | case ou texte implicite avec liens | `<input type="checkbox">` |

- **Thème :** des variables `--oknod-*` qui reprennent les variables de l'application si elles existent (convention shadcn : `--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--radius`), sinon des valeurs neutres. Le mode sombre suit `prefers-color-scheme` ou une classe `.dark` sur `html`. Les custom properties traversent le shadow DOM, donc le thème s'applique.
- **Accessibilité :** navigation complète au clavier, labels ARIA, contraste AA, `prefers-reduced-motion` respecté. Le bandeau non modal ne vole pas le focus au chargement.
- **Performance :** les widgets sont chargés en différé, et le bandeau est positionné en `fixed` pour éviter tout layout shift.
- **Éléments natifs, pas de UI SDK (décision du plan 3) :** le runtime du UI SDK pèse environ 25 Ko gzip par module (mesuré avec `packages/widgets/scripts/measure-uisdk.ts` : dialog 60 980 o, switch 25 363 o, checkbox 28 982 o, collapsible 26 201 o), contre un budget de 20 Ko pour l'ensemble. Plusieurs modules échouaient en plus sous happy-dom. Les widgets utilisent donc `<dialog>`, `<details>` et des cases à cocher natives. Mesuré par `packages/widgets/test/size.test.ts` : cœur + widgets = 11 873 o gzip (plafond 20 480 o ; le plafond dur de 25 600 o n'est pas utilisé). `@oknod/core` seul : 3 586 o.
- **Design :** le style final est fait dans Claude Design. Le propriétaire choisit les variantes avant l'intégration. Des captures des variantes retenues vont dans le README.

Le wrapper React (`@oknod/react`) expose `<CookieBanner />`, `<CookiePreferences />`, `<ConsentTrigger />`, `<PolicyAcceptance />` et `<ConsentGate />`, avec des props typées.

## 11. CLI de détection (`oknod`)

```
npx oknod init                 # crée oknod.json et propose OKNOD_SECRET
npx oknod scan [url]           # détecte et propose les ajouts
npx oknod scan [url] --check   # pour la CI : code 1 s'il y a des écarts
npx oknod docs hash            # calcule les empreintes des documents
```

Étapes de `scan` :
1. **Lecture du code :** `package.json` et imports, comparés à une liste de paquets connus (`@vercel/analytics`, `posthog-js`, `@sentry/*`, `react-ga4`, pixel Meta, Hotjar…).
2. **Visite du site :** avec Playwright. Si Playwright est absent, la commande propose de l'installer. Elle parcourt les liens du même domaine (20 pages par défaut, `--pages`) **en deux passes** :
   - **Passe 1, sans consentement :** tout cookie ou script tiers non nécessaire est une **infraction**, signalée en rouge.
   - **Passe 2, après « Tout accepter » :** c'est l'inventaire complet (cookies, `localStorage`, `sessionStorage`, domaines des scripts tiers).
3. **Identification :** avec la copie embarquée de l'Open Cookie Database (nom ou motif → service, catégorie, durée). Ce qui n'est pas reconnu est marqué « à compléter ».
4. **Proposition :** une liste à cocher des nouveaux éléments. Ce qui est coché est ajouté à `oknod.json`. Les éléments déclarés mais plus jamais vus sont signalés, sans être supprimés automatiquement.

`--check` ne pose aucune question. Il sort en code 1 s'il trouve une infraction ou un élément non déclaré. L'exemple de workflow GitHub Actions dans le README le lance chaque semaine et à chaque déploiement sur le staging.

## 12. Qualité et livraison

- Tests : `bun test` pour core et server (signature, vérification, falsification détectée, expiration, changement de version), et Playwright pour les widgets et les exemples (aucun traceur avant consentement, refus aussi accessible qu'acceptation, clavier).
- Un contrôle de poids en CI (`size-limit`) avec les budgets du §5.
- Versions et changelog avec Changesets, publication npm sous le scope `@oknod`.
- Un README avec installation par framework, captures des widgets, schéma d'une preuve, FAQ juridique (« ceci n'est pas un avis juridique »), et le NOTICE pour l'Open Cookie Database.

## 13. Feuille de route

**Ordre :** core, server, adaptateurs et CLI n'ont pas besoin du design et démarrent tout de suite. En parallèle, **Claude** dessine les variantes de widgets dans Claude Design. Le propriétaire choisit et demande des corrections, puis Claude intègre. Le design est figé, mais il s'adapte au thème de l'application hôte (variables CSS, mode sombre). Les widgets sont d'abord développés avec un style neutre (comportement, accessibilité, thème), puis habillés selon le design choisi. Les captures du README sont faites à la fin.

- **v0.1** : core, widgets, react, server (Next, TanStack Start, Elysia), adaptateurs Prisma et Drizzle, CLI `init`/`scan`/`docs hash`, exemples Next et TanStack Start.
- **v0.2** : `@oknod/nest`, `@oknod/convex`, `scan --check` et workflow CI, exemples Elysia et Nest.
- **Plus tard, si le besoin se confirme** : contenus intégrés bloqués avec placeholder (YouTube, Maps), wrappers Vue et Svelte, blocage automatique optionnel en production.

## 14. Laissé au builder

- L'outil de build des paquets (tsdown, tsup…) et l'organisation interne des fichiers.
- Le format exact du JSON canonique signé, à condition qu'il soit stable et documenté.
- Le jeton `oknod_acceptance` du §9 : son format, et la façon de le lier à la requête (par exemple un HMAC court avec expiration).
- Le choix des comportements UI SDK précis pour chaque widget, après lecture de `ui-sdk.dev/docs` (les docs sont aussi fournies dans le paquet, `docs/llms.txt`).
- La liste exacte des paquets connus pour la lecture du code.
- La fréquence de mise à jour de la copie de l'Open Cookie Database (au minimum à chaque version mineure).

## 15. Décisions prises par Claude (à vérifier par le propriétaire)

- Le nom `oknod`, choisi par le propriétaire. Le scope npm `@oknod` est **à réserver**.
- Le dépôt dans `open-source/oknod/`, en monorepo Bun.
- La config en **JSON** (`oknod.json`) plutôt qu'en TypeScript, pour que la CLI puisse la modifier.
- Les widgets en **Web Components** avec un wrapper React, plutôt que deux implémentations.
- Le consentement stocké dans un **cookie** first-party plutôt que dans `localStorage`, pour le SSR.
- L'IP désactivée par défaut dans les preuves.
- Pas d'IAB TCF ni de blocage automatique en production en v1.
- La licence MIT.
- Une signature **Ed25519** vérifiable par tous plutôt qu'un HMAC.
- Le choix du visiteur s'applique même si l'envoi de la preuve échoue, et un site sans backend reste pris en charge (sans preuve).
- React 19 seulement.
- Des documents de type `legal` ou `marketing`, avec un retrait possible pour `marketing`.
- Les widgets développés avec un style neutre pendant que le design se fait dans Claude Design.
