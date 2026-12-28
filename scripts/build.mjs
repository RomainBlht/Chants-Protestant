#!/usr/bin/env node
// Génère le site statique dans dist/ à partir de data/chants.json.
//   npm run build                     (site servi à la racine d'un domaine)
//   BASE=/Chants-Protestant/ npm run build   (site servi dans un sous-dossier, ex. GitHub Pages)
//
// Aucune dépendance : uniquement Node.js.

import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const SRC = join(ROOT, "src");
let BASE = process.env.BASE || "/";
if (!BASE.startsWith("/")) BASE = "/" + BASE;
if (!BASE.endsWith("/")) BASE += "/";

const NOM_SITE = "HEC Reflets";
const RECUEILS = [
  { id: "HEC", slug: "hec", nom: "HEC", long: "Hymnes et Cantiques" },
  { id: "Reflets", slug: "reflets", nom: "Reflets", long: "Reflets" },
];

rmSync(DIST, { recursive: true, force: true });
const chants = JSON.parse(readFileSync(join(ROOT, "data", "chants.json"), "utf8"));

// ---------------------------------------------------------------- utilitaires
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const url = (...parts) => BASE + parts.filter((p) => p !== "" && p !== undefined).join("/") + (parts.length ? "/" : "");
const urlChant = (rec, n) => url(rec.slug, String(n));

function ecrire(chemin, contenu) {
  const f = join(DIST, chemin);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, contenu);
}

// ---------------------------------------------------------------- données par recueil
const parRecueil = new Map(RECUEILS.map((r) => [r.id, []]));
for (const c of chants) {
  if (!parRecueil.has(c.recueil)) throw new Error(`Recueil inconnu : ${c.recueil}`);
  parRecueil.get(c.recueil).push(c);
}

// ---------------------------------------------------------------- styles et scripts (hachés pour le cache)
const css = readFileSync(join(SRC, "style.css"), "utf8");
const js = readFileSync(join(SRC, "app.js"), "utf8");
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 10);
const cssNom = `assets/style.${hash(css)}.css`;
const jsNom = `assets/app.${hash(js)}.js`;

// ---------------------------------------------------------------- icônes (SVG en ligne)
const ICONES = {
  accueil: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  recherche: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  diese: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>',
  theme: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  gauche: '<path d="m15 18-6-6 6-6"/>',
  droite: '<path d="m9 18 6-6-6-6"/>',
};
const icone = (nom) =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONES[nom]}</svg>`;

// numéros existants en plages compactes : [1,2,3,5] -> [[1,3],[5,5]]
function plages(nums) {
  const out = [];
  for (const n of nums) {
    const d = out[out.length - 1];
    if (d && n === d[1] + 1) d[1] = n;
    else out.push([n, n]);
  }
  return out;
}

// Espace personnel : chants chiffrés (data/prives.chiffre.json), lisibles seulement avec le code
const FICHIER_PRIVE = join(ROOT, "data", "prives.chiffre.json");
let priveNom = "";
if (existsSync(FICHIER_PRIVE)) {
  const env = JSON.parse(readFileSync(FICHIER_PRIVE, "utf8"));
  for (const k of ["version", "iterations", "sel", "iv", "donnees"])
    if (env[k] === undefined) throw new Error(`data/prives.chiffre.json : champ « ${k} » manquant`);
  const txt = JSON.stringify(env);
  priveNom = `prive/donnees.${hash(txt)}.json`;
  ecrire(priveNom, txt);
  // images chiffrées des partitions (chargées à la demande, pas mises en cache d'avance)
  if (existsSync(join(ROOT, "data", "prives"))) cpSync(join(ROOT, "data", "prives"), join(DIST, "prive", "p"), { recursive: true });
}
// ---------------------------------------------------------------- gabarit commun
// petit ornement typographique : filet — losange — filet
const ORNEMENT = `<div class="ornement" aria-hidden="true"><span></span></div>`;

function page({ titre, description = "", corps, recueil = null, type, extraHead = "", retour = null, versNouveaux = null }) {
  const accent = recueil ? recueil.slug : "neutre";
  return `<!DOCTYPE html>
