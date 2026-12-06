# UNBLOCKED ZONE

A responsive, static browser-game portal built with HTML, CSS and vanilla JavaScript. It uses hash-based navigation, so game pages and filters work when hosted from a GitHub Pages repository subpath.

## What is included

- A searchable 30-entry game catalog with category, multiplayer, featured, favorite and playable filters.
- Three original, playable games included in the project: Neon Snake, Merge 2048 and Pocket Tic-Tac-Toe.
- Favorites and the last 10 recently opened games, stored in the current browser.
- A local-only leaderboard. Scores are user-entered and are not verified or shared.
- Responsive layouts, keyboard controls, touch controls for Snake, fullscreen, and reduced-motion support.

Only the three built-in games are currently playable. The rest of the catalog is explicitly presented as concepts rather than working games. No third-party game is embedded, and no external play links are fabricated. The repository does not currently declare a separate software license; add one before redistributing or accepting third-party contributions under assumed terms.

## Run locally

Download the repository ZIP from GitHub or clone it with `git clone https://github.com/JkMCfi/UNBLOCKED-GAMES.git`. No build step or package install is needed. Open `index.html` in a browser, or serve this directory with any static file server, for example:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. The Google Fonts stylesheet is optional; the site falls back to system sans-serif fonts if it cannot load.

## Add a game

Game metadata lives in `games.js`. Add one object to `GAMES` with a unique ID, descriptive text, category, tags and a valid ISO date:

```js
{
  id: "my-game",
  title: "My Game",
  description: "A short, accurate description.",
  category: "Arcade",
  thumbnail: "images/my-game.webp",
  gameUrl: "",
  sourceUrl: "",
  featured: false,
  popular: false,
  multiplayer: false,
  tags: ["arcade", "skill"],
  addedDate: "2026-04-01",
  embedAllowed: false
}
```

An empty `gameUrl` intentionally makes the entry catalog-only. The player page explains that it cannot be played yet. To make a game playable, add a legitimate, working source and confirm that the publisher's license and embedding terms permit it. Do not mark a game playable merely because its URL exists; external pages may block framing or prohibit embedding. This implementation currently supports the project's own `builtin:` games only. Add a game implementation in `script.js` and connect it to `startGame()` before registering a built-in `gameUrl`.

Thumbnails should be project-owned or appropriately licensed, stored under a relative path such as `images/my-game.webp`, and include useful alt text if the image conveys game content. Missing images are removed gracefully and the card's original artwork placeholder remains.

## GitHub Pages

In the repository settings, open **Pages**, select the deployment branch and repository root as the publishing source, and save. `index.html`, CSS and JavaScript use relative assets and hash routes (`#games`, `#game/neon-snake`), which work under project-site URLs. No server, build workflow or backend is required.

## Browser storage and limitations

- Favorites (`uz-favorites-v1`), recently played (`uz-recent-v1`), local scores (`uz-local-scores-v1`) and the preferred display name (`uz-player-name-v1`) are saved in `localStorage` on the current browser/device.
- Clearing site data or using a different browser/device clears or separates that data. Invalid saved list data is discarded safely.
- Leaderboard scores are user-entered and client-side; they are not proof of game results. Global competitive scores need a backend that authenticates users, validates game results and rate-limits submissions.
- GitHub Pages is static hosting. It cannot provide online matchmaking, shared cross-device state, or score verification. A future online multiplayer mode needs a separately operated service (for example, a WebSocket backend) with documented privacy, abuse-prevention and hosting policies.

## License and game sources

The three playable games are original small implementations included in this repository. There are no third-party game sources in the current catalog. Check and document the license and distribution rights for any future game code, assets, fonts or external game source before adding it. The Google Fonts stylesheet is loaded from Google Fonts; system font fallbacks are provided.
