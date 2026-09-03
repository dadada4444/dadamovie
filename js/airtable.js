// ============================================================
// Récupération des données via la fonction serverless Netlify
// (le token Airtable n'est plus jamais visible côté navigateur)
// ============================================================

let _cache = null;

async function fetchAllRecords() {
  if (_cache) return _cache;

  const res = await fetch("/.netlify/functions/records");

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Erreur ${res.status} en récupérant les données.\n${body}`);
  }

  const data = await res.json();
  const records = data.records;

  const F = CONFIG.FIELDS;
  const items = records.map((r) => {
    const f = r.fields;
    const genreRaw = f[F.genre];
    const genre = Array.isArray(genreRaw)
      ? genreRaw
      : genreRaw
        ? [genreRaw]
        : [];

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
    };
  });

  _cache = items;
  return items;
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
