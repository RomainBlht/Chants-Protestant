#!/usr/bin/env python3
"""Extraction des chants depuis chants.pdf vers data/chants.json.

Usage : python3 scripts/extraire_pdf.py [chants.pdf] [data/chants.json]

Ce script a servi à la création initiale des données. Ne le relancez PAS
sur data/chants.json une fois des chants ajoutés ou corrigés à la main :
il écraserait ces modifications (écrivez dans un autre fichier pour comparer).

Structure du PDF (constatée) :
  page 1 = couverture, page 2 = index HEC, page 3 = index Reflets,
  pages 4-274 = HEC 1..271 (une page par chant),
  pages 275-544 = Reflets 1..270 (une page par chant).

Le texte n'est jamais corrigé. Seules transformations :
  - le glyphe apostrophe que le PDF ne sait pas décoder (U+FFFD) devient ’ ;
  - les ligatures (fi, fl, ff) sont écrites en lettres séparées ;
  - les caractères invisibles (couleur du fond) et les lettres imprimées
    deux fois au même endroit (effet de gras) sont écartés.
Tout ce qui est douteux est consigné dans data/rapport_extraction.json.
"""
import json
import re
import statistics
import sys
from collections import Counter

import pdfplumber

PDF = sys.argv[1] if len(sys.argv) > 1 else "chants.pdf"
OUT = sys.argv[2] if len(sys.argv) > 2 else "data/chants.json"
REPORT = sys.argv[3] if len(sys.argv) > 3 else "data/rapport_extraction.json"

RECUEILS = [("HEC", 4, 274), ("Reflets", 275, 544)]  # pages 1-indexées, incluses

GREY = (0.5647, 0.6196, 0.5647, 0.3412)
LIGATURES = {"ﬁ": "fi", "ﬂ": "fl", "ﬀ": "ff"}
REFRAIN_RE = re.compile(r"^refrain\s*:?\s*(.*)$", re.I)


# ---------------------------------------------------------------- caractères
def color(ch):
    c = ch.get("non_stroking_color")
    if c is None:
        return ()
    if isinstance(c, (int, float)):
        return (round(float(c), 4),)
    return tuple(round(float(x), 4) for x in c)


def invisible(ch):
    c = color(ch)
    return len(c) == 4 and sum(c) < 0.4  # CMYK quasi blanc


def is_accent(ch):
    """Texte coloré (vert dans HEC, orange dans Reflets) = refrain."""
    c = color(ch)
    if not c or invisible(ch):
        return False
    if len(c) == 4 and all(abs(a - b) < 0.02 for a, b in zip(c, GREY)):
        return False
    return not (len(c) == 4 and c[3] > 0.9)  # noir


def ch_text(ch):
    t = ch["text"]
    if t in ("�", "ʼ"):  # apostrophe mal encodée / apostrophe « modificative »
        return "’"
    return LIGATURES.get(t, t)


def dedupe(chars):
    """Retire les lettres imprimées deux fois au même endroit."""
    seen, out = set(), []
    for c in chars:
        k = (c["text"], round(c["x0"]), round(c["bottom"]))
        if k in seen:
            continue
        seen.add(k)
        out.append(c)
    return out


# ---------------------------------------------------------------- mots, lignes
def cluster_lines(chars, tol=3.0):
    lines = []
    for ch in sorted(chars, key=lambda c: c["bottom"]):
        if lines and abs(ch["bottom"] - lines[-1]["y"]) <= tol:
            lines[-1]["chars"].append(ch)
        else:
            lines.append({"y": ch["bottom"], "chars": [ch]})
    for ln in lines:
        ln["chars"].sort(key=lambda c: c["x0"])
    return lines


def words_of(chars):
    """Découpe une suite de caractères (triés en x) en mots, d'après les écarts."""
    words, cur = [], [chars[0]]
    for a, b in zip(chars, chars[1:]):
        if b["x0"] - a["x1"] > 0.16 * min(a["size"], b["size"]):
            words.append(cur)
            cur = [b]
        else:
            cur.append(b)
    words.append(cur)
    return [
        {
            "text": "".join(ch_text(c) for c in w),
            "x0": w[0]["x0"],
            "x1": w[-1]["x1"],
            "chars": w,
        }
        for w in words
    ]


def join_words(ws):
    return re.sub(r" +", " ", " ".join(w["text"] for w in ws)).strip()


