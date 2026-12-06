(() => {
  "use strict";

  const VERSION = 2;
  const STORAGE_KEY = "uz-profile-v2";
  const knownIds = new Set(GAMES.map(game => game.id));
  const categories = new Set(GAME_CATEGORIES);
  const themes = new Set(["ultra", "midnight-purple", "neon-blue", "dark-red", "minimal-dark"]);
  const allowedFields = new Set(["favorites", "recent", "scores", "player", "activity", "achievements", "preferences", "collections"]);
  const legacyKeys = {
    favorites: "uz-favorites-v1",
    recent: "uz-recent-v1",
    scores: "uz-local-scores-v1",
    player: "uz-player-name-v1"
  };
  const emptyState = () => ({
    version: VERSION,
    favorites: [],
    recent: [],
    scores: [],
    player: "",
    activity: { sessions: [], views: [], visits: [] },
    achievements: { unlocked: [], history: [] },
    preferences: { displayName: "", favoriteCategories: [], theme: "ultra" },
    collections: []
  });
  let state = emptyState();
  let storageAvailable = true;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function cleanText(value, maxLength) {
    return typeof value === "string"
      ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLength)
      : "";
  }

  function readLocal(key) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      storageAvailable = false;
      console.warn("Local storage is unavailable; profile changes will last for this tab only.", error);
      return null;
    }
  }

  function writeLocal(value) {
    if (!storageAvailable) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch (error) {
      storageAvailable = false;
      console.warn("Could not persist the local profile; changes remain in memory.", error);
    }
  }

  function parseLegacy(key, fallback) {
    const raw = readLocal(legacyKeys[key]);
    if (raw === null) return fallback;
    if (key === "player") return cleanText(raw, 20);
    try {
      return JSON.parse(raw);
    } catch (error) {
      console.warn(`Discarding invalid legacy ${key} data.`, error);
      return fallback;
    }
  }

  function normalizeEvents(value, gameRequired) {
    if (!Array.isArray(value)) return [];
    return value.filter(event => event && (!gameRequired || knownIds.has(event.gameId))
      && (!event.gameId || knownIds.has(event.gameId))
      && typeof event.at === "string" && Number.isFinite(Date.parse(event.at)))
      .slice(-1500)
      .map(event => ({ ...(event.gameId ? { gameId: event.gameId } : {}), at: event.at }));
  }

  function normalizeState(value) {
    const clean = emptyState();
    if (!value || typeof value !== "object") return clean;
    clean.favorites = [...new Set((Array.isArray(value.favorites) ? value.favorites : []).filter(id => knownIds.has(id)))];
    clean.recent = [...new Set((Array.isArray(value.recent) ? value.recent : []).filter(id => knownIds.has(id)))].slice(0, 10);
    clean.scores = (Array.isArray(value.scores) ? value.scores : []).filter(row => row && typeof row.name === "string"
      && row.name.trim().length <= 20 && knownIds.has(row.gameId) && Number.isSafeInteger(row.score)
      && row.score >= 0 && typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)))
      .slice(-200);
    clean.player = cleanText(value.player, 20);

    const activity = value.activity && typeof value.activity === "object" ? value.activity : {};
    clean.activity = {
      sessions: normalizeEvents(activity.sessions, true),
      views: normalizeEvents(activity.views, true),
      visits: normalizeEvents(activity.visits, false)
    };

    const achievements = value.achievements && typeof value.achievements === "object" ? value.achievements : {};
    clean.achievements = {
      unlocked: [...new Set((Array.isArray(achievements.unlocked) ? achievements.unlocked : [])
        .filter(id => typeof id === "string" && /^[a-z0-9-]+$/.test(id)))],
      history: (Array.isArray(achievements.history) ? achievements.history : [])
        .filter(item => item && typeof item.id === "string" && /^[a-z0-9-]+$/.test(item.id)
          && typeof item.at === "string" && Number.isFinite(Date.parse(item.at)))
        .slice(-100)
        .map(item => ({ id: item.id, at: item.at }))
    };

    const preferences = value.preferences && typeof value.preferences === "object" ? value.preferences : {};
    const displayName = cleanText(preferences.displayName || clean.player, 20);
    clean.preferences = {
      displayName,
      favoriteCategories: [...new Set((Array.isArray(preferences.favoriteCategories) ? preferences.favoriteCategories : [])
        .filter(category => categories.has(category)))],
      theme: themes.has(preferences.theme) ? preferences.theme : "ultra"
    };
    clean.player = cleanText(value.player || displayName, 20);

    const collectionIds = new Set();
    clean.collections = (Array.isArray(value.collections) ? value.collections : []).filter(item => {
      if (!item || typeof item.id !== "string" || !/^[a-z0-9-]{1,60}$/.test(item.id)
          || collectionIds.has(item.id) || !cleanText(item.name, 40)) return false;
      collectionIds.add(item.id);
      return true;
    }).slice(0, 50).map(item => ({
      id: item.id,
      name: cleanText(item.name, 40),
      gameIds: [...new Set((Array.isArray(item.gameIds) ? item.gameIds : []).filter(id => knownIds.has(id)))],
      createdAt: typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt))
        ? item.createdAt : new Date(0).toISOString()
    }));
    return clean;
  }

  function migrateLegacy() {
    const oldFavorites = parseLegacy("favorites", []);
    const oldRecent = parseLegacy("recent", []);
    const oldScores = parseLegacy("scores", []);
    const oldPlayer = parseLegacy("player", "");
    return normalizeState({
      version: VERSION,
      favorites: oldFavorites,
      recent: oldRecent,
      scores: oldScores,
      player: oldPlayer,
      preferences: { displayName: oldPlayer, theme: "ultra", favoriteCategories: [] }
    });
  }

  function load() {
    const raw = readLocal(STORAGE_KEY);
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === VERSION) {
          state = normalizeState(parsed);
          writeLocal(state);
          return;
        }
        console.info("Migrating an older local profile to the current storage version.");
      } catch (error) {
        console.warn("Discarding invalid saved profile data and importing available legacy settings.", error);
      }
    }
    state = migrateLegacy();
    writeLocal(state);
  }

  function save() {
    state.version = VERSION;
    writeLocal(state);
  }

  function get(key) {
    return allowedFields.has(key) ? clone(state[key]) : null;
  }

  function set(key, value) {
    if (!allowedFields.has(key)) throw new TypeError(`Unsupported profile field: ${key}`);
    state = normalizeState({ ...state, [key]: value, version: VERSION });
    save();
  }

  function addActivity(kind, gameId = null, at = new Date().toISOString()) {
    if (!["sessions", "views", "visits"].includes(kind)) throw new TypeError(`Unsupported activity type: ${kind}`);
    if ((kind !== "visits" && !knownIds.has(gameId)) || (gameId && !knownIds.has(gameId))) return;
    const event = { ...(gameId ? { gameId } : {}), at };
    state.activity[kind].push(event);
    state.activity[kind] = state.activity[kind].slice(-1500);
    save();
  }

  function unlockAchievement(id, at = new Date().toISOString()) {
    if (typeof id !== "string" || !/^[a-z0-9-]+$/.test(id) || state.achievements.unlocked.includes(id)) return false;
    state.achievements.unlocked.push(id);
    state.achievements.history.push({ id, at });
    state.achievements.history = state.achievements.history.slice(-100);
    save();
    return true;
  }

  load();
  window.UZStorage = Object.freeze({ get, set, addActivity, unlockAchievement, get persistent() { return storageAvailable; } });
})();
