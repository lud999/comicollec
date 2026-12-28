# comicollec

Base de gestion des tomes parus et à paraître et de sa bibliothèque.

Une appli pour suivre sa collection de BD franco-belges et de comics en version française : les tomes qu'on a, ceux qui manquent, ceux qu'on a lus et les prochaines sorties.

## Comment ça marche

- `index.html` est la page, et `app/` son code : `vues.js` dessine les écrans, `etat.js` tient les données, `main.js` les boutons et formulaires, `style.css` l'apparence.
- `app/collection.js` lit et protège la collection, enregistrée dans le navigateur de chaque appareil. Il en garde trois copies de secours, une par jour d'utilisation. Le bouton « Sauvegarder ma collection » en donne une copie dans un fichier.
- `app/lecture.js` tient ce qui est lu : un tome entier, ou certains de ses chapitres, qu'on possède le tome ou non.
- `app/compte.js` et `app/synchro.js` relient la collection à un compte en ligne, si `app/config.js` est rempli.
- `app/couvertures.js` affiche les couvertures visibles : celles de la BnF, gardées sur l'appareil avec leur date, puis celles d'Open Library. Sans image, un dos dessiné porte le titre et le numéro.
- `sw.js` garde l'appli et les tomes déjà vus sur l'appareil, pour l'ouvrir sans réseau.
- `bnf.js` cherche les tomes parus dans le catalogue de la BnF.
- `data/catalogue.json` est la liste des séries et des histoires complètes. Les tomes sont dans `data/tomes/`, en 256 paquets que l'appli charge au besoin.
- `data/corrections.json` contient les tomes vérifiés à la main. La mise à jour de nuit les respecte.
- `outils/series.mjs` range les fiches de la BnF en séries. Il écarte les mangas, les intégrales et les coffrets.
- `outils/grandes-series.mjs` donne l'ordre des albums d'Astérix et de Tintin, souvent sans numéro à la BnF.
- `outils/editions.mjs` range les éditions de chaque tome dans `data/editions/`, et relie les albums qui racontent la même histoire. `app/editions.js` s'en sert dans la fiche d'une série.
- `outils/trous.mjs` cherche par leur nom, à la BnF, les séries où il manque des tomes, et réunit les séries en double. `outils/gcd-tomes.mjs` prend dans Grand Comics Database les tomes que la BnF n'a pas.
- `outils/notices.mjs` remet d’aplomb les fiches récentes de Panini (omnibus, numéro dans le titre) et reconnaît les comics que la BnF ne classe pas.
- `outils/chapitres.mjs` et `outils/gcd.mjs` lisent sur Wikipédia et dans Grand Comics Database les chapitres américains contenus dans les comics, et les rangent dans `data/chapitres.json`. `app/doublons.js` compare ces listes pour signaler les chapitres déjà possédés.
- Chaque nuit, `.github/workflows/maj.yml` lit les nouvelles fiches des éditeurs de BD et de comics, complète le catalogue, relit 60 séries à trous à tour de rôle et remet l'appli en ligne.
- Une série absente du catalogue peut être ajoutée dans l'appli. Elle est cherchée aussitôt, depuis le navigateur.

Les prochaines sorties se notent à la main : la BnF ne connaît la plupart des tomes qu'autour de leur parution.

## Mettre en ligne

Dans les réglages du dépôt, page « Pages », choisir « GitHub Actions » comme source. Avec un compte GitHub gratuit, le dépôt doit être public.

## Compte en ligne

La synchronisation utilise un projet Supabase gratuit.

1. Dans Supabase, page « SQL Editor », exécuter `supabase/collections.sql`.
2. Dans « Authentication », créer son utilisateur et désactiver les inscriptions.
3. Mettre l'adresse du projet et la clé « publishable » dans `app/config.js`. Cette clé est publique ; la clé « secret » ne doit jamais entrer dans ce dépôt.

## Contrôles

`node --test` vérifie le code et `node outils/verifier.mjs` le catalogue. Les deux passent avant chaque mise en ligne et chaque nuit : en cas d'erreur, l'appli en ligne reste comme elle était. Tout nouveau fichier de la page doit être ajouté à la liste de `sw.js`.

## Relancer la mise à jour à la main

Avec Node 22, `node outils/maj.mjs 30` relit les fiches des 30 derniers jours. La liste des éditeurs suivis est au début de ce fichier. Les identifiants des séries ne doivent pas changer : les collections enregistrées dans les navigateurs s'en servent.

`node outils/trous.mjs` relit d'un coup toutes les séries à trous (environ une demi-heure), et `node outils/gcd-tomes.mjs dossier` complète avec les séries françaises de Grand Comics Database.

Les chapitres des comics ne sont pas mis à jour la nuit. `node outils/chapitres.mjs` relit les pages de Wikipédia. `node outils/gcd.mjs fichier.db` lit l'export SQLite de Grand Comics Database, à télécharger avec un compte gratuit sur comics.org.

## Données

Tomes parus : catalogue général de la Bibliothèque nationale de France, sous Licence Ouverte. Les tomes marqués `gcd` dans `data/tomes/` viennent de [Grand Comics Database™](https://www.comics.org), sous licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr).

Couvertures : [service Couvertures de la BnF](https://api.bnf.fr/fr/api-service-couvertures-du-catalogue-general), qui demande d'indiquer la source et la date de récupération, et [Open Library](https://openlibrary.org/dev/docs/api/covers), limité à 100 demandes par ISBN toutes les 5 minutes.

Chapitres des comics : [Grand Comics Database™](https://www.comics.org) et [Wikipédia en français](https://fr.wikipedia.org), sous licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr).
