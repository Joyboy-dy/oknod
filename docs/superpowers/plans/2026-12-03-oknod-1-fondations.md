# oknod, plan 1 : fondations (core, server, stockage)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** livrer `@oknod/core` (consentement côté navigateur), `@oknod/server` (preuves signées Ed25519 et handler HTTP), `@oknod/prisma` et `@oknod/drizzle`, testés et utilisables sans les widgets.

**Architecture:** un monorepo Bun. `core` n'a aucune dépendance et tourne dans le navigateur. `server` utilise uniquement Web Crypto et l'API `Request`/`Response`. Les adaptateurs implémentent l'interface `OknodStorage` de `server` et passent la même suite de tests de contrat.

**Tech Stack:** Bun 1.3 (workspaces, `bun test`), TypeScript, tsdown (build ESM et d.ts), happy-dom (tests DOM), drizzle-orm (avec `bun:sqlite` pour les tests), @prisma/client (adaptateur testé avec un faux client).

**Spec:** `docs/superpowers/specs/2026-12-03-oknod-design.md`

**Plans suivants (hors de ce plan) :** 2. CLI (`init`, `scan`, `verify`, `docs hash`) ; 3. design Claude Design, puis `@oknod/widgets` et `@oknod/react` ; 4. `@oknod/nest`, `@oknod/convex`, exemples et CI.

## Global Constraints

- Licence MIT, ESM seulement, Node 22+ et Bun, compatible edge (pas de `node:` dans `core` ni dans `server`).
- `@oknod/core` fait **5 ko gzip au maximum** et n'a aucune dépendance.
- Nom du cookie : `oknod`. `SameSite=Lax`, `Secure` en HTTPS, `Path=/`.
- `consentMaxAgeDays` vaut 390 par défaut, avec un maximum de 395.
- Catégories : `necessary` (toujours `true`, verrouillée), puis des catégories libres. Par défaut, toutes valent `false`.
- Le serveur fixe `createdAt`, `documentHash` et le sujet. Un `userId` envoyé par le client est toujours ignoré.
- Corps des requêtes : 4 ko au maximum (4096 octets).
- Signature : Ed25519 du JSON canonique. Clé privée dans `OKNOD_SIGNING_KEY` (PKCS8 encodé en base64).
- Les preuves sont en ajout seul : aucune API de mise à jour ni de suppression.
- L'IP n'est jamais stockée par défaut.
- Un document `type: "marketing"` refuse `method: "implicit_continue"`.

## Review Focus

1. **Cookie `oknod` corrompu ou d'une ancienne version :** il doit être traité comme absent (bandeau réaffiché), sans exception. → test dans la tâche 3.
2. **`cookiePolicyVersion` modifiée après un consentement :** le consentement redevient « inconnu » et tout est bloqué à nouveau. → test dans la tâche 3.
3. **Version de document différente de celle déclarée** (cache ancien ou formulaire ouvert avant une mise à jour) : le serveur répond 409, sans écrire de preuve. → test dans la tâche 8.
4. **Preuve modifiée d'un seul champ** (par exemple `choices.analytics` passé à `true`) : `verify` renvoie `false`. → test dans la tâche 6.
5. **Serveur indisponible au moment du choix :** le choix s'applique quand même, et la preuve est renvoyée au chargement suivant. → test dans la tâche 5.

---

## Structure des fichiers

