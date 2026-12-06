#!/usr/bin/env python3
"""Extraction des nouveaux chants Reflets depuis le PDF « paroles » de reflets4.com.

Usage : python3 scripts/extraire_reflets4.py PDF PREMIER DERNIER SORTIE.json
  ex. : python3 scripts/extraire_reflets4.py reflets4-paroles.pdf 271 320 /tmp/nouveaux.json

Le PDF (https://reflets4.com, « Paroles des chants ») contient une page par chant,
numérotée comme le recueil : page N = Reflets N. Ce script n'écrit JAMAIS dans
data/chants.json : il produit un fichier à part, à relire avant de l'intégrer.

Structure constatée du PDF :
  - en haut : titre (grand, gras) et numéro (grand, à droite) ;
  - refrains en italique, couplets en droit, « 1. », « 2. »… en début de couplet ;
  - une ou deux colonnes (on lit la colonne de gauche, puis celle de droite) ;
  - mention de droits en petit en bas de page.

Le texte n'est jamais corrigé. Seules transformations : les petits blancs
imprimés avant « ! ? : ; » (et entre le numéro de couplet et le texte) deviennent
une espace ; les espaces multiples deviennent une seule espace. Les mentions
imprimées (« Refrain », « Pont : », « (x 2) », « 2x »…) sont gardées telles quelles.
"""
import json
import re
import statistics
import sys

import pdfplumber

ITALIQUE = ("Oblique", "Italic")
NUM_COUPLET = re.compile(r"^(\d+)\.\s*(.*)$")
REPETITION = re.compile(r"^\(?\s*(x\s?\d+|\d+\s?x)\s*\)?\.?$", re.I)
TAILLE_TITRE = 30  # titre et numéro du chant
TAILLE_DROITS = 11  # mention de droits (petits caractères)


def italique(chars):
    n = sum(1 for c in chars if c["text"].strip() and any(k in c["fontname"] for k in ITALIQUE))
    tot = sum(1 for c in chars if c["text"].strip())
    return tot > 0 and n / tot > 0.5


def lignes_physiques(chars):
    """Regroupe les caractères par ligne (même hauteur), triés de gauche à droite."""
    rangs = []
    for c in sorted(chars, key=lambda c: (c["top"], c["x0"])):
        for r in rangs:
            if abs(r["top"] - c["top"]) < 2.5 and abs(r["size"] - c["size"]) < 2:
                r["chars"].append(c)
                break
        else:
            rangs.append({"top": c["top"], "size": c["size"], "chars": [c]})
    for r in rangs:
        r["chars"].sort(key=lambda c: c["x0"])
    return sorted(rangs, key=lambda r: r["top"])


def segments(rang, ecart_max=0.6):
    """Coupe une ligne là où l'écart entre deux caractères dépasse ecart_max (en cadratins)."""
    segs, cur = [], []
    for c in rang["chars"]:
        if cur:
            prec = cur[-1]
            ecart = (c["x0"] - prec["x1"]) / max(prec["size"], 1)
            if ecart > ecart_max:
                segs.append(cur)
                cur = []
        cur.append(c)
    if cur:
        segs.append(cur)
    return segs


def texte(chars):
    """Texte d'une suite de caractères ; un petit blanc imprimé devient une espace."""
    out = ""
    prec = None
    for c in chars:
        if prec is not None and c["text"] != " " and prec["text"] != " ":
            if (c["x0"] - prec["x1"]) / max(prec["size"], 1) > 0.15:
                out += " "
        out += c["text"]
        prec = c
    return re.sub(r" {2,}", " ", out).strip()


