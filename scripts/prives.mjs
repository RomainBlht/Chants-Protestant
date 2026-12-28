#!/usr/bin/env node
// Chants de l'espace personnel (accès par le poisson + code).
//
// Ces chants ne sont JAMAIS enregistrés en clair dans le dépôt (il est public) :
// seul data/prives.chiffre.json est enregistré, chiffré avec le code (AES-256-GCM,
// clé tirée du code par PBKDF2-SHA256). Le site le déchiffre dans le navigateur.
//
//   CODE=… node scripts/prives.mjs init                 crée un espace vide (si absent)
//   CODE=… node scripts/prives.mjs voir [sortie.json]   déchiffre (à l'écran ou dans un fichier)
//   CODE=… node scripts/prives.mjs remplacer entree.json  chiffre ce fichier en clair
//   ANCIEN=… CODE=… node scripts/prives.mjs changer-code
//
// Le fichier en clair (format ci-dessous) doit rester HORS du dépôt (ex. dans /tmp).
// {
//   "recueils": [
//     { "slug": "nouveaux-hec", "nom": "Nouveaux HEC",
//       "chants": [ { "numero": 1, "titre": "…", "sous_titre": "…", "sections": [ … ], "copyright": "…" } ] }
//   ]
// }
// (sections : même format que data/chants.json)

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FICHIER = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "prives.chiffre.json");
const ITERATIONS = 200000;
const b64 = (u8) => Buffer.from(u8).toString("base64");
const deb64 = (s) => new Uint8Array(Buffer.from(s, "base64"));

async function cle(code, sel) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sel, iterations: ITERATIONS }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export function valider(d) {
  const err = [];
  if (!d || !Array.isArray(d.recueils)) return ["il manque la liste « recueils »"];
  const slugs = new Set();
  for (const r of d.recueils) {
    const ref = `recueil « ${r && r.nom} »`;
    if (!r || typeof r.nom !== "string" || !r.nom.trim()) err.push(`${ref} : nom manquant`);
    if (!r || !/^[a-z0-9-]+$/.test(r.slug || "")) err.push(`${ref} : slug invalide (minuscules, chiffres, tirets)`);
    else if (slugs.has(r.slug)) err.push(`${ref} : slug en double`);
    else slugs.add(r.slug);
    if (!Array.isArray(r && r.chants)) { err.push(`${ref} : il manque la liste « chants »`); continue; }
    let prec = 0;
    for (const c of r.chants) {
      const rc = `${ref}, chant ${c && c.numero}`;
      if (!Number.isInteger(c.numero) || c.numero < 1) err.push(`${rc} : numéro invalide`);
      else if (c.numero <= prec) err.push(`${rc} : numéro en double ou mal ordonné`);
      else prec = c.numero;
      if (typeof c.titre !== "string" || !c.titre.trim()) err.push(`${rc} : titre manquant`);
      if (!Array.isArray(c.sections) || !c.sections.length) err.push(`${rc} : aucune section`);
      else for (const s of c.sections) {
        if (!["couplet", "refrain", "pont"].includes(s.type)) err.push(`${rc} : type de section « ${s.type} » inconnu`);
        if (!Array.isArray(s.lignes) || !s.lignes.length || s.lignes.some((l) => typeof l !== "string"))
          err.push(`${rc} : section sans lignes`);
      }
    }
  }
  return err;
}

async function chiffrer(code, donnees) {
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await cle(code, sel);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(donnees))));
  return { version: 1, iterations: ITERATIONS, sel: b64(sel), iv: b64(iv), donnees: b64(ct) };
}

export async function dechiffrer(code, enveloppe) {
  const k = await cle(code, deb64(enveloppe.sel));
  try {
    const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(enveloppe.iv) }, k, deb64(enveloppe.donnees));
    return JSON.parse(new TextDecoder().decode(clair));
  } catch {
    throw new Error("Code incorrect (ou fichier abîmé).");
  }
}

async function ecrire(code, donnees) {
  const e = valider(donnees);
  if (e.length) { for (const x of e) console.log(`  ✗ ${x}`); process.exit(1); }
  writeFileSync(FICHIER, JSON.stringify(await chiffrer(code, donnees)) + "\n");
  const n = donnees.recueils.reduce((t, r) => t + r.chants.length, 0);
  console.log(`✓ ${FICHIER} chiffré : ${donnees.recueils.length} recueil(s), ${n} chant(s).`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  const code = process.env.CODE;
  if (!code) { console.log("Donner le code : CODE=… node scripts/prives.mjs " + (cmd || "voir")); process.exit(1); }
  const lire = () => JSON.parse(readFileSync(FICHIER, "utf8"));
  if (cmd === "init") {
    if (existsSync(FICHIER)) { console.log("Le fichier existe déjà : rien n'est changé."); process.exit(1); }
    await ecrire(code, { recueils: [] });
  } else if (cmd === "voir") {
    const d = await dechiffrer(code, lire());
    if (arg) { writeFileSync(arg, JSON.stringify(d, null, 1) + "\n"); console.log(`✓ déchiffré dans ${arg} (ne pas l'enregistrer dans le dépôt)`); }
    else console.log(JSON.stringify(d, null, 1));
  } else if (cmd === "remplacer") {
    await ecrire(code, JSON.parse(readFileSync(arg, "utf8")));
  } else if (cmd === "changer-code") {
    if (!process.env.ANCIEN) { console.log("Donner aussi l'ancien code : ANCIEN=…"); process.exit(1); }
    await ecrire(code, await dechiffrer(process.env.ANCIEN, lire()));
  } else {
    console.log("Commandes : init, voir [sortie.json], remplacer entree.json, changer-code");
    process.exit(1);
  }
}