```
oknod/
  package.json            workspaces, scripts check/test/build
  tsconfig.base.json
  biome.json
  LICENSE                 MIT
  packages/
    core/
      src/config.ts       types OknodConfig + normalizeConfig()
      src/cookie.ts       encodage/lecture du cookie oknod
      src/state.ts        createConsentStore() : état, événements, expiration
      src/gate.ts         activation des <script type="text/plain" data-oknod>
      src/gcm.ts          Google Consent Mode v2
      src/sender.ts       envoi des preuves + file d'attente
      src/uuid.ts         uuidv7()
      src/index.ts        oknod.init() et API publique
      src/server.ts       readConsent(cookieHeader), sans DOM
      src/dev.ts          surveillance en développement
      schema.json         JSON Schema de oknod.json
      test/*.test.ts
    server/
      src/types.ts        Proof, OknodStorage, ProofInput
      src/canonical.ts    canonicalJson()
      src/keys.ts         generateKeyPair(), importPrivateKey(), keyIdOf()
      src/sign.ts         signProof(), verifyProof()
      src/documents.ts    hashDocuments()
      src/memory.ts       memoryStorage()
      src/handler.ts      createOknodServer()
      src/testing.ts      runStorageContract()
      src/index.ts
      test/*.test.ts
    prisma/  src/index.ts, schema.prisma, test/
    drizzle/ src/{pg,mysql,sqlite}.ts, src/index.ts, test/
```

---

### Task 1 : socle du monorepo

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `biome.json`, `LICENSE`, `.gitignore`, `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/src/index.ts`, `packages/core/test/smoke.test.ts`

**Interfaces:**
- Produces: scripts racine `bun run check` (biome + `tsc --noEmit` dans chaque paquet), `bun test`, `bun run build` (tsdown dans chaque paquet). Chaque paquet `@oknod/*` est `"type": "module"`, avec `exports` `"."` vers `dist/index.js` et `dist/index.d.ts`, et `version` `0.0.0`.

- [ ] **Step 1 :** `git init` dans `oknod/`, avec une branche `main`. Le `.gitignore` contient `node_modules`, `dist`, `*.db` et `.env*`.
- [ ] **Step 2 :** créer les fichiers racine. Les workspaces sont `packages/*`. Dev-dependencies : `typescript`, `tsdown`, `@biomejs/biome`, `happy-dom`, `@happy-dom/global-registrator`. Licence MIT, année 2026, titulaire « oknod contributors ».
- [ ] **Step 3 :** écrire un test de fumée `expect(typeof (await import("../src/index.ts"))).toBe("object")`.
- [ ] **Step 4 :** lancer `bun install && bun test && bun run check`. Attendu : 1 test réussi et aucune erreur.
- [ ] **Step 5 :** commit `chore: monorepo scaffold`.

---

### Task 2 : configuration et JSON Schema

**Files:**
- Create: `packages/core/src/config.ts`, `packages/core/schema.json`
- Test: `packages/core/test/config.test.ts`

**Interfaces:**
- Produces :
```ts
export type DocumentType = "legal" | "marketing"
export interface OknodDocument { version: string; type?: DocumentType; url?: string; source?: string; text?: string }
export interface OknodService { id: string; category: string; cookies?: string[]; googleConsentMode?: GcmSignal[] }
export type GcmSignal = "ad_storage" | "ad_user_data" | "ad_personalization" | "analytics_storage" | "functionality_storage" | "personalization_storage"
export interface OknodConfig {
  endpoint?: string; locale?: "fr" | "en"; privacyPolicyUrl?: string
  cookiePolicyVersion: string; consentMaxAgeDays?: number
  widget?: { variant: "banner" | "corner" | "modal"; position?: string }
  categories: Record<string, { required?: boolean }>
  services?: OknodService[]; documents?: Record<string, OknodDocument>
  texts?: Record<string, string>; reloadOnWithdraw?: boolean
}
export interface NormalizedConfig extends Required<Pick<OknodConfig, "cookiePolicyVersion" | "consentMaxAgeDays" | "locale">> {
  /* + les autres champs, avec `necessary` ajouté s'il manque */ }
export function normalizeConfig(input: OknodConfig): NormalizedConfig // lève OknodConfigError
export class OknodConfigError extends Error {}
```

- [ ] **Step 1 :** écrire les tests :
  - `normalizeConfig({cookiePolicyVersion:"1", categories:{analytics:{}}})` ajoute `necessary: {required:true}`, et `consentMaxAgeDays === 390` et `locale === "fr"` par défaut.
  - `consentMaxAgeDays: 396` lève `OknodConfigError`.
  - Un service dont la `category` n'est pas déclarée lève une erreur.
  - Un document sans `version` lève une erreur.
  - `schema.json` se parse, et `required` contient `cookiePolicyVersion` et `categories`.
