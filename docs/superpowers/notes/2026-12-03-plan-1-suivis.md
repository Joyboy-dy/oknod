# Plan 1 : points reportés

Points relevés pendant les revues du plan 1 et volontairement laissés pour plus tard. Chacun indique quand le traiter.

## Avant la première publication npm
- Réserver le scope npm `@oknod`.
- Ajouter `engines` (Node ≥ 22, Bun) dans chaque paquet publié.
- `packages/core/schema.json` : `$id` pointe vers `https://oknod.dev` (domaine non possédé). Utiliser l'URL unpkg prévue dans la spec (§6).
- Ajouter une condition d'export `default`/`require` (nécessaire pour NestJS et Jest).

## Plan 2 (CLI)
- `oknod init` doit générer la paire de clés (aujourd'hui `generateKeyPair()` à la main).
- La surveillance de dev n'observe pas `localStorage` (la spec le demande).

## Plan 3 (widgets, React)
- [x] Le sender jette les réponses 429/408 au lieu de les réessayer : réessayer sur 429. (traité dans le plan 3)
- [x] `enqueue` (retrait + rechargement) démarre à `attempts: 1` et perd la preuve en silence si `sessionStorage` lève une erreur : se rabattre sur un envoi direct. (traité dans le plan 3)
- [x] Un abonné qui lève une erreur empêche les suivants d'être appelés et fait échouer `set()` : isoler chaque callback. (traité dans le plan 3)
- [x] Le provider React doit éviter un double `init()` en StrictMode (deux `flush()` concurrents peuvent doubler une preuve). (traité dans le plan 3)
- [x] Les widgets appellent `oknod.acceptAll("banner")` / `set(c, "preferences")` pour que la preuve porte la bonne méthode. (traité dans le plan 3)
- [x] README : avertir qu'une politique CORS avec credentials sur le chemin oknod annule la protection CSRF (415 hors `application/json`). (traité dans le plan 3)
- [x] README : exemple d'inscription (commentaire « terms and privacy » alors que le jeton ne contient que `terms`, variable `body` non définie) ; `endpoint: "/"` désactive les preuves, il faut une origine complète pour un montage à la racine. (traité dans le plan 3)

## Plan 4 (Nest, Convex, CI)
- Matrice CI : Node 22, runtimes edge (Ed25519, import dynamique `node:fs`), vraie base PostgreSQL/MySQL, vrai client Prisma (seul un faux client est testé).
- Les `.d.ts` du cœur référencent `Document`/`ParentNode` : gênant pour un consommateur serveur sans lib DOM et `skipLibCheck: false`.

## Peut attendre (qualité des tests et petits durcissements)
- Contrat de stockage : aucun cas avec deux `createdAt` égaux, donc le départage par `id` n'est testé pour aucun adaptateur.
- Validation de config : une entrée non-objet, `categories` absent ou un service `null` lèvent `TypeError` au lieu de `OknodConfigError` ; les clés inconnues passent ; `services[].id` sans longueur minimale.
- Cookie : un jeton nu `oknodX` (sans `=`) passe le test de nom ; un `t` dans le futur n'expire jamais ; pas de test des attributs `Secure`/`Max-Age`.
- Suppression de cookies : un nom d'hôte terminé par un point produit `Domain=.com.` ; chemin IPv6 non testé ; ajouter `Expires=Thu, 01 Jan 1970 00:00:00 GMT`.
- `truncateIp` : la forme hexadécimale `::ffff:cb00:7105` tombe dans le compartiment `0:0:0::`.
- Le test d'index Drizzle ne crée pas l'index `oknod_proofs_subject_doc_created`.
- Historique : le commit `04b8a86` contient à la fois un correctif du cœur et les premiers fichiers serveur (deux agents en parallèle). Un squash à la fusion le rendra invisible.
