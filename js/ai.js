// ============================================================
// IA (Google Gemini) : retrouve la fiche SensCritique d'un film / d'une série
// et en extrait les informations. La clé API reste UNIQUEMENT sur l'appareil.
// ============================================================

const GEMINI_KEY = "dadamovie:gemini-key";
// Même site (dadada4444.github.io) que ScoraDada : si la clé y est déjà enregistrée, on la réutilise.
const SHARED_GEMINI_KEY = "scoradada:gemini-key";
const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_MODELS = ["gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"];

function getGeminiKey() {
  try {
    return localStorage.getItem(GEMINI_KEY) || localStorage.getItem(SHARED_GEMINI_KEY) || "";
  } catch {
    return "";
  }
}

function setGeminiKey(k) {
  if (k) localStorage.setItem(GEMINI_KEY, k);
  else localStorage.removeItem(GEMINI_KEY);
}

/** Lien de fiche SensCritique valide (film ou série), sinon "" */
function senscritiqueUrl(v) {
  const m = String(v || "").trim().match(/^https?:\/\/(www\.)?senscritique\.com\/(film|serie)\/[^\s?#]+/i);
  return m ? m[0].replace(/^http:/, "https:").replace("://senscritique", "://www.senscritique") : "";
}

function buildLookupPrompt(query, ctx) {
  const link = senscritiqueUrl(query);
  const what = link
    ? `Voici le lien de la fiche SensCritique : ${link}\nLis cette page.`
    : `L'utilisateur cherche : « ${query} ».\nTrouve la fiche correspondante sur senscritique.com (film, série ou documentaire) avec une recherche web.`;
  return `${what}

Réponds UNIQUEMENT avec un objet JSON (sans texte autour) :
{
  "found": true/false,
  "senscritique_url": "lien exact de la fiche, https://www.senscritique.com/film/... ou /serie/...",
  "title": "titre français tel qu'affiché sur SensCritique",
  "type": "film" | "serie" | "documentaire",
  "year": année de sortie (nombre),
  "genres": ["genres en français"],
  "country": "pays d'origine en français",
  "rating": note moyenne SensCritique sur 10 (nombre à une décimale) ou null,
  "summary": "résumé en français, 2 ou 3 phrases",
  "poster_url": "lien direct de l'affiche (image media.senscritique.com si possible), ou \\"\\"",
  "alternatives": [{"title": "...", "year": 2000, "senscritique_url": "..."}]
}
Règles :
- N'invente rien : si une information est introuvable, mets null ou "".
- "senscritique_url" doit être un vrai lien de fiche SensCritique que tu as trouvé, jamais un lien deviné.
- Un documentaire est rangé dans /film/ sur SensCritique : mets "type": "documentaire" si c'en est un.
- Si plusieurs œuvres correspondent au titre, choisis la plus connue et mets les autres (3 au plus) dans "alternatives".
${ctx.genres.length ? `- Pour les genres, reprends si possible l'orthographe déjà utilisée dans la collection : ${ctx.genres.join(", ")}.` : ""}`;
}

/** Extrait le premier objet JSON d'une réponse texte */
function parseJsonAnswer(text) {
  const s = String(text || "");
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Réponse de l'IA illisible.");
  return JSON.parse(s.slice(start, end + 1));
}

function geminiError(status, body) {
  const msg = body?.error?.message || "";
  if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(msg + JSON.stringify(body?.error?.details || ""))) return "Clé Gemini refusée : vérifie-la dans ⚙️.";
  if (status === 401 || status === 403) return `Cette clé n'a pas accès à Gemini (${msg || status}).`;
  if (status === 429) return "Quota gratuit Gemini épuisé sur tous les modèles : réessaie plus tard (le quota se recharge chaque minute et chaque jour).";
  if (status >= 500) return `Les serveurs de Google ne répondent pas (${status}). Réessaie plus tard.`;
  return `Erreur de l'IA (${status}) : ${msg || "inconnue"}`;
}

/**
 * Cherche une œuvre (lien SensCritique ou titre). Renvoie l'objet JSON de l'IA.
 * Essaie les modèles dans l'ordre ; recherche Google + lecture de lien activées.
 */
async function lookupWork(query, ctx) {
  const key = getGeminiKey();
  if (!key) throw new Error("Il faut une clé Gemini : touche ⚙️ pour l'ajouter.");
  const body = {
    contents: [{ role: "user", parts: [{ text: buildLookupPrompt(query, ctx) }] }],
    tools: [{ google_search: {} }, { url_context: {} }],
    generationConfig: { temperature: 0.2 },
  };
  let last = null;
  for (const model of GEMINI_MODELS) {
    let res;
    try {
      res = await fetch(`${GEMINI_API}/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error("Pas de connexion à l'IA (réseau indisponible ?).");
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
      return parseJsonAnswer(text);
    }
    last = { status: res.status, data };
    // Modèle inconnu, surchargé ou quota épuisé (chaque modèle a son propre quota) : on essaie le suivant.
    // Clé refusée : inutile d'insister.
    if (!(res.status === 404 || res.status === 429 || res.status >= 500 || (res.status === 400 && /model|tool/i.test(data?.error?.message || "")))) break;
  }
  throw new Error(geminiError(last.status, last.data));
}