- [ ] **Step 2 :** lancer `bun test packages/core/test/config.test.ts`. Attendu : FAIL.
- [ ] **Step 3 :** implémenter `normalizeConfig`, avec des vérifications écrites à la main (pas de bibliothèque de validation), et écrire `schema.json` (draft 2020-12) qui reflète les types ci-dessus.
- [ ] **Step 4 :** relancer le test. Attendu : PASS.
- [ ] **Step 5 :** commit `feat(core): config normalization and JSON schema`.

---

### Task 3 : cookie et état du consentement

**Files:**
- Create: `packages/core/src/cookie.ts`, `packages/core/src/uuid.ts`, `packages/core/src/state.ts`, `packages/core/src/server.ts`
- Test: `packages/core/test/state.test.ts`, `packages/core/test/cookie.test.ts`

**Interfaces:**
- Consumes: `NormalizedConfig` (tâche 2).
- Produces :
```ts
export interface StoredConsent { v: 1; id: string; c: Record<string, boolean>; p: string; t: number } // t = secondes epoch
export function encodeConsent(s: StoredConsent): string        // base64url(JSON)
export function decodeConsent(raw: string | undefined): StoredConsent | null // null si invalide, quelle que soit l'erreur
export function readConsent(cookieHeader: string | null, config: NormalizedConfig, now?: number): StoredConsent | null // dans server.ts : null si expiré ou si la version de politique diffère
export function uuidv7(): string
export type ConsentStatus = "unknown" | "decided"
export interface ConsentStore {
  status(): ConsentStatus
  get(): Record<string, boolean>            // toutes les catégories ; seule necessary vaut true si unknown
  anonymousId(): string
  set(choices: Record<string, boolean>, action: "accept_all" | "reject_all" | "custom", method: "banner" | "preferences" | "api"): void
  acceptAll(method?): void; rejectAll(method?): void
  on(event: "change", cb: (c: Record<string, boolean>, action: string, method: string) => void): () => void
}
export function createConsentStore(config: NormalizedConfig, doc?: Document): ConsentStore
```

- [ ] **Step 1 :** écrire les tests (avec happy-dom enregistré via `@happy-dom/global-registrator` dans un preload `bunfig.toml`) :
  - `decodeConsent("pas-du-base64")`, `decodeConsent(encode({...v:2}))` et `decodeConsent(undefined)` renvoient tous `null`.
  - Store neuf : `status()` vaut `"unknown"`, et `get()` vaut `{necessary:true, analytics:false}`.
  - `acceptAll()` écrit le cookie `oknod`, `status()` vaut `"decided"`, et le cookie contient `p === config.cookiePolicyVersion`.
  - `set({necessary:false, analytics:true})` force `necessary` à `true`.
  - Si le cookie existe mais avec `p: "ancienne"`, un nouveau store donne `"unknown"` (**Review Focus 2**).
  - Si le cookie a plus de `consentMaxAgeDays` jours, `"unknown"`.
  - Un cookie corrompu donne `"unknown"`, sans exception (**Review Focus 1**).
  - L'id anonyme est conservé d'un `acceptAll` à un `rejectAll`.
  - `readConsent("a=1; oknod=<valide>", config)` renvoie l'objet, et `readConsent(null, config)` renvoie `null`.
  - `uuidv7()` respecte la forme `/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/`, et deux appels successifs sont triés dans l'ordre.
- [ ] **Step 2 :** lancer les tests. Attendu : FAIL.
- [ ] **Step 3 :** implémenter. Le cookie est écrit par `document.cookie` avec `Max-Age = consentMaxAgeDays*86400` et `Secure` si `location.protocol === "https:"`. `uuidv7` : les 48 bits de `Date.now()` puis des octets de `crypto.getRandomValues`.
- [ ] **Step 4 :** relancer les tests. Attendu : PASS.
- [ ] **Step 5 :** commit `feat(core): consent cookie and store`.

