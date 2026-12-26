# comicollec

Base de gestion des tomes parus et à paraître et de sa bibliothèque.

Une appli pour suivre sa collection de BD franco-belges et de comics en version française : les tomes qu'on a, ceux qui manquent, ceux qu'on a lus et les prochaines sorties.

## Comment ça marche

- `index.html` est toute l'appli. La collection est enregistrée dans le navigateur de chaque appareil et ne part nulle part. Le bouton « Sauvegarder ma collection » permet de la copier ailleurs.
- `bnf.js` cherche les tomes parus dans le catalogue de la BnF.
- `data/series.json` contient les séries du catalogue commun. Chaque nuit, `.github/workflows/maj.yml` relance la recherche et remet l'appli en ligne.
- Une série ajoutée dans l'appli est cherchée aussitôt, depuis le navigateur.

Les prochaines sorties se notent à la main : la BnF ne connaît la plupart des tomes qu'autour de leur parution.

## Mettre en ligne

Dans les réglages du dépôt, page « Pages », choisir « GitHub Actions » comme source. Avec un compte GitHub gratuit, le dépôt doit être public.

## Ajouter une série au catalogue commun

Ajouter une entrée dans `data/series.json`, puis lancer `node outils/maj.mjs identifiant-de-la-serie` (Node 22) :

```json
"blacksad": { "name": "Blacksad", "hint": "Guarnido", "kind": "bd" }
```

`hint` est un auteur ou un éditeur, `kind` vaut `bd` ou `comics`, et `alias` peut lister d'autres noms de la série.

## Données

Tomes parus : catalogue général de la Bibliothèque nationale de France, sous Licence Ouverte.