<html lang="fr" data-recueil="${accent}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titre)}</title>
${description ? `<meta name="description" content="${esc(description)}">` : ""}
<meta name="theme-color" content="#f3ede1" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1c1814" media="(prefers-color-scheme: dark)">
<link rel="manifest" href="${BASE}manifest.webmanifest">
<link rel="icon" href="${BASE}icones/icone.svg" type="image/svg+xml">
<link rel="icon" href="${BASE}icones/icone-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${BASE}icones/icone-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="HEC Reflets">
<link rel="preload" href="${BASE}polices/eb-garamond-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${BASE}polices/eb-garamond-latin-400-italic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${BASE}${cssNom}">
<script>
  // appliqué avant l'affichage pour éviter un flash : thème et taille du texte
  (function () {
    try {
      var t = localStorage.getItem("theme");
      if (t === "clair" || t === "sombre") document.documentElement.dataset.theme = t;
      var z = parseFloat(localStorage.getItem("taille"));
      if (z) document.documentElement.style.setProperty("--taille", z);${
        versNouveaux && priveNom
          ? `
      // connecté (code mémorisé) et « Nouveaux HEC » choisis : on ouvre le nouveau recueil
      if ((localStorage.getItem("code-prive") || sessionStorage.getItem("code-prive")) && localStorage.getItem("hec-version") !== "anciens")
        location.replace("${BASE}prive/#/${versNouveaux}");`
          : ""
      }
    } catch (e) {}
  })();
</script>
${extraHead}
</head>
<body data-page="${type}" data-base="${BASE}">
<header class="barre">
  <div class="barre-gauche"><a class="barre-poisson" href="${BASE}prive/" aria-label="Espace personnel"><svg viewBox="0 0 36 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M2.5 10Q17-5 33 18M2.5 10Q17 25 33 2"/></svg></a>${
    retour
      ? `<a class="barre-retour" href="${retour.href}">‹ ${esc(retour.texte)}</a>`
      : type === "accueil"
      ? ""
      : `<a class="barre-retour" href="${BASE}">‹ Accueil</a>`
  }</div>
  <span class="barre-titre">${
    recueil
      ? recueil.long !== recueil.nom
        ? `<span class="titre-long">${esc(recueil.long)}</span><span class="titre-court" aria-hidden="true">${esc(recueil.nom)}</span>`
        : esc(recueil.long)
      : esc(NOM_SITE)
  }</span>
  <div class="barre-droite">
    <button class="barre-btn" type="button" data-action="aller" aria-label="Aller à un numéro">${icone("diese")}</button>
    <a class="barre-btn barre-recherche" href="${BASE}recherche/" aria-label="Rechercher">${icone("recherche")}</a>
    <details class="reglages">
      <summary class="barre-btn barre-aa" aria-label="Réglages : taille du texte, thème">Aa</summary>
      <div class="reglages-panneau">
        ${
          type === "chant" || type === "prive"
            ? `<div class="taille" role="group" aria-label="Taille du texte">
          <span class="reglages-nom">Taille du texte</span>
          <button type="button" data-action="taille-moins" aria-label="Réduire le texte">A<small>−</small></button>
          <button type="button" data-action="taille-plus" aria-label="Agrandir le texte">A<small>+</small></button>
        </div>`
            : ""
        }
        <button class="reglages-theme" type="button" data-action="theme" aria-label="Changer le thème (clair / sombre)">${icone("theme")}<span>Clair / sombre</span></button>
      </div>
    </details>
  </div>
</header>
<main id="contenu">
${corps}
</main>
<dialog id="dialogue-numero" aria-labelledby="dn-titre">
  <form method="dialog" class="aller">
    <h2 id="dn-titre">Aller au chant n°</h2>
    <div class="choix-recueil" role="radiogroup" aria-label="Recueil">
      ${RECUEILS.map(
        (r) =>
          `<label class="choix choix-${r.slug}"><input type="radio" name="recueil" value="${r.slug}"${
            recueil && recueil.id === r.id ? " checked" : ""
          }><span>${esc(r.nom)}</span></label>`
      ).join("")}
    </div>
    <input class="aller-numero" name="numero" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="N°" aria-label="Numéro du chant">
    <p class="aller-message" role="status" aria-live="polite"></p>
    <div class="aller-actions">
      <button type="button" class="btn-secondaire" data-action="fermer">Annuler</button>
      <button type="submit" class="btn-principal" value="ok">Ouvrir</button>
    </div>
  </form>
</dialog>
<script>window.PRIVE=${JSON.stringify(priveNom ? BASE + priveNom : "")};window.RECUEILS=${JSON.stringify(
    Object.fromEntries(RECUEILS.map((r) => [r.slug, { nom: r.nom, plages: plages(parRecueil.get(r.id).map((c) => c.numero)) }]))
  )};</script>