---

### Task 4 : blocage des scripts, suppression des cookies et Google Consent Mode

**Files:**
- Create: `packages/core/src/gate.ts`, `packages/core/src/gcm.ts`
- Test: `packages/core/test/gate.test.ts`, `packages/core/test/gcm.test.ts`

**Interfaces:**
- Consumes: `ConsentStore` (tâche 3).
- Produces :
```ts
export function activateScripts(granted: Record<string, boolean>, root?: ParentNode): number // nombre de scripts activés
export function onCategory(store: ConsentStore, category: string, cb: () => void): () => void
export function deleteCookies(patterns: string[], doc?: Document): void // gère le joker final "_ga_*"
export function gcmDefaultSnippet(): string // snippet inline à placer avant gtag
export function gcmUpdate(granted: Record<string, boolean>, services: OknodService[]): Record<GcmSignal, "granted" | "denied">
```

- [ ] **Step 1 :** écrire les tests :
  - Le DOM contient `<script type="text/plain" data-oknod="analytics">window.__a=1</script>`. Avec `activateScripts({analytics:false})`, `window.__a` reste indéfini. Avec `activateScripts({analytics:true})`, le script est remplacé par un `<script>` exécutable, qui garde ses attributs `src`, `async` et `defer`. Un second appel ne réactive rien et renvoie 0.
  - `onCategory` appelle le callback immédiatement si la catégorie est déjà accordée, et une seule fois sinon, au moment où elle est accordée.
  - `deleteCookies(["_ga","_ga_*"])` supprime `_ga` et `_ga_ABC`, et garde `oknod` et `session`.
  - `gcmUpdate({analytics:true, marketing:false}, [{id:"ga",category:"analytics",googleConsentMode:["analytics_storage"]},{id:"ads",category:"marketing",googleConsentMode:["ad_storage","ad_user_data","ad_personalization"]}])` renvoie `analytics_storage:"granted"`, `ad_storage:"denied"`, `ad_user_data:"denied"`, `ad_personalization:"denied"`.
  - `gcmDefaultSnippet()` contient `'consent','default'` et `"denied"` pour les quatre signaux principaux.
- [ ] **Step 2 :** lancer les tests. Attendu : FAIL.
- [ ] **Step 3 :** implémenter. La suppression d'un cookie se fait en l'écrivant avec `Max-Age=0` sur `Path=/`, une fois sans domaine et une fois avec le domaine `location.hostname` précédé d'un point.
- [ ] **Step 4 :** relancer les tests. Attendu : PASS.
- [ ] **Step 5 :** commit `feat(core): script gating, cookie cleanup, consent mode v2`.

---

### Task 5 : envoi des preuves, API publique, surveillance de dev, budget de poids

**Files:**
- Create: `packages/core/src/sender.ts`, `packages/core/src/dev.ts`
- Modify: `packages/core/src/index.ts`, `packages/core/package.json` (exports `"."`, `"./server"`, `"./dev"`, `"./schema.json"`)
- Test: `packages/core/test/sender.test.ts`, `packages/core/test/api.test.ts`, `packages/core/test/size.test.ts`

**Interfaces:**
- Consumes: tâches 2 à 4.
- Produces :
```ts
// corps envoyé à POST {endpoint}/consent — même forme côté serveur (tâche 8)
export interface ConsentPayload { anonymousId: string; action: "accept_all"|"reject_all"|"custom"; method: "banner"|"preferences"|"api"; choices: Record<string, boolean>; policyVersion: string; locale: string }
export function createSender(endpoint: string | undefined, fetchImpl?: typeof fetch): { send(p: ConsentPayload): Promise<void>; flush(): Promise<void> }
export interface Oknod {
  getConsent(): Record<string, boolean>; status(): ConsentStatus
  acceptAll(): void; rejectAll(): void; set(c: Record<string, boolean>): void
  on(categoryOrChange: string, cb: (...a: any[]) => void): () => void
  openPreferences(): void            // émet l'événement "open-preferences" ; les widgets (plan 3) l'écoutent
  identify(): Promise<void>          // POST {endpoint}/identify, credentials: "include"
}
export function init(config: OknodConfig): Oknod
export function startDevWatch(config: NormalizedConfig, intervalMs?: number): () => void // depuis "@oknod/core/dev"
```

