#!/usr/bin/env node
// Vérification de data/chants.json — à lancer après CHAQUE modification :
//   npm run verifier        (ou : node scripts/verifier.mjs)
// Code de sortie 0 = tout va bien ; 1 = au moins une erreur.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const fichier = process.argv[2] || join(racine, "data", "chants.json");

const RECUEILS = ["HEC", "Reflets"];
const TYPES = ["couplet", "refrain", "pont"];
const CHAMPS_CHANT = ["recueil", "numero", "titre", "sous_titre", "sections", "copyright", "page_pdf", "note"];

const erreurs = [];
const avertissements = [];
const err = (m) => erreurs.push(m);
const warn = (m) => avertissements.push(m);

let chants;
try {
  chants = JSON.parse(readFileSync(fichier, "utf8"));
} catch (e) {
  console.error(`✗ JSON invalide ou illisible (${fichier}) : ${e.message}`);
  process.exit(1);
}
if (!Array.isArray(chants)) {
  console.error("✗ Le fichier doit contenir une liste [ ... ] de chants.");
  process.exit(1);
}

const vus = new Map(); // recueil -> Set(numéros)
const dernier = new Map(); // recueil -> dernier numéro vu
const recueilsTermines = new Set();
let recueilCourant = null;

chants.forEach((c, i) => {
  const ref = `entrée n°${i + 1}` + (c && c.recueil ? ` (${c.recueil} ${c.numero})` : "");
  if (!c || typeof c !== "object") return err(`${ref} : ce n'est pas un objet`);

  for (const k of Object.keys(c)) if (!CHAMPS_CHANT.includes(k)) warn(`${ref} : champ inconnu « ${k} »`);

  if (!RECUEILS.includes(c.recueil)) err(`${ref} : recueil « ${c.recueil} » inconnu (attendu : ${RECUEILS.join(" ou ")})`);
  if (!Number.isInteger(c.numero) || c.numero < 1) err(`${ref} : numéro invalide (${c.numero})`);
  if (typeof c.titre !== "string" || !c.titre.trim()) err(`${ref} : titre manquant`);
  if (c.sous_titre !== undefined && (typeof c.sous_titre !== "string" || !c.sous_titre.trim())) err(`${ref} : sous-titre vide`);
  if (!Array.isArray(c.sections) || c.sections.length === 0) err(`${ref} : aucune section (paroles manquantes)`);

  // recueils jamais mélangés : toutes les entrées d'un recueil se suivent
  if (c.recueil !== recueilCourant) {
    if (recueilsTermines.has(c.recueil)) err(`${ref} : le recueil ${c.recueil} réapparaît après un autre recueil (recueils mélangés)`);
    if (recueilCourant) recueilsTermines.add(recueilCourant);
    recueilCourant = c.recueil;
  }

  // numéros : ni doublon, ni désordre
  if (!vus.has(c.recueil)) vus.set(c.recueil, new Set());
  if (vus.get(c.recueil).has(c.numero)) err(`${ref} : numéro ${c.numero} en double dans ${c.recueil}`);
  vus.get(c.recueil).add(c.numero);
  const prec = dernier.get(c.recueil);
  if (prec !== undefined && Number.isInteger(c.numero) && c.numero <= prec)
    err(`${ref} : mal ordonné (le numéro ${c.numero} vient après le ${prec})`);
  if (Number.isInteger(c.numero)) dernier.set(c.recueil, c.numero);

  (c.sections || []).forEach((s, j) => {
    const r = `${ref}, section ${j + 1}`;
    if (!s || typeof s !== "object") return err(`${r} : ce n'est pas un objet`);
    if (!TYPES.includes(s.type)) err(`${r} : type « ${s.type} » inconnu (attendu : ${TYPES.join(", ")})`);
    if (s.numero !== undefined && s.numero !== null && !Number.isInteger(s.numero)) err(`${r} : numéro de couplet invalide`);
    if (!Array.isArray(s.lignes) || s.lignes.length === 0) err(`${r} : aucune ligne`);
    else
      s.lignes.forEach((l, k) => {
        if (typeof l !== "string") err(`${r}, ligne ${k + 1} : pas du texte`);
        else if (!l.trim()) warn(`${r}, ligne ${k + 1} : ligne vide`);
        else if (l !== l.trim()) warn(`${r}, ligne ${k + 1} : espaces au début ou à la fin`);
      });
    for (const k of Object.keys(s)) if (!["type", "numero", "lignes"].includes(k)) warn(`${r} : champ inconnu « ${k} »`);
  });
});

// trous dans la numérotation (normal si des chants n'ont pas encore été saisis)
for (const [rec, set] of vus) {
  const nums = [...set].filter(Number.isInteger).sort((a, b) => a - b);
  const manquants = [];
  for (let n = 1; n <= nums[nums.length - 1]; n++) if (!set.has(n)) manquants.push(n);
  if (manquants.length) warn(`${rec} : numéros absents ${manquants.join(", ")}`);
}

const resume = RECUEILS.map((r) => `${r} : ${vus.get(r)?.size ?? 0} chants`).join(" · ");
for (const a of avertissements) console.log(`  ⚠ ${a}`);
for (const e of erreurs) console.log(`  ✗ ${e}`);
if (erreurs.length) {
  console.log(`\n✗ ${erreurs.length} erreur(s) — ${resume}`);
  process.exit(1);
}
console.log(`✓ data/chants.json est valide — ${resume}` + (avertissements.length ? ` (${avertissements.length} avertissement(s))` : ""));
