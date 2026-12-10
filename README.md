# 🎬 DadaMovie — Bobine

Ma collection de films, séries et vidéos (base Airtable) en mur d'affiches, avec recherche
et filtres par type, genre et note. Installable sur le téléphone, consultable hors ligne.

👉 **https://dadada4444.github.io/dadamovie/**

## Installer sur Android
1. Ouvrir le lien dans Chrome.
2. Menu ⋮ → **Ajouter à l'écran d'accueil** (ou « Installer l'application »).

## Première ouverture : relier Airtable
Touche **⚙️** et remplis :
- **Token** : à créer sur https://airtable.com/create/tokens avec les droits
  `data.records:read` et `data.records:write` (pour le bouton Ajouter), et l'accès à ta base seulement.
- **Clé IA Gemini** (facultatif) : clé gratuite sur aistudio.google.com, pour que le bouton
  **＋ Ajouter** retrouve la fiche SensCritique et remplisse les infos. Reprise automatiquement
  si elle est déjà enregistrée dans ScoraDada sur le même téléphone.
- **ID de la base** : commence par `app…` (visible dans l'URL de ta base).
- **Nom de la table** : son nom exact.

## Ajouter une œuvre
Bouton **＋ Ajouter** : colle un lien SensCritique ou tape un titre, puis vérifie, corrige et valide.
- **Lien SensCritique** : la fiche est lue directement (titre, type, année, genres, pays, note, résumé, affiche).
- **Titre** : recherche sans IA via Wikidata, qui connaît le lien SensCritique de beaucoup d'œuvres ;
  sinon l'IA Gemini (si une clé est enregistrée) ; sinon un lien ouvre la recherche SensCritique
  pour copier le lien de la fiche.
- On peut aussi tout remplir à la main.

## Sécurité
- Le token n'est **jamais** dans ce dépôt (public) : il est saisi dans l'appli et reste
  uniquement sur l'appareil (stockage du navigateur). Bouton « Oublier » pour l'effacer.
- L'appli parle directement à Airtable ; le service worker ne met jamais ces appels en cache.
- La dernière liste téléchargée est gardée sur l'appareil pour fonctionner sans réseau
  (bouton ↻ pour mettre à jour).

## Affiches
- **SensCritique** : colonne `image_url` de la base.
- **YouTube** : miniature déduite du lien.
- **Autre source** : icône neutre.

## Colonnes Airtable
Les noms de colonnes se règlent dans `js/config.js` (`FIELDS`).

## Lancer en local
```
python -m http.server 8000
```
puis http://localhost:8000