# ---------------------------------------------------------------- débordements
# Dans la version du 1er juin 2020, quelques vers trop longs débordent sur une
# seconde ligne (simple effet de mise en page : la version précédente du PDF
# les imprimait sur une seule ligne). On les recolle, et on le signale.
# numéro de page PDF -> [(début de ligne, suite qui a débordé)]
LIGNES_DEBORDEES = {
    55: [("Couronné de gloire et", "d’honneur.")],                      # HEC 52
    260: [("Le temps fuit, l’heure", "s’envole ;")],                     # HEC 257
    301: [("Sous ton regard d'amour je pourrai", "m'épanouir,")],         # Reflets 27
    455: [("À toi gloire et puissance à", "jamais.")],                    # Reflets 181
    518: [("Que ton règne vienne, Abba Père", "!")],                      # Reflets 244
    528: [("Créateur du ciel, Créateur de la", "terre.")],                # Reflets 254 (2 fois)
}


def recoller(sections, pno, flags):
    for debut, suite in LIGNES_DEBORDEES.get(pno, []):
        n = 0
        for s in sections:
            L = s["lignes"]
            i = 0
            while i < len(L) - 1:
                if L[i] == debut and L[i + 1] == suite:
                    L[i : i + 2] = [debut + " " + suite]
                    n += 1
                i += 1
        if n:
            flags.append(f"vers débordant recollé ({n}×) : {debut + ' ' + suite!r}")
        else:
            flags.append(f"ATTENTION : débordement attendu non trouvé : {debut!r} / {suite!r}")


# ---------------------------------------------------------------- colonnes
# Pages où la détection automatique échoue (vérifiées à l'œil) :
# numéro de page PDF -> abscisses (en points) séparant les colonnes.
COLONNES_MANUELLES = {
    282: [440],  # Reflets 8 : refrain sur toute la largeur au-dessus de deux colonnes
}
SEG_GAP = 9.0  # écart (pt) au-delà duquel deux mots d'une ligne forment deux blocs


def segments_of(words):
    segs, cur = [], [words[0]]
    for a, b in zip(words, words[1:]):
        if b["x0"] - a["x1"] > SEG_GAP:
            segs.append(cur)
            cur = [b]
        else:
            cur.append(b)
    segs.append(cur)
    return [{"words": g, "x0": g[0]["x0"], "x1": g[-1]["x1"], "text": join_words(g)} for g in segs]


def is_num_seg(seg):
    return bool(re.fullmatch(r"\d{1,2}\s*[.•\-)/]?", seg["text"]))


def letters_in(segs):
    return sum(1 for s in segs for w in s["words"] for c in w["chars"] if c["text"].isalpha())


def find_columns(lines):
    """Bornes des colonnes = bandes verticales (presque) vides de texte.

    Les numéros de couplet suivis de texte sont ignorés pour ce calcul, sinon
    l'espace entre le numéro et le texte passerait pour une séparation.
    Une borne est placée juste après la fin du texte de gauche, de sorte que
    le numéro d'un couplet de la colonne de droite reste dans celle-ci.
    """
    occ = Counter()
    for ln in lines:
        segs = ln["segs"]
        for i, sg in enumerate(segs):
            if is_num_seg(sg) and i + 1 < len(segs):
                continue
            for x in range(int(sg["x0"]), int(sg["x1"]) + 1):
                occ[x] += 1
    if not occ:
        return []
    xmin, xmax = min(occ), max(occ)

    def both_sides(a, b):
        """Nombre de lignes ayant du texte (hors numéros) à gauche ET à droite de la bande."""
        n = 0
        for ln in lines:
            segs = [sg for i, sg in enumerate(ln["segs"]) if not (is_num_seg(sg) and i + 1 < len(ln["segs"]))]
            if any(sg["x1"] <= a + 1 for sg in segs) and any(sg["x0"] >= b - 1 for sg in segs):
                n += 1
        return n

    thr = 0.2 * max(occ.values())
    bounds = []
    x = xmin
    while x <= xmax:
        if occ[x] <= thr:
            start = x
            while x <= xmax and occ[x] <= thr:
                x += 1
            if x <= xmax and x - start >= 9:
                # plus longue bande totalement vide à l'intérieur
                zero, i = None, start
                while i < x:
                    if occ[i] == 0:
                        j = i
                        while j < x and occ[j] == 0:
                            j += 1
                        if j - i >= 9 and (zero is None or j - i > zero[1] - zero[0]):
                            zero = (i, j)
                        i = j
                    else:
                        i += 1
                if zero is not None:
                    bounds.append(zero[0] + 1)
                elif both_sides(start, x) >= 2:
                    bounds.append(start + 1)
        x += 1

    # une colonne presque sans lettres (ex. parenthèses alignées) est fusionnée
    def cols_for(bs):
        cols = [[] for _ in range(len(bs) + 1)]
        for ln in lines:
            for sg in ln["segs"]:
                cols[sum(1 for b in bs if sg["x0"] > b)].append(sg)
        return cols

    changed = True
    while changed and bounds:
        changed = False
        cols = cols_for(bounds)
        for i, c in enumerate(cols):
            if letters_in(c) < 40:
                # retire la borne à gauche de cette colonne (ou à droite pour la première)
                bounds.pop(i - 1 if i > 0 else 0)
                changed = True
                break
    return bounds


