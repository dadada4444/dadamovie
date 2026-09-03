// ============================================================
// Rendu de la page : grille filtrable de films/séries/vidéos
// ============================================================

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

const ICON_PLACEHOLDER = `
  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="5" width="18" height="14" rx="2" stroke="#F3F1EA" stroke-width="1.4"/>
    <path d="M3 9h18M7 5v4M17 5v4" stroke="#F3F1EA" stroke-width="1.4"/>
  </svg>`;

const ICON_TICKET = `
  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3 9a2 2 0 002 2v2a2 2 0 00-2 2v0a2 2 0 002 2h14a2 2 0 002-2v0a2 2 0 00-2-2v-2a2 2 0 002-2v0a2 2 0 00-2-2H5a2 2 0 00-2 2z"
      stroke="#D9A94E" stroke-width="1.3"/>
    <path d="M10 6v12" stroke="#D9A94E" stroke-width="1.3" stroke-dasharray="1.6 1.6"/>
  </svg>`;

const ICON_PLAY = `
  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M8 5.5v13l11-6.5-11-6.5z" fill="#F3F1EA"/>
  </svg>`;

const ICON_STAR = `
  <svg viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 1.5l2.4 5.6 6 .5-4.6 4 1.4 5.9L10 14.5l-5.2 3 1.4-5.9-4.6-4 6-.5L10 1.5z"/>
  </svg>`;

function renderPoster(item) {
  const source = getSource(item);

  if (source === "senscritique" && item.imageUrl) {
    return `
      <img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.nom)}" loading="lazy" />
      <span class="source-badge" style="border:1px solid var(--gold)">${ICON_TICKET}</span>
    `;
  }

  if (source === "youtube") {
    const thumb = getYoutubeThumbnail(item.url);
    if (thumb) {
      return `
        <img src="${thumb}" alt="${escapeHtml(item.nom)}" loading="lazy" />
        <span class="source-badge" style="border:1px solid var(--youtube)">${ICON_PLAY}</span>
      `;
    }
  }

  return `
    <div class="poster-placeholder">${ICON_PLACEHOLDER}</div>
  `;
}

function metaLine(item) {
  const parts = [];
  if (item.type) parts.push(escapeHtml(typeLabel(item.type)));
  if (item.annee) parts.push(escapeHtml(String(item.annee)));
  const noteHtml =
    item.note !== null ? `<span class="card-note">${ICON_STAR}${item.note}</span>` : "";
  return parts.join(" · ") + (noteHtml ? " " + noteHtml : "");
}

function tagsHtml(item) {
  return item.genre.map((g) => `<span class="tag">${escapeHtml(g)}</span>`).join("");
}

function extraHtml(item, wrapClass) {
  const hasExtra = item.commentaire || item.personne;
  if (!hasExtra) return "";
  return `
    <div class="${wrapClass}">
      ${item.commentaire ? `<p class="card-comment">« ${escapeHtml(item.commentaire)} »</p>` : ""}
      ${item.personne ? `<p class="card-recommender">Recommandé par <b>${escapeHtml(item.personne)}</b></p>` : ""}
    </div>
  `;
}

function renderCard(item) {
  const meta = metaLine(item);
  const tags = tagsHtml(item);
  return `
    <li class="card">
      <div class="poster-wrap">${renderPoster(item)}</div>
      <h3 class="card-title">
        <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener">${escapeHtml(item.nom)}</a>
      </h3>
      <div class="card-meta">${meta}</div>
      ${tags ? `<div class="card-tags">${tags}</div>` : ""}
      ${extraHtml(item, "card-extra")}
    </li>
  `;
}

function renderRow(item) {
  const meta = metaLine(item);
  const tags = tagsHtml(item);
  return `
    <li class="row">
      <h3 class="row-title">
        <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener">${escapeHtml(item.nom)}</a>
      </h3>
      <div class="row-body">
        <div class="row-poster">${renderPoster(item)}</div>
        <div class="row-content">
          <div class="row-meta">${meta}</div>
          ${tags ? `<div class="row-tags">${tags}</div>` : ""}
          ${item.resume ? `<p class="row-resume">${escapeHtml(item.resume)}</p>` : ""}
          ${extraHtml(item, "row-extra")}
        </div>
      </div>
    </li>
  `;
}

function matchesQuery(item, query) {
  if (!query) return true;
  const haystack = [item.nom, item.resume, item.commentaire, item.personne, ...item.genre]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query.toLowerCase());
}

async function initPage(containerId, renderItemFn) {
  const containerEl = document.getElementById(containerId);
  const countEl = document.getElementById("count-badge");
  const searchInput = document.getElementById("search-input");
  const typeSelect = document.getElementById("type-select");
  const genreSelect = document.getElementById("genre-select");
  const noteSelect = document.getElementById("note-select");

  containerEl.innerHTML = `<li class="state-message">Chargement…</li>`;

  let items;
  try {
    items = await fetchAllRecords();
  } catch (err) {
    containerEl.innerHTML = `<li class="state-message error">${escapeHtml(err.message)}</li>`;
    return;
  }

  // Remplir les filtres dynamiquement
  getAllTypes(items).forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = typeLabel(t);
    typeSelect.appendChild(opt);
  });
  getAllGenres(items).forEach((g) => {
    const opt = document.createElement("option");
    opt.value = g;
    opt.textContent = g;
    genreSelect.appendChild(opt);
  });

  function applyFilters() {
    const query = searchInput.value;
    const type = typeSelect.value;
    const genre = genreSelect.value;
    const minNote = noteSelect.value ? parseFloat(noteSelect.value) : null;

    const filtered = items.filter((item) => {
      if (type && item.type !== type) return false;
      if (genre && !item.genre.includes(genre)) return false;
      if (minNote !== null && (item.note === null || item.note < minNote)) return false;
      if (!matchesQuery(item, query)) return false;
      return true;
    });

    countEl.textContent = `${filtered.length} ${filtered.length > 1 ? "œuvres" : "œuvre"}`;

    containerEl.innerHTML = filtered.length
      ? filtered.map(renderItemFn).join("")
      : `<li class="state-message">Aucun résultat.</li>`;
  }

  [searchInput, typeSelect, genreSelect, noteSelect].forEach((el) =>
    el.addEventListener("input", applyFilters)
  );

  applyFilters();
}

function initGrid() {
  initPage("grid", renderCard);
}

function initListe() {
  initPage("list", renderRow);
}
