// ============================================================
// Récupération des données : appel direct à l'API Airtable avec le
// token enregistré sur l'appareil, + copie locale pour le hors-ligne.
// ============================================================

let _cache = null;

/** Transforme les enregistrements Airtable en œuvres */
function mapRecords(records) {
  const F = CONFIG.FIELDS;
  return records.map((r) => {
    const f = r.fields;
    const genreRaw = f[F.genre];
    const genre = Array.isArray(genreRaw) ? genreRaw : genreRaw ? [genreRaw] : [];
    return {
      id: r.id,
      url: f[F.url] || "",
      nom: f[F.nom] || "(sans titre)",
      type: (f[F.type] || "").toLowerCase(),
      note: typeof f[F.note] === "number" ? f[F.note] : null,
      annee: f[F.annee] || null,
      genre,
      pays: f[F.pays] || "",
      resume: f[F.resume] || "",
      personne: f[F.personne] || "",
      commentaire: f[F.commentaire] || "",
      imageUrl: f[F.imageUrl] || "",
      // Forme d'origine dans Airtable (pour écrire les nouveaux ajouts de la même façon)
      typeRaw: f[F.type] || "",
      genreIsList: Array.isArray(genreRaw),
      anneeIsNumber: typeof f[F.annee] === "number",
    };
  });
}

/** Copie locale (dernière liste téléchargée), ou null */
function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY));
    return c && Array.isArray(c.items) ? c : null;
  } catch {
    return null;
  }
}

/** Télécharge toute la table depuis Airtable (pagination par 100) */
async function fetchFromAirtable(settings = loadSettings()) {
  const { token, baseId, table } = settings;
  const records = [];
  let offset;
  do {
    const url = new URL(`https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(table)}`);
    url.searchParams.set("pageSize", "100");
    if (offset) url.searchParams.set("offset", offset);
    let res;
    try {
      res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    } catch {
      throw new Error("Pas de connexion à Airtable (réseau indisponible ?).");
    }
    if (!res.ok) {
      const hints = {
        401: "Token refusé : vérifie qu'il est complet et toujours valide.",
        403: "Accès refusé ou table introuvable. Vérifie : 1) le nom de la table (le plus sûr : son ID « tbl… » visible dans l'URL Airtable) ; 2) l'ID de la base (app…) ; 3) que le token a bien accès à CETTE base (rubrique « Access » du token).",
        404: "Base ou table introuvable : vérifie l'ID de base (app…) et le nom exact de la table (ou son ID « tbl… »).",
        422: "Requête refusée : vérifie le nom exact de la table.",
        429: "Trop de requêtes : réessaie dans quelques secondes.",
      };
      throw new Error(hints[res.status] || `Airtable a répondu ${res.status}.`);
    }
    const data = await res.json();
    records.push(...data.records);
    offset = data.offset;
  } while (offset);
  return mapRecords(records);
}

/** Télécharge, met à jour la copie locale et le cache mémoire */
async function refreshRecords() {
  const items = await fetchFromAirtable();
  _cache = items;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: new Date().toISOString(), items }));
  } catch {
    /* stockage plein : on garde juste la version en mémoire */
  }
  return items;
}

async function fetchAllRecords() {
  if (_cache) return _cache;
  return refreshRecords();
}

/**
 * Ajoute une œuvre dans Airtable. `work` : { nom, url, type, annee, genre[], pays, note, resume, personne, commentaire, imageUrl }.
 * Les valeurs sont écrites comme celles déjà présentes dans la base (genres en liste ou en texte, année en nombre ou en texte).
 */
async function createRecord(work, items = _cache || readCache()?.items || []) {
  const { token, baseId, table } = loadSettings();
  const F = CONFIG.FIELDS;
  const genreAsList = items.some((i) => i.genreIsList);
  const anneeAsNumber = !items.length || items.some((i) => i.anneeIsNumber);
  const fields = {};
  const put = (k, v) => {
    if (v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)) fields[F[k]] = v;
  };
  put("nom", work.nom);
  put("url", work.url);
  put("type", work.type);
  put("annee", work.annee ? (anneeAsNumber ? Number(work.annee) : String(work.annee)) : null);
  put("genre", genreAsList ? work.genre : work.genre.join(", "));
  put("pays", work.pays);
  put("note", Number.isFinite(work.note) ? work.note : null);
  put("resume", work.resume);
  put("personne", work.personne);
  put("commentaire", work.commentaire);
  put("imageUrl", work.imageUrl);
  let res;
  try {
    res = await fetch(`https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(table)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // typecast : Airtable crée au besoin un nouveau genre / type dans les listes de choix
      body: JSON.stringify({ records: [{ fields }], typecast: true }),
      cache: "no-store",
    });
  } catch {
    throw new Error("Pas de connexion à Airtable (réseau indisponible ?).");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const msg = data?.error?.message || "";
    if (res.status === 401 || res.status === 403)
      throw new Error("Airtable refuse l'ajout : ton token est en lecture seule. Crée un token avec les droits data.records:read ET data.records:write (⚙️ Réglages).");
    if (res.status === 422) throw new Error(`Airtable refuse une valeur (${msg || "champ invalide"}). Vérifie les noms de colonnes.`);
    throw new Error(`Airtable a répondu ${res.status}${msg ? ` : ${msg}` : ""}.`);
  }
  _cache = null;
  return res.json();
}

/** N'autorise que les liens http(s) (évite les liens « javascript: ») */
function safeUrl(url) {
  return /^https?:\/\//i.test(url || "") ? url : "";
}

function getSource(item) {
  const url = item.url || "";
  if (url.includes("senscritique.com")) return "senscritique";
  if (url.includes("youtube.com") || url.includes("youtu.be")) return "youtube";
  return "autre";
}

function getYoutubeThumbnail(url) {
  let id = null;
  const shortMatch = url.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/);
  const longMatch = url.match(/[?&]v=([A-Za-z0-9_-]{6,})/);
  const shortsMatch = url.match(/youtube\.com\/shorts\/([A-Za-z0-9_-]{6,})/);
  if (shortMatch) id = shortMatch[1];
  else if (longMatch) id = longMatch[1];
  else if (shortsMatch) id = shortsMatch[1];
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
}

const TYPE_LABELS = {
  film: "Film",
  serie: "Série",
  documentaire: "Documentaire",
  video: "Vidéo",
};

function typeLabel(type) {
  return TYPE_LABELS[type] || (type ? type : "");
}

function getAllGenres(items) {
  const set = new Set();
  items.forEach((i) => i.genre.forEach((g) => set.add(g)));
  return [...set].sort((a, b) => a.localeCompare(b));
}

function getAllTypes(items) {
  const set = new Set();
  items.forEach((i) => i.type && set.add(i.type));
  return [...set].sort();
}
