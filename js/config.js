// ============================================================
// CONFIGURATION
// Le token Airtable n'est JAMAIS écrit ici (le dépôt est public) :
// il est saisi dans l'appli (⚙️) et reste uniquement sur l'appareil.
// ============================================================

const CONFIG = {
  // Adapte si tes colonnes Airtable ont des noms différents
  FIELDS: {
    url: "Lien",
    nom: "Nom",
    type: "Type",
    note: "Note",
    annee: "Annee",
    genre: "Genre",
    pays: "Pays",
    resume: "Resume",
    personne: "Personne",
    commentaire: "Commentaire",
    imageUrl: "image_url",
  },
};

const SETTINGS_KEY = "dadamovie:settings";
const CACHE_KEY = "dadamovie:cache";

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch {
    return {};
  }
}

function saveSettings(s) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

function clearSettings() {
  localStorage.removeItem(SETTINGS_KEY);
  localStorage.removeItem(CACHE_KEY);
}

function hasSettings() {
  const s = loadSettings();
  return Boolean(s.token && s.baseId && s.table);
}