def extraire_page(page, numero_attendu, alertes):
    chars = [c for c in page.chars if c["text"] != "\n"]
    entete = [c for c in chars if c["size"] >= TAILLE_TITRE]
    droits = [c for c in chars if c["size"] < TAILLE_DROITS]
    corps = [c for c in chars if TAILLE_DROITS <= c["size"] < TAILLE_TITRE]

    # --- titre et numéro
    titre, numero = None, None
    for rang in lignes_physiques(entete):
        for seg in segments(rang, 1.0):
            t = texte(seg)
            if t.isdigit():
                numero = int(t)
            elif t:
                titre = t if titre is None else titre + " " + t
    if numero != numero_attendu:
        alertes.append(f"numéro lu {numero} au lieu de {numero_attendu}")

    # --- mention de droits (lignes en petits caractères, mises bout à bout)
    copyright = " ".join(texte(s) for r in lignes_physiques(droits) for s in segments(r, 3.0)) or None

    # --- corps : segments, puis rattachements simples
    lignes = []  # (x0, top, size, texte, italique)
    for rang in lignes_physiques(corps):
        segs = [s for s in segments(rang) if texte(s)]
        fusion = []
        for s in segs:
            t = texte(s)
            if fusion and REPETITION.match(t):  # « 2x » imprimé en marge : rattaché à sa ligne
                fusion[-1] = fusion[-1] + s
            elif fusion and re.fullmatch(r"\d+\.", texte(fusion[-1])):  # « 1. » puis le texte
                fusion[-1] = fusion[-1] + s
            else:
                fusion.append(s)
        for s in fusion:
            lignes.append({"x0": s[0]["x0"], "top": rang["top"], "size": rang["size"], "t": texte(s), "it": italique(s), "chars": s})

    # « 2x » imprimé seul dans la marge : rattaché à la ligne la plus proche, à sa gauche
    for l in [l for l in lignes if REPETITION.match(l["t"])]:
        voisines = [v for v in lignes if v is not l and not REPETITION.match(v["t"]) and v["x0"] < l["x0"]
                    and v["chars"][-1]["x1"] < l["x0"] and abs(v["top"] - l["top"]) < 15]
        if voisines:
            v = min(voisines, key=lambda v: (round(abs(v["top"] - l["top"]) / 3), l["x0"] - v["chars"][-1]["x1"]))
            v["t"] += " " + l["t"]
            lignes.remove(l)

    # --- colonnes : une colonne de droite existe si des lignes commencent loin à droite
    largeur = page.width
    droite = [l["x0"] for l in lignes if l["x0"] > largeur * 0.35]
    gauche = [l["x0"] for l in lignes if l["x0"] <= largeur * 0.35]
    if droite and gauche:
        limite = min(droite) - 1
        colonnes = [[l for l in lignes if l["x0"] < limite], [l for l in lignes if l["x0"] >= limite]]
    else:
        colonnes = [lignes]
    # dans une même colonne, deux morceaux à la même hauteur (écart moyen) forment une ligne
    cols = []
    for col in colonnes:
        par_haut = []
        for l in sorted(col, key=lambda l: (l["top"], l["x0"])):
            if par_haut and abs(par_haut[-1]["top"] - l["top"]) < 2.5:
                par_haut[-1]["t"] += " " + l["t"]
                par_haut[-1]["chars"] += l["chars"]
                par_haut[-1]["it"] = italique(par_haut[-1]["chars"])
            else:
                par_haut.append(dict(l))
        cols.append(par_haut)

    # --- sections
    sections = []
    for col in cols:
        if not col:
            continue
        ecarts = [b["top"] - a["top"] for a, b in zip(col, col[1:])]
        petits = sorted(e for e in ecarts if e > 5)
        pas = petits[len(petits) // 4] if petits else 20  # interligne ordinaire (quartile bas)
        cur = None
        prec = None
        for l in col:
            t = l["t"]
            saut = prec is not None and (l["top"] - prec["top"]) > pas * 1.35
            m = NUM_COUPLET.match(t)
            if m:
                cur = {"type": "couplet", "numero": int(m.group(1)), "lignes": [m.group(2)] if m.group(2) else []}
                sections.append(cur)
            elif re.match(r"^Refrain\b", t) and len(t) < 20:
                cur = {"type": "refrain", "lignes": [t]}
                sections.append(cur)
            elif re.match(r"^Pont\s*:?$", t):
                cur = {"type": "pont", "lignes": [t]}
                sections.append(cur)
            elif re.match(r"^Pré-refrain$", t):
                cur = {"type": "couplet", "lignes": [t]}
                sections.append(cur)
            else:
                etiquette = cur is not None and bool(re.match(r"^(Refrain|Pré-refrain|Pont\s*:?)$", cur["lignes"][0]))
                type_voulu = "refrain" if l["it"] else "couplet"
                if cur is None or saut or (not etiquette and type_voulu != cur["type"]):
                    cur = {"type": type_voulu, "lignes": [t]}
                    sections.append(cur)
                else:
                    cur["lignes"].append(t)
            prec = l
    for s in sections:
        if not s["lignes"]:
            alertes.append(f"section vide ({s})")
    sections = [s for s in sections if s["lignes"]]
    chant = {"recueil": "Reflets", "numero": numero_attendu, "titre": titre, "sections": sections}
    if copyright:
        chant["copyright"] = copyright
    return chant


# Corrections de STRUCTURE seulement (aucun mot n'est changé) pour des mises en page
# que la règle générale lit mal. Chaque cas est vérifié à la main sur le PDF de 2026.
def _reflets_278(c):
    # Colonne de droite : l'intitulé « Refrain » (en italique) est suivi du texte du
    # refrain imprimé en droit, en trois blocs ; le « Refrain » final est un rappel.
    s = c["sections"]
    i = next(k for k, x in enumerate(s) if x["lignes"] == ["Refrain"])
    if [x["type"] for x in s[i + 1:i + 4]] == ["couplet"] * 3 and s[i + 4]["lignes"] == ["Refrain"]:
        s[i]["lignes"] += s[i + 1]["lignes"]
        s[i + 2]["type"] = s[i + 3]["type"] = "refrain"
        del s[i + 1]


def _reflets_305(c):
    # Colonne de droite : « Refrain » suivi (après un blanc) du texte du refrain en droit ;
    # « Pré-refrain », « Jésus », « Pré-refrain », « Refrain » sont des lignes distinctes.
    s = c["sections"]
    for k, x in enumerate(s):
        if x["lignes"] == ["Refrain"] and k + 1 < len(s) and s[k + 1]["type"] == "couplet" and "numero" not in s[k + 1]:
            x["lignes"] += s[k + 1]["lignes"]
            del s[k + 1]
            break
    for k, x in enumerate(s):
        if x["lignes"] == ["Pré-refrain", "Jésus"]:
            s[k:k + 1] = [{"type": "couplet", "lignes": ["Pré-refrain"]}, {"type": "couplet", "lignes": ["Jésus"]}]
            break


CORRECTIONS_STRUCTURE = {278: _reflets_278, 305: _reflets_305}


def main():
    pdf_path, premier, dernier, sortie = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    chants, rapport = [], {}
    with pdfplumber.open(pdf_path) as pdf:
        for n in range(premier, dernier + 1):
            alertes = []
            chants.append(extraire_page(pdf.pages[n - 1], n, alertes))
            if n in CORRECTIONS_STRUCTURE:
                avant = [l for x in chants[-1]["sections"] for l in x["lignes"]]
                CORRECTIONS_STRUCTURE[n](chants[-1])
                assert avant == [l for x in chants[-1]["sections"] for l in x["lignes"]], f"Reflets {n} : texte modifié"
            if alertes:
                rapport[n] = alertes
    with open(sortie, "w", encoding="utf-8") as f:
        json.dump(chants, f, ensure_ascii=False, indent=1)
    print(f"✓ {len(chants)} chants écrits dans {sortie}")
    for n, a in rapport.items():
        print(f"  ⚠ Reflets {n} : " + " ; ".join(a))


if __name__ == "__main__":
    main()
