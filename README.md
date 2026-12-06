# UNBLOCKED ZONE

A responsive static browser-game portal built with HTML, CSS and vanilla JavaScript. The game catalog is curated from playable builds only; every entry records its developer, source, license, hosting type, device support and multiplayer mode.

## Playable catalog

| Game | Developer | License | Build |
|---|---|---|---|
| Neon Snake | UNBLOCKED ZONE | Project source; this repository has no declared license | Original, built in |
| Merge 2048 | UNBLOCKED ZONE | Project source; this repository has no declared license | Original, built in |
| Pocket Tic-Tac-Toe | UNBLOCKED ZONE | Project source; this repository has no declared license | Original, built in |
| Neon Pong | UNBLOCKED ZONE | Project source; this repository has no declared license | Original, built in |
| Andromeda Invaders | Susam Pal | MIT | `games/space-invaders/` |
| Tower Building | BMQB, Inc. / iamkun | MIT | `games/tower-building/` |
| HTML5 Tetris | Dionysis Zindros | MIT | `games/canvas-tetris/` |
| Coil | Hakim El Hattab | MIT | `games/coil/` |
| HTML5 Minesweeper | Joey van Ommen | MIT (game); MIT (jQuery 1.8.3) | `games/minesweeper/` |
| Achtung die Kurve | Mathias Paumgarten and David Strauß | MIT | `games/achtung-curve/` |

Third-party MIT license files and upstream READMEs are kept beside each game. Minesweeper also includes a local jQuery 1.8.3 build and its license notice. The copied games are self-hosted; their runtime builds use local files, not remote game embeds. Coil's external social widgets and analytics script were removed, and its remote font requests were removed. Tower Building's Google Analytics snippet was removed. The Tetris page includes mobile viewport sizing, and Achtung's page has a narrow-screen layout adjustment. Those changes do not replace the original game licenses.

The four first-party games are implemented in `script.js`. This repository currently has no project-wide license, so the first-party code is not offered under an assumed open-source license. Three games support shared-screen multiplayer: Pocket Tic-Tac-Toe and Neon Pong are two-player; Achtung die Kurve supports 2–4 people sharing a keyboard. There are no verified online multiplayer games or matchmaking.

## Run locally

Download the repository ZIP from GitHub or clone it:

```sh
git clone https://github.com/JkMCfi/UNBLOCKED-GAMES.git
cd UNBLOCKED-GAMES
python3 -m http.server 8000
```

Open `http://localhost:8000`. Static serving is recommended so the nested games and their assets resolve consistently. No build step or npm install is required. Google Fonts is optional; the site falls back to system sans-serif fonts.

## Add a game

Add a record to `GAMES` in `games.js` only after confirming the source, license, build files and play instructions. For a self-hosted game, put its complete permitted static build (including its license and required assets) under `games/<id>/`, then use:

```js
{
  id: "my-game",
  title: "My Game",
  description: "An accurate description of the playable game.",
  category: "Arcade", // Use a category from GAME_CATEGORIES in games.js.
  thumbnail: "images/games/my-game.svg",
  gameUrl: "games/my-game/index.html",
  developer: "Original developer",
  sourceUrl: "https://github.com/developer/project",
  license: "MIT",
  hostingType: "self-hosted",
  verificationStatus: "verified",
  featured: false,
  popular: false,
  multiplayer: false,
  multiplayerType: "Single-player",
  multiplayerMode: "none",
  deviceSupport: "Describe verified input support",
  mobileSupport: false,
  fullscreenSupport: "Player fullscreen",
  supportsFullscreen: true,
  supportsRestart: false,
  supportsReload: true,
  supports3D: false,
  controls: "Document tested input controls.",
  instructions: "Explain the objective and how to play.",
  tags: ["arcade"],
  addedDate: "2026-03-20",
  embedAllowed: true
}
```

Add the ID to the `GAMES` array and, if needed, add its genre to `GAME_CATEGORIES`. Only mark a record `verified` and `embedAllowed` after testing its real build. Local builds run in a sandboxed iframe and must not depend on parent-page access or unbundled remote scripts. For a local multiplayer game, set `multiplayerMode: "local"` and provide verified `multiplayerTags` and `playerCount`. For online play, use `multiplayerMode: "online"` only when a real service is configured. For an external game, use `hostingType: "external"` only when the official play URL and terms have been checked; it opens in a new tab rather than being framed. Do not copy games or assets without redistribution permission. Keep the upstream license and attribution with the game files.

Thumbnails should be project-owned or appropriately licensed and stored under a relative path. The current SVG images are original catalog artwork, not screenshots from the game developers.

Validate metadata, thumbnails and local entry paths after adding a game:

```sh
node tools/validate-games.mjs
```

## Platform features and storage

- The home and Discover pages are generated from the centralized catalog: daily pick, featured and new games, recommendations, activity-based sections, category tiles and curated collections. Empty categories are visible with accurate zero counts.
- Search covers titles, categories, descriptions, developers and tags, with suggestions and the Ctrl/Command+K shortcut. The library combines category, tags, hosting, multiplayer, device, fullscreen, featured, favorite, playable and verified filters; Load more limits rendered cards.
- The daily pick is deterministic for the UTC date. “Popular” and “Trending” sections use actual activity on this device only; no global player counts are claimed.
- Favorites, the ten most recent launches, viewed games, achievements, preferences, local collections, local scores and activity are stored in the versioned `uz-profile-v2` browser profile. The storage utility safely normalizes corrupt or obsolete data and imports the prior `uz-*-v1` settings when available.
- The local dashboard reports sessions, unique launches, views, favorite count, most-played category and achievement progress. It does not invent playtime. Achievements unlock from recorded views, launches and favorites.
- Custom collections, display name and preferred categories are local to the browser. The leaderboard accepts user-entered scores and names, but labels them as unverified local scores.
- Each game detail page includes controls, instructions, provenance, device support, local multiplayer details and recommendations. Self-hosted games are preflight-checked and run in restricted sandboxed iframes; game content is not granted same-origin or popup permissions. External games open only on their official HTTPS URL.
- Themes are saved in local preferences. Random selection includes only records that pass the playable-source checks. The health page and validator report catalog issues.
- Player fullscreen is handled by the browser Fullscreen API and scopes fullscreen to the game area.

The current catalog has **10 verified playable games**: four original built-ins, six self-hosted game builds, no externally hosted games and three verified local multiplayer games. The remaining genre categories are intentionally empty until a suitable source is checked.

## GitHub Pages and limitations

In repository **Settings → Pages**, choose the `main` branch and `/ (root)`. The app uses relative paths and hash navigation, so it works from a repository subpath without a server-side runtime. No build step or backend is required.

GitHub Pages cannot provide cross-device multiplayer, verified global scores, accounts or matchmaking. Those features need a separately hosted backend with authentication, input validation, privacy controls and abuse prevention. A future online multiplayer adapter should connect to a real service and must not treat client-submitted scores as trusted. The library intentionally contains only playable games with verified sources rather than padding it with unlicensed, inaccessible or untested cards; add more as suitable builds and permissions are verified.
