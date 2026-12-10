// ============================================================
// Bouton « Ajouter » : lien SensCritique ou titre → l'IA remplit la fiche,
// l'utilisateur vérifie / corrige, puis l'œuvre est ajoutée dans Airtable.
// ============================================================

const LAST_PERSON_KEY = "dadamovie:last-person";
const DEFAULT_TYPES = ["Film", "Série", "Documentaire"];

const plain = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function collectionItems() {
  return _cache || readCache()?.items || [];
}

/** Types proposés : ceux déjà utilisés dans la base (avec leur orthographe), sinon Film / Série / Documentaire */
function typeChoices(items) {
  const seen = [...new Set(items.map((i) => i.typeRaw).filter(Boolean))];
  const out = [...seen];
  DEFAULT_TYPES.forEach((t) => {
    if (!out.some((x) => plain(x) === plain(t))) out.push(t);
  });
  return out;
}

/** Orthographe de la base pour un type renvoyé par l'IA (film / serie / documentaire) */
function matchType(aiType, choices) {
  const want = plain(aiType);
  return choices.find((c) => plain(c) === want) || choices.find((c) => plain(c).startsWith(want.slice(0, 4))) || "";
}

/** Genre avec l'orthographe déjà utilisée dans la collection si elle existe */
function matchGenre(g, known) {
  return known.find((k) => plain(k) === plain(g)) || String(g || "").trim();
}

/** Œuvre déjà présente (même lien ou même titre + année) */
function findDuplicate(work, items) {
  const url = senscritiqueUrl(work.url);
  return items.find(
    (i) =>
      (url && senscritiqueUrl(i.url) === url) ||
      (plain(i.nom) === plain(work.nom) && (!work.annee || !i.annee || String(i.annee) === String(work.annee)))
  );
}

function addDialogHtml() {
  return `
  <dialog id="add-dialog" class="settings add-dialog">
    <form method="dialog" novalidate>
      <h2>Ajouter</h2>
      <section class="add-step add-search">
        <label>Lien SensCritique ou titre
          <input name="query" autocomplete="off" spellcheck="false" placeholder="https://www.senscritique.com/film/… ou « Dune 2021 »" />
        </label>
        <p class="settings-help small">Avec un lien, la fiche est lue directement sur SensCritique. Avec un titre, l'IA cherche d'abord la bonne page (ajoute l'année ou « série » si le titre est ambigu).</p>
        <label>Recommandé par <input name="personne" autocomplete="off" /></label>
        <label>Commentaire <textarea name="commentaire" rows="2"></textarea></label>
        <div class="settings-actions">
          <button type="button" class="btn ghost add-manual">Remplir à la main</button>
          <button type="button" class="btn primary add-lookup">🔎 Chercher</button>
        </div>
      </section>

      <section class="add-step add-form" hidden>
        <div class="add-preview">
          <img class="add-poster" alt="" hidden />
          <div class="add-poster-empty">Pas d'affiche</div>
          <div class="add-found small"></div>
        </div>
        <div class="add-alts" hidden></div>
        <label>Titre * <input name="nom" autocomplete="off" required /></label>
        <div class="add-row">
          <label>Type <select name="type"></select></label>
          <label>Année <input name="annee" inputmode="numeric" autocomplete="off" /></label>
          <label>Note <input name="note" inputmode="decimal" autocomplete="off" placeholder="/10" /></label>
        </div>
        <label>Genres <span class="muted">(séparés par des virgules)</span> <input name="genre" autocomplete="off" /></label>
        <label>Pays <input name="pays" autocomplete="off" /></label>
        <label>Résumé <textarea name="resume" rows="4"></textarea></label>
        <label>Lien SensCritique <input name="url" autocomplete="off" spellcheck="false" /></label>
        <label>Lien de l'affiche <input name="imageUrl" autocomplete="off" spellcheck="false" /></label>
      </section>

      <p class="settings-msg" role="status"></p>
      <div class="settings-actions add-actions">
        <button type="button" class="btn ghost add-back" hidden>← Autre recherche</button>
        <button type="button" class="btn ghost add-close">Fermer</button>
        <button type="button" class="btn primary add-save" hidden>✅ Ajouter à la collection</button>
      </div>
    </form>
  </dialog>`;
}

