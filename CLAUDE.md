# HEC Reflets — consignes pour Claude

## Rôle du site

Site web statique (sans serveur ni base de données) qui affiche les paroles des chants de l'église,
**pensé d'abord pour le téléphone** : pendant le culte, chacun ouvre le site et suit les paroles du
chant annoncé (« HEC 245 », « Reflets 12 »). Il fonctionne hors ligne (PWA) et peut être ajouté à
l'écran d'accueil. Pas de pubs, pas de traceurs, pas de compte.

Le responsable du recueil n'est **pas développeur** : lui parler en français, simplement, et lui
expliquer ce qu'on fait.

## Règles absolues sur le contenu

1. **Deux recueils séparés : `HEC` et `Reflets`.** On ne les mélange jamais. Dans `data/chants.json`,
   tous les chants HEC viennent d'abord, puis tous les chants Reflets.
2. **Chaque chant garde son numéro**, exactement celui du recueil (du PDF pour les chants qui en viennent).
3. **Ordre strict** : dans chaque recueil, les chants sont rangés par numéro croissant, comme dans le PDF.
4. **Paroles reprises telles quelles** : aucune correction, reformulation, modernisation ni ajout.
   Si un mot est illisible ou douteux (photo floue, OCR incertain), **le signaler au responsable au lieu
   de deviner**. Une correction n'est faite que si le responsable la demande explicitement.
5. **Garder la structure** : titre, couplets numérotés, refrain (bien repéré), pont s'il y en a un,
   et les retours à la ligne de chaque vers.

## Où sont les données

- `chants.pdf` : la référence (version « HC-Reflets-Paroles » du 1er juin 2020) pour HEC 1-271 et Reflets 1-270.
- `reflets4-paroles.pdf` : PDF « Paroles des chants » de https://reflets4.com (février 2026), Reflets 1 à 320.
  C'est **la version de référence de tous les Reflets** (1 à 320) : Reflets 1-270 ont été mis à jour
  d'après lui le 6 décembre 2026 (chaque changement est décrit dans la `note` du chant). Les nouveaux
  Reflets (271 et suivants) sont publiés chaque année en vue du recueil Reflets 4 (prévu en 2028) ;
  leur numérotation fait suite à Reflets 270. Les seules différences gardées volontairement (accents
  sur les majuscules, 101, 294) sont listées dans `docs/ECARTS_REFLETS_2026.md`.
- `data/chants.json` : **la source de vérité du site**. Une liste de chants :

```json
{
  "recueil": "Reflets",            // "HEC" ou "Reflets"
  "numero": 12,                    // entier ≥ 1, unique dans son recueil
  "titre": "…",
  "sous_titre": "(…)",             // facultatif : ligne imprimée sous le titre (référence biblique…), non chantée
  "sections": [
    { "type": "refrain", "lignes": ["…", "…"] },
    { "type": "couplet", "numero": 1, "lignes": ["…", "…"] },
    { "type": "couplet", "lignes": ["…"] },          // couplet sans numéro : pas de champ "numero"
    { "type": "pont", "lignes": ["…"] }
  ],
  "copyright": "© …",              // facultatif : mention de droits, affichée en petit
  "page_pdf": 287,                 // seulement pour les chants issus du PDF
  "note": "…"                      // facultatif : remarque interne (non affichée)
}
```

  - Les sections sont dans l'ordre où elles sont imprimées. Un refrain imprimé une seule fois n'est
    **pas** recopié après chaque couplet ; un rappel imprimé (ex. « À toi la gloire… ») est une
    section `refrain` à part.
  - Une ligne = un vers (une ligne du recueil). Apostrophes : garder celles de la source (’ ou ').
- `data/rapport_extraction.json` et `docs/RAPPORT_EXTRACTION.md` : rapport de l'extraction initiale
  (anomalies du PDF et décisions prises).

## Ajouter un chant (marche à suivre)

Le responsable donne les paroles en texte, en photo ou en PDF.

1. **Demander dans quel recueil il va (HEC ou Reflets) et quel numéro il porte.** Ne jamais deviner.
2. **Vérifier que ce numéro n'est pas déjà pris** dans ce recueil (chercher `"recueil": "…", "numero": N`
   dans `data/chants.json`). S'il est pris, le dire au responsable et attendre sa décision.
3. Retranscrire les paroles **mot pour mot** (règle 4). Photo ou scan : lire attentivement et lister
   au responsable chaque mot incertain plutôt que de le deviner. Repérer titre, couplets numérotés,
   refrain, pont.
4. **Insérer le chant au bon endroit** : dans le bloc de son recueil, entre le numéro inférieur et le
   numéro supérieur (pas à la fin du fichier). Pas de champ `page_pdf` pour un chant hors PDF.
5. **Relancer les vérifications** : `npm run verifier`, puis `npm run build`. Tout doit être ✓.
6. Montrer au responsable le chant tel qu'il apparaîtra (relire avec lui), puis enregistrer
   (commit) et mettre en ligne.

**Corriger un chant** : même principe — ne modifier que ce que le responsable demande, puis
`npm run verifier` et `npm run build`.

