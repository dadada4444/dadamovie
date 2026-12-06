# 🎬 DadaMovie — Bobine

Ma collection de films, séries et vidéos (base Airtable) en mur d'affiches, avec recherche
et filtres par type, genre et note. Installable sur le téléphone, consultable hors ligne.

👉 **https://dadada4444.github.io/dadamovie/**

## Installer sur Android
1. Ouvrir le lien dans Chrome.
2. Menu ⋮ → **Ajouter à l'écran d'accueil** (ou « Installer l'application »).

## Première ouverture : relier Airtable
Touche **⚙️** et remplis :
- **Token** : à créer sur https://airtable.com/create/tokens avec **uniquement** le droit
  `data.records:read` et l'accès à ta base (lecture seule).
- **ID de la base** : commence par `app…` (visible dans l'URL de ta base).
- **Nom de la table** : son nom exact.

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
