(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const app = $("#app");
  const categoryIcons = { Action: "✦", Adventure: "⌖", Arcade: "▣", Racing: "➤", Puzzle: "▦", Sports: "◉", Multiplayer: "♟", Strategy: "♜", Simulation: "⌂", Platformer: "⬆", Casual: "✿", Skill: "⌁", Retro: "▤", "2 Player": "↔" };
  const artIcons = { "neon-snake": "〰", "merge-2048": "▦", "pocket-tic-tac-toe": "×", "andromeda-invaders": "✦", "tower-building": "▥", "canvas-tetris": "▦", coil: "◌", "html5-minesweeper": "⚑", "achtung-curve": "↗" };
  const knownIds = new Set(GAMES.map(game => game.id));
  const supportedBuiltins = new Set(["builtin:snake", "builtin:2048", "builtin:ttt", "builtin:pong"]);
  const storageKeys = { favorites: "favorites", recent: "recent", scores: "scores", player: "player" };
  let favorites = UZStorage.get(storageKeys.favorites);
  let recent = UZStorage.get(storageKeys.recent);
  let profilePreferences = UZStorage.get("preferences");
  let profileActivity = UZStorage.get("activity");
  let customCollections = UZStorage.get("collections");
  let query = "";
  let sortMode = "popular";
  let gameTimer = null;
  let currentFilter = { category: "", multiplayerMode: "", featured: false, favorites: false, playable: false, mobile: false, fullscreen: false, hosting: "", verified: false, tags: [] };
  let visibleGameCount = 12;
  const expandedSections = {};
  let suggestionIndex = -1;
  let playerLoadController = null;
  let lastRouteKey = "";
  let lastViewedRoute = "";

  const ACHIEVEMENTS = [
    { id: "first-game", title: "First Game", icon: "▶", description: "Launch your first verified game.", goal: 1, progress: () => profileActivity.sessions.length },
    { id: "explorer", title: "Explorer", icon: "⌖", description: "Launch five different games.", goal: 5, progress: () => new Set(profileActivity.sessions.map(event => event.gameId)).size },
    { id: "gamer", title: "Gamer", icon: "✦", description: "Launch ten different games.", goal: 10, progress: () => new Set(profileActivity.sessions.map(event => event.gameId)).size },
    { id: "collector", title: "Collector", icon: "♥", description: "Save five games to your favorites.", goal: 5, progress: () => favorites.length },
    { id: "racing-fan", title: "Racing Fan", icon: "➤", description: "Launch five verified racing games.", goal: 5, progress: () => categorySessionCount("Racing") },
    { id: "arcade-master", title: "Arcade Master", icon: "▣", description: "Launch ten arcade-category games.", goal: 10, progress: () => categorySessionCount("Arcade") },
    { id: "multiplayer-fan", title: "Multiplayer Fan", icon: "↔", description: "Open five local multiplayer game pages.", goal: 5, progress: () => profileActivity.views.filter(event => gameById(event.gameId)?.multiplayerMode === "local").length },
    { id: "night-gamer", title: "Night Gamer", icon: "☾", description: "Visit the zone between 6 PM and 5 AM local time.", goal: 1, progress: () => profileActivity.visits.some(event => { const hour = new Date(event.at).getHours(); return hour >= 18 || hour < 5; }) ? 1 : 0 }
  ];

  function categorySessionCount(category) {
    const ids = new Set(GAMES.filter(game => game.category === category).map(game => game.id));
    return profileActivity.sessions.filter(event => ids.has(event.gameId)).length;
  }
  function updateAchievements(showToast = true) {
    ACHIEVEMENTS.forEach(item => {
      if (item.progress() >= item.goal && UZStorage.unlockAchievement(item.id)) {
        profileActivity = UZStorage.get("activity");
        if (showToast) toast(`Achievement unlocked: ${item.title}`);
      }
    });
  }
  function recordGameView(gameId) {
    UZStorage.addActivity("views", gameId);
    profileActivity = UZStorage.get("activity");
    updateAchievements();
  }
  function recordGameSession(game) {
    UZStorage.addActivity("sessions", game.id);
    recent = [game.id, ...recent.filter(id => id !== game.id)].slice(0, 10);
    UZStorage.set("recent", recent);
    profileActivity = UZStorage.get("activity");
    updateAchievements();
  }
  function recordSiteVisit() {
    UZStorage.addActivity("visits");
    profileActivity = UZStorage.get("activity");
    updateAchievements(false);
  }

  function readRaw(key) {
    const value = UZStorage.get(key);
    return typeof value === "string" ? value : JSON.stringify(value);
  }
  function writeRaw(key, value) {
    if (key === storageKeys.player) {
      UZStorage.set(key, value);
      return;
    }
    try { UZStorage.set(key, JSON.parse(value)); }
    catch (error) { console.warn(`Could not save profile field "${key}".`, error); }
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
  function isPlayable(game) {
    if (!game || game.verificationStatus !== "verified") return false;
    if (game.hostingType === "built-in") return supportedBuiltins.has(game.gameUrl);
    if (game.hostingType === "self-hosted") return game.embedAllowed === true && /^games\/[a-z0-9-]+\/index\.html$/.test(game.gameUrl) && Boolean(game.license && safeExternalUrl(game.sourceUrl));
    return game.hostingType === "external" && Boolean(safeExternalUrl(game.gameUrl)) && Boolean(safeExternalUrl(game.sourceUrl));
  }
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
    updateAchievements();
    document.querySelectorAll(`[data-favorite="${CSS.escape(id)}"]`).forEach(button => {
      const active = favorites.includes(id);
      button.classList.toggle("is-favorite", active);
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", `${active ? "Remove" : "Add"} ${gameById(id).title} ${active ? "from" : "to"} favorites`);
      button.textContent = button.id === "player-favorite" ? (active ? "♥ Saved" : "♡ Save") : (active ? "♥" : "♡");
    });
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
  function gameMatchesCategory(game, category) {
    return game.category === category
      || (category === "Multiplayer" && game.multiplayer)
      || (category === "2 Player" && (game.multiplayerTags || []).includes("two-player"));
  }
  function categoryCount(category) {
    return GAMES.filter(game => category === "All Games" || gameMatchesCategory(game, category)).length;
  }
  function categoryTiles() {
    return `<div class="category-grid">${["All Games", ...GAME_CATEGORIES].map(category => {
      const actual = categoryCount(category);
      const tone = ["#9333ff", "#267bff", "#00e5ff", "#ff3cac"][GAME_CATEGORIES.indexOf(category) % 4] || "#9333ff";
      return `<a class="category-card" data-category="${escapeHtml(category)}" style="--glow:${tone}" href="${category === "All Games" ? "#games" : `#category/${encodeURIComponent(category)}`}"><span class="category-icon" aria-hidden="true">${category === "All Games" ? "✧" : escapeHtml(categoryIcons[category] || "✦")}</span><strong>${escapeHtml(category)}</strong><small>${actual} ${actual === 1 ? "game" : "games"} in catalog</small></a>`;
    }).join("")}</div>`;
  }
  function uniqueGames(games) {
    return [...new Map(games.filter(isPlayable).map(game => [game.id, game])).values()];
  }
  function countEventsByGame(events, since = 0) {
    const counts = new Map();
    events.filter(event => !since || Date.parse(event.at) >= since).forEach(event => {
      counts.set(event.gameId, (counts.get(event.gameId) || 0) + 1);
    });
    return counts;
  }
  function gameSection({ id, eyebrow, title, description = "", games = [], emptyMessage, href = "#games" }) {
    const items = uniqueGames(games);
    const limit = Math.max(4, expandedSections[id] || 4);
    const visible = items.slice(0, limit);
    const empty = !items.length;
    return `<section class="section" data-home-section="${escapeHtml(id)}">
      <div class="section-heading"><div><span class="eyebrow">${escapeHtml(eyebrow)}</span><h2>${escapeHtml(title)}</h2>${description ? `<p>${escapeHtml(description)}</p>` : ""}</div>
        ${empty ? "" : `<a class="text-link" href="${href}">Browse ${items.length} games ↗</a>`}
      </div>
      ${empty ? `<div class="empty-inline">${escapeHtml(emptyMessage || "Play a game to start building your local activity.")}</div>` : `<div class="game-grid">${visible.map(card).join("")}</div>`}
      ${items.length > visible.length ? `<button class="button button-secondary button-small section-more" data-section-more="${escapeHtml(id)}" type="button">Show more (${items.length - visible.length} left)</button>` : ""}
    </section>`;
  }
  function dailyGame() {
    const games = GAMES.filter(isPlayable);
    if (!games.length) return null;
    const date = new Date().toISOString().slice(0, 10);
    const seed = [...date].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);
    return games[seed % games.length];
  }
  function playCounts() {
    return countEventsByGame(profileActivity.sessions);
  }
  function curatedCollections() {
    const definitions = [
      { id: "featured", name: "Featured", description: "Curated picks from the verified library.", filter: game => game.featured },
      { id: "arcade", name: "Arcade", description: "Fast, score-focused games.", filter: game => game.category === "Arcade" || game.tags.includes("arcade") },
      { id: "action", name: "Action", description: "Quick reactions and active play.", filter: game => game.category === "Action" },
      { id: "puzzles", name: "Puzzle room", description: "Logic, numbers, and falling-block challenges.", filter: game => game.category === "Puzzle" },
      { id: "skill", name: "Skill challenges", description: "Games built around precision and timing.", filter: game => game.category === "Skill" || game.tags.includes("skill") },
      { id: "retro", name: "Retro classics", description: "Arcade-inspired and nostalgic games.", filter: game => game.category === "Retro" || game.tags.includes("retro") || game.tags.includes("classic") },
      { id: "two-player", name: "Two-player games", description: "Local games for at least two people.", filter: game => (game.multiplayerTags || []).includes("two-player") },
      { id: "local-multiplayer", name: "Play together", description: "Shared-screen local multiplayer only.", filter: game => game.multiplayerMode === "local" },
      { id: "touch-ready", name: "Touch ready", description: "Games with verified touch controls.", filter: game => game.mobileSupport }
    ];
    return definitions.map(item => ({ ...item, games: GAMES.filter(game => isPlayable(game) && item.filter(game)) }))
      .filter(item => item.games.length);
  }
  function recommendations(seedGames = null) {
    const favoriteGames = favorites.map(gameById).filter(Boolean);
    const recentGames = recent.map(gameById).filter(Boolean);
    const seeds = (seedGames || [...favoriteGames, ...recentGames]).filter(isPlayable);
    const preferred = new Set(profilePreferences.favoriteCategories);
    const counts = playCounts();
    return GAMES.filter(isPlayable).filter(game => !seeds.some(seed => seed.id === game.id)).map(game => {
      const score = (preferred.has(game.category) ? 4 : 0)
        + seeds.reduce((total, seed) => total + (seed.category === game.category ? 3 : 0)
          + seed.tags.filter(tag => game.tags.includes(tag)).length, 0)
        + Math.min(counts.get(game.id) || 0, 5)
        + (game.popular ? 1 : 0);
      return { game, score };
    }).sort((a, b) => b.score - a.score || b.game.addedDate.localeCompare(a.game.addedDate) || a.game.title.localeCompare(b.game.title))
      .map(item => item.game);
  }
  function renderHome() {
    const featured = GAMES.filter(game => game.featured && isPlayable(game));
    const playableCount = GAMES.filter(isPlayable).length;
    const multiplayerCount = GAMES.filter(game => game.multiplayerMode === "local" && isPlayable(game)).length;
    const recentGames = recent.map(gameById).filter(Boolean);
    const viewedGames = [...new Set(profileActivity.views.slice().reverse().map(event => event.gameId))].slice(0, 10).map(gameById).filter(Boolean);
    const daily = dailyGame();
    const sessions = profileActivity.sessions;
    const counts = playCounts();
    const popular = GAMES.filter(game => counts.has(game.id)).sort((a, b) => counts.get(b.id) - counts.get(a.id));
    const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const trendingCounts = countEventsByGame(sessions, weekStart);
    const trending = GAMES.filter(game => trendingCounts.has(game.id)).sort((a, b) => trendingCounts.get(b.id) - trendingCounts.get(a.id));
    const newlyAdded = GAMES.filter(isPlayable).slice().sort((a, b) => b.addedDate.localeCompare(a.addedDate));
    const mostPlayed = GAMES.filter(game => counts.has(game.id)).sort((a, b) => counts.get(b.id) - counts.get(a.id));
    const latest = daily ? GAMES.filter(game => game.category === daily.category && game.id !== daily.id) : [];
    const topCollections = curatedCollections().slice(0, 4);
    const heroGame = daily || featured[0];
    const favouriteGames = favorites.map(gameById).filter(Boolean);
    const becausePlayed = recentGames.length ? recommendations(recentGames) : [];
    const likeFavorites = favouriteGames.length ? recommendations(favouriteGames) : [];
    const startedIds = new Set([...sessions.map(event => event.gameId), ...favorites]);
    const discoverNew = GAMES.filter(game => isPlayable(game) && !startedIds.has(game.id)).sort((a, b) => b.addedDate.localeCompare(a.addedDate));
    const preferredCategories = new Set(profilePreferences.favoriteCategories.length
      ? profilePreferences.favoriteCategories : favouriteGames.map(game => game.category));
    const trendingInPreferences = preferredCategories.size
      ? GAMES.filter(game => isPlayable(game) && preferredCategories.has(game.category) && trendingCounts.has(game.id))
        .sort((a, b) => (trendingCounts.get(b.id) || 0) - (trendingCounts.get(a.id) || 0))
      : [];
    return `<div class="page-shell">
      <section class="home-hero">
        <div class="hero-copy"><span class="eyebrow">YOUR NEXT GAME STARTS HERE</span><h1>PLAY WITHOUT<br><span>LIMITS.</span></h1>
          <p>Discover verified browser games from independent developers and original projects. No downloads. Just play.</p>
          <div class="hero-buttons"><a class="button button-primary" href="${heroGame ? `#game/${encodeURIComponent(heroGame.id)}` : "#games"}"><span aria-hidden="true">▶</span> PLAY NOW</a><button class="button button-random-hero" id="hero-random" type="button"><span aria-hidden="true">⚄</span> RANDOM GAME</button><a class="button button-secondary" href="#games">Explore games <span aria-hidden="true">↗</span></a></div>
          <div class="hero-note"><span class="status-dot"></span>${playableCount} verified games · Local profile</div>
        </div>
        <div class="hero-art" aria-label="Neon game artwork">
        <div class="hero-orbit"></div><div class="featured-showcase"><div class="showcase-grid"></div><div class="showcase-planet"><span aria-hidden="true">✦</span></div><div class="showcase-caption"><div><small>GAME OF THE DAY</small><strong>${escapeHtml(daily?.title || "Verified games")}</strong></div><span aria-hidden="true">↗</span></div></div><div class="play-orb" aria-hidden="true">▶</div><div class="float-chip">✦ &nbsp; Your next high score awaits</div>
        </div>
      </section>
      <section class="stats-strip" aria-label="Catalog statistics">
        <div class="stat"><strong>${playableCount}</strong><span>Verified playable</span></div><div class="stat"><strong>${GAME_CATEGORIES.length}</strong><span>Game categories</span></div><div class="stat"><strong>${multiplayerCount}</strong><span>Local multiplayer</span></div><div class="stat"><strong>${favorites.length}</strong><span>Your favorites</span></div>
      </section>
      ${daily ? `<section class="daily-feature"><div class="daily-art"><img src="${escapeHtml(daily.thumbnail)}" alt=""></div><div><span class="eyebrow">GAME OF THE DAY · ${new Date().toLocaleDateString()}</span><h2>${escapeHtml(daily.title)}</h2><p>${escapeHtml(daily.description)}</p><span class="meta-pill">${escapeHtml(daily.category)}</span><a class="button button-primary" href="#game/${encodeURIComponent(daily.id)}">Play now ↗</a></div></section>` : ""}
      ${gameSection({ id: "continue", eyebrow: "PICK UP WHERE YOU LEFT OFF", title: "Continue playing", games: recentGames.slice(0, 1), emptyMessage: "Open a verified game and it will be ready to continue here." })}
      ${gameSection({ id: "recently-played", eyebrow: "YOUR RECENT SESSIONS", title: "Recently played", games: recentGames, emptyMessage: "No games played on this profile yet." })}
      ${gameSection({ id: "recently-viewed", eyebrow: "YOUR DISCOVERY HISTORY", title: "Recently viewed", games: viewedGames, emptyMessage: "Games you open appear here with your local history." })}
      ${gameSection({ id: "favorites", eyebrow: "SAVED FOR LATER", title: "Your favorite games", games: favouriteGames, emptyMessage: "Tap a game heart to add your first favorite.", href: "#favorites" })}
      ${gameSection({ id: "featured", eyebrow: "CURATED PICKS", title: "Featured games", description: "Selected from the verified library, not ranked by invented player counts.", games: featured, emptyMessage: "No featured games are currently available." })}
      ${gameSection({ id: "popular", eyebrow: "FROM YOUR ACTIVITY", title: "Popular on this device", description: "Ranked by actual local game launches.", games: popular, emptyMessage: "Popularity appears after games have been launched on this device." })}
      ${gameSection({ id: "trending", eyebrow: "LAST 7 DAYS · LOCAL", title: "Trending this week", games: trending, emptyMessage: "No recent local activity to calculate a trend yet." })}
      ${gameSection({ id: "new", eyebrow: "LATEST VERIFIED BUILDS", title: "Recently added", games: newlyAdded.slice(0, 4), emptyMessage: "New games will appear here after verification." })}
      ${gameSection({ id: "most-played", eyebrow: "ALL-TIME · THIS DEVICE", title: "Most played", games: mostPlayed, emptyMessage: "Play sessions are counted locally; no global totals are available." })}
      ${gameSection({ id: "friends", eyebrow: "SHARED SCREEN", title: "Play with friends", description: "Local multiplayer only. This static site has no online matchmaking.", games: GAMES.filter(game => game.multiplayerMode === "local"), emptyMessage: "No verified local multiplayer games yet.", href: "#multiplayer" })}
      ${gameSection({ id: "action", eyebrow: "QUICK REFLEXES", title: "Action games", games: GAMES.filter(game => game.category === "Action"), emptyMessage: "No verified action games yet.", href: "#category/Action" })}
      ${gameSection({ id: "arcade", eyebrow: "PICK UP AND PLAY", title: "Arcade games", games: GAMES.filter(game => game.tags.includes("arcade")), emptyMessage: "No verified arcade games yet.", href: "#category/Arcade" })}
      ${gameSection({ id: "racing", eyebrow: "RACING", title: "Racing games", games: GAMES.filter(game => game.category === "Racing"), emptyMessage: "No verified racing games are in the catalog yet." })}
      ${gameSection({ id: "three-d", eyebrow: "IMMERSIVE WORLDS", title: "3D games", games: GAMES.filter(game => game.supports3D), emptyMessage: "No verified 3D games are in the catalog yet." })}
      ${recentGames.length ? gameSection({ id: "because-played", eyebrow: "BASED ON YOUR RECENT SESSIONS", title: "Because you played", games: becausePlayed, emptyMessage: "No similar games are available yet." }) : ""}
      ${favouriteGames.length ? gameSection({ id: "more-favorites", eyebrow: "BASED ON YOUR SAVED GAMES", title: "More like your favorites", games: likeFavorites, emptyMessage: "No similar games are available yet." }) : ""}
      ${gameSection({ id: "discover-new", eyebrow: "NEW TO YOUR PROFILE", title: "Discover something new", games: discoverNew, emptyMessage: "You have tried every verified playable game in this catalog." })}
      ${preferredCategories.size ? gameSection({ id: "trending-preferences", eyebrow: "LAST 7 DAYS · LOCAL ACTIVITY", title: "Trending in your favorite categories", games: trendingInPreferences, emptyMessage: "No recent local activity in your selected categories yet." }) : ""}
      <section class="section collection-preview"><div class="section-heading"><div><span class="eyebrow">CURATED FROM THE DATABASE</span><h2>Game collections</h2></div><a class="text-link" href="#collections">View collections ↗</a></div><div class="collection-grid">${topCollections.map(item => `<a class="collection-tile" href="#collection/${encodeURIComponent(item.id)}"><span class="category-icon" aria-hidden="true">${categoryIcons[item.games[0].category] || "✦"}</span><strong>${escapeHtml(item.name)}</strong><small>${item.games.length} verified ${item.games.length === 1 ? "game" : "games"}</small></a>`).join("")}</div></section>
      <section class="section random-panel"><div><span class="eyebrow">CAN'T PICK?</span><h2>Let the zone decide.</h2><p>Random selection includes verified playable games only.</p></div><button class="button button-primary" id="home-random" type="button">⚄ Random game</button></section>
      <section class="section"><div class="section-heading"><div><span class="eyebrow">FIND YOUR NEXT OBSESSION</span><h2>Explore categories</h2></div><a class="text-link" href="#categories">All categories ↗</a></div>${categoryTiles()}</section>
    </div>`;
  }
  function seedsLabel(favoriteList, recentList) {
    return favoriteList.length ? "More like your favorites" : recentList.length ? "Because you played" : "Discover something new";
  }
  function renderGames(page = "games") {
    const cats = ["", ...GAME_CATEGORIES];
    const tags = [...new Set(GAMES.flatMap(game => game.tags))].sort((a, b) => a.localeCompare(b));
    const counts = playCounts();
    const filtered = GAMES.filter(game => {
      const haystack = [game.title, game.category, game.description, game.developer, ...game.tags].join(" ").toLowerCase();
      return (page !== "favorites" || favorites.includes(game.id))
        && (page !== "multiplayer" || game.multiplayerMode === "local")
        && (!query || haystack.includes(query.toLowerCase()))
        && (!currentFilter.category || gameMatchesCategory(game, currentFilter.category))
        && (!currentFilter.multiplayerMode || game.multiplayerMode === currentFilter.multiplayerMode)
        && (!currentFilter.featured || game.featured)
        && (!(currentFilter.favorites || page === "favorites") || favorites.includes(game.id))
        && (!currentFilter.playable || isPlayable(game))
        && (!currentFilter.mobile || game.mobileSupport)
        && (!currentFilter.fullscreen || game.supportsFullscreen)
        && (!currentFilter.hosting || game.hostingType === currentFilter.hosting)
        && (!currentFilter.verified || game.verificationStatus === "verified")
        && currentFilter.tags.every(tag => game.tags.includes(tag));
    });
    const sorted = [...filtered];
    if (sortMode === "popular") sorted.sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0) || a.title.localeCompare(b.title));
    if (sortMode === "recent") sorted.sort((a, b) => b.addedDate.localeCompare(a.addedDate));
    if (sortMode === "az") sorted.sort((a, b) => a.title.localeCompare(b.title));
    if (sortMode === "za") sorted.sort((a, b) => b.title.localeCompare(a.title));
    if (sortMode === "random") {
      for (let index = sorted.length - 1; index > 0; index--) {
        const swap = Math.floor(Math.random() * (index + 1));
        [sorted[index], sorted[swap]] = [sorted[swap], sorted[index]];
      }
    }
    const heading = pageHeading("VERIFIED GAME LIBRARY", page === "favorites" ? "Your favorites" : page === "multiplayer" ? "Play together" : "All games", page === "favorites" ? "Your personal collection, saved on this device." : page === "multiplayer" ? "Shared-screen games you can enjoy together. No online matchmaking or fake player counts." : "Search and combine filters across the games that are actually in the catalog.");
    const visible = sorted.slice(0, visibleGameCount);
    return `<div class="page-shell">${heading}
      <div class="filter-panel">
        <input class="control" id="games-search" type="search" value="${escapeHtml(query)}" placeholder="Search titles, descriptions, tags…" aria-label="Search games">
        <select class="control filter-select" id="category-filter" aria-label="Filter by category"><option value="">All categories</option>${cats.slice(1).map(cat => `<option value="${escapeHtml(cat)}" ${currentFilter.category === cat ? "selected" : ""}>${escapeHtml(cat)} (${categoryCount(cat)})</option>`).join("")}</select>
        <select class="control filter-select" id="sort-filter" aria-label="Sort games"><option value="popular" ${sortMode === "popular" ? "selected" : ""}>Most played here</option><option value="recent" ${sortMode === "recent" ? "selected" : ""}>Recently added</option><option value="az" ${sortMode === "az" ? "selected" : ""}>A–Z</option><option value="za" ${sortMode === "za" ? "selected" : ""}>Z–A</option><option value="random" ${sortMode === "random" ? "selected" : ""}>Random order</option></select>
        <select class="control filter-select" id="multiplayer-filter" aria-label="Filter multiplayer"><option value="" ${!currentFilter.multiplayerMode ? "selected" : ""}>Any multiplayer</option><option value="local" ${currentFilter.multiplayerMode === "local" ? "selected" : ""}>Local multiplayer</option><option value="online" ${currentFilter.multiplayerMode === "online" ? "selected" : ""}>Online multiplayer</option><option value="none" ${currentFilter.multiplayerMode === "none" ? "selected" : ""}>Single-player</option></select>
        <select class="control filter-select" id="hosting-filter" aria-label="Filter hosting"><option value="">Any hosting</option><option value="built-in" ${currentFilter.hosting === "built-in" ? "selected" : ""}>Built in</option><option value="self-hosted" ${currentFilter.hosting === "self-hosted" ? "selected" : ""}>Self hosted</option><option value="external" ${currentFilter.hosting === "external" ? "selected" : ""}>External</option></select>
        <select class="control tag-filter" id="tag-filter" aria-label="Filter by tags" multiple size="2">${tags.map(tag => `<option value="${escapeHtml(tag)}" ${currentFilter.tags.includes(tag) ? "selected" : ""}>${escapeHtml(tag)}</option>`).join("")}</select>
        <label class="filter-check"><input id="mobile-filter" type="checkbox" ${currentFilter.mobile ? "checked" : ""}> Mobile controls</label>
        <label class="filter-check"><input id="fullscreen-filter" type="checkbox" ${currentFilter.fullscreen ? "checked" : ""}> Fullscreen</label>
        <label class="filter-check"><input id="featured-filter" type="checkbox" ${currentFilter.featured ? "checked" : ""}> Featured</label>
        <label class="filter-check"><input id="favorites-filter" type="checkbox" ${currentFilter.favorites || page === "favorites" ? "checked" : ""} ${page === "favorites" ? "disabled" : ""}> Favorites</label>
        <label class="filter-check"><input id="playable-filter" type="checkbox" ${currentFilter.playable ? "checked" : ""}> Playable</label>
        <label class="filter-check"><input id="verified-filter" type="checkbox" ${currentFilter.verified ? "checked" : ""}> Verified only</label>
        <button class="subtle-button" id="reset-filters" type="button">Reset filters</button>
      </div>
      <p class="results-line" id="results-line">${sorted.length} matching ${sorted.length === 1 ? "game" : "games"} · Showing ${visible.length} · ${GAMES.filter(isPlayable).length} verified playable in catalog</p>
      ${visible.length ? `<div class="game-grid" id="game-results">${visible.map(card).join("")}</div>` : emptyState(page === "favorites" || currentFilter.favorites ? "No favorites match" : "No games found", page === "favorites" || currentFilter.favorites ? "Save a game or change your search and filters." : "Try different filters, or reset them to see the full verified catalog.", `<button class="button button-secondary" id="empty-reset" type="button">Reset filters</button>`)}
      ${sorted.length > visible.length ? `<div class="pagination"><button class="button button-secondary" id="load-more-games" type="button">Load more games (${sorted.length - visible.length} remaining)</button></div>` : ""}
      ${page === "multiplayer" ? `<div class="callout-note"><strong>PLAY WITH FRIENDS:</strong> Listed titles are local shared-screen games with verified player counts. Online multiplayer and cross-device matchmaking are not available in this static build.</div>` : ""}
    </div>`;
  }
  function renderMultiplayer() {
    const multiplayer = GAMES.filter(game => isPlayable(game) && game.multiplayerMode !== "none");
    const group = type => multiplayer.filter(game => (game.multiplayerTags || []).includes(type));
    return `<div class="page-shell">${pageHeading("PLAY WITH FRIENDS", "Multiplayer discovery", "Only accurately classified multiplayer games appear here. All current options are local shared-screen play; online matchmaking is not configured.")}
      <div class="callout-note"><strong>Local-only multiplayer:</strong> Scores and play happen on the same device. Cross-device rooms require an external backend; no player counts or matchmaking are fabricated.</div>
      ${gameSection({ id: "multiplayer-online", eyebrow: "ONLINE MULTIPLAYER", title: "Online games", games: multiplayer.filter(game => game.multiplayerMode === "online"), emptyMessage: "No verified online multiplayer service is configured." })}
      ${gameSection({ id: "multiplayer-local", eyebrow: "SHARED SCREEN", title: "Local multiplayer", games: multiplayer.filter(game => game.multiplayerMode === "local"), emptyMessage: "No verified local multiplayer games yet." })}
      ${gameSection({ id: "multiplayer-two-player", eyebrow: "TWO OR MORE PEOPLE", title: "Two-player games", games: group("two-player"), emptyMessage: "No verified two-player games yet." })}
      ${gameSection({ id: "multiplayer-coop", eyebrow: "TEAM UP", title: "Co-op games", games: group("co-op"), emptyMessage: "No verified co-op games yet." })}
      ${gameSection({ id: "multiplayer-competitive", eyebrow: "HEAD TO HEAD", title: "Competitive games", games: group("competitive"), emptyMessage: "No verified competitive local games yet." })}
      ${gameSection({ id: "multiplayer-party", eyebrow: "PARTY GAMES", title: "Party games", games: group("party"), emptyMessage: "No verified party games yet." })}
    </div>`;
  }
  function renderCategories() {
    return `<div class="page-shell">${pageHeading("BROWSE BY MOOD", "Game categories", "Pick a genre and jump straight into the action.")}${categoryTiles()}</div>`;
  }
  function localStatistics() {
    const sessions = profileActivity.sessions;
    const counts = playCounts();
    const categoryCounts = new Map();
    sessions.forEach(event => {
      const category = gameById(event.gameId)?.category;
      if (category) categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
    });
    const mostPlayedCategory = [...categoryCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    return {
      totalSessions: sessions.length,
      uniqueGames: new Set(sessions.map(event => event.gameId)).size,
      totalViews: profileActivity.views.length,
      mostPlayedCategory: mostPlayedCategory ? `${mostPlayedCategory[0]} (${mostPlayedCategory[1]})` : "No sessions yet",
      mostPlayed: GAMES.filter(game => counts.has(game.id)).sort((a, b) => counts.get(b.id) - counts.get(a.id))[0] || null,
      favoriteCount: favorites.length,
      unlockedCount: UZStorage.get("achievements").unlocked.length
    };
  }
  function achievementProgress() {
    const unlocked = new Set(UZStorage.get("achievements").unlocked);
    return ACHIEVEMENTS.map(item => ({
      ...item,
      current: Math.min(item.progress(), item.goal),
      unlocked: unlocked.has(item.id)
    }));
  }
  function renderDashboard() {
    const stats = localStatistics();
    const name = profilePreferences.displayName || "";
    const recentGames = recent.map(gameById).filter(Boolean);
    const viewedGames = [...new Set(profileActivity.views.slice().reverse().map(event => event.gameId))].slice(0, 5).map(gameById).filter(Boolean);
    const categories = GAME_CATEGORIES.map(category => `<label class="preference-chip"><input type="checkbox" name="favorite-category" value="${escapeHtml(category)}" ${profilePreferences.favoriteCategories.includes(category) ? "checked" : ""}><span>${escapeHtml(category)}</span></label>`).join("");
    const themes = [["ultra", "Ultra"], ["midnight-purple", "Midnight Purple"], ["neon-blue", "Neon Blue"], ["dark-red", "Dark Red"], ["minimal-dark", "Minimal Dark"]];
    return `<div class="page-shell">
      ${pageHeading("LOCAL PROFILE · THIS DEVICE", name ? `Welcome back, ${name}` : "My Zone", "Your saved preferences, library activity, and achievements. No account or personal profile is sent to a server.")}
      <div class="dashboard-grid">
        <section class="dashboard-panel profile-panel"><span class="local-label">LOCAL PROFILE</span><h2>Make this zone yours</h2>
          <form id="preferences-form">
            <label class="form-field"><span>Display name</span><input class="control" id="profile-name" maxlength="20" autocomplete="nickname" value="${escapeHtml(name)}" placeholder="Optional name"></label>
            <fieldset class="preference-fieldset"><legend>Favorite categories</legend><div class="preference-chips">${categories}</div></fieldset>
            <label class="form-field"><span>Color theme</span><select class="control" id="theme-select">${themes.map(([value, label]) => `<option value="${value}" ${profilePreferences.theme === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
            <button class="button button-primary button-small" type="submit">Save preferences</button>
          </form>
        </section>
        <section class="dashboard-panel"><span class="eyebrow">YOUR ACTIVITY</span><h2>Gaming statistics</h2>
          <div class="stats-grid"><div class="profile-stat"><strong>${stats.totalSessions}</strong><span>Game sessions</span></div><div class="profile-stat"><strong>${stats.uniqueGames}</strong><span>Unique games opened</span></div><div class="profile-stat"><strong>${stats.favoriteCount}</strong><span>Favorites</span></div><div class="profile-stat"><strong>${stats.unlockedCount}/${ACHIEVEMENTS.length}</strong><span>Achievements</span></div><div class="profile-stat"><strong>${stats.totalViews}</strong><span>Game pages viewed</span></div><div class="profile-stat"><strong>${escapeHtml(stats.mostPlayedCategory)}</strong><span>Most played category</span></div></div>
          <p class="form-note">Playtime is not tracked. Activity and scores are local, user-controlled data; no global or verified totals are available.</p><button class="subtle-button" id="clear-history" type="button">Clear game activity history</button>
        </section>
      </div>
      ${gameSection({ id: "dashboard-recent", eyebrow: "CONTINUE PLAYING", title: "Recently played", games: recentGames, emptyMessage: "Open a game to create your first session." })}
      ${gameSection({ id: "dashboard-viewed", eyebrow: "YOUR BROWSING HISTORY", title: "Recently viewed", games: viewedGames, emptyMessage: "Viewed game pages appear here." })}
      ${gameSection({ id: "dashboard-favorites", eyebrow: "SAVED GAMES", title: "Favorites", games: favorites.map(gameById).filter(Boolean), emptyMessage: "Save games with the heart button to see them here.", href: "#favorites" })}
      <section class="dashboard-links"><a class="button button-secondary" href="#leaderboard">Local leaderboard</a><a class="button button-secondary" href="#achievements">Achievements</a><a class="button button-secondary" href="#collections">My collections</a><a class="button button-secondary" href="#health">Library health report</a></section>
    </div>`;
  }
  function renderAchievements() {
    const achievements = achievementProgress();
    const history = UZStorage.get("achievements").history.slice().reverse();
    const historyRows = history.length ? history.map(item => {
      const achievement = ACHIEVEMENTS.find(candidate => candidate.id === item.id);
      return achievement ? `<li><span>${escapeHtml(achievement.icon)} ${escapeHtml(achievement.title)}</span><time datetime="${escapeHtml(item.at)}">${escapeHtml(new Date(item.at).toLocaleString())}</time></li>` : "";
    }).join("") : `<li class="history-empty">Unlocks will be recorded here when earned through real activity.</li>`;
    return `<div class="page-shell">${pageHeading("EARNED THROUGH REAL ACTIVITY", "Achievements", "Progress is calculated from verified game launches, local favorites, and actual page visits.")}<div class="achievement-grid">
      ${achievements.map(item => `<article class="achievement-card${item.unlocked ? " unlocked" : ""}">
        <div class="achievement-icon" aria-hidden="true">${escapeHtml(item.icon)}</div><div class="achievement-copy"><div class="achievement-title-row"><h2>${escapeHtml(item.title)}</h2><span>${item.unlocked ? "UNLOCKED" : `${item.current}/${item.goal}`}</span></div>
          <p>${escapeHtml(item.description)}</p><div class="progress-track" role="progressbar" aria-label="${escapeHtml(item.title)} progress" aria-valuemin="0" aria-valuemax="${item.goal}" aria-valuenow="${item.current}"><span style="width:${Math.round(item.current / item.goal * 100)}%"></span></div>
        </div></article>`).join("")}
    </div><section class="history-panel"><div class="section-heading"><div><span class="eyebrow">UNLOCK RECORD</span><h2>Achievement history</h2></div></div><ol>${historyRows}</ol></section></div>`;
  }
  function renderDiscover() {
    const daily = dailyGame();
    const newGames = GAMES.filter(isPlayable).slice().sort((a, b) => b.addedDate.localeCompare(a.addedDate)).slice(0, 4);
    const playedIds = new Set(profileActivity.sessions.map(event => event.gameId));
    const hiddenGems = GAMES.filter(game => isPlayable(game) && !playedIds.has(game.id));
    const recentGames = recent.map(gameById).filter(Boolean);
    const favoriteGames = favorites.map(gameById).filter(Boolean);
    const preferredCategories = new Set(profilePreferences.favoriteCategories.length
      ? profilePreferences.favoriteCategories : favoriteGames.map(game => game.category));
    const weekCounts = countEventsByGame(profileActivity.sessions, Date.now() - 7 * 24 * 60 * 60 * 1000);
    const trendingInPreferences = preferredCategories.size
      ? GAMES.filter(game => isPlayable(game) && preferredCategories.has(game.category) && weekCounts.has(game.id))
        .sort((a, b) => (weekCounts.get(b.id) || 0) - (weekCounts.get(a.id) || 0))
      : [];
    return `<div class="page-shell">${pageHeading("EXPLORE THE VERIFIED CATALOG", "Discover", "Daily picks, local recommendations, real activity, and collections built directly from the game database.")}
      ${daily ? `<section class="daily-feature"><div class="daily-art"><img src="${escapeHtml(daily.thumbnail)}" alt=""></div><div><span class="eyebrow">TODAY'S PICK · ${new Date().toLocaleDateString()}</span><h2>${escapeHtml(daily.title)}</h2><p>${escapeHtml(daily.description)}</p><span class="meta-pill">${escapeHtml(daily.category)}</span><a class="button button-primary" href="#game/${encodeURIComponent(daily.id)}">Play today's game ↗</a></div></section>` : ""}
      <section class="discover-actions"><button class="button button-primary" id="discover-random" type="button">⚄ Random verified game</button><button class="button button-secondary" id="random-category" type="button">Random category ↗</button><a class="button button-secondary" href="#categories">Browse all categories</a></section>
      ${gameSection({ id: "discover-new", eyebrow: "RECENTLY VERIFIED", title: "New releases", games: newGames, emptyMessage: "New verified games will appear here." })}
      ${gameSection({ id: "hidden-gems", eyebrow: "NEW TO YOUR PROFILE", title: "Hidden gems", description: "Games you have not launched on this device yet.", games: hiddenGems, emptyMessage: "You have tried every playable game in this catalog." })}
      ${recentGames.length ? gameSection({ id: "discover-because-played", eyebrow: "BASED ON YOUR RECENT SESSIONS", title: "Because you played", games: recommendations(recentGames), emptyMessage: "No similar verified games are available yet." }) : ""}
      ${favoriteGames.length ? gameSection({ id: "discover-like-favorites", eyebrow: "BASED ON YOUR SAVED GAMES", title: "More like your favorites", games: recommendations(favoriteGames), emptyMessage: "No similar verified games are available yet." }) : ""}
      ${preferredCategories.size ? gameSection({ id: "discover-trending-favorites", eyebrow: "LAST 7 DAYS · LOCAL ACTIVITY", title: "Trending in your favorite categories", games: trendingInPreferences, emptyMessage: "No recent local activity in your selected categories yet." }) : ""}
      ${gameSection({ id: "discover-recommendations", eyebrow: "PERSONALIZED LOCALLY", title: seedsLabel(favorites, recent), games: recommendations(), emptyMessage: "Play a few titles or select favorite categories in My Zone to personalize this list." })}
      <section class="section"><div class="section-heading"><div><span class="eyebrow">CURATED, NOT FABRICATED</span><h2>Collections</h2></div><a class="text-link" href="#collections">All collections ↗</a></div><div class="collection-grid">${curatedCollections().map(item => `<a class="collection-tile" href="#collection/${encodeURIComponent(item.id)}"><span class="category-icon">${categoryIcons[item.games[0].category] || "✦"}</span><strong>${escapeHtml(item.name)}</strong><small>${item.games.length} verified games</small></a>`).join("")}</div></section>
    </div>`;
  }
  function renderCollections() {
    const curated = curatedCollections();
    return `<div class="page-shell">${pageHeading("CURATED AND PERSONAL", "Game collections", "Explore collections generated from verified catalog metadata, or create private collections stored on this device.")}
      <section class="section"><div class="collection-grid">${curated.map(item => `<a class="collection-tile" href="#collection/${encodeURIComponent(item.id)}"><span class="category-icon">${categoryIcons[item.games[0].category] || "✦"}</span><strong>${escapeHtml(item.name)}</strong><small>${item.games.length} games · ${escapeHtml(item.description)}</small></a>`).join("")}</div></section>
      <section class="dashboard-panel custom-collection-form"><h2>Create a local collection</h2><form id="collection-create" class="inline-form"><label class="sr-only" for="collection-name">Collection name</label><input class="control" id="collection-name" maxlength="40" required placeholder="e.g. Weekend favorites"><button class="button button-primary button-small" type="submit">Create collection</button></form></section>
      ${customCollections.length ? `<section class="section"><div class="section-heading"><div><span class="eyebrow">SAVED ON THIS DEVICE</span><h2>Your collections</h2></div></div><div class="custom-collection-grid">${customCollections.map(collection => `<article class="custom-collection-card"><div class="collection-heading"><a href="#collection/${encodeURIComponent(collection.id)}"><h3>${escapeHtml(collection.name)}</h3></a><button type="button" class="subtle-button" data-delete-collection="${escapeHtml(collection.id)}">Delete</button></div><p>${collection.gameIds.length} ${collection.gameIds.length === 1 ? "game" : "games"}</p><a class="text-link" href="#collection/${encodeURIComponent(collection.id)}">Manage collection ↗</a></article>`).join("")}</div></section>` : `<div class="empty-inline">Your custom collections are private and stay in this browser.</div>`}
    </div>`;
  }
  function collectionById(id) {
    const curated = curatedCollections().find(item => item.id === id);
    if (curated) return { ...curated, custom: false };
    const collection = customCollections.find(item => item.id === id);
    return collection ? { ...collection, games: collection.gameIds.map(gameById).filter(Boolean), custom: true } : null;
  }
  function renderCollection(id) {
    const collection = collectionById(id);
    if (!collection) return `<div class="page-shell">${pageHeading("COLLECTION NOT FOUND", "This collection is unavailable", "It may have been deleted or is not in the current catalog.")}<a class="button button-secondary" href="#collections">Back to collections</a></div>`;
    const gameOptions = GAMES.filter(isPlayable).filter(game => !collection.games.some(item => item.id === game.id));
    return `<div class="page-shell"><a class="back-link" href="#collections">← Collections</a>${pageHeading(collection.custom ? "YOUR LOCAL COLLECTION" : "CURATED COLLECTION", collection.name, collection.description || "A collection saved locally on this device.")}
      ${collection.custom ? `<div class="collection-manage"><label class="sr-only" for="collection-add-game">Select a game to add</label><select class="control" id="collection-add-game">${gameOptions.map(game => `<option value="${game.id}">${escapeHtml(game.title)}</option>`).join("")}</select><button class="button button-primary button-small" id="add-to-collection" type="button" ${gameOptions.length ? "" : "disabled"}>Add game</button><button class="button button-secondary button-small" data-delete-collection="${escapeHtml(collection.id)}" type="button">Delete collection</button></div>` : ""}
      ${collection.games.length ? `<div class="collection-game-list">${collection.games.map(game => `<div class="collection-game-row">${card(game)}${collection.custom ? `<button class="subtle-button" type="button" data-remove-from-collection="${escapeHtml(collection.id)}" data-game-id="${escapeHtml(game.id)}">Remove</button>` : ""}</div>`).join("")}</div>` : emptyState("This collection is empty", "Add verified games from the selector above.")}</div>`;
  }
  function renderHealth() {
    const seen = new Set(), duplicateIds = [];
    GAMES.forEach(game => { if (seen.has(game.id)) duplicateIds.push(game.id); seen.add(game.id); });
    const missingThumbnails = GAMES.filter(game => !game.thumbnail).map(game => game.title);
    const missingDescriptions = GAMES.filter(game => !game.description?.trim()).map(game => game.title);
    const missingLicenses = GAMES.filter(game => !game.license?.trim()).map(game => game.title);
    const invalidCategories = GAMES.filter(game => !GAME_CATEGORIES.includes(game.category)).map(game => game.title);
    const playable = GAMES.filter(isPlayable);
    const builtIn = playable.filter(game => game.hostingType === "built-in");
    const local = playable.filter(game => game.hostingType === "self-hosted");
    const external = playable.filter(game => game.hostingType === "external");
    const multiplayer = playable.filter(game => game.multiplayerMode && game.multiplayerMode !== "none");
    return `<div class="page-shell">${pageHeading("DATA-DRIVEN DIAGNOSTICS", "Library health report", "Catalog metadata and local game file checks. A successful response does not imply a global player count or online service.")}
      <div class="health-summary"><div><strong>${GAMES.length}</strong><span>Database entries</span></div><div><strong>${playable.length}</strong><span>Verified playable</span></div><div><strong>${builtIn.length}</strong><span>Built-in games</span></div><div><strong>${local.length}</strong><span>Self-hosted</span></div><div><strong>${external.length}</strong><span>External play</span></div><div><strong>${multiplayer.length}</strong><span>Multiplayer</span></div></div>
      <section class="dashboard-panel"><h2>Metadata checks</h2><dl class="health-list">
        <div><dt>Duplicate IDs</dt><dd>${duplicateIds.length ? escapeHtml(duplicateIds.join(", ")) : "None"}</dd></div>
        <div><dt>Missing thumbnail files</dt><dd id="health-thumbnails">${missingThumbnails.length ? escapeHtml(missingThumbnails.join(", ")) : "Checking files…"}</dd></div>
        <div><dt>Missing self-hosted builds</dt><dd id="health-builds">Checking files…</dd></div>
        <div><dt>Missing descriptions</dt><dd>${missingDescriptions.length ? escapeHtml(missingDescriptions.join(", ")) : "None"}</dd></div>
        <div><dt>Missing licenses</dt><dd>${missingLicenses.length ? escapeHtml(missingLicenses.join(", ")) : "None"}</dd></div>
        <div><dt>Invalid categories</dt><dd>${invalidCategories.length ? escapeHtml(invalidCategories.join(", ")) : "None"}</dd></div>
      </dl></section>
      <section class="dashboard-panel"><h2>Playable build inventory</h2><ul class="health-games">${playable.map(game => `<li><span>${escapeHtml(game.title)}</span><span>${escapeHtml(game.hostingType)} · ${escapeHtml(game.license)} · ${escapeHtml(game.multiplayerMode === "local" ? game.multiplayerType : "single-player")}</span></li>`).join("")}</ul></section>
    </div>`;
  }
  function similarGames(current) {
    return GAMES.filter(game => game.id !== current.id && isPlayable(game)).map(game => {
      const score = (game.category === current.category ? 3 : 0) + game.tags.filter(tag => current.tags.includes(tag)).length * 2 + (game.popular ? 1 : 0);
      return { game, score };
    }).sort((a, b) => b.score - a.score || a.game.title.localeCompare(b.game.title)).slice(0, 3).map(item => item.game);
  }
  function renderPlayer(id) {
    const game = gameById(id);
    if (!game) return `<div class="page-shell">${pageHeading("GAME NOT FOUND", "That game wandered off", "This game is not in the current catalog.")}<a class="button button-secondary" href="#games">Back to games</a></div>`;
    const playable = isPlayable(game);
    const similar = similarGames(game);
    const builtIn = game.hostingType === "built-in";
    const externalPlay = game.hostingType === "external" ? safeExternalUrl(game.gameUrl) : "";
    const sourceUrl = safeExternalUrl(game.sourceUrl);
    const playerLimit = game.playerCount ? `${game.playerCount.min}–${game.playerCount.max} players` : "shared-screen players";
    const playArea = playable && builtIn
      ? `<div class="player-idle" id="builtin-idle"><img src="${escapeHtml(game.thumbnail)}" alt=""><p>Press Play Now when you're ready.</p></div><div class="builtin-game" id="builtin-game"></div>`
      : playable && game.hostingType === "self-hosted"
        ? `<div class="hosted-loading" id="hosted-loading" role="status" hidden><img src="${escapeHtml(game.thumbnail)}" alt=""><span class="loader"></span><h2>${escapeHtml(game.title)}</h2><p id="hosted-status">Checking the local game files…</p><button class="button button-secondary button-small" id="retry-hosted-game" type="button" hidden>Retry loading</button></div><div id="hosted-mount"></div>`
        : externalPlay
          ? `<div class="frame-placeholder"><span class="empty-icon" aria-hidden="true">↗</span><h2>Hosted by the developer</h2><p>This game opens on its official site and is not embedded here.</p><a class="button button-primary" href="${escapeHtml(externalPlay)}" target="_blank" rel="noopener noreferrer">Play externally ↗</a></div>`
          : `<div class="frame-placeholder"><span class="empty-icon" aria-hidden="true">◈</span><h2>Not verified for play</h2><p>This title is hidden from playable recommendations until its source, license and game build have been checked.</p><a class="button button-secondary" href="#games">Back to all games</a></div>`;
    return `<div class="page-shell"><a class="back-link" href="#games">← Back to games</a><div class="game-layout">
      <section class="player-main">
        <div class="player-topline"><div><h1>${escapeHtml(game.title)}</h1><p>${escapeHtml(game.description)}</p></div><div class="player-actions">
          <button class="button button-secondary" id="player-favorite" type="button" data-favorite="${escapeHtml(game.id)}" aria-pressed="${favorites.includes(game.id)}">${favorites.includes(game.id) ? "♥ Saved" : "♡ Save"}</button>
          ${playable && game.supportsRestart ? '<button class="button button-secondary" id="restart-game" type="button" title="Restart game">↻ Restart</button>' : ""}
          ${playable && game.supportsReload ? '<button class="button button-secondary" id="reload-game" type="button" title="Reload game build">↻ Reload</button>' : ""}
          ${playable && game.hostingType !== "external" && game.supportsFullscreen ? '<button class="button button-secondary" id="fullscreen-game" type="button" title="Fullscreen (F)">⛶ Fullscreen</button>' : ""}
        </div></div>
        <div class="player-cover"><img src="${escapeHtml(game.thumbnail)}" alt="${escapeHtml(game.title)} game artwork"><div><span class="eyebrow">${escapeHtml(game.category)}${game.featured ? " · FEATURED" : ""}</span><p>${escapeHtml(game.description)}</p>${playable ? game.hostingType === "external" ? `<a class="button button-primary button-small" href="${escapeHtml(externalPlay)}" target="_blank" rel="noopener noreferrer">PLAY NOW ↗</a>` : '<button class="button button-primary button-small" type="button" id="play-now">PLAY NOW ↗</button>' : ""}</div></div>
        <div class="game-frame" id="game-frame" aria-label="${escapeHtml(game.title)} game area">${playArea}</div>
        <div class="player-meta"><span class="meta-pill">${escapeHtml(game.category)}</span><span class="meta-pill">${escapeHtml(game.hostingType)}</span><span class="meta-pill">${game.multiplayerMode === "local" ? `Local · ${escapeHtml(playerLimit)}` : "Single-player"}</span>${game.mobileSupport ? '<span class="meta-pill">Touch ready</span>' : '<span class="meta-pill">Desktop controls</span>'}</div>
        <section class="game-details"><div><h2>How to play</h2><p>${escapeHtml(game.instructions)}</p><h3>Controls</h3><p>${escapeHtml(game.controls)}</p><h3>Tags</h3><div class="tag-list">${game.tags.map(tag => `<span class="meta-pill">${escapeHtml(tag)}</span>`).join("")}</div></div><dl>
          <div><dt>Developer</dt><dd>${escapeHtml(game.developer)}</dd></div><div><dt>License</dt><dd>${escapeHtml(game.license)}</dd></div>
          <div><dt>Supported devices</dt><dd>${escapeHtml(game.deviceSupport)}</dd></div><div><dt>Fullscreen</dt><dd>${escapeHtml(game.fullscreenSupport)}</dd></div>
          <div><dt>Hosting</dt><dd>${game.hostingType === "self-hosted" ? "Game files hosted with this site" : game.hostingType === "external" ? "Official external host" : "Original built-in game"}</dd></div>
          <div><dt>Multiplayer</dt><dd>${escapeHtml(game.multiplayerType)}${game.multiplayerMode === "online" ? " · Online service" : ""}</dd></div>
          <div><dt>Verification</dt><dd>${escapeHtml(game.verificationStatus)}</dd></div>
          <div><dt>Official source</dt><dd>${sourceUrl ? `<a class="text-link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Developer project ↗</a>` : "Not provided"}</dd></div>
        </dl></section>
        ${game.multiplayerMode === "local" ? `<p class="form-note">Local shared-screen multiplayer${game.playerCount ? ` for ${game.playerCount.min}–${game.playerCount.max} players` : ""}. There is no cross-device matchmaking or online backend.</p>` : ""}
        ${playable ? `<section class="section score-form" style="margin-top:24px"><h2>Save a local score</h2><p>Scores stay on this device and are not verified. Add a score to the local leaderboard.</p><form id="quick-score-form" data-game-id="${escapeHtml(game.id)}"><div class="filter-panel" style="margin:12px 0 0;padding:0;border:0;background:none"><input class="control" id="quick-player-name" maxlength="20" placeholder="Display name" aria-label="Display name" required><input class="control" id="quick-score" type="number" min="0" step="1" placeholder="Score" aria-label="Score" required><button class="button button-primary button-small" type="submit">Save score</button></div></form></section>` : ""}
      </section>
      <aside class="player-sidebar"><h2>You might also like</h2>${similar.length ? similar.map(card).join("") : `<p class="form-note">No similar verified games are available yet.</p>`}</aside>
    </div></div>`;
  }
  function renderLeaderboard() {
    const scores = loadScores().sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt));
    const name = readRaw(storageKeys.player) || "";
    const rows = scores.length ? scores.map((item, index) => {
      const game = gameById(item.gameId);
      const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : String(index + 1);
      return `<div class="score-row"><span class="score-rank${index < 3 ? " top" : ""}">${medal}</span><span class="score-player">${escapeHtml(item.name)}</span><span class="score-game">${escapeHtml(game ? game.title : "Unknown")}</span><span class="score-value">${item.score.toLocaleString()}</span></div>`;
    }).join("") : emptyState("No scores saved yet", "Play a game and add a score to start your local leaderboard.");
    return `<div class="page-shell">${pageHeading("YOUR PERSONAL HALL OF FAME", "Leaderboard", "Your saved scores, ranked on this device.")}<div class="leaderboard-layout">
      <section class="leaderboard-panel"><span class="local-label">LOCAL SCORES · THIS DEVICE ONLY</span>${rows}</section>
      <section class="score-form"><h2>Submit a score</h2><p>Enter a display name and score for one of the playable games.</p><form id="score-form">
        <div class="form-field"><label for="player-name">Display name</label><input class="control" id="player-name" name="name" maxlength="20" autocomplete="nickname" value="${escapeHtml(name)}" required placeholder="Your name"></div>
        <div class="form-field"><label for="score-game">Game</label><select class="control" id="score-game" name="gameId" required>${GAMES.filter(isPlayable).map(game => `<option value="${game.id}">${escapeHtml(game.title)}</option>`).join("")}</select></div>
        <div class="form-field"><label for="score-value">Score</label><input class="control" id="score-value" name="score" type="number" min="0" max="999999999" step="1" required placeholder="0"></div>
        <button class="button button-primary" type="submit">Save local score</button>
        <p class="form-note">Scores are user-entered and unverified. They are stored only in your browser. Global scores require a trusted server to validate results.</p>
      </form></section>
    </div></div>`;
  }
  function render() {
    const { page, id } = route();
    const routeKey = `${page}:${id}`;
    const routeChanged = routeKey !== lastRouteKey;
    if (routeChanged) {
      if (gameTimer) { clearInterval(gameTimer); gameTimer = null; }
      playerLoadController?.abort();
      playerLoadController = null;
      document.onkeydown = null;
      document.onkeyup = null;
      lastRouteKey = routeKey;
    }
    if (page === "category" && id) currentFilter.category = decodeURIComponent(id);
    setActiveNav(page === "category" ? "games" : page === "collection" ? "collections" : page);
    $("#main-nav").classList.remove("open");
    $("#menu-toggle").setAttribute("aria-expanded", "false");
    if (page === "game") app.innerHTML = renderPlayer(decodeURIComponent(id));
    else if (page === "multiplayer") app.innerHTML = renderMultiplayer();
    else if (page === "games" || page === "favorites" || page === "category") app.innerHTML = renderGames(page === "category" ? "games" : page);
    else if (page === "categories") app.innerHTML = renderCategories();
    else if (page === "leaderboard") app.innerHTML = renderLeaderboard();
    else if (page === "discover") app.innerHTML = renderDiscover();
    else if (page === "dashboard") app.innerHTML = renderDashboard();
    else if (page === "achievements") app.innerHTML = renderAchievements();
    else if (page === "collections") app.innerHTML = renderCollections();
    else if (page === "collection") app.innerHTML = renderCollection(decodeURIComponent(id));
    else if (page === "health") app.innerHTML = renderHealth();
    else app.innerHTML = renderHome();
    bindPage();
    const game = page === "game" ? gameById(decodeURIComponent(id)) : null;
    if (routeChanged && game) recordGameView(game.id);
    if (page === "health") verifyHealthThumbnails();
  }
  async function loadHostedGame(game) {
    const loading = $("#hosted-loading");
    const mount = $("#hosted-mount");
    const status = $("#hosted-status");
    const retry = $("#retry-hosted-game");
    if (!loading || !mount || !status || !retry) return;
    playerLoadController?.abort();
    const controller = new AbortController();
    playerLoadController = controller;
    loading.hidden = false;
    loading.classList.remove("load-failed");
    status.textContent = "Checking the local game files…";
    retry.hidden = true;
    mount.replaceChildren();
    try {
      const source = new URL(game.gameUrl, document.baseURI);
      if (source.origin !== location.origin) throw new Error("The configured build is not hosted on this site.");
      const response = await fetch(source.href, { signal: controller.signal, cache: "no-cache" });
      if (!response.ok) throw new Error(`The game file returned HTTP ${response.status}.`);
      const contentType = response.headers.get("content-type") || "";
      const html = await response.text();
      if (!contentType.toLowerCase().includes("text/html") || !/<(?:!doctype\s+html|html)(?:\s|>)/i.test(html)) {
        throw new Error("The configured path did not return a game page.");
      }
      if (controller.signal.aborted || route().id !== game.id) return;
      status.textContent = "Local files are present. Loading the game page…";
      const frame = document.createElement("iframe");
      frame.className = "hosted-game";
      frame.title = game.title;
      frame.loading = "eager";
      frame.referrerPolicy = "no-referrer";
      frame.setAttribute("sandbox", "allow-scripts allow-pointer-lock allow-orientation-lock");
      frame.setAttribute("allow", "fullscreen");
      frame.allowFullscreen = true;
      const loaded = new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error("The game page did not finish loading in time.")), 15000);
        frame.addEventListener("load", () => { window.clearTimeout(timer); resolve(); }, { once: true });
        frame.addEventListener("error", () => { window.clearTimeout(timer); reject(new Error("The browser could not load the game page.")); }, { once: true });
        controller.signal.addEventListener("abort", () => { window.clearTimeout(timer); reject(new DOMException("Loading cancelled.", "AbortError")); }, { once: true });
      });
      frame.src = source.href;
      mount.replaceChildren(frame);
      await loaded;
      if (controller.signal.aborted || route().id !== game.id) return;
      loading.hidden = true;
      recordGameSession(game);
    } catch (error) {
      if (error.name === "AbortError") return;
      console.warn(`Could not load ${game.title}.`, error);
      mount.replaceChildren();
      loading.classList.add("load-failed");
      status.textContent = `Unable to load this game: ${error.message}`;
      retry.hidden = false;
    }
  }
  async function verifyHealthThumbnails() {
    const target = $("#health-thumbnails");
    if (!target) return;
    const [thumbnailResults, buildResults] = await Promise.all([
      Promise.all(GAMES.map(async game => {
      try {
        const response = await fetch(game.thumbnail, { method: "HEAD", cache: "no-cache" });
        return { title: game.title, valid: response.ok && (response.headers.get("content-type") || "").startsWith("image/") };
      } catch {
        return { title: game.title, valid: false };
      }
      })),
      Promise.all(GAMES.filter(game => game.hostingType === "self-hosted").map(async game => {
        try {
          const response = await fetch(game.gameUrl, { method: "HEAD", cache: "no-cache" });
          return { title: game.title, valid: response.ok && (response.headers.get("content-type") || "").startsWith("text/html") };
        } catch {
          return { title: game.title, valid: false };
        }
      }))
    ]);
    const missingThumbnails = thumbnailResults.filter(result => !result.valid).map(result => result.title);
    const missingBuilds = buildResults.filter(result => !result.valid).map(result => result.title);
    if (target.isConnected) target.textContent = missingThumbnails.length ? missingThumbnails.join(", ") : "All thumbnail files are available.";
    const buildTarget = $("#health-builds");
    if (buildTarget?.isConnected) buildTarget.textContent = missingBuilds.length ? missingBuilds.join(", ") : "All self-hosted entry pages are available.";
  }
  function bindPage() {
    ["hero-random", "home-random", "discover-random"].forEach(id => $(`#${id}`)?.addEventListener("click", randomGame));
    $("#random-category")?.addEventListener("click", () => {
      const available = GAME_CATEGORIES.filter(category => GAMES.some(game => isPlayable(game) && gameMatchesCategory(game, category)));
      if (!available.length) { toast("No populated categories are available yet."); return; }
      const category = available[Math.floor(Math.random() * available.length)];
      location.hash = `#category/${encodeURIComponent(category)}`;
    });
    app.querySelectorAll("[data-section-more]").forEach(button => button.addEventListener("click", () => {
      const key = button.dataset.sectionMore;
      expandedSections[key] = (expandedSections[key] || 4) + 4;
      render();
    }));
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
    if (category) category.addEventListener("change", () => { currentFilter.category = category.value; visibleGameCount = 12; render(); });
    const sort = $("#sort-filter");
    if (sort) sort.addEventListener("change", () => { sortMode = sort.value; render(); });
    const multiplayer = $("#multiplayer-filter");
    if (multiplayer) multiplayer.addEventListener("change", () => { currentFilter.multiplayerMode = multiplayer.value; visibleGameCount = 12; render(); });
    const hosting = $("#hosting-filter");
    if (hosting) hosting.addEventListener("change", () => { currentFilter.hosting = hosting.value; visibleGameCount = 12; render(); });
    const tagFilter = $("#tag-filter");
    if (tagFilter) tagFilter.addEventListener("change", () => { currentFilter.tags = [...tagFilter.selectedOptions].map(option => option.value); visibleGameCount = 12; render(); });
    [["mobile-filter", "mobile"], ["fullscreen-filter", "fullscreen"], ["featured-filter", "featured"], ["favorites-filter", "favorites"], ["playable-filter", "playable"], ["verified-filter", "verified"]].forEach(([id, key]) => {
      const control = $(`#${id}`);
      if (control) control.addEventListener("change", () => { currentFilter[key] = control.checked; visibleGameCount = 12; render(); });
    });
    $("#clear-history")?.addEventListener("click", () => {
      recent = [];
      UZStorage.set("recent", []);
      UZStorage.set("activity", { sessions: [], views: [], visits: profileActivity.visits });
      profileActivity = UZStorage.get("activity");
      render();
      toast("Recently played history cleared.");
    });
    $("#reset-filters")?.addEventListener("click", resetFilters);
    $("#empty-reset")?.addEventListener("click", resetFilters);
    $("#load-more-games")?.addEventListener("click", () => { visibleGameCount += 12; render(); });
    $("#play-now")?.addEventListener("click", async event => {
      const game = gameById(route().id);
      if (!game || !isPlayable(game)) return;
      const button = event.currentTarget;
      $("#game-frame")?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (game.hostingType === "built-in") {
        startGame(game);
        button.textContent = "GAME STARTED";
        button.disabled = true;
      } else if (game.hostingType === "self-hosted") {
        button.disabled = true;
        button.textContent = "LOADING…";
        await loadHostedGame(game);
        if (button.isConnected) {
          button.disabled = false;
          button.textContent = "PLAY NOW ↗";
        }
      }
    });
    $("#retry-hosted-game")?.addEventListener("click", () => {
      const game = gameById(route().id);
      if (game && isPlayable(game) && game.hostingType === "self-hosted") loadHostedGame(game);
    });
    $("#preferences-form")?.addEventListener("submit", event => {
      event.preventDefault();
      const displayName = cleanDisplayName($("#profile-name").value);
      const favoriteCategories = [...app.querySelectorAll('input[name="favorite-category"]:checked')].map(input => input.value);
      profilePreferences = { displayName, favoriteCategories, theme: $("#theme-select").value };
      UZStorage.set("preferences", profilePreferences);
      writeRaw(storageKeys.player, displayName);
      applyTheme(profilePreferences.theme);
      toast("Local profile preferences saved.");
      updateAchievements();
      render();
    });
    $("#collection-create")?.addEventListener("submit", event => {
      event.preventDefault();
      const name = cleanDisplayName($("#collection-name").value, 40);
      if (!name) return;
      const idBase = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "collection";
      let id = `custom-${idBase}`, suffix = 2;
      while (customCollections.some(collection => collection.id === id)) id = `custom-${idBase}-${suffix++}`;
      customCollections = [...customCollections, { id, name, gameIds: [], createdAt: new Date().toISOString() }];
      UZStorage.set("collections", customCollections);
      customCollections = UZStorage.get("collections");
      location.hash = `#collection/${encodeURIComponent(id)}`;
    });
    $("#add-to-collection")?.addEventListener("click", () => {
      const id = route().id;
      const gameId = $("#collection-add-game").value;
      const collection = customCollections.find(item => item.id === id);
      if (!collection || !isPlayable(gameById(gameId)) || collection.gameIds.includes(gameId)) return;
      collection.gameIds.push(gameId);
      UZStorage.set("collections", customCollections);
      customCollections = UZStorage.get("collections");
      render();
    });
    app.querySelectorAll("[data-delete-collection]").forEach(button => button.addEventListener("click", () => {
      customCollections = customCollections.filter(collection => collection.id !== button.dataset.deleteCollection);
      UZStorage.set("collections", customCollections);
      customCollections = UZStorage.get("collections");
      location.hash = "#collections";
      render();
    }));
    app.querySelectorAll("[data-remove-from-collection]").forEach(button => button.addEventListener("click", () => {
      const collection = customCollections.find(item => item.id === button.dataset.removeFromCollection);
      if (!collection) return;
      collection.gameIds = collection.gameIds.filter(id => id !== button.dataset.gameId);
      UZStorage.set("collections", customCollections);
      customCollections = UZStorage.get("collections");
      render();
    }));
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
      if (game?.hostingType === "built-in") startGame(game, false);
    });
    $("#reload-game")?.addEventListener("click", () => {
      const game = gameById(route().id);
      if (game?.hostingType === "self-hosted") loadHostedGame(game);
    });
    $("#fullscreen-game")?.addEventListener("click", toggleFullscreen);
  }
  function resetFilters() {
    query = "";
    sortMode = "popular";
    currentFilter = { category: "", multiplayerMode: "", featured: false, favorites: false, playable: false, mobile: false, fullscreen: false, hosting: "", verified: false, tags: [] };
    visibleGameCount = 12;
    if (route().page === "category") {
      location.hash = "#games";
      return;
    }
    render();
  }
  function cleanDisplayName(value, limit = 20) {
    return String(value || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, limit);
  }
  function applyTheme(theme) {
    const supported = new Set(["ultra", "midnight-purple", "neon-blue", "dark-red", "minimal-dark"]);
    document.body.dataset.theme = supported.has(theme) ? theme : "ultra";
  }
  function saveScore(name, gameId, score) {
    const game = gameById(gameId);
    const cleanName = cleanDisplayName(name);
    if (!cleanName || !isPlayable(game) || !Number.isInteger(score) || score < 0 || score > 999999999) {
      toast("Enter a display name and a valid non-negative score.");
      return;
    }
    writeRaw(storageKeys.player, cleanName);
    profilePreferences = { ...profilePreferences, displayName: cleanName };
    UZStorage.set("preferences", profilePreferences);
    const scores = loadScores();
    scores.push({ name: cleanName, gameId, score, createdAt: new Date().toISOString() });
    writeRaw(storageKeys.scores, JSON.stringify(scores.slice(-200)));
    toast("Score saved to this device.");
    if (route().page === "leaderboard") render();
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
      if (location.hash === destination) {
        if (game.hostingType === "built-in") startGame(game);
        else if (game.hostingType === "self-hosted") loadHostedGame(game);
      }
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
      const suggestions = recommendations().slice(0, 4);
      target.innerHTML = `<p class="suggestion-heading">${recent.length || favorites.length ? "Picked for you" : "Verified games"}</p>${suggestions.map(game => `<button class="suggestion" role="option" data-suggestion="${escapeHtml(game.id)}"><span>${escapeHtml(game.title)}</span><small>${escapeHtml(game.category)}</small></button>`).join("")}`;
        bindSuggestions(target);
        return;
    }
    const matches = GAMES.filter(game => [game.title, game.category, game.description, game.developer, ...game.tags].join(" ").toLowerCase().includes(value)).slice(0, 6);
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
  function startGame(game, recordSession = true) {
    if (gameTimer) { clearInterval(gameTimer); gameTimer = null; }
    document.onkeydown = null;
    document.onkeyup = null;
    $("#builtin-idle")?.remove();
    const container = $("#builtin-game");
    if (!container) return;
    if (game.gameUrl === "builtin:snake") startSnake(container);
    if (game.gameUrl === "builtin:2048") start2048(container);
    if (game.gameUrl === "builtin:ttt") startTicTacToe(container);
    if (game.gameUrl === "builtin:pong") startPong(container);
    if (recordSession) recordGameSession(game);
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
      container.innerHTML = `<h2>MERGE 2048</h2><p class="game-instructions">Use arrow keys or WASD, or swipe the board. Combine matching tiles to reach 2048.</p><div class="merge-board" role="grid" aria-label="2048 board">${board.map(value => `<div class="merge-cell" role="gridcell" data-value="${value || ""}">${value || ""}</div>`).join("")}</div><div class="game-score">SCORE &nbsp;<strong>${score}</strong></div><div class="game-message" aria-live="polite"></div><button class="button button-secondary button-small" id="merge-reset" type="button">New game</button>`;
      $("#merge-reset", container).addEventListener("click", reset);
      const mergeBoard = $(".merge-board", container);
      let touchStart = null;
      mergeBoard.addEventListener("touchstart", event => {
        const touch = event.changedTouches[0];
        touchStart = { x: touch.clientX, y: touch.clientY };
      }, { passive: true });
      mergeBoard.addEventListener("touchend", event => {
        if (!touchStart) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - touchStart.x, dy = touch.clientY - touchStart.y;
        touchStart = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
      }, { passive: true });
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
  function startPong(container) {
    container.innerHTML = `<h2>NEON PONG</h2><p class="game-instructions">Player 1: W/S · Player 2: ↑/↓ · First to 7 wins.</p><canvas class="pong-canvas" id="pong-canvas" width="520" height="320" aria-label="Two-player Pong game board"></canvas><div class="game-score"><strong id="pong-score">0 : 0</strong></div><div class="game-message" id="pong-message" aria-live="polite">Return the ball with your paddle.</div><div class="pong-controls" aria-label="Touch controls"><button type="button" data-pong-key="w" aria-label="Player 1 up">P1 ↑</button><button type="button" data-pong-key="s" aria-label="Player 1 down">P1 ↓</button><button type="button" data-pong-key="arrowup" aria-label="Player 2 up">P2 ↑</button><button type="button" data-pong-key="arrowdown" aria-label="Player 2 down">P2 ↓</button></div>`;
    const canvas = $("#pong-canvas", container);
    const context = canvas.getContext("2d");
    const keys = new Set();
    const paddle = { width: 10, height: 66, speed: 5 };
    const left = { x: 18, y: (canvas.height - paddle.height) / 2 };
    const right = { x: canvas.width - 18 - paddle.width, y: left.y };
    const ball = { x: canvas.width / 2, y: canvas.height / 2, radius: 7, vx: 4, vy: 2.4 };
    const scores = [0, 0];
    let winner = "";
    function draw() {
      context.fillStyle = "#090b15";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.strokeStyle = "rgba(163,157,205,.36)";
      context.setLineDash([8, 10]);
      context.beginPath();
      context.moveTo(canvas.width / 2, 0);
      context.lineTo(canvas.width / 2, canvas.height);
      context.stroke();
      context.setLineDash([]);
      context.shadowBlur = 17;
      context.fillStyle = "#b14cff";
      context.shadowColor = "#9333ff";
      context.fillRect(left.x, left.y, paddle.width, paddle.height);
      context.fillStyle = "#00e5ff";
      context.shadowColor = "#00e5ff";
      context.fillRect(right.x, right.y, paddle.width, paddle.height);
      context.beginPath();
      context.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      context.fillStyle = "#f4fbff";
      context.shadowColor = "#00e5ff";
      context.fill();
      context.shadowBlur = 0;
    }
    function scorePoint(player) {
      scores[player]++;
      $("#pong-score", container).textContent = `${scores[0]} : ${scores[1]}`;
      if (scores[player] >= 7) {
        winner = `Player ${player + 1} wins! Restart to play again.`;
        $("#pong-message", container).textContent = winner;
        return;
      }
      ball.x = canvas.width / 2;
      ball.y = canvas.height / 2;
      ball.vx = player === 0 ? 4 : -4;
      ball.vy = Math.random() * 3 - 1.5;
    }
    function tick() {
      if (winner) return;
      if (keys.has("w")) left.y -= paddle.speed;
      if (keys.has("s")) left.y += paddle.speed;
      if (keys.has("arrowup")) right.y -= paddle.speed;
      if (keys.has("arrowdown")) right.y += paddle.speed;
      left.y = Math.max(0, Math.min(canvas.height - paddle.height, left.y));
      right.y = Math.max(0, Math.min(canvas.height - paddle.height, right.y));
      ball.x += ball.vx;
      ball.y += ball.vy;
      if (ball.y < ball.radius || ball.y > canvas.height - ball.radius) ball.vy *= -1;
      if (ball.vx < 0 && ball.x - ball.radius <= left.x + paddle.width && ball.y >= left.y && ball.y <= left.y + paddle.height) {
        ball.vx = Math.abs(ball.vx) * 1.04;
        ball.vy = ((ball.y - (left.y + paddle.height / 2)) / (paddle.height / 2)) * 4;
      }
      if (ball.vx > 0 && ball.x + ball.radius >= right.x && ball.y >= right.y && ball.y <= right.y + paddle.height) {
        ball.vx = -Math.abs(ball.vx) * 1.04;
        ball.vy = ((ball.y - (right.y + paddle.height / 2)) / (paddle.height / 2)) * 4;
      }
      if (ball.x < 0) scorePoint(1);
      if (ball.x > canvas.width) scorePoint(0);
      draw();
    }
    const validKeys = new Set(["w", "s", "arrowup", "arrowdown"]);
    document.onkeydown = event => {
      const key = event.key.toLowerCase();
      if (validKeys.has(key)) { keys.add(key); event.preventDefault(); }
    };
    document.onkeyup = event => keys.delete(event.key.toLowerCase());
    container.querySelectorAll("[data-pong-key]").forEach(button => {
      const press = event => { event.preventDefault(); keys.add(button.dataset.pongKey); button.setPointerCapture?.(event.pointerId); };
      const release = event => { event.preventDefault(); keys.delete(button.dataset.pongKey); };
      button.addEventListener("pointerdown", press);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
    });
    draw();
    gameTimer = window.setInterval(tick, 1000 / 60);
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
    if (event.key === "Escape" && document.fullscreenElement) { event.preventDefault(); toggleFullscreen(); }
    if (event.key === "Escape" && !$("#search-panel").hidden) toggleSearch(false);
    if (event.key.toLowerCase() === "f" && route().page === "game" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) { event.preventDefault(); toggleFullscreen(); }
  });
  document.addEventListener("fullscreenchange", () => {
    const button = $("#fullscreen-game");
    if (button) button.textContent = document.fullscreenElement ? "⛶ Exit fullscreen" : "⛶ Fullscreen";
  });
  window.addEventListener("hashchange", () => {
    if ($("#search-panel").hidden === false) toggleSearch(false);
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("#year").textContent = String(new Date().getFullYear());
  applyTheme(profilePreferences.theme);
  recordSiteVisit();
  updateFavoriteCount();
  render();
})();