⚠ Ne pas relancer `scripts/extraire_pdf.py` sur `data/chants.json` : il écraserait les ajouts et
corrections faits depuis. (Pour comparer avec le PDF, l'écrire dans un autre fichier.)

## Espace personnel (le poisson, en haut à gauche)

Le poisson mène à `/prive/` : un code donne accès aux chants personnels du responsable (pour son
usage à lui seul ; le code ne doit pas être partagé, sinon c'est une diffusion comme le site public).
Le dépôt GitHub est **public** : ces chants ne sont **jamais** enregistrés en clair. Seul
`data/prives.chiffre.json` (chiffré avec le code, AES-GCM) est enregistré ; le site le déchiffre dans
le navigateur. Il n'apparaît ni dans la recherche ni dans les listes publiques.

- Voir le contenu : `CODE=… node scripts/prives.mjs voir /tmp/prives.json`
- Ajouter ou corriger un chant : modifier `/tmp/prives.json` (format décrit en tête de
  `scripts/prives.mjs`, mêmes règles que les chants publics), puis
  `CODE=… node scripts/prives.mjs remplacer /tmp/prives.json`, puis `npm run build`.
- Changer le code : `ANCIEN=… CODE=… node scripts/prives.mjs changer-code`.
- Partitions : un chant peut avoir `"partition": ["/chemin/page.png", …]` (images, dans l'ordre) ; à
  l'enregistrement, chaque image est chiffrée dans `data/prives/<id>.bin` et le chemin remplacé par
  l'id. Le site les déchiffre à la demande (bascule « Paroles / Partition », ou glisser le doigt de côté) ; elles ne sont pas
  téléchargées d'avance. Recueil actuel : « Nouveaux HEC » (Hymnes et Cantiques 2022, EBLC, 304 chants,
  partitions + paroles ; couplet 1 et refrains relus sur les portées, retours à la ligne reconstitués d'après
  les autres couplets ; « Gloire à ton nom, etc. » imprimé = section refrain de rappel) — usage personnel uniquement, conformément à sa notice.
- **Nouveaux HEC à la place des anciens** : une fois connecté (code mémorisé sur l'appareil), les pages
  `/hec/…`, le bouton HEC de l'accueil, l'accès par numéro et la recherche mènent aux nouveaux HEC
  (`/prive/#/nouveaux-hec/N`, même numéro). Un petit choix « Anciens / Nouveaux (2022) » sur l'accueil
  (visible seulement une fois connecté, mémorisé dans `hec-version`) permet de revenir aux anciens.
  Sans le code, le site public montre les anciens HEC. Les nouveaux HEC ne sont plus listés dans « Mes chants ».
- Le code est demandé au responsable ; ne l'écrire dans aucun fichier du dépôt. Sans le code, le
  contenu est perdu (il n'y a pas de copie en clair).

## Commandes

| Action | Commande |
|---|---|
| Vérifier les données (après **chaque** modification) | `npm run verifier` |
| Générer le site dans `dist/` | `npm run build` |
| Tester le site en local (http://localhost:8080) | `npm run dev` |
| Comparer les données au PDF (nombre, numéros, titres, ordre) | `python3 scripts/comparer_pdf.py` (requiert `pip install pdfplumber`) |

**Mettre en ligne** : le site est hébergé sur **Vercel** (projet `hec-reflets`, équipe « Rom »),
relié au dépôt GitHub. Il suffit d'enregistrer les modifications (commit) et de les envoyer (push) sur
la branche de production du projet Vercel : Vercel lance `npm run build` (qui vérifie d'abord les
données) et publie le dossier `dist/` en une à deux minutes. Si la vérification échoue, rien n'est
publié et l'ancienne version reste en ligne. Réglages Vercel : `vercel.json`.
(Le site reste aussi prêt pour GitHub Pages via `.github/workflows/deploy.yml`, ou Netlify via `netlify.toml`.)

## Organisation du code

- `scripts/verifier.mjs` — contrôle de `data/chants.json` (JSON valide, recueils non mélangés,
  numéros ni en double ni mal ordonnés, chaque chant a un titre et au moins une section).
- `scripts/build.mjs` — génère le site statique (une page par chant : `/hec/12/`, `/reflets/12/`,
  listes, recherche, page 404, manifeste PWA, service worker). Variable `BASE` si le site est servi
  dans un sous-dossier (ex. `BASE=/Chants-Protestant/` pour GitHub Pages).
- `scripts/serve.mjs` — petit serveur local.
- `src/style.css`, `src/app.js` (thème, taille du texte, accès par numéro, recherche, écran allumé),
  `src/sw.js` (mise en cache de tout le site pour le hors-ligne), `src/polices/` (police EB Garamond, licence libre OFL, servie par le site lui-même), `src/icones/` (logo fourni par le
  responsable : poisson orange sur fond sombre, « HEC – REFLETS » ; ne pas le redessiner ; utilisé seulement pour les icônes de l'application et
  l'onglet, pas sur l'accueil).
- `scripts/extraire_pdf.py`, `scripts/comparer_pdf.py` — extraction initiale et contrôle face au PDF.
- `scripts/extraire_reflets4.py` — extraction des nouveaux Reflets depuis le PDF de reflets4.com, dans
  un fichier à part (ex. `python3 scripts/extraire_reflets4.py reflets4-paroles.pdf 321 340 /tmp/n.json`),
  à relire puis à ajouter à la fin du bloc Reflets. Refrains = texte en italique dans ce PDF.

Aucune dépendance à installer pour le site : Node.js suffit.