<script src="${BASE}${jsNom}" defer></script>
</body>
</html>
`;
}

// ---------------------------------------------------------------- formulaire « aller au numéro » intégré
function formulaireNumero(recueilDefaut) {
  return `<form class="aller aller-inline" data-aller-inline>
  <label class="aller-label" for="num-${recueilDefaut ? recueilDefaut.slug : "accueil"}">Aller au chant n°</label>
  <div class="aller-ligne">
    ${
      recueilDefaut
        ? `<input type="hidden" name="recueil" value="${recueilDefaut.slug}">`
        : `<div class="choix-recueil" role="radiogroup" aria-label="Recueil">${RECUEILS.map(
            (r, i) =>
              `<label class="choix choix-${r.slug}"><input type="radio" name="recueil" value="${r.slug}"${i === 0 ? " checked" : ""}><span>${esc(
                r.nom
              )}</span></label>`
          ).join("")}</div>`
    }
    <input id="num-${recueilDefaut ? recueilDefaut.slug : "accueil"}" class="aller-numero" name="numero" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="N°">
    <button type="submit" class="btn-principal">Ouvrir</button>
  </div>
  <p class="aller-message" role="status" aria-live="polite"></p>
</form>`;
}

// ---------------------------------------------------------------- pages
// Accueil
ecrire(
  "index.html",
  page({
    titre: NOM_SITE,
    description: "Les paroles des chants des recueils Hymnes et Cantiques (HEC) et Reflets.",
    type: "accueil",
    corps: `<img class="accueil-logo" src="${BASE}icones/icone.svg" alt="" width="88" height="88">
<h1 class="accueil-titre">${esc(NOM_SITE)}</h1>
${ORNEMENT}
<nav class="gros-boutons" aria-label="Recueils">
  ${RECUEILS.map(
    (r) => `<a class="gros-bouton gros-${r.slug}" href="${url(r.slug)}">
    <span class="gros-nom">${esc(r.long)}</span>
    <span class="gros-detail">${r.long !== r.nom ? esc(r.nom) + " · " : ""}${parRecueil.get(r.id).length} chants</span>
    <span class="gros-fleche" aria-hidden="true">›</span>
  </a>`
  ).join("\n  ")}
</nav>
<div class="hec-version" hidden>
  <p class="aller-label">Recueil HEC</p>
  <div class="choix-recueil" role="radiogroup" aria-label="Version du recueil HEC">
    <label class="choix"><input type="radio" name="hec-version" value="anciens"><span>Anciens</span></label>
    <label class="choix"><input type="radio" name="hec-version" value="nouveaux"><span>Nouveaux (2022)</span></label>
  </div>
</div>
${formulaireNumero(null)}
<p class="pied">Fonctionne sans connexion une fois ouvert. Ajoutez-le à l’écran d’accueil de votre téléphone.</p>`,
  })
);

// Listes et chants
for (const rec of RECUEILS) {
  const liste = parRecueil.get(rec.id);
  ecrire(
    join(rec.slug, "index.html"),
    page({
      titre: `${rec.nom} — ${NOM_SITE}`,
      description: `${rec.long} : ${liste.length} chants.`,
      recueil: rec,
      type: "liste",
      retour: { href: BASE, texte: "Accueil" },
      versNouveaux: rec.slug === "hec" ? "nouveaux-hec" : null,
      corps: `<h1 class="liste-titre">Table des chants</h1>
${ORNEMENT}
<nav class="onglets" aria-label="Recueils et recherche">
  ${RECUEILS.map(
    (r) => `<a class="onglet onglet-${r.slug}${r.id === rec.id ? " actif" : ""}" href="${url(r.slug)}"${r.id === rec.id ? ' aria-current="page"' : ""}>${esc(r.nom)}</a>`
  ).join("\n  ")}
  <a class="onglet onglet-recherche" href="${BASE}recherche/" aria-label="Rechercher">${icone("recherche")}</a>
</nav>
<ol class="liste">
${liste
  .map(
    (c) =>
      `  <li id="n${c.numero}"><a href="${urlChant(rec, c.numero)}"><span class="num">${c.numero}</span><span class="titre">${esc(c.titre)}</span></a></li>`
  )
  .join("\n")}