def verse_number(ws):
    """Numéro de couplet en tête de ligne : "1." "1-" "1/" "3•" "1" (suivi d'un blanc) ou "1.Tout"."""
    first = ws[0]["text"]
    gap = ws[1]["x0"] - ws[0]["x1"] if len(ws) > 1 else 99
    m = re.fullmatch(r"(\d{1,2})([.•\-)/])", first)
    if m:
        return int(m.group(1)), join_words(ws[1:])
    m = re.fullmatch(r"\d{1,2}", first)
    if m and gap > 8:
        return int(first), join_words(ws[1:])
    m = re.fullmatch(r"(\d{1,2})\.([A-ZÀ-ÖØ-Þ].*)", first)
    if m:
        return int(m.group(1)), (m.group(2) + " " + join_words(ws[1:])).strip()
    return None, None


# ---------------------------------------------------------------- page
def extract_page(page, flags):
    chars = [c for c in page.chars if "Impact" not in c["fontname"] or c["size"] >= 30]
    hidden = [c for c in chars if invisible(c)]
    if hidden:
        t = "".join(ch_text(c) for c in sorted(hidden, key=lambda c: c["x0"]))
        flags.append(f"caractères invisibles (non affichés dans le PDF) écartés : {t!r}")
    chars = dedupe([c for c in chars if not invisible(c)])

    # --- titre et numéro (grands caractères en haut)
    header = [c for c in chars if c["size"] >= 30]
    # le numéro = dernier mot (uniquement des chiffres) de la première ligne
    digits = []
    hlines = cluster_lines(header, tol=8)
    if hlines:
        last = words_of(hlines[0]["chars"])[-1]
        if last["text"].isdigit():
            digits = last["chars"]
    numero = int("".join(c["text"] for c in sorted(digits, key=lambda c: c["x0"]))) if digits else None
    tchars = [c for c in header if c not in digits]
    titre = " ".join(join_words(words_of(l["chars"])) for l in cluster_lines(tchars, tol=8)) if tchars else None

    # --- bas de page (droits) et corps
    rest = [c for c in chars if c["size"] < 30 and "Impact" not in c["fontname"]]
    footer = [c for c in rest if c["top"] > 555 and c["size"] < 16]
    body = [c for c in rest if c["top"] <= 555 or c["size"] >= 16]
    copyright_lines = [join_words(words_of(l["chars"])) for l in cluster_lines(footer)]
    # « texte » = mot provisoire oublié dans le PDF devant certaines mentions ©
    copyright_lines = [re.sub(r"^texte\s*(?=©)", "", t) for t in copyright_lines]

    lines = []
    for l in cluster_lines(body):
        ws = words_of(l["chars"])
        if ws[0]["text"].startswith("©"):
            copyright_lines.append(join_words(ws))
            continue
        lines.append({"y": l["y"], "segs": segments_of(ws)})

    bounds = COLONNES_MANUELLES.get(page.page_number) or find_columns(lines)
    ncols = len(bounds) + 1
    # bord gauche habituel de chaque colonne (au-delà de la première)
    edges = []
    for b in bounds:
        starts = Counter(round(sg["x0"]) for ln in lines for sg in ln["segs"] if sg["x0"] > b)
        edges.append(min(starts, key=lambda v: (v, )) if not starts else max(starts, key=starts.get))
    for ln in lines:
        newsegs = []
        for sg in ln["segs"]:
            cut = None
            for k, w in enumerate(sg["words"][1:], 1):
                prev = sg["words"][k - 1]
                at_edge = any(abs(w["x0"] - e) <= 1.5 for e in edges)
                nw = sg["words"][k + 1] if k + 1 < len(sg["words"]) else None
                num_then_edge = re.fullmatch(r"\d{1,2}[.•\-)/]?", w["text"]) is not None and (
                    nw is None or any(abs(nw["x0"] - e) <= 1.5 for e in edges)
                )
                if (at_edge or num_then_edge) and w["x0"] - prev["x1"] >= 3:
                    if any(prev["x0"] < b < w["x0"] + 2 for b in bounds):
                        cut = k
                        break
            if cut:
                for part in (sg["words"][:cut], sg["words"][cut:]):
                    newsegs.append({"words": part, "x0": part[0]["x0"], "x1": part[-1]["x1"], "text": join_words(part)})
                flags.append(f"ligne coupée entre deux colonnes : {join_words(sg['words'][:cut])!r} | {join_words(sg['words'][cut:])!r}")
            else:
                newsegs.append(sg)
        ln["segs"] = newsegs
    cols = [[] for _ in range(ncols)]
    for ln in lines:
        groups = {}
        segs = ln["segs"]
        for i, sg in enumerate(segs):
            ref = sg
            # un numéro de couplet suit le texte qui vient juste après lui
            if is_num_seg(sg) and i + 1 < len(segs) and not is_num_seg(segs[i + 1]):
                ref = segs[i + 1]
            groups.setdefault(sum(1 for b in bounds if ref["x0"] > b), []).extend(sg["words"])
        for ci, ws in groups.items():
            cols[ci].append({"y": ln["y"], "words": ws})
    cols = [sorted(c, key=lambda l: l["y"]) for c in cols if c]

    pitches = [b["y"] - a["y"] for c in cols for a, b in zip(c, c[1:])]
    pitch = statistics.median(pitches) if pitches else 20

    # --- sections, colonne par colonne
    col_sections = []
    for col in cols:
        sections = []
        cur = None
        prev_y = None
        for ln in col:
            blank = prev_y is None or (ln["y"] - prev_y) > 1.5 * pitch
            prev_y = ln["y"]
            ws = ln["words"]
            letters = [c for w in ws for c in w["chars"] if c["text"].strip()]
            accent = sum(is_accent(c) for c in letters) > len(letters) / 2
            text = join_words(ws)
            num, rest_text = verse_number(ws)
            if num is not None and not accent:
                cur = {"type": "couplet", "numero": num, "lignes": [], "y": ln["y"]}
                sections.append(cur)
                if rest_text:
                    cur["lignes"].append(rest_text)
                continue
            m = REFRAIN_RE.match(text)
            if m and len(text) < 80:
                cur = {"type": "refrain", "lignes": [], "y": ln["y"], "label": True}
                sections.append(cur)
                if m.group(1):
                    cur["lignes"].append(m.group(1))
                continue
            if accent:
                if cur is not None and cur["type"] == "refrain" and not blank and (cur.get("accent") or not cur["lignes"]):
                    cur["lignes"].append(text)
                else:
                    cur = {"type": "refrain", "lignes": [text], "y": ln["y"]}
                    sections.append(cur)
                cur["accent"] = True
                continue
            # ligne normale
            if cur is not None and not blank:
                if cur["type"] == "refrain" and cur.get("accent"):
                    cur = {"type": "couplet", "numero": None, "lignes": [text], "y": ln["y"]}
                    sections.append(cur)
                else:
                    cur["lignes"].append(text)
                continue
            cur = {"type": "couplet", "numero": None, "lignes": [text], "y": ln["y"]}
            sections.append(cur)
        col_sections.append(sections)

    # --- ordre : colonne par colonne ; si les numéros de couplets ne se suivent
    # pas mais se suivent en lisant ligne par ligne (grille), on prend la grille.
    def numseq(secs):
        return [s["numero"] for s in secs if s["type"] == "couplet" and s.get("numero")]

    colmajor = [s for secs in col_sections for s in secs]
    ordered = colmajor
    if numseq(colmajor) != sorted(numseq(colmajor)):
        allsecs = [(ci, s) for ci, secs in enumerate(col_sections) for s in secs]
        rowmajor = [s for ci, s in sorted(allsecs, key=lambda t: (round(t[1]["y"] / 15), t[0]))]
        rn = numseq(rowmajor)
        if all(a < b for a, b in zip(rn, rn[1:])):
            ordered = rowmajor
            flags.append("couplets disposés en grille : lus ligne par ligne (" + " ".join(map(str, numseq(rowmajor))) + ")")

    sections = []
    for s in ordered:
        if not s["lignes"]:
            flags.append(f"section vide ignorée ({s['type']} {s.get('numero') or ''})")
            continue
        out = {"type": s["type"]}
        if s["type"] == "couplet" and s.get("numero") is not None:
            out["numero"] = s["numero"]
        out["lignes"] = s["lignes"]
        sections.append(out)

    recoller(sections, page.page_number, flags)

    nums = numseq(sections)
    if nums and nums != list(range(1, len(nums) + 1)):
        flags.append(f"numéros de couplets tels qu'imprimés : {nums}")
    if nums:
        for s in sections:
            if s["type"] == "couplet" and "numero" not in s:
                flags.append(f"strophe sans numéro dans un chant à couplets numérotés : {s['lignes'][0]!r}")
    if ncols > 2:
        flags.append(f"{ncols} colonnes")
    for s in sections:
        for ln in s["lignes"]:
            if re.search(r"[^\w\s’'«»“”\"\-–—.,;:!?…()\[\]{}/&*°]", ln):
                flags.append(f"caractère inhabituel : {ln!r}")

    return {
        "titre": titre,
        "numero": numero,
        "sections": sections,
        "copyright": " ".join(copyright_lines).strip() or None,
    }


