<p align="center"><img src="public/icon.svg" width="96" alt="Hex Dojo logo"></p>

<h1 align="center">Hex Dojo</h1>

<p align="center"><b>Learn, practise and master the board game Hex.</b><br>
Five characters to beat, a coach that shows both sides' best moves while you play, live commentary, timed matches, online multiplayer and a chess.com-style game review that finds the move where you started losing. Win, and your chain rises off the board as a dragon. One page, works offline, installs as an app.</p>

<p align="center"><b><a href="https://manender2k.github.io/HexDojo/">▶ Play it live: manender2k.github.io/HexDojo</a></b></p>

---

## Features

- **Arena**
  - **Coach mode** (practice): play a character while the coach shows *your* best moves, the *opponent's* best ideas (threats), why each move matters (bridges, edge templates, ladders, blocks) and a short plan.
  - **Match mode** (real game): rated, timed games with insights hidden. Recent games show your rating change (+18 / −12).
  - **Five characters**: Pebble, Apprentice, Ronin, Sensei and Grandmaster, from about 800 to 2000, each with their own backstory, humour and trash talk.
  - **Live commentary**: a commentator plus your opponent react to bridges, cuts, ladders, comebacks and big swings. Based on how sports games and chess sites do commentary (see `docs/COMMENTARY.md`). It never gives away the best move in a real game.
  - **Dragon victory**: your winning chain cracks with light and a whiskered jade dragon rises out of the board, roars and dives back in (gold for a flawless win). Gentle defeat animation, wooden sound effects, low-time warning on the clock.
  - **Pass and play** on one device.
  - **Online** multiplayer with a room code or link (peer to peer, see privacy note).
- **Live insights**: win-probability bar for both sides, top candidate moves with explanations, opponent threats.
- **Review**: after a game every move is studied and labelled (Sharpest, Great, Good, Wobbly, Slip, Ouch), great moves get a little celebration, draws an **advantage graph** for both sides, marks the **turning point** where the game was lost, gives accuracy per side, and lets you practise from any position. Games can be shared as a link.
- **Learn**: short lessons (rules, bridges, edge templates, ladders, blocking, swap), each with a verified puzzle.
- **Drills**: tiered tactical puzzles with spaced repetition; every answer is proven by a solver at build time.
- **Replay**: step through annotated games.
- **Coach card**: the seven questions to ask every move plus a cheat sheet, one tap away.
- Light and dark theme, phone-friendly, installable (PWA), fully offline except online play.

## Run locally

Requires Node.js 18 or newer (22 recommended). No runtime dependencies.

```bash
npm install        # nothing to download; keeps the lockfile in sync
npm test           # logic tests + every lesson/drill answer verified
npm run build      # writes dist/index.html (one self-contained page) + PWA files
npm run serve      # serves dist/ at http://localhost:8080 (npx http-server)
```

You can also double-click `dist/index.html`: everything except installing as an app and online play works from `file://`.

`node scripts/build.js --fresh` re-verifies every drill from scratch (slow). `npm run icons` re-renders the PNG icons from `public/icon.svg` (needs `npm i -D @resvg/resvg-js`).

## Deploy to GitHub Pages

1. Push this repository to GitHub.
2. In the repo open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/pages.yml`: install, `npm test`, `npm run build`, then deploys `dist/` with the official `configure-pages`, `upload-pages-artifact` and `deploy-pages` actions. You can also start it by hand from the Actions tab.

`dist/` is not committed; CI builds it. All paths are relative, so the app works under `https://<user>.github.io/<repo>/`.

## Architecture

```
src/            plain browser JavaScript, no bundler; each file is an IIFE publishing one global
  core.js       HexCore: rules, win detection, swap, positions, Monte Carlo tree search
  board.js      HexBoard: SVG board renderer
  engine.js     HexEngine: analysis engine (runs in a Web Worker, falls back to the main thread)
  net.js        HexNet: online play (PeerJS, loaded lazily) and same-browser BroadcastChannel
  sfx.js        HexSfx: wooden sound effects (WebAudio)
  persona.js    HexPersona: the five characters and their lines
  commentary.js HexCommentary: live commentary (event detection, excitement, no repeats)
  fx.js         HexFx: dragon victory, defeat and highlight animations   + fx.css
  app.js        shell, tabs, Learn / Drills / Replay / Coach card
  arena.js      Arena tab (coach, match, pass and play, online)        + arena.css
  review.js     Review tab (analysis, advantage graph, turning point)  + review.css
  content.js    lessons, drills, coach card text
  solver.js, verify.js   exact solver used at build time to prove every puzzle answer
  style.css     global look and shared utility classes (documented at the top of the file)
public/         web manifest, service worker (cache version stamped at build), icons
scripts/        build.js (inlines everything into dist/index.html), icons.js
tests/          test_*.js, run by tests/run-all.js
docs/CONTRACTS.md   module APIs, game-record format, share-link format
docs/VOICE.md       how the app talks (warm, human, a little cheeky)
docs/COMMENTARY.md  commentary research and how it is used
learn-pack/     companion learning material (see below)
```

The build inlines all scripts, styles and data into one HTML file. Missing modules are skipped, so the app builds at every stage. The service worker serves the app shell cache-first under a content-hashed cache name, so each deploy updates cleanly and the app works offline.

## Learning pack

`learn-pack/` holds the companion material: **Hex Masterclass.docx** (an illustrated strategy guide with board diagrams, a cheat sheet, puzzles and a 14-day plan), the sourced research report it is built from, research notes, and the Node scripts that rendered the guide's diagrams (reference only). See `learn-pack/README.md`.

## Privacy (online play)

Online games connect two browsers directly over WebRTC using [PeerJS](https://peerjs.com/). The PeerJS library is loaded from a CDN, and its public broker is used only to introduce the two players; moves and chat then travel peer to peer. Your player name and moves are shared with your opponent; Hex Dojo stores nothing on a server. Saved games and progress stay in your browser's `localStorage`. The service worker never caches PeerJS or any other third-party traffic. Everything else works with no network access.

## Credits

- [HexWiki](https://www.hexwiki.net/) for the theory behind the lessons (bridges, edge templates, ladders, the swap rule).
- Matthew Seymour's Hex strategy guide, a key teaching source.
- Hex was invented by Piet Hein (1942) and independently by John Nash (1948).

## License

Not chosen yet. Choose one before publishing (MIT suggested) and add a `LICENSE` file.
