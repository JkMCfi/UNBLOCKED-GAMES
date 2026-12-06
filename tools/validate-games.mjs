import { readFileSync, existsSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const source = readFileSync(resolve(root, "games.js"), "utf8");
const context = vm.createContext({});
vm.runInContext(`${source}\nglobalThis.catalog = { GAMES, GAME_CATEGORIES };`, context, { filename: "games.js" });

const { GAMES, GAME_CATEGORIES } = context.catalog;
const errors = [];
const warnings = [];
const knownIds = new Set();
const builtins = new Set(["builtin:snake", "builtin:2048", "builtin:ttt", "builtin:pong"]);
if (new Set(GAME_CATEGORIES).size !== GAME_CATEGORIES.length) error(null, "GAME_CATEGORIES contains duplicates");

function error(game, message) {
  errors.push(`${game ? `${game.id}: ` : ""}${message}`);
}
function isHttpsUrl(value) {
  try { return new URL(value).protocol === "https:"; }
  catch { return false; }
}
function safeLocalPath(path) {
  if (typeof path !== "string" || !path || path.startsWith("/") || path.includes("\\")) return false;
  const resolved = resolve(root, path);
  return relative(root, resolved).split(sep)[0] !== "..";
}

for (const game of GAMES) {
  if (!game.id || !/^[a-z0-9-]+$/.test(game.id)) error(game, "missing or invalid id");
  if (knownIds.has(game.id)) error(game, "duplicate id");
  knownIds.add(game.id);
  for (const field of ["title", "description", "developer", "license", "controls", "instructions"]) {
    if (typeof game[field] !== "string" || !game[field].trim()) error(game, `missing ${field}`);
  }
  if (!GAME_CATEGORIES.includes(game.category)) error(game, "category is not in GAME_CATEGORIES");
  if (!Array.isArray(game.tags) || !game.tags.length || game.tags.some(tag => typeof tag !== "string" || !tag.trim())) {
    error(game, "tags must be a non-empty array of strings");
  }
  for (const field of ["featured", "popular", "multiplayer", "supportsFullscreen", "supportsRestart", "supportsReload", "supports3D"]) {
    if (typeof game[field] !== "boolean") error(game, `${field} must be an explicit boolean`);
  }
  if (!["none", "local", "online"].includes(game.multiplayerMode)) error(game, "invalid multiplayerMode");
  if (!safeLocalPath(game.thumbnail) || !existsSync(resolve(root, game.thumbnail))) error(game, "thumbnail path is unsafe or its file is missing");
  if (!isHttpsUrl(game.sourceUrl)) error(game, "sourceUrl must use HTTPS");
  if (game.multiplayer !== (game.multiplayerMode !== "none")) error(game, "multiplayer flag and mode disagree");
  if (game.multiplayerMode === "local" && (!game.playerCount || !Number.isInteger(game.playerCount.min) || !Number.isInteger(game.playerCount.max) || game.playerCount.min < 2 || game.playerCount.max < game.playerCount.min)) {
    error(game, "local multiplayer requires a valid player range");
  }
  if (game.multiplayerMode === "none" && game.playerCount) error(game, "single-player games cannot declare playerCount");
  if (game.verificationStatus === "verified") {
    if (game.hostingType === "built-in" && !builtins.has(game.gameUrl)) error(game, "unknown built-in game route");
    else if (game.hostingType === "self-hosted") {
      if (!safeLocalPath(game.gameUrl) || !/^games\/[a-z0-9-]+\/index\.html$/.test(game.gameUrl)) error(game, "self-hosted game URL must be a relative index.html path");
      else if (!existsSync(resolve(root, game.gameUrl))) error(game, "self-hosted game page is missing");
      if (game.embedAllowed !== true) error(game, "self-hosted game must be explicitly permitted for iframe embedding");
    } else if (game.hostingType === "external") {
      if (!isHttpsUrl(game.gameUrl)) error(game, "external play URL must use HTTPS");
    } else if (game.hostingType !== "built-in") error(game, "unknown hosting type");
    if (game.mobileSupport !== Boolean(game.mobileSupport) || typeof game.supportsFullscreen !== "boolean") {
      error(game, "mobile and fullscreen support metadata must be explicit booleans");
    }
  } else {
    warnings.push(`${game.id}: not counted as playable (${game.verificationStatus || "unverified"})`);
  }
}

const playable = GAMES.filter(game => game.verificationStatus === "verified"
  && ((game.hostingType === "built-in" && builtins.has(game.gameUrl))
    || (game.hostingType === "self-hosted" && safeLocalPath(game.gameUrl)
      && existsSync(resolve(root, game.gameUrl)) && game.embedAllowed === true)
    || (game.hostingType === "external" && isHttpsUrl(game.gameUrl))));
const populatedCategories = GAME_CATEGORIES.filter(category => GAMES.some(game => game.category === category));
console.log(`Catalog: ${GAMES.length} entries, ${playable.length} verified records, ${populatedCategories.length}/${GAME_CATEGORIES.length} categories populated.`);
if (warnings.length) console.warn(warnings.join("\n"));
if (errors.length) {
  console.error(errors.map((item, index) => `${index + 1}. ${item}`).join("\n"));
  process.exitCode = 1;
} else {
  console.log("Catalog metadata, thumbnails, and local game paths are valid.");
}
