# Rapport de contrôle — extraction de `chants.pdf`

## 1. Structure du PDF

| Pages | Contenu |
|---|---|
| 1 | Couverture (« Hymnes et Cantiques » + « Reflets ») |
| 2 | Index HEC : grille de liens 1 → 271 |
| 3 | Index Reflets : grille de liens 1 → 270 |
| 4 → 274 | **HEC** n°1 → n°271 : **une page par chant** |
| 275 → 544 | **Reflets** n°1 → n°270 : **une page par chant** |

- **Séparation des recueils** : par bloc de pages (fond vert = HEC, fond crème avec bandeau orange « Reflets » = Reflets).
- **Titre et numéro** : grand titre en haut à gauche, numéro en haut à droite.
- **Couplets** : numérotés « 1. », parfois « 1- », « 2/ », « 3• » ou « 1 » sans point.
- **Refrains** : écrits **en couleur** (vert dans HEC, orange dans Reflets), en gras italique. Ils sont parfois précédés de « Refrain : » (19 fois seulement). Un rappel du refrain est souvent répété après chaque couplet (ex. « À toi la gloire… »).
- **Mise en page** : paysage, en 1, 2 ou 3 colonnes ; quelques chants disposés en grille (1 | 2 puis 3 | 4).
- **Droits d'auteur** : petite mention « © … » en bas de page (Reflets surtout).
- Le texte est **numérique (pas un scan)** : pas besoin d'OCR. L'apostrophe typographique (’) est mal encodée dans le PDF ; elle a été restituée (vérifiée : toujours entre deux lettres, 1 904 occurrences).

## 2. Résultat

| | HEC | Reflets |
|---|---|---|
| Chants | **271** (1 → 271) | **270** (1 → 270) |
| Numéros manquants / en double | aucun | aucun |
| Ordre identique au PDF | oui | oui |
| Couplets | 1 008 | 680 |
| Refrains | 26 (dans 24 chants) | 152 (dans 119 chants) |
| Lignes de paroles | 5 450 | 3 956 |
| Mentions © conservées | 0 | 224 |

Vérifications automatiques faites :
- les 9 406 lignes extraites se retrouvent **mot pour mot** dans le texte du PDF (contrôle croisé avec un second outil, `pdftotext`) ;
- aucun mot du PDF n'a été perdu (seules exceptions : les 3 cas expliqués ci-dessous) ;
- numéros, titres et ordre comparés au PDF, page par page : identiques ;
- échantillon comparé à l'œil : premier, dernier et chants au hasard de chaque recueil, ainsi que toutes les pages signalées.

## 3. Points qui demandent votre décision

| Chant | Problème dans le PDF | Ce que j'ai fait |
|---|---|---|
| **HEC 207** (p. 210) | La page n'a **ni titre ni numéro** (paroles présentes, 3 couplets). | Numéro 207 déduit de la position ; titre laissé **vide**. Sa première ligne est « Ô Sauveur, ô vrai Dieu, toi la vie éternelle, ». |
| **Reflets 98** « C’est auprès de Dieu » (p. 372) | La page ne contient **aucune parole** (titre seul). | Chant gardé sans paroles. |
| **HEC 242** (p. 245) | Le chant est imprimé **deux fois côte à côte** (couplets 1-2 puis encore 1-2, identiques). | Gardé tel quel (en double). |
| **HEC 202** (p. 205) | Trois couplets numérotés 1, 2, **2**. | Gardé tel quel. |
| **HEC 199** (p. 202) | Couplet 5 : « Partout avec Jésus ! **`** » (petit signe parasite). | Gardé tel quel. |

## 4. Particularités conservées telles quelles (pour information)

- **Reflets 33 et 81** : le couplet 1 est répété à la fin (1, 2, 1).
- **Reflets 166** « Amazing grace » : français (1-4) puis anglais (1-4).
- **Reflets 229, 241** : une seconde demi-strophe sans numéro après un blanc.
- **Reflets 219** : refrains annoncés « 1.-3. La puissance de la croix : » et « 4. La puissance de la croix : », gardés mot pour mot.
- **HEC 188** : chaque lettre est imprimée deux fois au même endroit (effet de gras) ; une seule copie gardée.
- **Reflets 1** : le mot « ce » est écrit en couleur du fond (invisible) dans le titre ; écarté.
- **Reflets 221** : un point final écrit en blanc (invisible) après « Tu t’es donné par amour » ; écarté.
- **Reflets 11, 33, 86, 98, 133** : la mention de droits vaut juste « texte » (texte provisoire laissé dans le PDF) ; non reprise.
- **HEC 44 et pages en grille** : couplets remis dans l'ordre 1, 2, 3, 4 (lecture ligne par ligne), conforme à la numérotation imprimée.
- Quand un refrain est imprimé dans une colonne à part (ex. HEC 1), il est placé après les couplets de la colonne de gauche, dans l'ordre de lecture du PDF. Le refrain n'est jamais recopié là où le PDF ne le répète pas.

## 5. Fichiers

- `data/chants.json` — les chants (structure : `recueil`, `numero`, `titre`, `sections[{type, numero, lignes}]`, plus `copyright` et `page_pdf` quand ils existent).
- `data/rapport_extraction.json` — toutes les alertes, chant par chant.
- `scripts/extraire_pdf.py` — l'extraction (ne pas relancer sur des données déjà retouchées).
- `scripts/verifier.mjs` — vérification après chaque modification.
- `scripts/comparer_pdf.py` — comparaison avec le PDF (nombre, numéros, titres, ordre).
