# Reflets 1-270 : site / PDF reflets4.com 2026

Le PDF « Paroles des chants » de reflets4.com (février 2026) est la **version de référence** des Reflets.
Le 6 décembre 2026, à la demande du responsable, les paroles de Reflets 1 à 270 (reprises au départ du
PDF « HC-Reflets-Paroles » de juin 2020) ont été **mises à jour d'après ce PDF 2026**. Chaque chant
modifié porte une `note` dans `data/chants.json` qui dit ce qui a changé.

## Ce qui a été mis à jour

- **Mots** : 16, 22, 49, 61, 78, 80, 82 (2e fois « De toi je parle »), 96, 101 (« La mer est immense »),
  109, 117, 122, 135, 137, 148, 166, 168, 184, 187, 267.
- **Erreur du PDF 2020** : 98, 99, 100 (paroles et mentions de droits décalées) ; mention de droits du 165.
- **Paroles ajoutées** : 137 (refrain « Ô relève-nous… »), 205 (reprise de « Que votre cœur ne se
  trouble pas… »), 171 (« nom » qui manquait, vers et ordre de 2026), 180 (version « vous »).
- **Ordre** : 62 (refrain après le couplet 1).
- **Refrains repérés et rappels imprimés** : 2, 7, 20, 165, 175, 255 ; 251 et 180 avec « x 2 » comme imprimé.
- **Marques « x 2 »** : 121, 142, 165, 175, 213.
- **Sous-titres** (champ `sous_titre`, affichés sous le titre) : 170 « (2 Corinthiens 13 v. 13) »,
  252 « (Donne-moi, Seigneur) », 262 « (Tu as réalisé) ».
- **Titres** : 13 titres corrigés plus tôt, et 4, 11, 34, 62, 77, 78, 89.
- **Majuscules** en début de vers (35 chants) et **ponctuation** (26 chants, surtout guillemets « »).

## Différences gardées volontairement

- **Accents sur les majuscules** : le PDF 2026 écrit souvent « A », « Eternel », « Esaïe », « Etonnement »,
  « Epreuve » sans accent, et « fideles » (165). Le site garde « À », « Éternel »… (titres 42, 75, 162,
  163, 164, 191, 192, 202, 218, 242 et une vingtaine de « À » dans les paroles).
- **101** : « que ferions-nous » (couplet 2) est gardé, à la demande du responsable (2026 : « serions-nous »).
- **294** : titre complet « Environné de calme et de puissance » (2026 : « Environné de calme… »).

## Fausses alertes de la comparaison automatique

Dues à la mise en page du PDF 2026 (deux colonnes, mentions imprimées en grand), pas à des écarts réels :
80, 154 (« Tu es là » imprimé dans une colonne à droite), 219 (« 1.-3. », « 4. » devant le refrain),
249, et les mentions de droits imprimées dans le corps du texte (23, 34, 36, 48, 135, 167, 173, 175,
177, 178, 179, 180, 182, 187, 193). Mentions « SECLI n° 2015013 » : seule l'espace diffère.

Pour refaire la comparaison : extraire le PDF dans un fichier à part
(`python3 scripts/extraire_reflets4.py reflets4-paroles.pdf 1 270 /tmp/pdf2026.json`), puis comparer.
