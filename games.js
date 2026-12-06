/* Only playable games with a verified local source/build belong in this catalog. */
const GAMES = [
  {
    id: "neon-snake", title: "Neon Snake", description: "Guide a glowing snake, collect energy and see how long you can survive.",
    category: "Arcade", thumbnail: "images/games/neon-snake.svg", gameUrl: "builtin:snake",
    developer: "UNBLOCKED ZONE", sourceUrl: "https://github.com/JkMCfi/UNBLOCKED-GAMES/blob/main/script.js",
    license: "Project source; repository has no declared license", hostingType: "built-in", verificationStatus: "verified",
    featured: true, popular: false, multiplayer: false, multiplayerType: "Single-player", multiplayerMode: "none",
    deviceSupport: "Desktop keyboard and mobile touch controls", mobileSupport: true, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: true, supportsReload: false, supports3D: false,
    controls: "Arrow keys or WASD; use the on-screen arrows on touch devices.",
    instructions: "Collect the glowing food to grow. Avoid the walls and your own tail.",
    tags: ["arcade", "retro", "skill", "snake"], addedDate: "2026-01-08", embedAllowed: true
  },
  {
    id: "merge-2048", title: "Merge 2048", description: "Slide numbered tiles, combine matching values and reach the legendary 2048 tile.",
    category: "Puzzle", thumbnail: "images/games/merge-2048.svg", gameUrl: "builtin:2048",
    developer: "UNBLOCKED ZONE", sourceUrl: "https://github.com/JkMCfi/UNBLOCKED-GAMES/blob/main/script.js",
    license: "Project source; repository has no declared license", hostingType: "built-in", verificationStatus: "verified",
    featured: true, popular: false, multiplayer: false, multiplayerType: "Single-player", multiplayerMode: "none",
    deviceSupport: "Desktop keyboard; mobile swipe controls", mobileSupport: true, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: true, supportsReload: false, supports3D: false,
    controls: "Arrow keys or WASD; swipe the board on touch devices.",
    instructions: "Slide equal tiles together to merge them. Reach the 2048 tile.",
    tags: ["numbers", "logic", "brain", "casual"], addedDate: "2026-01-12", embedAllowed: true
  },
  {
    id: "pocket-tic-tac-toe", title: "Pocket Tic-Tac-Toe", description: "A quick, classic head-to-head game for two people sharing one screen.",
    category: "2 Player", thumbnail: "images/games/pocket-tic-tac-toe.svg", gameUrl: "builtin:ttt",
    developer: "UNBLOCKED ZONE", sourceUrl: "https://github.com/JkMCfi/UNBLOCKED-GAMES/blob/main/script.js",
    license: "Project source; repository has no declared license", hostingType: "built-in", verificationStatus: "verified",
    featured: false, popular: false, multiplayer: true, multiplayerType: "Shared-screen local", multiplayerMode: "local", multiplayerTags: ["local", "two-player", "competitive"], playerCount: { min: 2, max: 2 },
    deviceSupport: "Desktop and touch devices", mobileSupport: true, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: true, supportsReload: false, supports3D: false,
    controls: "Take turns selecting a square with the mouse, keyboard, or touch.",
    instructions: "Place three marks in a row before your opponent does.",
    tags: ["two player", "local multiplayer", "strategy", "classic"], addedDate: "2026-01-16", embedAllowed: true
  },
  {
    id: "neon-pong", title: "Neon Pong", description: "A fast head-to-head paddle duel for two players sharing a keyboard or touch screen.",
    category: "2 Player", thumbnail: "images/games/neon-pong.svg", gameUrl: "builtin:pong",
    developer: "UNBLOCKED ZONE", sourceUrl: "https://github.com/JkMCfi/UNBLOCKED-GAMES/blob/main/script.js",
    license: "Project source; repository has no declared license", hostingType: "built-in", verificationStatus: "verified",
    featured: false, popular: false, multiplayer: true, multiplayerType: "Shared-screen local", multiplayerMode: "local", multiplayerTags: ["local", "two-player", "competitive"], playerCount: { min: 2, max: 2 },
    deviceSupport: "Desktop keyboard; mobile touch buttons", mobileSupport: true, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: true, supportsReload: false, supports3D: false,
    controls: "Player 1: W/S. Player 2: Up/Down. Touch players' buttons on mobile.",
    instructions: "Move your paddle to return the ball. First player to 7 points wins the round.",
    tags: ["two player", "local multiplayer", "arcade", "sports", "reflex"], addedDate: "2026-03-20", embedAllowed: true
  },
  {
    id: "andromeda-invaders", title: "Andromeda Invaders", description: "A distinctive 1980s-inspired space shooter, drawn entirely with HTML Canvas and Web Audio.",
    category: "Action", thumbnail: "images/games/andromeda-invaders.svg", gameUrl: "games/space-invaders/index.html",
    developer: "Susam Pal", sourceUrl: "https://github.com/susam/invaders",
    license: "MIT", hostingType: "self-hosted", verificationStatus: "verified",
    featured: true, popular: false, multiplayer: false, multiplayerType: "Single-player", multiplayerMode: "none",
    deviceSupport: "Desktop keyboard; basic mobile touch controls", mobileSupport: true, fullscreenSupport: "Game F key and player fullscreen",
    supportsFullscreen: true, supportsRestart: false, supportsReload: true, supports3D: false,
    controls: "Use the displayed keyboard controls; touch controls are available on supported mobile browsers.",
    instructions: "Defend the planet from incoming waves and survive as long as you can.",
    tags: ["space", "shooter", "arcade", "invaders"], addedDate: "2026-03-20", embedAllowed: true
  },
  {
    id: "tower-building", title: "Tower Building", description: "Time each drop, stack moving floors and build a skyscraper without losing your lives.",
    category: "Skill", thumbnail: "images/games/tower-building.svg", gameUrl: "games/tower-building/index.html",
    developer: "BMQB, Inc. (iamkun)", sourceUrl: "https://github.com/iamkun/tower_game",
    license: "MIT", hostingType: "self-hosted", verificationStatus: "verified",
    featured: true, popular: false, multiplayer: false, multiplayerType: "Single-player", multiplayerMode: "none",
    deviceSupport: "Desktop and touch devices", mobileSupport: true, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: false, supportsReload: true, supports3D: false,
    controls: "Click, tap, or press the displayed action key to drop each floor.",
    instructions: "Align each moving floor with the tower. Keep the stack balanced to build higher.",
    tags: ["tower", "timing", "stacking", "arcade"], addedDate: "2026-03-20", embedAllowed: true
  },
  {
    id: "canvas-tetris", title: "HTML5 Tetris", description: "A compact falling-block puzzle: rotate, place and clear complete rows.",
    category: "Puzzle", thumbnail: "images/games/canvas-tetris.svg", gameUrl: "games/canvas-tetris/index.html",
    developer: "Dionysis Zindros", sourceUrl: "https://github.com/dionyziz/canvas-tetris",
    license: "MIT", hostingType: "self-hosted", verificationStatus: "verified",
    featured: false, popular: false, multiplayer: false, multiplayerType: "Single-player", multiplayerMode: "none",
    deviceSupport: "Desktop keyboard", mobileSupport: false, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: false, supportsReload: true, supports3D: false,
    controls: "Use the keyboard controls shown by the game to move and rotate pieces.",
    instructions: "Complete horizontal rows to score and keep the falling blocks from reaching the top.",
    tags: ["blocks", "falling blocks", "puzzle", "retro"], addedDate: "2026-03-20", embedAllowed: true
  },
  {
    id: "coil", title: "Coil", description: "Draw a trail around the drifting orbs and enclose them before they escape.",
    category: "Action", thumbnail: "images/games/coil.svg", gameUrl: "games/coil/index.html",
    developer: "Hakim El Hattab", sourceUrl: "https://github.com/leereilly/Coil",
    license: "MIT", hostingType: "self-hosted", verificationStatus: "verified",
    featured: true, popular: false, multiplayer: false, multiplayerType: "Single-player", multiplayerMode: "none",
    deviceSupport: "Desktop mouse and mobile touch input", mobileSupport: true, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: false, supportsReload: true, supports3D: false,
    controls: "Hold and move the pointer or touch across the playfield to draw your trail.",
    instructions: "Enclose drifting orbs with your trail before they escape. Avoid letting an orb hit your trail.",
    tags: ["arcade", "reflex", "canvas", "survival"], addedDate: "2026-03-20", embedAllowed: true
  },
  {
    id: "html5-minesweeper", title: "HTML5 Minesweeper", description: "Clear the minefield using number clues, flags and three difficulty settings.",
    category: "Puzzle", thumbnail: "images/games/minesweeper.svg", gameUrl: "games/minesweeper/index.html",
    developer: "Joey van Ommen", sourceUrl: "https://github.com/Joeynoh/HTML5-Minesweeper",
    license: "MIT", hostingType: "self-hosted", verificationStatus: "verified",
    featured: false, popular: false, multiplayer: false, multiplayerType: "Single-player", multiplayerMode: "none",
    deviceSupport: "Desktop mouse; touch flag controls are not provided", mobileSupport: false, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: false, supportsReload: true, supports3D: false,
    controls: "Reveal a square with the left mouse button. Right-click a revealed square to flag it.",
    instructions: "Use each revealed number to deduce nearby mines. Flag every mine without opening one.",
    tags: ["logic", "classic", "mines", "brain"], addedDate: "2026-03-20", embedAllowed: true
  },
  {
    id: "achtung-curve", title: "Achtung die Kurve", description: "Add players, share a keyboard and steer your growing line to survive the arena.",
    category: "Multiplayer", thumbnail: "images/games/achtung-curve.svg", gameUrl: "games/achtung-curve/index.html",
    developer: "Mathias Paumgarten and David Strauß", sourceUrl: "https://github.com/stravid/achtung-die-kurve",
    license: "MIT", hostingType: "self-hosted", verificationStatus: "verified",
    featured: true, popular: false, multiplayer: true, multiplayerType: "Shared-screen local (2–4 keyboard players)", multiplayerMode: "local", multiplayerTags: ["local", "two-player", "competitive", "party"], playerCount: { min: 2, max: 4 },
    deviceSupport: "Desktop keyboard; no touch controls", mobileSupport: false, fullscreenSupport: "Player fullscreen",
    supportsFullscreen: true, supportsRestart: false, supportsReload: true, supports3D: false,
    controls: "Each player uses their assigned keyboard keys shown in the game lobby.",
    instructions: "Add 2–4 players, share one keyboard, and steer to avoid every trail.",
    tags: ["local multiplayer", "two player", "survival", "arcade", "strategy"], addedDate: "2026-03-20", embedAllowed: true
  }
];

const GAME_CATEGORIES = ["Action", "Adventure", "Arcade", "Racing", "Puzzle", "Sports", "Multiplayer", "Strategy", "Simulation", "Platformer", "Casual", "Skill", "Retro", "2 Player"];