</ol>
<div class="aller-bas">
${formulaireNumero(rec)}
</div>`,
    })
  );

  liste.forEach((c, i) => {
    const prec = liste[i - 1];
    const suiv = liste[i + 1];
    const sections = c.sections
      .map((s) => {
        // une mention imprimée (« Refrain », « Pont : »…) en tête de section sert d'intitulé
        const etiquette = /^(Refrain|Pont|Pré-refrain)\s*(:|\(x\s*\d+\))?$/.test(s.lignes[0]);
        const lignes = s.lignes
          .map((l, i) => `<span class="ligne${i === 0 && etiquette ? " etiquette" : ""}">${esc(l)}</span>`)
          .join("\n");
        const avecEtiquette = etiquette ? " etiquetee" : "";
        if (s.type === "refrain")
          return `<div class="section refrain${avecEtiquette}" role="group" aria-label="Refrain"><p>${lignes}</p></div>`;
        if (s.type === "pont") return `<div class="section pont${avecEtiquette}" role="group" aria-label="Pont"><p>${lignes}</p></div>`;
        const num = Number.isInteger(s.numero) ? `<span class="couplet-num" aria-label="Couplet ${s.numero}">${s.numero}.</span>` : "";
        return `<div class="section couplet${num ? " numerote" : ""}${avecEtiquette}">${num}<p>${lignes}</p></div>`;
      })
      .join("\n");
    const premiereLigne = c.sections[0]?.lignes[0] || "";
    ecrire(
      join(rec.slug, String(c.numero), "index.html"),
      page({
        titre: `${rec.nom} ${c.numero} — ${c.titre}`,
        description: premiereLigne,
        recueil: rec,
        type: "chant",
        retour: { href: `${url(rec.slug)}#n${c.numero}`, texte: "Table" },
        versNouveaux: rec.slug === "hec" ? `nouveaux-hec/${c.numero}` : null,
        corps: `<article class="chant" data-recueil="${rec.slug}" data-numero="${c.numero}">
<header class="chant-entete">
  <h1><span class="chant-num">${c.numero}</span> <span class="chant-titre">${esc(c.titre)}</span></h1>
  ${c.sous_titre ? `<p class="chant-sous-titre">${esc(c.sous_titre)}</p>` : ""}
  ${ORNEMENT}
</header>
<div class="paroles">
${sections}
</div>
${c.copyright ? `<p class="copyright">${esc(c.copyright)}</p>` : ""}
</article>
<nav class="nav-chant" aria-label="Chant précédent ou suivant">
  ${
    prec
      ? `<a class="nav-prec" href="${urlChant(rec, prec.numero)}" rel="prev" aria-label="Chant précédent : ${prec.numero}">‹ précédent</a>`
      : `<span class="nav-prec vide"></span>`
  }
  <span class="nav-num" aria-hidden="true">— ${c.numero} —</span>
  ${
    suiv
      ? `<a class="nav-suiv" href="${urlChant(rec, suiv.numero)}" rel="next" aria-label="Chant suivant : ${suiv.numero}">tournez la page ›</a>`
      : `<span class="nav-suiv vide"></span>`
  }
</nav>`,
      })
    );
  });
}

// Recherche
ecrire(
  join("recherche", "index.html"),
  page({
    titre: `Recherche — ${NOM_SITE}`,
    type: "recherche",
    corps: `<h1 class="liste-titre">Recherche</h1>
${ORNEMENT}
<form class="recherche" role="search" onsubmit="return false">
  <label for="q" class="aller-label">Titre ou paroles (les accents et majuscules ne comptent pas)</label>
  <input id="q" name="q" type="search" autocomplete="off" placeholder="ex. grâce, Jésus notre…" autofocus>
</form>
<p class="recherche-etat" role="status" aria-live="polite"></p>
<ol class="resultats"></ol>
<noscript><p>La recherche nécessite JavaScript.</p></noscript>`,
  })
);

ecrire(
  join("prive", "index.html"),
  page({
    titre: `Espace personnel — ${NOM_SITE}`,
    type: "prive",
    extraHead: '<meta name="robots" content="noindex, nofollow">',
    corps: `<div class="prive" data-prive="${priveNom ? BASE + priveNom : ""}">
<form class="prive-code" autocomplete="off">
  <h1 class="liste-titre">Espace personnel</h1>
  ${ORNEMENT}
  <label class="aller-label" for="code-prive">Code d’accès</label>
  <div class="aller-ligne">
    <input id="code-prive" class="prive-champ" name="code" type="password" inputmode="numeric" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Code">
    <button type="submit" class="btn-principal">Entrer</button>
  </div>
  <label class="prive-souvenir"><input type="checkbox" name="souvenir" checked> Rester connecté sur cet appareil</label>
  <p class="aller-message" role="status" aria-live="polite"></p>
</form>
<div class="prive-contenu" hidden></div>
</div>
<noscript><p>L’espace personnel nécessite JavaScript.</p></noscript>`,
  })
);

