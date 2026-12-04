# Plan 3 : points reportés

Points relevés pendant les revues du plan 3 (widgets, React, guide pour agents) et volontairement laissés pour plus tard.

## À corriger en premier (petits, mais visibles)
- `packages/server/src/handler.ts` (~193) : le message d'erreur de `checkAcceptance` conseille `<oknod-policy document="…">`, alors que l'élément s'appelle `<oknod-policy-acceptance documents="…">`.
- Exemples d'inscription : passer `{ cause: e }` aux `new Error("Accept the terms…")`, sinon le message `[oknod]` d'origine est perdu.
- `integrate.md` (~396) : « le compte n'est jamais créé sans ses preuves » est trop fort. Si l'écriture en base échoue pendant `recordAcceptance` après `createUser`, il n'y a pas de retour arrière.
- Docs :
  - importer `OknodVersionMismatch` dans les exemples du README racine et du README des widgets ;
  - un commentaire déplacé dans `widgets/README.md` (~127) ;
  - une répétition dans `README.md` (~224) ;
  - `modalBody*` ne contient pas `{months}`, contrairement à ce qu'indique `widgets/README.md` (~185).
- Mode implicite de `<oknod-policy-acceptance>` : la règle `.ok-root p { color: var(--ok-muted) }` empêche encore le texte de prendre la couleur du formulaire hôte.

## Avant la première publication npm
- CSP stricte : exporter une feuille de style (`@oknod/widgets/styles.css`) ou accepter un nonce. Les modèles en `innerHTML` posent aussi problème avec Trusted Types.
- Faire pointer les liens `blob/main` de la doc vers un tag de version.
- `require(esm)` (condition `default`) : indiquer la version de Node minimale (20.19 / 22.12).

## Plus tard
- Durée affichée : de 1 à 44 jours, la bannière affiche « 1 mois ». En dessous de 30 jours, il faudrait afficher des jours.
- Infobulle du bouton de réouverture :
  - Échap ne la ferme que si le bouton a le focus, pas au survol seul (WCAG 1.4.13) ;
  - passer de `mouseout` à `mouseleave` ;
  - mettre à jour le thème après un passage clair/sombre.
- `openPreferences()` : l'avertissement peut se déclencher à tort si un lien est cliqué avant l'insertion différée par `mountWidgets`.
- Si l'élément actif est retiré, un doublon resté sur la page ne prend pas le relais.
- Format C sans aucune catégorie facultative : afficher seulement un bouton « OK ».
- Le test unitaire du `FormData` avec des champs désactivés ne prouve rien sous happy-dom, qui ne déclenche pas `formdata`. Seul le test e2e dans Chromium est probant.
- Le React ne lit pas le consentement côté serveur (pas de cookie transmis au provider).
- e2e jamais lancés sous Linux, macOS, Safari ni Firefox. Il faut une matrice CI (plan 4).
