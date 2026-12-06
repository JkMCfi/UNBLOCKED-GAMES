(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const app = $("#app");
  const categoryIcons = { Action: "✦", Adventure: "⌖", Arcade: "▣", Racing: "➤", Puzzle: "▦", Sports: "◉", Multiplayer: "♟", Strategy: "♜", Simulation: "⌂", Platformer: "⬆", Casual: "✿", Skill: "⌁", Retro: "▤", "2 Player": "↔" };
  const artIcons = { "neon-snake": "〰", "merge-2048": "▦", "pocket-tic-tac-toe": "×", "asteroid-drift": "✦", "moonlit-quest": "☾", "pixel-sprint": "▰", "turbo-trails": "➤", "block-party": "▦", "goal-line": "◉", "kingdom-tactics": "♜", "tiny-farm-days": "⌂", "orbit-dash": "◌", "mystery-mansion": "⌖", "neon-hoops": "◉", "drift-city": "➤", "gem-garden": "✧", "shadow-runner": "↗", "deep-sea-dive": "≈", "mini-golf-club": "⛳", "sudoku-spark": "▦", "castle-defense": "♜", "cloud-climber": "☁", "retro-rally": "➤", "bubble-bloom": "◌", "air-hockey-duel": "↔", "word-wizard": "A", "city-builder-lite": "⌂", "lava-leap": "△", "pixel-pets": "✿", "starship-squad": "✦", "classic-checkers": "◉" };
  const knownIds = new Set(GAMES.map(game => game.id));
  const supportedBuiltins = new Set(["builtin:snake", "builtin:2048", "builtin:ttt"]);
  const storageKeys = { favorites: "uz-favorites-v1", recent: "uz-recent-v1", scores: "uz-local-scores-v1", player: "uz-player-name-v1" };
  const memoryStorage = {};
  let favorites = readList(storageKeys.favorites, id => knownIds.has(id));
  let recent = readList(storageKeys.recent, id => knownIds.has(id)).slice(0, 10);
  let query = "";
  let sortMode = "popular";
  let gameTimer = null;
  let currentFilter = { category: "", multiplayer: false, featured: false, favorites: false, playable: false };
  let suggestionIndex = -1;

  function readRaw(key) {
    try { return localStorage.getItem(key); }
    catch (error) { console.warn("Local storage is unavailable; using temporary session data.", error); return memoryStorage[key] || null; }
  }
  function writeRaw(key, value) {
    memoryStorage[key] = value;
    try { localStorage.setItem(key, value); }
    catch (error) { console.warn("Could not save this setting to local storage.", error); }
  }
  function readList(key, validator) {
    try {
      const parsed = JSON.parse(readRaw(key) || "[]");
      if (!Array.isArray(parsed)) return [];
      return [...new Set(parsed.filter(item => typeof item === "string" && validator(item)))];
    } catch (error) {
      console.warn("Discarding invalid saved game data.", error);
      writeRaw(key, "[]");
      return [];
    }
  }
  function loadScores() {
    try {
      const value = JSON.parse(readRaw(storageKeys.scores) || "[]");
      return Array.isArray(value) ? value.filter(row => row && typeof row.name === "string" && typeof row.gameId === "string" && knownIds.has(row.gameId) && Number.isFinite(row.score) && row.score >= 0 && typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt))) : [];
    } catch (error) {
      console.warn("Discarding invalid saved leaderboard data.", error);
      writeRaw(storageKeys.scores, "[]");
      return [];
    }
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }
  function gameById(id) { return GAMES.find(game => game.id === id); }
  function isPlayable(game) { return Boolean(game && game.embedAllowed && supportedBuiltins.has(game.gameUrl)); }
  function safeExternalUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch { return ""; }
  }
  function setFavorite(id) {
    favorites = favorites.includes(id) ? favorites.filter(item => item !== id) : [id, ...favorites];
    writeRaw(storageKeys.favorites, JSON.stringify(favorites));
    updateFavoriteCount();
    const button = document.querySelector(`[data-favorite="${CSS.escape(id)}"]`);
    if (button) {
      const active = favorites.includes(id);
      button.classList.toggle("is-favorite", active);
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", `${active ? "Remove" : "Add"} ${gameById(id).title} ${active ? "from" : "to"} favorites`);
      button.textContent = active ? "♥" : "♡";
    }
    toast(favorites.includes(id) ? "Added to your favorites." : "Removed from your favorites.");
    if (route().page === "favorites" && !favorites.includes(id)) render();
  }
  function updateFavoriteCount() {
    $("#nav-fav-count").textContent = String(favorites.length);
  }
  function toast(message) {
    const region = $("#toast-region");
    const item = document.createElement("div");
    item.className = "toast";
    item.textContent = message;
    region.append(item);
    window.setTimeout(() => item.remove(), 2600);
  }
  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    return { page: parts[0] || "home", id: parts[1] || "" };
  }
  function setActiveNav(page) {
    document.querySelectorAll(".main-nav a[data-route]").forEach(link => {
      const active = link.dataset.route === page || (page === "game" && link.dataset.route === "games");
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }
  function card(game) {
    const fav = favorites.includes(game.id);
    const playable = isPlayable(game);
    const thumb = game.thumbnail ? `<img loading="lazy" src="${escapeHtml(game.thumbnail)}" alt="" onerror="this.remove()">` : "";
    return `<article class="game-card" data-game-card="${escapeHtml(game.id)}">
      <a class="card-art" href="#game/${encodeURIComponent(game.id)}" aria-label="Open ${escapeHtml(game.title)}">
        ${thumb}<span class="art-symbol" aria-hidden="true">${escapeHtml(artIcons[game.id] || "✦")}</span>
        <span class="card-label">${escapeHtml(game.category)}</span>
        ${game.multiplayer ? '<span class="multi-tag" style="position:absolute;left:10px;bottom:10px;padding:4px 7px;border-radius:6px;background:rgba(10,18,29,.8)">2 PLAYER</span>' : ""}
      </a>
      <button class="favorite-button${fav ? " is-favorite" : ""}" type="button" data-favorite="${escapeHtml(game.id)}" aria-pressed="${fav}" aria-label="${fav ? "Remove" : "Add"} ${escapeHtml(game.title)} ${fav ? "from" : "to"} favorites">${fav ? "♥" : "♡"}</button>
      <div class="card-body">
        <div class="card-title-row"><a class="card-title" href="#game/${encodeURIComponent(game.id)}">${escapeHtml(game.title)}</a>${game.multiplayer ? '<span class="multi-tag" aria-label="Local multiplayer">2P</span>' : ""}</div>
        <p class="card-description">${escapeHtml(game.description)}</p>
        <div class="card-footer"><span class="card-category">${playable ? "READY TO PLAY" : "CATALOG"}</span><a class="play-link${playable ? "" : " disabled"}" href="#game/${encodeURIComponent(game.id)}">${playable ? "PLAY" : "DETAILS"}</a></div>
      </div>
    </article>`;
  }
  function emptyState(title, message, action = "") {
    return `<div class="empty-state"><span class="empty-icon" aria-hidden="true">⌕</span><h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p>${action}</div>`;
  }
  function pageHeading(eyebrow, title, description) {
    return `<div class="page-heading"><span class="eyebrow">${escapeHtml(eyebrow)}</span><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></div>`;
  }
  function categoryCount(category) {
    return GAMES.filter(game => category === "All Games" || game.category === category || (category === "Multiplayer" && game.multiplayer)).length;
  }
  function categoryTiles() {
    return `<div class="category-grid">${["All Games", ...GAME_CATEGORIES].map(category => {
      const actual = categoryCount(category);
      const tone = ["#9333ff", "#267bff", "#00e5ff", "#ff3cac"][GAME_CATEGORIES.indexOf(category) % 4] || "#9333ff";
      return `<a class="category-card" data-category="${escapeHtml(category)}" style="--glow:${tone}" href="${category === "All Games" ? "#games" : `#category/${encodeURIComponent(category)}`}"><span class="category-icon" aria-hidden="true">${category === "All Games" ? "✧" : categoryIcons[category]}</span><strong>${escapeHtml(category)}</strong><small>${actual} ${actual === 1 ? "game" : "games"} in catalog</small></a>`;
    }).join("")}</div>`;
  }
  function renderHome() {
    const featured = GAMES.filter(game => game.featured);
    const playableCount = GAMES.filter(isPlayable).length;
    const multiplayerCount = GAMES.filter(game => game.multiplayer).length;
    const recentGames = recent.map(gameById).filter(Boolean);
    const playableFeatured = featured.find(isPlayable);
    return `<div class="page-shell">
      <section class="home-hero">
        <div class="hero-copy"><span class="eyebrow">YOUR NEXT GAME STARTS HERE</span><h1>PLAY WITHOUT<br><span>LIMITS.</span></h1>
          <p>Discover original browser games and hand-picked concepts. No downloads. Just play.</p>
          <div class="hero-buttons"><a class="button button-primary" href="${playableFeatured ? `#game/${playableFeatured.id}` : "#games"}"><span aria-hidden="true">▶</span> PLAY NOW</a><button class="button button-random-hero" id="hero-random" type="button"><span aria-hidden="true">⚄</span> RANDOM GAME</button><a class="button button-secondary" href="#games">Explore games <span aria-hidden="true">↗</span></a></div>
          <div class="hero-note"><span class="status-dot"></span>${playableCount} original games ready to play · catalog grows over time</div>
        </div>
        <div class="hero-art" aria-label="Neon planet game artwork">
          <div class="hero-orbit"></div><div class="featured-showcase"><div class="showcase-grid"></div><div class="showcase-planet"><span aria-hidden="true">✦</span></div><div class="showcase-caption"><div><small>FEATURED ARCADE</small><strong>Neon Snake</strong></div><span aria-hidden="true">↗</span></div></div><div class="play-orb" aria-hidden="true">▶</div><div class="float-chip">✦ &nbsp; Your next high score awaits</div>
        </div>
      </section>
      <section class="stats-strip" aria-label="Catalog statistics">
        <div class="stat"><strong>${GAMES.length}</strong><span>Games in catalog</span></div><div class="stat"><strong>${GAME_CATEGORIES.length + 1}</strong><span>Categories</span></div><div class="stat"><strong>${multiplayerCount}</strong><span>Local multiplayer</span></div><div class="stat"><strong>${favorites.length}</strong><span>Your favorites</span></div>
      </section>
      ${recentGames.length ? `<section class="section"><div class="section-heading"><div><span class="eyebrow">PICK UP WHERE YOU LEFT OFF</span><h2>Recently played</h2></div><button class="subtle-button" id="clear-history" type="button">Clear history</button></div><div class="recent-list">${recentGames.map(game => `<a class="recent-item" href="#game/${encodeURIComponent(game.id)}"><span class="art-symbol" aria-hidden="true">${escapeHtml(artIcons[game.id] || "✦")}</span><span>${escapeHtml(game.title)}</span></a>`).join("")}</div></section>` : ""}
      <section class="section"><div class="section-heading"><div><span class="eyebrow">HANDPICKED FOR YOU</span><h2>Featured games</h2><p>Original games available to play right now.</p></div><a class="text-link" href="#games">Browse all ${GAMES.length} games ↗</a></div><div class="game-grid">${featured.map(card).join("")}</div></section>
      <section class="section"><div class="section-heading"><div><span class="eyebrow">FIND YOUR NEXT OBSESSION</span><h2>Explore categories</h2></div><a class="text-link" href="#categories">All categories ↗</a></div>${categoryTiles()}</section>
    </div>`;
  }
  function renderGames(page = "games") {
    const cats = ["", ...GAME_CATEGORIES];
    const filtered = GAMES.filter(game => {
      const haystack = [game.title, game.category, game.description, ...game.tags].join(" ").toLowerCase();
      return (page !== "favorites" || favorites.includes(game.id))
        && (page !== "multiplayer" || game.multiplayer)
        && (!query || haystack.includes(query.toLowerCase()))
        && (!currentFilter.category || game.category === currentFilter.category || (currentFilter.category === "Multiplayer" && game.multiplayer))
        && (!currentFilter.multiplayer || game.multiplayer)
        && (!currentFilter.featured || game.featured)
        && (!(currentFilter.favorites || page === "favorites") || favorites.includes(game.id))
        && (!currentFilter.playable || isPlayable(game));
    });
    const sorted = [...filtered];
    if (sortMode === "popular") sorted.sort((a, b) => Number(b.popular) - Number(a.popular) || Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title));
    if (sortMode === "recent") sorted.sort((a, b) => b.addedDate.localeCompare(a.addedDate));
    if (sortMode === "az") sorted.sort((a, b) => a.title.localeCompare(b.title));
    if (sortMode === "za") sorted.sort((a, b) => b.title.localeCompare(a.title));
    if (sortMode === "random") {
      for (let index = sorted.length - 1; index > 0; index--) {
        const swap = Math.floor(Math.random() * (index + 1));
        [sorted[index], sorted[swap]] = [sorted[swap], sorted[index]];
      }
    }
    const heading = pageHeading("THE GAME LIBRARY", page === "favorites" ? "Your favorites" : page === "multiplayer" ? "Play together" : "All games", page === "favorites" ? "Your personal collection, saved on this device." : page === "multiplayer" ? "Shared-screen games you can enjoy together. No online matchmaking." : "Find your next favorite from our growing game collection.");
    return `<div class="page-shell">${heading}
      <div class="filter-panel">
        <input class="control" id="games-search" type="search" value="${escapeHtml(query)}" placeholder="Search titles, descriptions, tags…" aria-label="Search games">
        <select class="control filter-select" id="category-filter" aria-label="Filter by category"><option value="">All categories</option>${cats.slice(1).map(cat => `<option value="${escapeHtml(cat)}" ${currentFilter.category === cat ? "selected" : ""}>${escapeHtml(cat)} (${categoryCount(cat)})</option>`).join("")}</select>
        <select class="control filter-select" id="sort-filter" aria-label="Sort games"><option value="popular" ${sortMode === "popular" ? "selected" : ""}>Most popular</option><option value="recent" ${sortMode === "recent" ? "selected" : ""}>Recently added</option><option value="az" ${sortMode === "az" ? "selected" : ""}>A–Z</option><option value="za" ${sortMode === "za" ? "selected" : ""}>Z–A</option><option value="random" ${sortMode === "random" ? "selected" : ""}>Random order</option></select>
        <label class="filter-check"><input id="multiplayer-filter" type="checkbox" ${currentFilter.multiplayer || page === "multiplayer" ? "checked" : ""} ${page === "multiplayer" ? "disabled" : ""}> 2 player</label>
        <label class="filter-check"><input id="featured-filter" type="checkbox" ${currentFilter.featured ? "checked" : ""}> Featured</label>
        <label class="filter-check"><input id="favorites-filter" type="checkbox" ${currentFilter.favorites || page === "favorites" ? "checked" : ""} ${page === "favorites" ? "disabled" : ""}> Favorites</label>
        <label class="filter-check"><input id="playable-filter" type="checkbox" ${currentFilter.playable ? "checked" : ""}> Playable</label>
      </div>
      <p class="results-line" id="results-line">${sorted.length} ${sorted.length === 1 ? "game" : "games"} shown · Only ${GAMES.filter(isPlayable).length} currently playable</p>
      ${sorted.length ? `<div class="game-grid" id="game-results">${sorted.map(card).join("")}</div>` : emptyState(page === "favorites" || currentFilter.favorites ? "No favorites yet" : "No games found", page === "favorites" || currentFilter.favorites ? "Tap the heart on any game card to save it here." : "Try a different search or clear some filters.", `<a class="button button-secondary" href="#games">Browse all games</a>`)}
      ${page === "multiplayer" ? `<div class="callout-note"><strong>About multiplayer:</strong> Pocket Tic-Tac-Toe is shared-screen local play. This static GitHub Pages site has no cross-device matchmaking or backend.</div>` : ""}
    </div>`;
  }
  function renderCategories() {
    return `<div class="page-shell">${pageHeading("BROWSE BY MOOD", "Game categories", "Pick a genre and jump straight into the action.")}${categoryTiles()}</div>`;
  }
  function similarGames(current) {
    return GAMES.filter(game => game.id !== current.id).map(game => {
      const score = (game.category === current.category ? 3 : 0) + game.tags.filter(tag => current.tags.includes(tag)).length * 2 + (game.popular ? 1 : 0);
      return { game, score };
    }).sort((a, b) => b.score - a.score || a.game.title.localeCompare(b.game.title)).slice(0, 3).map(item => item.game);
  }
  function renderPlayer(id) {
    const game = gameById(id);
    if (!game) return `<div class="page-shell">${pageHeading("GAME NOT FOUND", "That game wandered off", "This game is not in the current catalog.")}<a class="button button-secondary" href="#games">Back to games</a></div>`;
    const playable = isPlayable(game);
    const similar = similarGames(game);
    const externalPlay = safeExternalUrl(game.gameUrl);
    const playArea = playable
      ? `<div class="builtin-game" id="builtin-game"><div class="initial-loading"><span class="loader"></span><span>Loading game…</span></div></div>`
      : `<div class="frame-placeholder"><span class="empty-icon" aria-hidden="true">◈</span><h2>Not playable yet</h2><p>${externalPlay ? "This game is not embedded here. You can visit its configured official play source in a new tab." : "This catalog entry is a game concept, not a hosted game. We only enable games when a legitimate playable source and its embedding permissions are verified."}</p>${externalPlay ? `<a class="button button-primary" href="${escapeHtml(externalPlay)}" target="_blank" rel="noopener noreferrer">Play on official site ↗</a>` : ""}<a class="button button-secondary" href="#games">Back to all games</a></div>`;
    return `<div class="page-shell"><a class="back-link" href="#games">← Back to games</a><div class="game-layout">
      <section class="player-main">
        <div class="player-topline"><div><h1>${escapeHtml(game.title)}</h1><p>${escapeHtml(game.description)}</p></div><div class="player-actions">
          <button class="button button-secondary" id="player-favorite" type="button" data-favorite="${escapeHtml(game.id)}" aria-pressed="${favorites.includes(game.id)}">${favorites.includes(game.id) ? "♥ Saved" : "♡ Save"}</button>
          ${playable ? '<button class="button button-secondary" id="restart-game" type="button" title="Restart game">↻ Restart</button><button class="button button-secondary" id="fullscreen-game" type="button" title="Fullscreen (F)">⛶ Fullscreen</button>' : ""}
        </div></div>
        <div class="game-frame" id="game-frame" aria-label="${escapeHtml(game.title)} game area">${playArea}</div>
        <div class="player-meta"><span class="meta-pill">${escapeHtml(game.category)}</span>${game.multiplayer ? '<span class="meta-pill">2 players · shared-screen local</span>' : ""}<span class="meta-pill">${playable ? "Playable · Original built-in game" : "Catalog concept · Not playable yet"}</span></div>
        ${game.multiplayer ? '<p class="form-note">Both players use this same device. Online multiplayer is not available on this static site.</p>' : ""}
        ${playable ? `<section class="section score-form" style="margin-top:24px"><h2>Save a local score</h2><p>Scores stay on this device and are not verified. Add a score to the local leaderboard.</p><form id="quick-score-form" data-game-id="${escapeHtml(game.id)}"><div class="filter-panel" style="margin:12px 0 0;padding:0;border:0;background:none"><input class="control" id="quick-player-name" maxlength="20" placeholder="Display name" aria-label="Display name" required><input class="control" id="quick-score" type="number" min="0" step="1" placeholder="Score" aria-label="Score" required><button class="button button-primary button-small" type="submit">Save score</button></div></form></section>` : ""}
      </section>
      <aside class="player-sidebar"><h2>You might also like</h2>${similar.map(card).join("")}</aside>
    </div></div>`;
  }
  function renderLeaderboard() {
    const scores = loadScores().sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt));
    const name = readRaw(storageKeys.player) || "";
    const rows = scores.length ? scores.map((item, index) => {
      const game = gameById(item.gameId);
      const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : String(index + 1);
      return `<div class="score-row"><span class="score-rank${index < 3 ? " top" : ""}">${medal}</span><span class="score-player">${escapeHtml(item.name)}</span><span class="score-game">${escapeHtml(game ? game.title : "Unknown")}</span><span class="score-value">${item.score.toLocaleString()}</span></div>`;
    }).join("") : emptyState("No scores saved yet", "Play an original game and add a score to start your local leaderboard.");
    return `<div class="page-shell">${pageHeading("YOUR PERSONAL HALL OF FAME", "Leaderboard", "Your saved scores, ranked on this device.")}<div class="leaderboard-layout">
      <section class="leaderboard-panel"><span class="local-label">LOCAL SCORES · THIS DEVICE ONLY</span>${rows}</section>
      <section class="score-form"><h2>Submit a score</h2><p>Enter a display name and score for one of our original games.</p><form id="score-form">
        <div class="form-field"><label for="player-name">Display name</label><input class="control" id="player-name" name="name" maxlength="20" autocomplete="nickname" value="${escapeHtml(name)}" required placeholder="Your name"></div>
        <div class="form-field"><label for="score-game">Game</label><select class="control" id="score-game" name="gameId" required>${GAMES.filter(isPlayable).map(game => `<option value="${game.id}">${escapeHtml(game.title)}</option>`).join("")}</select></div>
        <div class="form-field"><label for="score-value">Score</label><input class="control" id="score-value" name="score" type="number" min="0" max="999999999" step="1" required placeholder="0"></div>
        <button class="button button-primary" type="submit">Save local score</button>
        <p class="form-note">Scores are user-entered and unverified. They are stored only in your browser. Global scores require a trusted server to validate results.</p>
      </form></section>
    </div></div>`;
  }
  function render() {
    if (gameTimer) { clearInterval(gameTimer); gameTimer = null; }
    const { page, id } = route();
    if (page === "category" && id) currentFilter.category = decodeURIComponent(id);
    document.onkeydown = null;
    setActiveNav(page === "category" ? "categories" : page);
    $("#main-nav").classList.remove("open");
    $("#menu-toggle").setAttribute("aria-expanded", "false");
    if (page === "game") app.innerHTML = renderPlayer(decodeURIComponent(id));
    else if (page === "games" || page === "favorites" || page === "multiplayer" || page === "category") app.innerHTML = renderGames(page === "category" ? "games" : page);
    else if (page === "categories") app.innerHTML = renderCategories();
    else if (page === "leaderboard") app.innerHTML = renderLeaderboard();
    else app.innerHTML = renderHome();
    bindPage();
    if (page === "game" && gameById(decodeURIComponent(id)) && isPlayable(gameById(decodeURIComponent(id)))) startGame(gameById(decodeURIComponent(id)));
    if (page === "game" && gameById(decodeURIComponent(id))) addRecent(decodeURIComponent(id));
  }
  function bindPage() {
    $("#hero-random")?.addEventListener("click", randomGame);
    app.querySelectorAll("[data-game-card]").forEach(gameCard => gameCard.addEventListener("click", event => {
      if (event.target.closest("a, button")) return;
      location.hash = `#game/${encodeURIComponent(gameCard.dataset.gameCard)}`;
    }));
    app.querySelectorAll(".category-card[data-category]").forEach(link => link.addEventListener("click", event => {
      const category = link.dataset.category;
      currentFilter.category = category === "All Games" ? "" : category;
      if (category === "All Games" && route().page === "games") {
        event.preventDefault();
        render();
      }
    }));
    app.querySelectorAll("[data-favorite]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const id = button.dataset.favorite;
      setFavorite(id);
      if (button.id === "player-favorite") {
        const active = favorites.includes(id);
        button.textContent = active ? "♥ Saved" : "♡ Save";
      }
    }));
    const search = $("#games-search");
    if (search) search.addEventListener("input", () => { query = search.value; render(); const field = $("#games-search"); field?.focus(); field?.setSelectionRange(query.length, query.length); });
    const category = $("#category-filter");
    if (category) category.addEventListener("change", () => { currentFilter.category = category.value; render(); });
    const sort = $("#sort-filter");
    if (sort) sort.addEventListener("change", () => { sortMode = sort.value; render(); });
    [["multiplayer-filter", "multiplayer"], ["featured-filter", "featured"], ["favorites-filter", "favorites"], ["playable-filter", "playable"]].forEach(([id, key]) => {
      const control = $(`#${id}`);
      if (control) control.addEventListener("change", () => { currentFilter[key] = control.checked; if (key === "favorites" && route().page === "favorites" && !control.checked) currentFilter.favorites = false; render(); });
    });
    $("#clear-history")?.addEventListener("click", () => {
      recent = [];
      writeRaw(storageKeys.recent, "[]");
      render();
      toast("Recently played history cleared.");
    });
    $("#score-form")?.addEventListener("submit", event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      saveScore(String(form.get("name") || ""), String(form.get("gameId") || ""), Number(form.get("score")));
      render();
    });
    $("#quick-score-form")?.addEventListener("submit", event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const name = $("#quick-player-name").value.trim();
      saveScore(name, event.currentTarget.dataset.gameId, Number(form.get("score")));
      $("#quick-score").value = "";
      $("#quick-player-name").value = name;
    });
    $("#restart-game")?.addEventListener("click", () => {
      const game = gameById(route().id);
      if (game) startGame(game);
    });
    $("#fullscreen-game")?.addEventListener("click", toggleFullscreen);
  }
  function saveScore(name, gameId, score) {
    const game = gameById(gameId);
    if (!name.trim() || name.trim().length > 20 || !isPlayable(game) || !Number.isInteger(score) || score < 0 || score > 999999999) {
      toast("Enter a display name and a valid non-negative score.");
      return;
    }
    writeRaw(storageKeys.player, name.trim());
    const scores = loadScores();
    scores.push({ name: name.trim(), gameId, score, createdAt: new Date().toISOString() });
    writeRaw(storageKeys.scores, JSON.stringify(scores.slice(-200)));
    toast("Score saved to this device.");
    if (route().page === "leaderboard") render();
  }
  function addRecent(id) {
    recent = [id, ...recent.filter(item => item !== id)].slice(0, 10);
    writeRaw(storageKeys.recent, JSON.stringify(recent));
  }
  function randomGame() {
    const choices = GAMES.filter(isPlayable);
    if (!choices.length) { toast("No playable games are available yet."); return; }
    const game = choices[Math.floor(Math.random() * choices.length)];
    const overlay = document.createElement("div");
    overlay.className = "random-flash";
    overlay.innerHTML = `<span>✦ ${escapeHtml(game.title)} ✦</span>`;
    document.body.append(overlay);
    window.setTimeout(() => {
      overlay.remove();
      const destination = `#game/${encodeURIComponent(game.id)}`;
      if (location.hash === destination) render();
      else location.hash = destination;
    }, 450);
  }
  function toggleSearch(open = !$("#search-panel").hidden) {
    const panel = $("#search-panel");
    panel.hidden = !open;
    if (open) { $("#global-search").focus(); updateSuggestions(); }
    else { $("#global-search").value = ""; $("#search-suggestions").innerHTML = ""; suggestionIndex = -1; }
  }
  function updateSuggestions() {
    const value = $("#global-search").value.trim().toLowerCase();
    const target = $("#search-suggestions");
    if (!value) {
      target.innerHTML = `<p class="suggestion-heading">Popular games</p>${GAMES.filter(isPlayable).slice(0, 4).map(game => `<button class="suggestion" role="option" data-suggestion="${escapeHtml(game.id)}"><span>${escapeHtml(game.title)}</span><small>${escapeHtml(game.category)}</small></button>`).join("")}`;
        bindSuggestions(target);
        return;
    }
    const matches = GAMES.filter(game => [game.title, game.category, game.description, ...game.tags].join(" ").toLowerCase().includes(value)).slice(0, 6);
    target.innerHTML = matches.length ? `<p class="suggestion-heading">${matches.length} ${matches.length === 1 ? "match" : "matches"} for “${escapeHtml(value)}”</p>${matches.map(game => `<button class="suggestion" role="option" data-suggestion="${escapeHtml(game.id)}"><span>${escapeHtml(game.title)}</span><small>${isPlayable(game) ? "Ready to play" : game.category}</small></button>`).join("")}` : `<p class="suggestion-heading">No games found</p>`;
    bindSuggestions(target);
  }
  function bindSuggestions(target) {
    target.querySelectorAll("[data-suggestion]").forEach(button => button.addEventListener("click", () => {
      const game = gameById(button.dataset.suggestion);
      if (game) { toggleSearch(false); location.hash = `#game/${encodeURIComponent(game.id)}`; }
    }));
  }
  function toggleFullscreen() {
    const frame = $("#game-frame");
    if (!frame) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(error => { console.warn("Could not exit fullscreen.", error); toast("Fullscreen could not be closed."); });
    else if (frame.requestFullscreen) frame.requestFullscreen().catch(error => { console.warn("Fullscreen request was denied.", error); toast("Fullscreen is unavailable in this browser."); });
    else toast("Fullscreen is not supported by this browser.");
  }
  function startGame(game) {
    if (gameTimer) { clearInterval(gameTimer); gameTimer = null; }
    document.onkeydown = null;
    const container = $("#builtin-game");
    if (!container) return;
    if (game.gameUrl === "builtin:snake") startSnake(container);
    if (game.gameUrl === "builtin:2048") start2048(container);
    if (game.gameUrl === "builtin:ttt") startTicTacToe(container);
    addRecent(game.id);
  }
  function startSnake(container) {
    container.innerHTML = `<h2>NEON SNAKE</h2><p class="game-instructions">Use arrow keys or WASD to move. On mobile, use the arrows below.</p><canvas class="snake-canvas" id="snake-canvas" width="420" height="300" aria-label="Snake game board"></canvas><div class="game-score">SCORE &nbsp;<strong id="snake-score">0</strong></div><div class="game-message" id="snake-message" aria-live="polite">Collect the glowing food to grow.</div><div class="game-pad" aria-label="Touch controls"><span></span><button type="button" data-dir="up" aria-label="Move up">↑</button><span></span><button type="button" data-dir="left" aria-label="Move left">←</button><button type="button" data-dir="down" aria-label="Move down">↓</button><button type="button" data-dir="right" aria-label="Move right">→</button></div>`;
    const canvas = $("#snake-canvas", container);
    const ctx = canvas.getContext("2d");
    const cell = 20, cols = canvas.width / cell, rows = canvas.height / cell;
    let snake = [{ x: 8, y: 7 }, { x: 7, y: 7 }, { x: 6, y: 7 }];
    let direction = { x: 1, y: 0 }, nextDirection = direction, score = 0, ended = false;
    const food = { x: 15, y: 7 };
    function draw() {
      ctx.fillStyle = "#0d1020"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "rgba(147,51,255,.08)";
      for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) ctx.strokeRect(x * cell, y * cell, cell, cell);
      ctx.fillStyle = "#ff69c5"; ctx.shadowColor = "#ff3cac"; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(food.x * cell + 10, food.y * cell + 10, 7, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      snake.forEach((part, index) => { ctx.fillStyle = index ? "#6f43cf" : "#62e9ff"; ctx.shadowColor = index ? "#9333ff" : "#00e5ff"; ctx.shadowBlur = 11; ctx.fillRect(part.x * cell + 2, part.y * cell + 2, cell - 4, cell - 4); });
      ctx.shadowBlur = 0;
    }
    function step() {
      if (ended) return;
      direction = nextDirection;
      const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
      if (head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows || snake.some(part => part.x === head.x && part.y === head.y)) {
        ended = true; clearInterval(gameTimer); gameTimer = null; $("#snake-message", container).textContent = `Game over — final score ${score}. Restart to try again.`; return;
      }
      snake.unshift(head);
      if (head.x === food.x && head.y === food.y) {
        score += 10;
        $("#snake-score", container).textContent = String(score);
        if (snake.length === cols * rows) {
          ended = true; clearInterval(gameTimer); gameTimer = null; $("#snake-message", container).textContent = `Board cleared — final score ${score}!`; draw(); return;
        }
        const empty = [];
        for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) if (!snake.some(part => part.x === x && part.y === y)) empty.push({ x, y });
        const next = empty[Math.floor(Math.random() * empty.length)];
        food.x = next.x; food.y = next.y;
      } else snake.pop();
      draw();
    }
    function change(dir) {
      const map = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
      const next = map[dir];
      if (next && (next.x !== -direction.x || next.y !== -direction.y)) nextDirection = next;
    }
    container.querySelectorAll("[data-dir]").forEach(button => button.addEventListener("click", () => change(button.dataset.dir)));
    document.onkeydown = event => {
      const directions = { ArrowUp: "up", w: "up", ArrowDown: "down", s: "down", ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right" };
      if (directions[event.key]) { event.preventDefault(); change(directions[event.key]); }
    };
    draw(); gameTimer = setInterval(step, 125);
  }
  function start2048(container) {
    let board, score;
    const spawn = () => {
      const empty = [];
      board.forEach((value, index) => { if (!value) empty.push(index); });
      if (empty.length) board[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < .9 ? 2 : 4;
    };
    const reset = () => { board = Array(16).fill(0); score = 0; spawn(); spawn(); paint(); };
    const paint = () => {
      container.innerHTML = `<h2>MERGE 2048</h2><p class="game-instructions">Use arrow keys or WASD to slide. Combine matching tiles to reach 2048.</p><div class="merge-board" role="grid" aria-label="2048 board">${board.map(value => `<div class="merge-cell" role="gridcell" data-value="${value || ""}">${value || ""}</div>`).join("")}</div><div class="game-score">SCORE &nbsp;<strong>${score}</strong></div><div class="game-message" aria-live="polite"></div><button class="button button-secondary button-small" id="merge-reset" type="button">New game</button>`;
      $("#merge-reset", container).addEventListener("click", reset);
    };
    function move(direction) {
      const previous = board.join(",");
      for (let line = 0; line < 4; line++) {
        const indexes = Array.from({ length: 4 }, (_, i) => direction === "left" ? line * 4 + i : direction === "right" ? line * 4 + (3 - i) : direction === "up" ? i * 4 + line : (3 - i) * 4 + line);
        const values = indexes.map(index => board[index]).filter(Boolean), merged = [];
        for (let i = 0; i < values.length; i++) {
          if (values[i] === values[i + 1]) { merged.push(values[i] * 2); score += values[i] * 2; i++; }
          else merged.push(values[i]);
        }
        indexes.forEach((index, i) => { board[index] = merged[i] || 0; });
      }
      if (previous !== board.join(",")) { spawn(); paint(); }
      if (!board.includes(0)) {
        const canMove = board.some((value, index) => (index % 4 < 3 && value === board[index + 1]) || (index < 12 && value === board[index + 4]));
        if (!canMove) { const message = $(".game-message", container); if (message) message.textContent = `No more moves — score ${score}.`; }
      }
    }
    document.onkeydown = event => {
      const directions = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "up", w: "up", ArrowDown: "down", s: "down" };
      if (directions[event.key]) { event.preventDefault(); move(directions[event.key]); }
    };
    reset();
  }
  function startTicTacToe(container) {
    let board = Array(9).fill(""), turn = "X", finished = false;
    const winning = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    const paint = message => {
      container.innerHTML = `<h2>POCKET TIC-TAC-TOE</h2><p class="game-instructions">Two players, one screen. Player X goes first.</p><div class="tic-board" role="group" aria-label="Tic-tac-toe board">${board.map((value, index) => `<button type="button" data-cell="${index}" aria-label="Cell ${index + 1}${value ? `, ${value}` : ", empty"}">${value}</button>`).join("")}</div><div class="game-message" aria-live="polite">${escapeHtml(message || `Player ${turn}'s turn`)}</div><button class="button button-secondary button-small" id="ttt-reset" type="button">New game</button>`;
      container.querySelectorAll("[data-cell]").forEach(button => button.addEventListener("click", () => {
        const index = Number(button.dataset.cell);
        if (finished || board[index]) return;
        board[index] = turn;
        const won = winning.some(line => line.every(cell => board[cell] === turn));
        if (won) { finished = true; paint(`Player ${turn} wins!`); }
        else if (board.every(Boolean)) { finished = true; paint("It's a draw!"); }
        else { turn = turn === "X" ? "O" : "X"; paint(); }
      }));
      $("#ttt-reset", container).addEventListener("click", () => { board = Array(9).fill(""); turn = "X"; finished = false; paint(); });
    };
    paint();
  }

  $("#nav-random").addEventListener("click", randomGame);
  $("#search-trigger").addEventListener("click", () => toggleSearch(true));
  $("#global-search").addEventListener("input", () => { suggestionIndex = -1; updateSuggestions(); });
  $("#global-search").addEventListener("keydown", event => {
    const options = [...$("#search-suggestions").querySelectorAll("[data-suggestion]")];
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!options.length) return;
      event.preventDefault();
    suggestionIndex = suggestionIndex < 0
      ? (event.key === "ArrowDown" ? 0 : options.length - 1)
      : (suggestionIndex + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
      options.forEach((option, index) => option.setAttribute("aria-selected", String(index === suggestionIndex)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (suggestionIndex >= 0 && options[suggestionIndex]) options[suggestionIndex].click();
      else {
        query = $("#global-search").value.trim();
        toggleSearch(false);
        location.hash = "#games";
        if (route().page === "games") render();
      }
    }
  });
  $("#search-clear").addEventListener("click", () => { $("#global-search").value = ""; updateSuggestions(); $("#global-search").focus(); });
  $("#menu-toggle").addEventListener("click", () => {
    const menu = $("#main-nav"), open = !menu.classList.contains("open");
    menu.classList.toggle("open", open);
    $("#menu-toggle").setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", event => {
    if (!$("#search-panel").hidden && !$("#search-panel").contains(event.target) && !$("#search-trigger").contains(event.target)) toggleSearch(false);
  });
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); toggleSearch(true); }
    if (event.key === "Escape" && !$("#search-panel").hidden) toggleSearch(false);
    if (event.key.toLowerCase() === "f" && route().page === "game" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) { event.preventDefault(); toggleFullscreen(); }
  });
  document.addEventListener("fullscreenchange", () => {
    const button = $("#fullscreen-game");
    if (button) button.textContent = document.fullscreenElement ? "⛶ Exit fullscreen" : "⛶ Fullscreen";
  });
  window.addEventListener("hashchange", () => {
    const target = route();
    if ($("#search-panel").hidden === false) toggleSearch(false);
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("#year").textContent = String(new Date().getFullYear());
  updateFavoriteCount();
  render();
})();
