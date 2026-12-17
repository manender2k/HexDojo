# Hex Dojo module contracts

Hex Dojo ships as ONE file, `dist/index.html`, built by `node scripts/build.js` from `src/`.
Scripts are plain browser JavaScript (no bundler, no imports, ES2017 is fine), each wrapped in an IIFE
that publishes one global. They load in this order: `core.js, board.js, engine.js, net.js, app.js, arena.js, review.js`.
Styles: `style.css, arena.css, review.css`. A module that does not exist yet is skipped by the build.

Every module must also work when the page is opened by double-clicking the file (`file://`):
no fetch of local files, no ES modules. The only allowed network use is multiplayer (net.js).

## Conventions (same everywhere)
- Board `n x n`, cells indexed `idx = r * n + c`; names `a1` = column a, row 1 (top-left). `HexCore.cellName(c, r)`, `HexCore.parseCell('d4') -> {c, r}`.
- Colours: `1` = RED, connects TOP-BOTTOM, moves first. `2` = BLUE, connects LEFT-RIGHT. `0` = empty.
- Neighbours of (c,r): (c±1,r), (c,r-1), (c+1,r-1), (c,r+1), (c-1,r+1).
- Swap rule ("swap pieces"): move 2 may be `"swap"`: Red's stone at (c,r) is removed and a BLUE stone is put on (r,c). Red moves next.
- `HexCore` (src/core.js) already provides: `cellName, parseCell, neighbours, connected(board,n,colour), winner(board,n), winPath(board,n,colour) -> [idx]`, `positionAt(game, upto) -> {board, n, toMove, placed, last, swapped, count}`, `illegalReason(game, move) -> string|null`, `Search` (MCTS), `analyze(board,n,toMove,sims)`, `instantWin(board,n,player)`, `bridgeLinks`. Do not break these; tests depend on them.

## Game record (shared by Arena, Review, Net, history, share links)
```js
{
  id: "g_1734420000000",            // unique
  size: 9, swap: true,
  moves: [ { m: "e5" | "swap", by: "red"|"blue", ms: 3100 /* think time, optional */, clock: 175000 /* mover's remaining ms after the move, optional */ } ],
  players: { red: { name: "You", kind: "human"|"bot"|"remote", level: 3 }, blue: { ... } },
  clock: { initialMs: 180000, incrementMs: 2000 } | null,
  mode: "coach" | "match" | "local" | "online",
  result: { winner: "red"|"blue", reason: "connection"|"resign"|"timeout" } | null,
  started: 1734420000000, ended: 1734420300000
}
```
Saved games: `localStorage["hexdojo.games.v1"]` = array of records, newest first, max 100 (Arena writes, Review reads).
Share link: `#review=<base64url(JSON.stringify({s:size,w:swap?1:0,m:"e5,swap,c3,..."}))>` (Review owns parsing; Arena may create).

## board.js -> `window.HexBoard`
- `HexBoard.svg(o)` returns an SVG string. `o = { cols, rows, board /* Int8Array, 3 = hidden cell */, edges: {top:'red',bottom:'red',left:'blue',right:'blue'}, numbers: {idx: label}, marks: {cell: text}, shade: {cell: 'yellow'|'green'|...}, ghost: [{cell, colour, label}], links: [[cellA, cellB, 'red'|'blue']], last: idx, path: [idx], hint: idx, clickable: bool, coords: bool, scale }`.
- `HexBoard.mount(hostEl, o, onCellClick(cellName))`.
- Owned by the Arena worker for additions (e.g. heat-map overlay `heat: {idx: 0..1}`, arrows `arrows: [[from, to, colour]]`, best-move badges). Additions must be backward compatible. Other workers: if you need an overlay, ask for it in your report rather than editing board.js.

## engine.js -> `window.HexEngine` (page) and `HexEngineCore` (worker / Node)
engine.js runs in two places: inside a Web Worker (its source text is embedded in the page in
`<script type="text/plain" id="hex-worker-src">` together with core.js) and in Node for tests
(`module.exports = HexEngineCore` when `module` exists). The page side creates the worker from a Blob of that text.
If the worker cannot start, fall back to running HexEngineCore on the main thread in time slices.

