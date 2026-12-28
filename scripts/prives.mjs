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
// Partitions : "partition": ["/chemin/page1.png", …] (images, dans l'ordre). Chaque image est
// chiffrée dans data/prives/<id>.bin (12 octets d'IV puis le chiffré) et remplacée par son <id>.

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { webcrypto as crypto, createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FICHIER = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "prives.chiffre.json");
const DOSSIER = join(dirname(FICHIER), "prives");
const ID = /^[0-9a-f]{20}$/;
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
      const part = Array.isArray(c.partition) && c.partition.length > 0;
      if (c.partition !== undefined && (!Array.isArray(c.partition) || c.partition.some((x) => typeof x !== "string")))
        err.push(`${rc} : « partition » doit être une liste de fichiers`);
      if (!Array.isArray(c.sections) || (!c.sections.length && !part)) err.push(`${rc} : ni paroles ni partition`);
      else for (const s of c.sections) {
        if (!["couplet", "refrain", "pont"].includes(s.type)) err.push(`${rc} : type de section « ${s.type} » inconnu`);
        if (!Array.isArray(s.lignes) || !s.lignes.length || s.lignes.some((l) => typeof l !== "string"))
          err.push(`${rc} : section sans lignes`);
      }
    }
  }
  return err;
}

async function chiffrer(code, donnees, sel) {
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

// image : IV (12 octets) + chiffré ; l'id est tiré du contenu chiffré
async function ecrireImage(k, octets) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, octets));
  const tout = Buffer.concat([Buffer.from(iv), Buffer.from(ct)]);
  const id = createHash("sha256").update(tout).digest("hex").slice(0, 20);
  mkdirSync(DOSSIER, { recursive: true });
  writeFileSync(join(DOSSIER, id + ".bin"), tout);
  return id;
}
async function lireImage(k, id) {
  const tout = new Uint8Array(readFileSync(join(DOSSIER, id + ".bin")));
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: tout.slice(0, 12) }, k, tout.slice(12)));
}

// ancienne : { code, sel } si les images déjà chiffrées l'ont été avec une autre clé (changement de code)
async function ecrire(code, donnees, sel, ancienne) {
  const e = valider(donnees);
  if (e.length) { for (const x of e) console.log(`  ✗ ${x}`); process.exit(1); }
  const k = await cle(code, sel);
  const kAncienne = ancienne ? await cle(ancienne.code, ancienne.sel) : null;
  let nouvelles = 0;
  for (const r of donnees.recueils)
    for (const c of r.chants)
      if (c.partition)
        for (let i = 0; i < c.partition.length; i++) {
          const x = c.partition[i];
          if (ID.test(x) && existsSync(join(DOSSIER, x + ".bin"))) {
            if (kAncienne) { c.partition[i] = await ecrireImage(k, await lireImage(kAncienne, x)); nouvelles++; }
          } else {
            if (!existsSync(x)) { console.log(`  ✗ image introuvable : ${x}`); process.exit(1); }
            c.partition[i] = await ecrireImage(k, new Uint8Array(readFileSync(x)));
            nouvelles++;
          }
        }
  writeFileSync(FICHIER, JSON.stringify(await chiffrer(code, donnees, sel)) + "\n");
  // images qui ne servent plus
  const utiles = new Set(donnees.recueils.flatMap((r) => r.chants.flatMap((c) => c.partition || [])));
  let suppr = 0;
  if (existsSync(DOSSIER))
    for (const f of readdirSync(DOSSIER)) if (f.endsWith(".bin") && !utiles.has(f.slice(0, -4))) { unlinkSync(join(DOSSIER, f)); suppr++; }
  const n = donnees.recueils.reduce((t, r) => t + r.chants.length, 0);
  console.log(`✓ ${FICHIER} chiffré : ${donnees.recueils.length} recueil(s), ${n} chant(s), ${utiles.size} image(s)` +
    ` (${nouvelles} chiffrée(s), ${suppr} supprimée(s)).`);
}
const nouveauSel = () => crypto.getRandomValues(new Uint8Array(16));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  const code = process.env.CODE;
  if (!code) { console.log("Donner le code : CODE=… node scripts/prives.mjs " + (cmd || "voir")); process.exit(1); }
  const lire = () => JSON.parse(readFileSync(FICHIER, "utf8"));
  if (cmd === "init") {
    if (existsSync(FICHIER)) { console.log("Le fichier existe déjà : rien n'est changé."); process.exit(1); }
    await ecrire(code, { recueils: [] }, nouveauSel());
  } else if (cmd === "voir") {
    const d = await dechiffrer(code, lire());
    if (arg) { writeFileSync(arg, JSON.stringify(d, null, 1) + "\n"); console.log(`✓ déchiffré dans ${arg} (ne pas l'enregistrer dans le dépôt)`); }
    else console.log(JSON.stringify(d, null, 1));
  } else if (cmd === "remplacer") {
    // même clé que l'existant (les images déjà chiffrées restent valables)
    let sel = nouveauSel();
    if (existsSync(FICHIER)) { const env = lire(); await dechiffrer(code, env); sel = deb64(env.sel); }
    await ecrire(code, JSON.parse(readFileSync(arg, "utf8")), sel);
  } else if (cmd === "changer-code") {
    if (!process.env.ANCIEN) { console.log("Donner aussi l'ancien code : ANCIEN=…"); process.exit(1); }
    const env = lire();
    await ecrire(code, await dechiffrer(process.env.ANCIEN, env), nouveauSel(), { code: process.env.ANCIEN, sel: deb64(env.sel) });
  } else {
    console.log("Commandes : init, voir [sortie.json], remplacer entree.json, changer-code");
    process.exit(1);
  }
}