# ---------------------------------------------------------------- corrections validées
# Corrections décidées par le responsable du recueil (décembre 2026), là où le
# PDF est fautif. Chacune est signalée dans le rapport.
def corriger_hec_207(c):
    c["titre"] = "Ô Sauveur, ô vrai Dieu"
    return "titre absent du PDF : « Ô Sauveur, ô vrai Dieu » (choisi par le responsable)"


def corriger_hec_242(c):
    assert [s.get("numero") for s in c["sections"]] == [1, 2, 1, 2]
    assert c["sections"][:2] == c["sections"][2:]
    c["sections"] = c["sections"][:2]
    return "chant imprimé deux fois dans le PDF : une seule copie gardée"


def corriger_hec_202(c):
    s = c["sections"][2]
    assert s["numero"] == 2 and s["lignes"][0].startswith("Repos, divin repos")
    s["numero"] = 3
    return "3e couplet numéroté « 2 » dans le PDF : renuméroté 3"


def corriger_hec_199(c):
    s = c["sections"][4]
    assert s["numero"] == 5 and s["lignes"][0] == "Partout avec Jésus ! `"
    s["lignes"][0] = "Partout avec Jésus !"
    return "signe parasite « ` » retiré (couplet 5)"


CORRECTIONS = {
    ("HEC", 207): corriger_hec_207,
    ("HEC", 242): corriger_hec_242,
    ("HEC", 202): corriger_hec_202,
    ("HEC", 199): corriger_hec_199,
}