Page API (all methods return Promises; at most one job runs per engine instance; a new job cancels the previous unless `queue: true`):
```js
const eng = HexEngine.create();
eng.think({ size, board /* array of 0|1|2 */, toMove /* 1|2 */, timeMs: 1500 /* or sims */, multiPV: 5, swapAvailable: false },
          onProgress /* optional: partial result as it improves, ~4 times a second */)
 -> { toMove, evalRed /* P(red wins) 0..1 */, best: [ { cell, winrate /* for side to move */, visits, pv: [cells], tags: [...], why: "short sentence" } ],
      threats: [ { cell, winrate /* for the OPPONENT if it were their move */, tags, why } ],  // the opponent's best ideas right now
      plan: "one or two sentences: what the side to move should aim for",
      sims, ms }
eng.bestMove({ size, board, toMove, level /* 1..5 */, swapAvailable, firstMove }) -> { cell /* or "swap" */, evalRed, why }
eng.analyzeGame(gameRecord, { timePerMoveMs: 600, onProgress(fractionDone, partial) })
 -> { evals: [evalRed after ply 0..N]  /* evals[0] = start position */,
      moves: [ { ply /* 1-based */, m, by, evalBefore, evalAfter /* evalRed */, best, bestWinrate, played Winrate,
                 loss /* win-probability lost by the mover, 0..1 */, cls: 'best'|'excellent'|'good'|'inaccuracy'|'mistake'|'blunder'|'forced'|'swap',
                 why: "why the move was good/bad", bestWhy } ],
      turning: { red: ply|null, blue: ply|null },   // first ply where that side's position became losing and stayed that way
      accuracy: { red: 0..100, blue: 0..100 }, counts: { red: {cls: n}, blue: {...} }, summary: "2-3 sentences" }
eng.cancel(); eng.terminate();
```
Tags vocabulary (engine returns, UI translates to chips): `win` (connects now), `stop-win` (stops an immediate win), `bridge`, `save-bridge` (answers an intrusion), `edge-template`, `ladder`, `escape`, `block`, `distant-block`, `centre`, `short-diagonal`, `intrusion`, `forcing`, `weakest-link`.
Classification thresholds by win-probability loss for the mover: best = engine's top move; excellent < 0.02; good < 0.05; inaccuracy < 0.10; mistake < 0.20; blunder >= 0.20; forced = only one non-losing move.
Levels for bestMove: 1 beginner (~300 sims, some randomness), 2 casual, 3 club, 4 strong, 5 max (all remaining time budget).

## net.js -> `window.HexNet`
```js
const room = await HexNet.host({ name, settings /* {size, swap, clock, hostColour} */ }, handlers)   // -> { code, link }
const room = await HexNet.join(code, { name }, handlers)
handlers = { onOpen(peerInfo), onMessage(msg), onClose(reason), onError(err) }
room.send(msg); room.close();
HexNet.transports() -> ['peerjs', 'local']    // 'local' = BroadcastChannel between tabs of the same browser (for testing and same-device play)
```
Messages: `{t:'hello', name, settings}`, `{t:'start', settings, hostColour}`, `{t:'move', m, ply, clock}`, `{t:'resign'}`, `{t:'timeout'}`, `{t:'rematch?'}`, `{t:'rematch!'}`, `{t:'chat', text}`, `{t:'sync', game}` (full record, sent on reconnect), `{t:'ping'}`.
Online play is the ONLY network use: PeerJS (public broker) loaded lazily from a CDN when the player opens online mode. Everything else works offline.

## Views -> `window.DojoViews[tab] = { init(sectionEl, api, arg), refresh(sectionEl, api, arg), leave() }`
`api = { show(tab, arg), load(), save(), el, esc, data }` from app.js. `api.show('review', { game })` opens Review on a record; `api.show('arena', { position: gameRecord, ply })` lets Review send "practise from here" back to the Arena.
- `arena.js` owns tab `arena` (+ `arena.css`).
- `review.js` owns tab `review` (+ `review.css`).
CSS: use the existing variables in style.css (`--bg --panel --ink --muted --line --cell --red --blue --red-soft --blue-soft --accent --good --good-bg --bad --bad-bg --hi --shadow`; dark theme via prefers-color-scheme already handled); prefix your classes (`ar-`, `rv-`) so files never clash.

## sfx.js -> `window.HexSfx` (sound and haptics)
All sound is synthesised with WebAudio (no audio files). Nothing plays before the first user gesture.
```js
HexSfx.enabled() -> bool          // persisted in localStorage "hexdojo.sfx.v1"; default ON at low volume
HexSfx.setEnabled(bool); HexSfx.volume(0..1)
HexSfx.play(name, opts)           // unknown names are ignored; safe to call any time
//   names: 'start' 'place' 'placeOpp' 'swap' 'bridge' 'threat' 'good' 'brilliant' 'mistake' 'blunder'
//          'tick' 'lowtime' 'flag' 'win' 'lose' 'draw-near' (tension when the game is close to decided) 'click'
//   opts: { pitch: 0..1 (e.g. by board position), intensity: 0..1 }
HexSfx.vibrate(name)              // short haptic for 'place' 'win' 'lose' 'mistake' where navigator.vibrate exists
```

