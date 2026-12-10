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
  if (p.url && !/^\/(film|serie)\//i.test(p.url)) throw new Error("Cette fiche SensCritique n'est ni un film ni une série.");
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

// ------------------------------------------------------------
// Recherche par titre, sans IA : Wikidata connaît l'identifiant
// SensCritique (propriété P10100) de la plupart des films et séries.
// ------------------------------------------------------------
const WD_API = "https://www.wikidata.org/w/api.php";
const NOT_SCREEN = /jeu vidéo|jeu de société|livre|roman|album|chanson|bande dessinée|manga(?! anim)|single|personnage/i;

async function wikidata(params) {
  const res = await fetch(`${WD_API}?${new URLSearchParams({ ...params, format: "json", origin: "*" })}`);
  if (!res.ok) throw new Error(`Wikidata indisponible (${res.status}).`);
  return res.json();
}

/**
 * Cherche un titre. Renvoie les films / séries correspondants, du plus probable au moins probable :
 * [{id (identifiant SensCritique, ou null si Wikidata ne le connaît pas), title, year, description}]
 */
async function searchSensCritique(query) {
  const q = String(query || "").trim();
  const ym = q.match(/^(.*\S)\s+\(?((?:19|20)\d\d)\)?$/); // « Hope 2026 » ou « Hope (2026) »
  const title = ym ? ym[1] : q;
  const wantYear = ym ? Number(ym[2]) : null;
  // 1) recherche par titre (toutes œuvres) + 2) recherche parmi celles qui ont une fiche SensCritique
  const [byLabel, withSc] = await Promise.all([
    wikidata({ action: "wbsearchentities", search: title, language: "fr", uselang: "fr", type: "item", limit: "10" }),
    wikidata({ action: "query", list: "search", srsearch: `${title} haswbstatement:P10100`, srlimit: "10" }),
  ]);
  const ids = [...new Set([
    ...(byLabel.search || []).map((s) => s.id),
    ...(withSc.query?.search || []).map((s) => s.title),
  ])].filter((t) => /^Q\d+$/.test(t)).slice(0, 40);
  if (!ids.length) return [];
  const data = await wikidata({ action: "wbgetentities", ids: ids.join("|"), props: "labels|aliases|descriptions|claims|sitelinks", languages: "fr|en" });
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/^(les?|la|l'|the)\s*/, "").replace(/[^a-z0-9]+/g, " ").trim();
  const wanted = norm(title);
  const list = [];
  ids.forEach((qid, rank) => {
    const e = data.entities?.[qid];
    const c = e?.claims || {};
    const scRaw = c.P10100?.[0]?.mainsnak?.datavalue?.value;
    const isScreen = !!(scRaw || c.P345 || c.P1265 || c.P1267); // fiche SensCritique, IMDb ou AlloCiné
    const description = e?.descriptions?.fr?.value || e?.descriptions?.en?.value || "";
    if (!isScreen || NOT_SCREEN.test(description)) return;
    const label = e.labels?.fr?.value || e.labels?.en?.value || "";
    const names = [label, ...(e.aliases?.fr || []).map((a) => a.value)].map(norm);
    const dates = ["P577", "P580"].flatMap((p) => c[p] || []).map((x) => x.mainsnak?.datavalue?.value?.time).filter(Boolean);
    const year = dates.length ? Math.min(...dates.map((t) => Number(t.slice(1, 5)))) : Number((description.match(/\b(?:19|20)\d\d\b/) || [])[0]) || null;
    let score = Object.keys(e.sitelinks || {}).length - rank;
    if (names.includes(wanted)) score += 100;
    if (wantYear && year && Math.abs(year - wantYear) <= 1) score += 1000;
    list.push({ id: scRaw && /^\d+$/.test(scRaw) ? Number(scRaw) : null, title: label, year, description, score });
  });
  return list.sort((a, b) => b.score - a.score);
}

/** Lien de fiche construit à partir de l'identifiant (SensCritique redirige vers le vrai titre) */
function senscritiqueLinkFromId(id) {
  return `https://www.senscritique.com/film/_/${id}`;
}