// Page introuvable (aussi utilisée hors ligne)
ecrire(
  "404.html",
  page({
    titre: `Page introuvable — ${NOM_SITE}`,
    type: "introuvable",
    corps: `<h1 class="liste-titre">Page introuvable</h1>
${ORNEMENT}
<p>Ce chant ou cette page n’existe pas.</p>
<p><a class="btn-principal" href="${BASE}">Retour à l’accueil</a></p>`,
  })
);

// Index de recherche : titre + lignes, par chant
const index = chants.map((c) => {
  const rec = RECUEILS.find((r) => r.id === c.recueil);
  return { r: rec.slug, n: c.numero, t: c.titre, l: c.sections.flatMap((s) => s.lignes) };
});
const indexJson = JSON.stringify(index);
const indexNom = `recherche.${hash(indexJson)}.json`;
ecrire(indexNom, indexJson);

// Styles et script
ecrire(cssNom, css);
ecrire(jsNom, js.replace("__INDEX_RECHERCHE__", BASE + indexNom));

// Icônes et polices (EB Garamond, licence SIL OFL, servie par le site : aucune requête externe)
cpSync(join(SRC, "icones"), join(DIST, "icones"), { recursive: true });
cpSync(join(SRC, "polices"), join(DIST, "polices"), { recursive: true });
const POLICES = ["400-normal", "400-italic", "600-normal", "600-italic"].map((v) => `polices/eb-garamond-latin-${v}.woff2`);

// Manifeste (application installable)
ecrire(
  "manifest.webmanifest",
  JSON.stringify(
    {
      name: NOM_SITE,
      short_name: "HEC Reflets",
      description: "Paroles des chants HEC et Reflets, disponibles hors ligne.",
      lang: "fr",
      start_url: BASE,
      scope: BASE,
      display: "standalone",
      background_color: "#f3ede1",
      theme_color: "#f3ede1",
      icons: [
        { src: `${BASE}icones/icone-192.png`, sizes: "192x192", type: "image/png" },
        { src: `${BASE}icones/icone-512.png`, sizes: "512x512", type: "image/png" },
        { src: `${BASE}icones/icone-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    null,
    1
  )
);

// Service worker : met en cache TOUT le site pour l'usage hors ligne
const pages = [
  "",
  "recherche/",
  "prive/",
  "404.html",
  ...RECUEILS.flatMap((r) => [`${r.slug}/`, ...parRecueil.get(r.id).map((c) => `${r.slug}/${c.numero}/`)]),
];
const fichiers = [cssNom, jsNom, indexNom, "manifest.webmanifest", "icones/icone.svg", "icones/icone-32.png", "icones/icone-192.png", "icones/icone-180.png", ...POLICES];
const precache = [...fichiers, ...(priveNom ? [priveNom] : []), ...pages].map((p) => BASE + p);
// la version tient compte aussi des icônes et polices : les changer met à jour le cache des téléphones
const binaires = createHash("sha256");
for (const dossier of ["icones", "polices"])
  for (const f of readdirSync(join(SRC, dossier)).sort()) binaires.update(f).update(readFileSync(join(SRC, dossier, f)));
const version = hash(binaires.digest("hex") + priveNom + css + js + indexJson + JSON.stringify(chants) + BASE + readFileSync(join(SRC, "sw.js"), "utf8") + readFileSync(join(ROOT, "scripts", "build.mjs"), "utf8"));
ecrire(
  "sw.js",
  readFileSync(join(SRC, "sw.js"), "utf8")
    .replace("__VERSION__", version)
    .replace("__BASE__", BASE)
    .replace("__PRECACHE__", JSON.stringify(precache))
);

// Fichiers pour les hébergeurs
ecrire(".nojekyll", "");

console.log(
  `✓ Site généré dans dist/ (base « ${BASE} ») : ${pages.length} pages, ` +
    RECUEILS.map((r) => `${r.nom} ${parRecueil.get(r.id).length}`).join(", ") +
    `, version ${version}`
);