- [ ] **Step 1 :** écrire les tests :
  - Le sender, avec un `fetch` qui renvoie 500, met la preuve en file dans `sessionStorage` (clé `oknod:queue`). Un `flush()` avec un `fetch` qui renvoie 200 vide la file. Après 3 échecs, la preuve est abandonnée et `console.warn` est appelé une fois (**Review Focus 5**).
  - Sans `endpoint`, `send` ne fait aucun appel, et `init` émet un seul `console.info` qui signale l'absence de preuve.
  - `init(config).acceptAll()` met à jour le cookie immédiatement, même si le `fetch` est rejeté, active les scripts `analytics` et appelle `gtag("consent","update",…)` si `window.gtag` existe.
  - Passer de `analytics:true` à `false` appelle `deleteCookies` avec les cookies des services `analytics`, et `location.reload` seulement si `reloadOnWithdraw`.
  - `init` appelle `flush()` au démarrage.
  - `startDevWatch` : après l'ajout d'un cookie `_hj` non déclaré, `console.warn` mentionne `_hj` et `npx oknod scan`, une seule fois par nom.
  - Taille : `Bun.build({entrypoints:["packages/core/src/index.ts"], minify:true})`, puis `Bun.gzipSync`, donne une sortie de 5120 octets ou moins.
- [ ] **Step 2 :** lancer les tests. Attendu : FAIL.
- [ ] **Step 3 :** implémenter. L'envoi utilise `fetch(…, {method:"POST", keepalive:true, credentials:"include", headers:{"content-type":"application/json"}})`. `dev.ts` sonde `document.cookie` (1 s par défaut) et observe les `<script>` ajoutés avec `MutationObserver`. `index.ts` n'importe jamais `dev.ts`.
- [ ] **Step 4 :** lancer `bun test packages/core`. Attendu : tout passe.
- [ ] **Step 5 :** commit `feat(core): proof sender, public API, dev watcher`.

---

### Task 6 : types, JSON canonique, clés et signature

**Files:**
- Create: `packages/server/package.json`, `packages/server/src/{types,canonical,keys,sign,index}.ts`
- Test: `packages/server/test/sign.test.ts`

**Interfaces:**
- Produces :
```ts
export interface Proof {
  id: string; kind: "cookies" | "document"; subjectId: string; subjectType: "user" | "anonymous"
  documentId: string; documentVersion: string; documentHash: string | null
  action: "accept_all" | "reject_all" | "custom" | "withdraw" | "accept"
  choices: Record<string, boolean> | null
  method: "banner" | "preferences" | "checkbox" | "implicit_continue" | "api"
  locale: string | null; userAgent: string | null; ipHash: string | null
  createdAt: string /* ISO 8601 UTC */; keyId: string; signature: string /* base64url */
}
export type UnsignedProof = Omit<Proof, "keyId" | "signature">
export function canonicalJson(value: unknown): string
export interface SigningKey { keyId: string; privateKey: CryptoKey; publicKeySpki: string /* base64 */ }
export function generateKeyPair(): Promise<{ privateKeyPkcs8: string; publicKeySpki: string; keyId: string }>
export function importSigningKey(pkcs8Base64: string): Promise<SigningKey>
export function keyIdOf(spkiBase64: string): Promise<string> // 16 premiers caractères hex de SHA-256(spki)
export function signProof(p: UnsignedProof, key: SigningKey): Promise<Proof>
export function verifyProof(p: Proof, publicKeys: Record<string, string /* spki base64 */>): Promise<boolean>
```

