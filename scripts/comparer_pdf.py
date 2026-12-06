#!/usr/bin/env python3
"""Compare data/chants.json au PDF de référence (chants.pdf).

Usage : python3 scripts/comparer_pdf.py [chants.pdf] [data/chants.json]

Pour chaque recueil, vérifie que les chants issus du PDF sont tous présents
dans le JSON, avec le même numéro, le même titre et dans le même ordre.
Les chants ajoutés plus tard (sans champ "page_pdf") sont ignorés ici.
"""
import json
import sys

import pdfplumber

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from extraire_pdf import RECUEILS, extract_page  # noqa: E402

PDF = sys.argv[1] if len(sys.argv) > 1 else "chants.pdf"
JSON = sys.argv[2] if len(sys.argv) > 2 else "data/chants.json"

chants = json.load(open(JSON, encoding="utf-8"))
ok = True
with pdfplumber.open(PDF) as pdf:
    for recueil, p0, p1 in RECUEILS:
        # dans le PDF : (page, numéro, titre)
        attendu = []
        for pno in range(p0, p1 + 1):
            d = extract_page(pdf.pages[pno - 1], [])
            attendu.append((pno, d["numero"] or pno - p0 + 1, d["titre"] or ""))
        # dans le JSON : chants de ce recueil venant du PDF, dans l'ordre du fichier
        dans_json = [c for c in chants if c["recueil"] == recueil and "page_pdf" in c]
        autres = [c for c in chants if c["recueil"] == recueil and "page_pdf" not in c]
        print(f"{recueil} : {len(attendu)} chants dans le PDF, {len(dans_json)} dans le JSON"
              + (f" (+ {len(autres)} ajouté(s) hors PDF)" if autres else ""))
        if len(attendu) != len(dans_json):
            ok = False
            print("  ✗ nombre de chants différent")
        for (pno, num, titre), c in zip(attendu, dans_json):
            pb = []
            if c["page_pdf"] != pno:
                pb.append(f"page {c['page_pdf']} au lieu de {pno} (ordre différent)")
            if c["numero"] != num:
                pb.append(f"numéro {c['numero']} au lieu de {num}")
            # un titre corrigé à la demande du responsable est signalé dans « note »
            if titre and c["titre"] != titre and f"ancien titre : « {titre} »" not in c.get("note", ""):
                pb.append(f"titre « {c['titre']} » au lieu de « {titre} »")
            if pb:
                ok = False
                print(f"  ✗ {recueil} {num} : " + " ; ".join(pb))
print("✓ Même nombre, mêmes numéros, mêmes titres, même ordre que le PDF." if ok else "✗ Écarts avec le PDF (voir ci-dessus).")
sys.exit(0 if ok else 1)