## persona.js -> `window.HexPersona` (bot characters)
```js
HexPersona.get(level 1..5) -> { level, name, title, blurb, colour, avatar(sizePx) -> SVG string, style }
HexPersona.say(level, event, ctx) -> string | null   // short line or null (rate-limited so the bot is not chatty)
//   events: 'greet' 'swapOffer' 'swapped' 'playerBest' 'playerMistake' 'playerBlunder' 'botStrong'
//           'botAhead' 'botBehind' 'comeback' 'lowtime' 'win' 'lose' 'timeout' 'resign' 'rematch'
//   ctx: { move, better, evalBot (0..1), ply, size, playerName }
```
Arena calls both only if present (`window.HexSfx && ...`), so either module can be missing.

## Flow hand-offs (added)
- `api.show('review', { game, ply })`: open Review on a record, already positioned at `ply` (0 = start, N = final). Arena uses it when a finished game's move is clicked.
- `api.show('arena', { rematch: true })`: open the Arena and immediately start a new game with the last settings. `api.show('arena', { setup: true })` opens the setup screen.
- `body.ar-playing` is set while an Arena game screen is showing; `body.has-sidenav` when the app shell sidebar is visible (desktop). Layout code must not assume a full-width page.

## fx.js -> `window.HexFx` (game-feel effects, loaded after board.js, before arena.js; CSS in fx.css)
```js
HexFx.victory(boardHostEl, { size, winPath:[idx], winner:1|2, mover:'you'|'opponent'|'red'|'blue', moves, flawless, comeback })  -> Promise (resolves when the main sequence ends)
HexFx.defeat(boardHostEl,  { size, winPath:[idx], winner:1|2, loserStones:[idx], moves }) -> Promise
HexFx.moment(boardHostEl,  { kind:'brilliant'|'comeback'|'turn'|'swap', cell, colour })    // small, non-blocking flourish
HexFx.ambient(boardHostEl, { on: bool })    // gentle idle life while waiting for a move
HexFx.cancel(boardHostEl)                    // stop everything on that board (new game, leaving)
```
All effects draw on an overlay positioned over the board SVG (use `HexBoard.geom` for cell centres), never block clicks, and respect prefers-reduced-motion.

## persona.js additions (character sheets)
`HexPersona.get(l)` also returns `bio` (backstory one-liner), `voice` (speech style), `humour`, `catchphrases: [..]`.
`HexPersona.remark(level, kind, ctx) -> string | null`: the character's colour aside for the commentary feed. No random gate
(the commentator decides when), never the same line twice in a row per character and kind. `HexPersona.remarkKinds()` lists:
`opening swap bridge cut edge ladder yours ahead behind gift brilliant tense nearWin danger lowtime lull` (see the comment in persona.js
for each perspective). ctx: `{ name, move }`.

## commentary.js -> `window.HexCommentary` (live commentary; loaded after persona.js, before arena.js; research in docs/COMMENTARY.md)
```js
const c = HexCommentary.create({ size, mode, human /* 1|2, 0 = pass & play */, level /* persona level, 0 = neutral caller only */,
  names: { 1: 'You', 2: 'Pebble' }, playerName, startPly, hide /* bool or () => bool: real game, never use win chances or threats */,
  persona /* HexPersona-like { remark } or null */, core /* HexCore, defaults to window.HexCore */, random });
c.move({ ply, move /* cell | 'swap' */, by /* 1|2 */, board /* after the move */ })  -> lines
c.eval(ply, evalRed)                    -> lines   // win chance for Red after `ply` moves, whenever the Arena learns it
c.grade(ply, cls, { move, brilliant, by }) -> lines // the coach's grade (coaching on only)
c.event('lowtime', { col, ply }) | c.event('end', { winner, reason, ply }) -> lines
c.undo(ply); c.heat() -> 0..1; c.excitement() -> total variation so far; c.log()
// line: { voice: 'pbp' | 'colour', text, kind, heat, ply, who? /* colour: the character's name */ }
```
Never throws, never searches. Arena shows the last three lines in `#ar-comm` (toggle "Commentary", stored as `prefs.comm` in
`hexdojo.arena.v1`, default on); a colour line is dropped when the character already spoke in the bubble on that move.