- [ ] **Step 1 :** écrire les tests :
  - `canonicalJson({b:1,a:{d:[2,{f:1,e:0}],c:null}})` vaut `'{"a":{"c":null,"d":[2,{"e":0,"f":1}]},"b":1}'`. Les `undefined` sont omis.
  - `generateKeyPair` → `importSigningKey` → `signProof`, puis `verifyProof(proof, {[keyId]: spki})` renvoie `true`.
  - Si on modifie `choices.analytics`, `createdAt` ou `subjectId`, la vérification renvoie `false` (**Review Focus 4**).
  - Un `keyId` inconnu donne `false`, sans exception.
  - La signature couvre tous les champs sauf `signature` (`keyId` compris).
- [ ] **Step 2 :** lancer les tests. Attendu : FAIL.
- [ ] **Step 3 :** implémenter avec `crypto.subtle` et `{name:"Ed25519"}`. `canonicalJson` trie les clés récursivement.
- [ ] **Step 4 :** relancer les tests. Attendu : PASS.
- [ ] **Step 5 :** commit `feat(server): canonical JSON and Ed25519 proof signing`.

---

### Task 7 : empreintes des documents, stockage mémoire et suite de contrat

**Files:**
- Create: `packages/server/src/documents.ts`, `packages/server/src/memory.ts`, `packages/server/src/testing.ts` (export `"./testing"`)
- Test: `packages/server/test/documents.test.ts`, `packages/server/test/memory.test.ts`

**Interfaces:**
- Consumes: `Proof` (tâche 6), `OknodConfig` (`@oknod/core`).
- Produces :
```ts
export interface OknodStorage {
  insert(proof: Proof): Promise<void>
  list(q: { subjectId: string; documentId?: string; limit?: number }): Promise<Proof[]> // plus récente d'abord ; limit par défaut 100
}
export function hashDocuments(docs: Record<string, OknodDocument>, readFile?: (path: string) => Promise<string>): Promise<Record<string, string | null>>
// SHA-256 hex de `text`, sinon du contenu de `source`, sinon null (URL seule). Les fins de ligne sont normalisées en \n avant le calcul.
export function memoryStorage(): OknodStorage
export function runStorageContract(name: string, make: () => Promise<OknodStorage>): void // déclare des tests bun:test
```

- [ ] **Step 1 :** écrire les tests :
  - `hashDocuments({a:{version:"1",text:"x\r\ny"}, b:{version:"1",text:"x\ny"}, c:{version:"1",url:"/c"}})` : `a === b`, et `c === null`.
  - `runStorageContract("memory", async () => memoryStorage())`. La suite vérifie : `insert` puis `list({subjectId})` renvoie les preuves de ce sujet seulement, plus récente d'abord ; le filtre `documentId` fonctionne ; `limit` est respecté ; la preuve relue est identique (`toEqual`) à celle insérée, `choices` compris, et `verifyProof` réussit toujours.
- [ ] **Step 2 :** lancer les tests. Attendu : FAIL.
- [ ] **Step 3 :** implémenter. `readFile` vaut par défaut `(p) => Bun.file(p).text()` s'il existe, sinon `import("node:fs/promises")` chargé dynamiquement.
- [ ] **Step 4 :** relancer les tests. Attendu : PASS.
- [ ] **Step 5 :** commit `feat(server): document hashing, memory storage, storage contract`.

---

### Task 8 : handler HTTP et API serveur

**Files:**
- Create: `packages/server/src/handler.ts`
- Modify: `packages/server/src/index.ts`
- Test: `packages/server/test/handler.test.ts`

