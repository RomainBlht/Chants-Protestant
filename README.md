# Recueil de chants — HEC et Reflets

Site web statique, pensé pour le téléphone, qui affiche les paroles des recueils
**Hymnes et Cantiques (HEC)** et **Reflets** pendant le culte.

- Accès direct par numéro, recherche par titre ou paroles (sans tenir compte des accents)
- Une adresse par chant : `/hec/245/`, `/reflets/12/`
- Mode sombre, taille du texte réglable, écran maintenu allumé pendant la lecture
- Fonctionne hors ligne et s'installe sur l'écran d'accueil (PWA)
- Aucune pub, aucun traceur, aucun compte

```bash
npm run verifier   # contrôle des données (data/chants.json)
npm run dev        # site local sur http://localhost:8080
npm run build      # génère le site dans dist/
```

Les consignes complètes (règles sur le contenu, ajout d'un chant, mise en ligne) sont dans
[`CLAUDE.md`](CLAUDE.md).