def main():
    chants, rapport = [], []
    with pdfplumber.open(PDF) as pdf:
        for recueil, p0, p1 in RECUEILS:
            for pno in range(p0, p1 + 1):
                flags = []
                d = extract_page(pdf.pages[pno - 1], flags)
                attendu = pno - p0 + 1
                numero = d["numero"]
                if numero is None:
                    flags.append(f"numéro absent de la page : {attendu} déduit de la position (index du PDF)")
                    numero = attendu
                elif numero != attendu:
                    flags.append(f"numéro lu {numero} au lieu de {attendu} attendu")
                if not d["titre"]:
                    flags.append("titre absent de la page")
                if not d["sections"]:
                    flags.append("aucune parole sur la page du PDF (page vide)")
                if d["copyright"] and d["copyright"].strip().lower() == "texte":
                    flags.append("mention de droits = « texte » (texte provisoire laissé dans le PDF) : non reprise")
                chant = {"recueil": recueil, "numero": numero, "titre": d["titre"] or "", "sections": d["sections"]}
                if d["copyright"] and d["copyright"].strip().lower() != "texte":
                    chant["copyright"] = d["copyright"]
                chant["page_pdf"] = pno
                if (recueil, numero) in CORRECTIONS:
                    flags.append("CORRECTION VALIDÉE : " + CORRECTIONS[(recueil, numero)](chant))
                chants.append(chant)
                if flags:
                    rapport.append({"recueil": recueil, "numero": numero, "page_pdf": pno, "titre": d["titre"], "alertes": flags})
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(chants, f, ensure_ascii=False, indent=1)
    with open(REPORT, "w", encoding="utf-8") as f:
        json.dump(rapport, f, ensure_ascii=False, indent=1)
    print(dict(Counter(ch["recueil"] for ch in chants)), "- alertes sur", len(rapport), "chants")


if __name__ == "__main__":
    main()
