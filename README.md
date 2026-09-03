# Bobine — ma collection de films, séries et vidéos

Site statique (HTML/CSS/JS, sans framework) affichant ta base Airtable sous
forme de mur d'affiches, avec recherche et filtres par type, genre et note.

## 1. Configurer

Ouvre `js/config.js` et remplis :
- `AIRTABLE_TOKEN` : ton token Airtable **en lecture seule**
- `BASE_ID` : l'ID de ta base (commence par `app...`)
- `TABLE_NAME` : le nom exact de ta table
- `FIELDS` : vérifie que chaque nom correspond exactement à tes colonnes
  Airtable (attention aux majuscules/accents)

## 2. Lancer en local

Depuis ce dossier, dans un terminal :

```
python -m http.server 8000
```

Puis ouvre http://localhost:8000

(`python` sans le 3 sur Windows si `python3` n'est pas reconnu.)

## 3. Comment les affiches sont choisies

- **SensCritique** : utilise la colonne `image_url` de ta base.
- **YouTube** : la miniature est générée automatiquement à partir de
  l'identifiant de la vidéo dans le lien, aucune colonne nécessaire.
- **Autre source** : une icône de substitution neutre est affichée, aucune
  image n'est requise.

## 4. Déployer sur GitHub Pages (plus tard)

Même procédure que pour ton premier site (dossier-electoral) : crée un
dépôt, pousse ces fichiers, active GitHub Pages dans les Settings.
⚠️ Le token Airtable dans `config.js` sera visible si le dépôt est public —
comme il est en lecture seule, le seul risque est la consultation de tes
données, jamais leur modification.