function setupAdd(onAdded) {
  document.body.insertAdjacentHTML("beforeend", addDialogHtml());
  const dlg = document.getElementById("add-dialog");
  const form = dlg.querySelector("form");
  const msg = dlg.querySelector(".settings-msg");
  const searchStep = dlg.querySelector(".add-search");
  const formStep = dlg.querySelector(".add-form");
  const poster = dlg.querySelector(".add-poster");
  const posterEmpty = dlg.querySelector(".add-poster-empty");
  const found = dlg.querySelector(".add-found");
  const alts = dlg.querySelector(".add-alts");
  const btn = (c) => dlg.querySelector(c);
  let busy = false;

  // La partie « lien / recommandé par / commentaire » reste toujours visible ;
  // la fiche détaillée apparaît dessous une fois trouvée.
  function showStep(step) {
    searchStep.hidden = false;
    formStep.hidden = step !== "form";
    btn(".add-save").hidden = step !== "form";
    btn(".add-back").hidden = true;
    btn(".add-lookup").textContent = step === "form" ? "🔎 Chercher à nouveau" : "🔎 Chercher";
  }

  function updatePoster() {
    const url = safeUrl(form.imageUrl.value.trim());
    poster.hidden = !url;
    posterEmpty.hidden = Boolean(url);
    if (url && poster.getAttribute("src") !== url) poster.src = url;
  }
  poster.addEventListener("error", () => {
    poster.hidden = true;
    posterEmpty.hidden = false;
    posterEmpty.textContent = "Affiche introuvable (lien à corriger)";
  });
  form.imageUrl.addEventListener("input", updatePoster);

  function fillForm(w) {
    const items = collectionItems();
    const types = typeChoices(items);
    form.type.innerHTML = types.map((t) => `<option>${escapeHtml(t)}</option>`).join("");
    form.type.value = matchType(w.type, types) || types[0];
    const known = getAllGenres(items);
    form.nom.value = w.title || "";
    form.annee.value = w.year || "";
    form.note.value = Number.isFinite(Number(w.rating)) && w.rating !== null && w.rating !== "" ? String(w.rating).replace(".", ",") : "";
    form.genre.value = (w.genres || []).map((g) => matchGenre(g, known)).filter(Boolean).join(", ");
    form.pays.value = w.country || "";
    form.resume.value = w.summary || "";
    form.url.value = w.senscritique_url || "";
    form.imageUrl.value = w.poster_url || "";
    posterEmpty.textContent = "Pas d'affiche";
    updatePoster();
    const list = (w.alternatives || []).filter((a) => senscritiqueUrl(a.senscritique_url));
    alts.hidden = !list.length;
    alts.innerHTML = list.length
      ? `<p class="settings-help small">Ce n'est pas le bon ? Autres résultats :</p>` +
        list.map((a) => `<button type="button" class="chip" data-url="${escapeHtml(senscritiqueUrl(a.senscritique_url))}">${escapeHtml(a.title || "?")}${a.year ? ` (${escapeHtml(a.year)})` : ""}</button>`).join("")
      : "";
  }

  async function lookup(query) {
    if (busy) return;
    if (!query.trim()) {
      msg.textContent = "Colle un lien SensCritique ou tape un titre.";
      return;
    }
    busy = true;
    btn(".add-lookup").disabled = true;
    try {
      const items = collectionItems();
      const given = senscritiqueUrl(query);
      let w;
      if (given) {
        // Lien direct : lecture de la fiche SensCritique, sans IA (l'IA seulement en secours)
        msg.textContent = "🎟️ Lecture de la fiche SensCritique…";
        try {
          w = await fetchSensCritique(given);
        } catch (err) {
          if (!getGeminiKey()) throw err;
          msg.textContent = "🤖 Lecture directe impossible, l'IA prend le relais…";
          w = await lookupWork(given, { genres: getAllGenres(items) });
          w.senscritique_url = given; // le lien donné fait foi
        }
      } else {
        // Titre seul : d'abord sans IA (Wikidata → identifiant SensCritique → fiche officielle)
        msg.textContent = "🔎 Recherche du titre…";
        let hits = [];
        try {
          hits = await searchSensCritique(query);
        } catch {
          /* Wikidata indisponible : on passe à l'IA */
        }
        // Le plus probable doit avoir une fiche SensCritique connue, sinon on ne devine pas
        const best = hits[0];
        if (best?.id) {
          try {
            w = await fetchSensCritique(senscritiqueLinkFromId(best.id));
          } catch {
            /* fiche illisible : on passe à l'IA */
          }
        }
        if (w) {
          w.alternatives = hits
            .filter((h) => h.id && h !== best)
            .slice(0, 4)
            .map((h) => ({ title: h.title, year: h.year, senscritique_url: senscritiqueLinkFromId(h.id) }));
        } else if (!getGeminiKey()) {
          throw new Error(best
            ? `« ${best.title}${best.year ? ` (${best.year})` : ""} » trouvé, mais sans lien SensCritique connu : colle le lien SensCritique, ou ajoute une clé Gemini dans ⚙️.`
            : "Titre introuvable. Vérifie l'orthographe, colle le lien SensCritique, ou ajoute une clé Gemini dans ⚙️.");
        } else {
          // Pas trouvé : l'IA cherche la bonne page, puis on lit la fiche officielle
          msg.textContent = "🤖 L'IA cherche la page SensCritique… (quelques secondes)";
          w = await lookupWork(query, { genres: getAllGenres(items) });
          const sc = senscritiqueUrl(w.senscritique_url);
          if (sc && senscritiqueId(sc)) {
            msg.textContent = "🎟️ Page trouvée, lecture de la fiche…";
            try {
              const official = await fetchSensCritique(sc);
              w = { ...official, alternatives: w.alternatives || [] };
            } catch {
              /* fiche illisible : on garde les infos trouvées par l'IA */
            }
          }
        }
      }
      if (!w.found && !w.title) {
        msg.textContent = "❌ Œuvre introuvable sur SensCritique. Essaie avec le lien, ou remplis à la main.";
        return;
      }
      fillForm(w);
      showStep("form");
      const sc = senscritiqueUrl(w.senscritique_url);
      found.innerHTML = sc
        ? `🎟️ Fiche trouvée : <a href="${escapeHtml(sc)}" target="_blank" rel="noopener">ouvrir sur SensCritique</a> pour vérifier.`
        : "⚠️ Aucun lien SensCritique trouvé : vérifie les infos.";
      const dup = findDuplicate({ url: w.senscritique_url, nom: w.title, annee: w.year }, items);
      msg.textContent = dup ? `⚠️ « ${dup.nom} » est déjà dans ta collection.` : "Vérifie et corrige si besoin, puis valide.";
    } catch (err) {
      msg.textContent = `❌ ${err.message}`;
      if (!senscritiqueUrl(query)) {
        // Secours sans quota : chercher soi-même sur SensCritique, puis coller le lien
        msg.insertAdjacentHTML("beforeend", `<br><a href="https://www.senscritique.com/search?query=${encodeURIComponent(query.trim())}" target="_blank" rel="noopener">🔎 Chercher « ${escapeHtml(query.trim())} » sur SensCritique ↗</a>, puis copie le lien de la fiche ici.`);
      }
    } finally {
      busy = false;
      btn(".add-lookup").disabled = false;
    }
  }

  function readWork() {
    const num = (v) => {
      const n = parseFloat(String(v).replace(",", "."));
      return Number.isFinite(n) ? n : null;
    };
    return {
      nom: form.nom.value.trim(),
      type: form.type.value,
      annee: form.annee.value.trim().replace(/\D/g, "").slice(0, 4) || null,
      note: num(form.note.value),
      genre: form.genre.value.split(",").map((g) => g.trim()).filter(Boolean),
      pays: form.pays.value.trim(),
      resume: form.resume.value.trim(),
      url: safeUrl(form.url.value.trim()),
      imageUrl: safeUrl(form.imageUrl.value.trim()),
      personne: form.personne.value.trim(),
      commentaire: form.commentaire.value.trim(),
    };
  }

  async function save() {
    if (busy) return;
    const w = readWork();
    if (!w.nom) {
      msg.textContent = "Il faut au moins un titre.";
      form.nom.focus();
      return;
    }
    const dup = findDuplicate(w, collectionItems());
    if (dup && !confirm(`« ${dup.nom} » est déjà dans ta collection. L'ajouter quand même ?`)) return;
    busy = true;
    btn(".add-save").disabled = true;
    msg.textContent = "Ajout dans Airtable…";
    try {
      await createRecord(w, collectionItems());
      if (w.personne) localStorage.setItem(LAST_PERSON_KEY, w.personne);
      msg.textContent = `✅ « ${w.nom} » ajouté !`;
      setTimeout(() => dlg.close(), 800);
      onAdded();
    } catch (err) {
      msg.textContent = `❌ ${err.message}`;
    } finally {
      busy = false;
      btn(".add-save").disabled = false;
    }
  }

  function open() {
    if (!hasSettings()) {
      openSettings();
      return;
    }
    form.reset();
    form.personne.value = localStorage.getItem(LAST_PERSON_KEY) || "";
    msg.textContent = getGeminiKey() ? "" : "ℹ️ Sans clé Gemini (⚙️), colle un lien SensCritique (la recherche par titre a besoin de l'IA).";
    showStep("search");
    if (!dlg.open) dlg.showModal();
    form.query.focus();
  }

  document.getElementById("add-btn").addEventListener("click", open);
  btn(".add-lookup").addEventListener("click", () => lookup(form.query.value));
  form.query.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      lookup(form.query.value);
    }
  });
  btn(".add-manual").addEventListener("click", () => {
    const q = form.query.value.trim();
    const link = senscritiqueUrl(q);
    fillForm({ title: link ? "" : q, senscritique_url: link });
    found.textContent = "";
    msg.textContent = "";
    showStep("form");
  });
  alts.addEventListener("click", (e) => {
    const b = e.target.closest("[data-url]");
    if (b) {
      form.query.value = b.dataset.url;
      lookup(b.dataset.url);
    }
  });
  btn(".add-back").addEventListener("click", () => {
    msg.textContent = "";
    showStep("search");
  });
  btn(".add-close").addEventListener("click", () => dlg.close());
  btn(".add-save").addEventListener("click", save);
}
