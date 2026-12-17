#!/usr/bin/env node
/* bench_engine.js - self-play strength check: HexEngineCore search vs plain HexCore.Search at equal time per move.
 *   node tests/bench_engine.js [size=7] [games=20] [msPerMove=200]
 * Openings: a random first stone (no swap), each opening played twice with colours exchanged. */
const path = require('path');
const C = require(path.join(__dirname, '..', 'src', 'core.js'));
const E = require(path.join(__dirname, '..', 'src', 'engine.js'));
const n = +(process.argv[2] || 7), games = +(process.argv[3] || 20), ms = +(process.argv[4] || 200);

function baseline(b, n, P) { // plain core MCTS for ms milliseconds
  const S = new C.Search(b, n, P), t = Date.now();
  while (Date.now() - t < ms) S.run(64);
  return S.result()[0].idx;
}
async function engine(b, n, P) {
  const r = await E.searchPos(new Int8Array(b), n, P, { timeMs: ms });
  return r.ranked[0].idx;
}
(async () => {
  let engWins = 0, played = 0, t0 = Date.now();
  for (let gi = 0; gi < games; gi += 2) {
    const open = (Math.random() * n * n) | 0;
    for (const engColour of [1, 2]) {
      const b = new Int8Array(n * n); b[open] = 1; let P = 2, w = 0;
      while (!(w = C.winner(b, n))) {
        const mv = P === engColour ? await engine(b, n, P) : baseline(b, n, P);
        b[mv] = P; P = 3 - P;
      }
      played++; if (w === engColour) engWins++;
      process.stdout.write(`game ${played}: engine as ${engColour === 1 ? 'red' : 'blue'} ${w === engColour ? 'WON' : 'lost'} (open ${C.cellName(open % n, (open / n) | 0)})\n`);
    }
  }
  console.log(`${n}x${n}, ${ms} ms/move: engine ${engWins}/${played} (${Math.round(100 * engWins / played)}%) in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
})();
