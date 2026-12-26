# comicollec

Base de gestion des tomes parus et à paraître et de sa bibliothèque.

Une appli pour suivre sa collection de BD franco-belges et de comics en version française : les tomes qu'on a, ceux qui manquent, ceux qu'on a lus et les prochaines sorties.

## Comment ça marche

- `index.html` est toute l'appli. La collection est enregistrée dans le navigateur de chaque appareil et ne part nulle part. Le bouton « Sauvegarder ma collection » permet de la copier ailleurs.
- `bnf.js` cherche les tomes parus dans le catalogue de la BnF.
- `data/catalogue.json` est la liste des séries et des histoires complètes. Les tomes sont dans `data/tomes/`, en 256 paquets que l'appli charge au besoin.
- `outils/series.mjs` range les fiches de la BnF en séries. Il écarte les mangas, les intégrales et les coffrets.
- `outils/grandes-series.mjs` donne l'ordre des albums d'Astérix et de Tintin, souvent sans numéro à la BnF.
- Chaque nuit, `.github/workflows/maj.yml` lit les nouvelles fiches des éditeurs de BD et de comics, complète le catalogue et remet l'appli en ligne.
- Une série absente du catalogue peut être ajoutée dans l'appli. Elle est cherchée aussitôt, depuis le navigateur.

Les prochaines sorties se notent à la main : la BnF ne connaît la plupart des tomes qu'autour de leur parution.

## Mettre en ligne

Dans les réglages du dépôt, page « Pages », choisir « GitHub Actions » comme source. Avec un compte GitHub gratuit, le dépôt doit être public.

## Relancer la mise à jour à la main

Avec Node 22, `node outils/maj.mjs 30` relit les fiches des 30 derniers jours. La liste des éditeurs suivis est au début de ce fichier. Les identifiants des séries ne doivent pas changer : les collections enregistrées dans les navigateurs s'en servent.

## Données

Tomes parus : catalogue général de la Bibliothèque nationale de France, sous Licence Ouverte.