**Interfaces:**
- Consumes: tâches 6 et 7, `ConsentPayload` et `readConsent` de `@oknod/core` / `@oknod/core/server`.
- Produces :
```ts
export interface OknodServerOptions {
  config: OknodConfig; storage: OknodStorage
  signingKey: string                       // PKCS8 base64 (OKNOD_SIGNING_KEY)
  previousPublicKeys?: Record<string, string> // pour vérifier après une rotation de clé
  basePath?: string                        // défaut "/api/oknod"
  getSubject?: (req: Request) => Promise<string | null> | string | null // id de l'utilisateur connecté
  rateLimit?: (req: Request) => Promise<boolean> | boolean // false → 429
  hashIp?: boolean                         // défaut false
}
export interface OknodServer {
  handler(req: Request): Promise<Response>
  recordAcceptance(args: { subjectId: string; token: string; request?: Request }): Promise<Proof[]>
  latest(subjectId: string, documentId: string): Promise<Proof | null> // ignore les preuves plus anciennes qu'un withdraw
  verify(p: Proof): Promise<boolean>
  publicKeys(): Record<string, string>
}
export function createOknodServer(o: OknodServerOptions): Promise<OknodServer>
// jeton d'acceptation (créé par <PolicyAcceptance> au plan 3) : base64url(JSON {d: [docId, version][], m: "checkbox"|"implicit_continue", l?: string})
export function encodeAcceptanceToken(t: { d: [string, string][]; m: "checkbox" | "implicit_continue"; l?: string }): string
```
Routes (relatives à `basePath`) : `POST /consent`, `POST /identify`, `POST /accept`, `POST /withdraw`, `GET /keys`, `GET /me/proofs`. Toute autre route renvoie 404.

Le jeton n'est pas signé, et c'est voulu : il vient du formulaire du client, comme le reste du corps. Le serveur le valide (documents connus, versions courantes, méthode autorisée), puis signe la preuve.

- [ ] **Step 1 :** écrire les tests, avec `memoryStorage` et une clé générée :
  - `POST /consent` avec un `ConsentPayload` valide renvoie 201. La preuve stockée a `kind:"cookies"`, `documentId:"cookies"`, `documentVersion = cookiePolicyVersion`, un `createdAt` du serveur (le champ `createdAt` envoyé par le client est ignoré), `subjectType:"anonymous"` et `ipHash:null`. Si `getSubject` renvoie `"u1"`, la preuve a `subjectId:"u1"` et `subjectType:"user"`, même si le corps contient `userId:"hacker"`.
  - Un `policyVersion` différent de la config renvoie 409, sans rien stocker (**Review Focus 3**).
  - Un corps de plus de 4096 octets renvoie 413. Un JSON invalide ou une catégorie inconnue renvoie 400. Si `rateLimit` renvoie `false`, 429.
  - `POST /identify` sans session renvoie 401. Avec une session et un cookie `oknod` valide, la réponse est 201 et la preuve est `kind:"cookies"`, `subjectType:"user"`, avec les choix du cookie.
  - `recordAcceptance({subjectId:"u1", token: encodeAcceptanceToken({d:[["terms","3"]], m:"checkbox"})})` crée une preuve `kind:"document"`, `action:"accept"`, avec `documentHash` = l'empreinte de `terms`. Une version `"2"` lève une erreur (`OknodVersionMismatch`). Un document `marketing` avec `m:"implicit_continue"` lève une erreur (`OknodMethodNotAllowed`).
  - `POST /accept` avec une session donne le même résultat que `recordAcceptance`. Sans session, 401.
  - `POST /withdraw {documentId:"newsletter"}` crée `action:"withdraw"`. Ensuite, `latest("u1","newsletter")` renvoie la preuve de retrait. Le retrait d'un document `legal` renvoie 400.
  - `GET /keys` renvoie `{keys:{[keyId]: spki}}`. `GET /me/proofs` renvoie les preuves de l'utilisateur, et 401 sans session.
  - Chaque preuve stockée passe `server.verify`.
- [ ] **Step 2 :** lancer les tests. Attendu : FAIL.
- [ ] **Step 3 :** implémenter. Les empreintes sont calculées une seule fois dans `createOknodServer`. Les erreurs sont renvoyées en JSON `{error: "<code>"}`. `userAgent` vient de l'en-tête de la requête, tronqué à 256 caractères.
- [ ] **Step 4 :** lancer `bun test packages/server`. Attendu : tout passe.
- [ ] **Step 5 :** commit `feat(server): HTTP handler, acceptance, withdraw, keys`.

