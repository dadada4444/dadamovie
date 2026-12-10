// ============================================================
// Lecture directe d'une fiche SensCritique, sans IA.
// On interroge l'API de données qu'utilise le site SensCritique lui-même
// (apollo.senscritique.com, ouverte aux autres sites). API non officielle :
// si elle change un jour, l'appli se rabat sur l'IA.
// ============================================================

const SC_API = "https://apollo.senscritique.com/";
const SC_QUERY = `query Fiche($id: Int!) { product(id: $id) {
  id title originalTitle yearOfProduction dateRelease url rating
  genresInfos { label } countries { name } medias { picture } synopsis
} }`;

/** Identifiant numérique d'une fiche à partir de son lien (…/film/titre/123456) */
function senscritiqueId(url) {
  const m = String(url || "").match(/senscritique\.com\/(?:film|serie)\/[^/?#\s]+\/(\d+)/i);
  return m ? Number(m[1]) : null;
}

/** Récupère la fiche et la renvoie au même format que la recherche par IA */
async function fetchSensCritique(url) {
  const id = senscritiqueId(url);
  if (!id) throw new Error("Lien SensCritique incomplet : il doit finir par un numéro (…/film/titre/123456).");
  let res;
  try {
    res = await fetch(SC_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: SC_QUERY, variables: { id } }),
      cache: "no-store",
    });
  } catch {
    throw new Error("SensCritique ne répond pas (réseau ?).");
  }
  const data = await res.json().catch(() => ({}));
  const p = data?.data?.product;
  if (!res.ok || !p) throw new Error("Fiche SensCritique introuvable.");
  const genres = (p.genresInfos || []).map((g) => g.label).filter(Boolean);
  const isSerie = /\/serie\//i.test(p.url || url);
  const isDoc = genres.some((g) => /documentaire/i.test(g));
  const year = p.yearOfProduction || (p.dateRelease ? Number(String(p.dateRelease).slice(0, 4)) : null);
  return {
    found: true,
    senscritique_url: p.url ? `https://www.senscritique.com${p.url}` : senscritiqueUrl(url),
    title: p.title || p.originalTitle || "",
    type: isSerie ? "serie" : isDoc ? "documentaire" : "film",
    year: year || null,
    genres: genres.filter((g) => !/documentaire/i.test(g) || !isDoc || genres.length === 1),
    country: (p.countries || []).map((c) => c.name).filter(Boolean).join(", "),
    rating: typeof p.rating === "number" ? Math.round(p.rating * 10) / 10 : null,
    summary: p.synopsis || "",
    poster_url: p.medias?.picture || "",
    alternatives: [],
    source: "senscritique",
  };
}
