// ============================================================
// Import en lot : un lien du type …/#import=85105310,36158361d,…
// (identifiants de fiches SensCritique ; « d » = documentaire, « y2014 » = année si la fiche n'en a pas).
// Chaque fiche est lue sur SensCritique, la liste est affichée,
// puis l'utilisateur valide et tout est ajouté dans Airtable.
// ============================================================

function parseImportHash(hash) {
  const m = String(hash || "").match(/^#import=([\d,dy]+)$/i);
  if (!m) return [];
  const seen = new Set();
  return m[1].split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).flatMap((s) => {
    const mm = s.match(/^(\d+)(d?)(?:y(\d{4}))?$/);
    if (!mm || seen.has(mm[1])) return [];
    seen.add(mm[1]);
    return [{ id: Number(mm[1]), doc: mm[2] === "d", year: mm[3] || null }];
  });
}

function setupImport(onAdded) {
  const wanted = parseImportHash(location.hash);
  if (!wanted.length) return;
  history.replaceState(null, "", location.pathname + location.search);

  document.body.insertAdjacentHTML("beforeend", `
  <dialog id="import-dialog" class="settings add-dialog">
    <form method="dialog" novalidate>
      <h2>Importer une liste</h2>
      <p class="settings-help small">Fiches lues sur SensCritique. Décoche ce que tu ne veux pas, puis valide.</p>
      <label>Recommandé par <span class="muted">(facultatif, pour toute la liste)</span> <input name="personne" autocomplete="off" /></label>
      <ul class="import-list"></ul>
      <p class="settings-msg" role="status"></p>
      <div class="settings-actions">
        <button type="button" class="btn ghost import-close">Fermer</button>
        <button type="button" class="btn primary import-go" disabled>✅ Ajouter</button>
      </div>
    </form>
  </dialog>`);
  const dlg = document.getElementById("import-dialog");
  const form = dlg.querySelector("form");
  const list = dlg.querySelector(".import-list");
  const msg = dlg.querySelector(".settings-msg");
  const go = dlg.querySelector(".import-go");
  dlg.querySelector(".import-close").addEventListener("click", () => dlg.close());

  const rows = wanted.map((w) => ({ ...w, work: null, error: "", status: "" }));
  const checked = () => rows.filter((r, i) => r.work && list.querySelector(`[data-i="${i}"]`)?.checked);

  function render() {
    list.innerHTML = rows.map((r, i) => {
      const label = r.work
        ? `<b>${escapeHtml(r.work.nom)}</b>${r.work.annee ? ` (${escapeHtml(r.work.annee)})` : ""} · ${escapeHtml(r.work.type)}${r.dup ? ` <span class="muted">— déjà dans ta collection</span>` : ""}`
        : r.error ? `❌ fiche ${r.id} : ${escapeHtml(r.error)}` : `⏳ fiche ${r.id}…`;
      return `<li><label class="import-row"><input type="checkbox" data-i="${i}" ${r.work && !r.dup && !r.status ? "checked" : ""} ${!r.work || r.status ? "disabled" : ""} /> <span>${r.status ? `${r.status} ` : ""}${label}</span></label></li>`;
    }).join("");
    const n = checked().length;
    go.textContent = `✅ Ajouter ${n} œuvre${n > 1 ? "s" : ""}`;
    go.disabled = !n;
  }
  list.addEventListener("change", () => {
    const n = checked().length;
    go.textContent = `✅ Ajouter ${n} œuvre${n > 1 ? "s" : ""}`;
    go.disabled = !n;
  });

  async function load() {
    const items = collectionItems();
    const types = typeChoices(items);
    const known = getAllGenres(items);
    for (const r of rows) {
      try {
        const w = await fetchSensCritique(senscritiqueLinkFromId(r.id));
        r.work = {
          nom: w.title,
          type: matchType(r.doc ? "documentaire" : w.type, types) || types[0],
          annee: w.year ? String(w.year) : r.year,
          note: w.rating,
          genre: (w.genres || []).map((g) => matchGenre(g, known)).filter(Boolean),
          pays: w.country || "",
          resume: w.summary || "",
          url: w.senscritique_url,
          imageUrl: safeUrl(w.poster_url || ""),
          personne: "",
          commentaire: "",
        };
        r.dup = findDuplicate(r.work, items);
      } catch (err) {
        r.error = err.message;
      }
      render();
    }
    msg.textContent = "Vérifie la liste, puis valide.";
  }

  go.addEventListener("click", async () => {
    const todo = checked();
    if (!todo.length) return;
    go.disabled = true;
    const personne = form.personne.value.trim();
    let ok = 0;
    for (const r of todo) {
      msg.textContent = `Ajout dans Airtable… (${ok + 1}/${todo.length})`;
      try {
        await createRecord({ ...r.work, personne }, collectionItems());
        r.status = "✅";
        ok++;
        await new Promise((res) => setTimeout(res, 250)); // Airtable : 5 requêtes par seconde au plus
      } catch (err) {
        r.status = "❌";
        r.error = err.message;
        render();
        msg.textContent = `❌ Arrêt à « ${r.work.nom} » : ${err.message}`;
        if (ok) onAdded();
        return;
      }
      render();
    }
    msg.textContent = `✅ ${ok} œuvre${ok > 1 ? "s" : ""} ajoutée${ok > 1 ? "s" : ""} !`;
    go.hidden = true;
    onAdded();
  });

  if (!hasSettings()) {
    alert("Configure d'abord Airtable dans ⚙️, puis rouvre le lien d'import.");
    return;
  }
  render();
  dlg.showModal();
  load();
}