---

### Task 9 : adaptateur Drizzle

**Files:**
- Create: `packages/drizzle/package.json`, `packages/drizzle/src/{pg,mysql,sqlite,index}.ts`
- Test: `packages/drizzle/test/sqlite.test.ts`

**Interfaces:**
- Consumes: `OknodStorage`, `Proof`, `runStorageContract` (tâche 7).
- Produces : `oknodProofs` (table) exporté depuis `@oknod/drizzle/pg`, `/mysql` et `/sqlite`, et `drizzleStorage(db, table): OknodStorage` depuis `@oknod/drizzle`. Table `oknod_proofs` : une colonne par champ de `Proof`, avec `choices` en JSON, `createdAt` en timestamp et l'index `oknod_proofs_subject_doc_created` sur `(subject_id, document_id, created_at)`.

- [ ] **Step 1 :** écrire `runStorageContract("drizzle-sqlite", …)` avec `drizzle-orm/bun-sqlite` sur `new Database(":memory:")` et la table créée par un `CREATE TABLE` équivalent.
- [ ] **Step 2 :** lancer le test. Attendu : FAIL.
- [ ] **Step 3 :** implémenter les trois tables et `drizzleStorage`. `createdAt` doit revenir en chaîne ISO identique à celle insérée, à la milliseconde près, sinon la signature ne vérifie plus.
- [ ] **Step 4 :** relancer le test. Attendu : PASS.
- [ ] **Step 5 :** commit `feat(drizzle): storage adapter`.

---

### Task 10 : adaptateur Prisma

**Files:**
- Create: `packages/prisma/package.json`, `packages/prisma/src/index.ts`, `packages/prisma/schema.prisma`
- Test: `packages/prisma/test/prisma.test.ts`

**Interfaces:**
- Consumes: idem tâche 9.
- Produces : `prismaStorage(prisma: { oknodProof: { create(a:{data:any}):Promise<any>; findMany(a:any):Promise<any[]> } }): OknodStorage`. `schema.prisma` contient le `model OknodProof` à copier (`@@map("oknod_proofs")`, `choices Json?`, `createdAt DateTime`, `@@index([subjectId, documentId, createdAt])`).

- [ ] **Step 1 :** écrire `runStorageContract("prisma-fake", …)` avec un faux client en mémoire qui reproduit `create` et `findMany` (`where`, `orderBy createdAt desc`, `take`) et renvoie `createdAt` en `Date`, comme le vrai Prisma.
- [ ] **Step 2 :** lancer le test. Attendu : FAIL.
- [ ] **Step 3 :** implémenter la correspondance des champs (`Date` → ISO, `choices` objet ↔ JSON).
- [ ] **Step 4 :** relancer le test. Attendu : PASS.
- [ ] **Step 5 :** commit `feat(prisma): storage adapter`.

---

### Task 11 : README des paquets et vérification complète

**Files:**
- Create: `README.md` (racine), `packages/*/README.md`

- [ ] **Step 1 :** écrire le README racine : ce qu'est oknod, l'état (« plan 1 : core et serveur, widgets à venir »), une installation minimale avec Next.js (route handler `app/api/oknod/[...path]/route.ts` qui exporte `GET` et `POST = (req) => oknod.handler(req)`), le même exemple avec Elysia et avec TanStack Start, un schéma de preuve, la génération de clé (`await generateKeyPair()`, en attendant la CLI du plan 2), et un avertissement « ceci n'est pas un avis juridique ».
- [ ] **Step 2 :** lancer `bun run check && bun test && bun run build`. Attendu : aucune erreur, tous les tests passent, et un `dist/` dans chaque paquet.
- [ ] **Step 3 :** commit `docs: README for core and server`.
