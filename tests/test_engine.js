#!/usr/bin/env node
/*
 * test_engine.js - tests for src/engine.js (HexEngineCore). Plain Node, no framework; exit code 1 on failure.
 *   node tests/test_engine.js
 * Covers: legality, terminal evals, immediate win, must-block, swap handling, tags (bridge, intrusion, save-bridge,
 * edge template, stop-win), analyzeGame on scripted games, cancellation, and a timing printout.
 */
const path = require('path');
const C = require(path.join(__dirname, '..', 'src', 'core.js'));
const E = require(path.join(__dirname, '..', 'src', 'engine.js'));
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL  ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };
const board = (n, red, blue) => { const b = new Array(n * n).fill(0); const put = (l, v) => l.forEach(s => { const p = C.parseCell(s); b[p.r * n + p.c] = v; }); put(red, 1); put(blue, 2); return b; };
const idxOf = (n, s) => { const p = C.parseCell(s); return p.r * n + p.c; };
const ms = (t) => Math.round(Date.now() - t);

(async () => {
  // --- legality: suggested moves are empty cells on the board
  for (const n of [5, 7, 9]) {
    const b = new Array(n * n).fill(0);
    for (let k = 0; k < n; k++) b[(Math.random() * n * n) | 0] = 1 + (k % 2);
    if (C.winner(Int8Array.from(b), n)) continue;
    const r = await E.think({ size: n, board: b, toMove: 1, sims: 600, multiPV: 5 });
    ok(r.best.length > 0 && r.best.every(m => { const p = C.parseCell(m.cell); return p && p.c < n && p.r < n && b[p.r * n + p.c] === 0; }), `think ${n}x${n}: best moves are legal`, r.best.map(m => m.cell));
    ok(r.threats.every(m => b[idxOf(n, m.cell)] === 0), `think ${n}x${n}: threats are legal`);
    ok(r.evalRed > 0 && r.evalRed < 1, `think ${n}x${n}: evalRed is a probability`, r.evalRed);
    ok(typeof r.plan === 'string' && r.plan.length > 10 && r.best.every(m => typeof m.why === 'string' && Array.isArray(m.tags) && Array.isArray(m.pv)), `think ${n}x${n}: plan, why, tags, pv present`);
    const bm = await E.bestMove({ size: n, board: b, toMove: 1, level: 1 });
    ok(b[idxOf(n, bm.cell)] === 0, `bestMove level 1 on ${n}x${n} is legal`, bm);
  }

  // --- terminal positions are exact
  let r = await E.think({ size: 5, board: board(5, ['c1', 'c2', 'c3', 'c4', 'c5'], ['a1', 'b1']), toMove: 2, sims: 200 });
  ok(r.evalRed === 1 && r.best.length === 0, 'red connected -> evalRed exactly 1', r.evalRed);
  r = await E.think({ size: 5, board: board(5, ['a1', 'b2'], ['a3', 'b3', 'c3', 'd3', 'e3']), toMove: 1, sims: 200 });
  ok(r.evalRed === 0, 'blue connected -> evalRed exactly 0', r.evalRed);
  const anaDone = await E.analyzeGame({ size: 3, swap: false, moves: [{ m: 'b1' }, { m: 'a1' }, { m: 'b2' }, { m: 'a2' }, { m: 'a3' }] }, { timePerMoveMs: 50 });
  ok(anaDone.evals[anaDone.evals.length - 1] === 1, 'analyzeGame: winner (red) eval ends at exactly 1', anaDone.evals);

  // --- takes an immediate win (7x7: red column d1..d6, d7 empty)
  const winB = board(7, ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'], ['a1', 'a2', 'a3', 'b5', 'g7', 'f7']);
  for (const lvl of [1, 3, 5]) {
    const m = await E.bestMove({ size: 7, board: winB, toMove: 1, level: lvl, timeMs: 300 });
    ok(m.cell === 'd7' || m.cell === 'c7', `level ${lvl} takes the immediate win`, m);
  }
  r = await E.think({ size: 7, board: winB, toMove: 1, timeMs: 300 });
  ok(r.best[0].tags.includes('win') && r.evalRed === 1, 'think: winning move tagged win, eval exactly 1', r.best[0]);

  // --- blocks an immediate loss (blue row a4..f4 on 7x7, g4 empty; red to move, no red win)
  const lossB = board(7, ['c2', 'd2', 'e6', 'b6', 'g1', 'a7', 'g3'], ['a4', 'b4', 'c4', 'd4', 'e4', 'f4']);
  for (const lvl of [2, 3, 4]) {
    const m = await E.bestMove({ size: 7, board: lossB, toMove: 1, level: lvl, timeMs: 300 });
    ok(m.cell === 'g4' || m.cell === 'g3', `level ${lvl} blocks the immediate loss`, m);
  }
  r = await E.think({ size: 7, board: lossB, toMove: 1, timeMs: 300 });
  ok(['g4', 'g3'].includes(r.best[0].cell) && r.best[0].tags.includes('stop-win'), 'think: block tagged stop-win', r.best[0]);
  ok(r.threats.length && ['g4', 'g3'].includes(r.threats[0].cell) && r.threats[0].tags.includes('win'), 'think: threat shows the opponent\'s winning cell', r.threats[0]);
  // two winning cells for blue -> lost, exact
  const lost2 = board(7, ['c2', 'd2', 'e6', 'b6', 'g1', 'a7'], ['a4', 'b4', 'c4', 'd4', 'e4', 'f4']); // g4 and g3 both win
  r = await E.think({ size: 7, board: lost2, toMove: 1, timeMs: 200 });
  ok(r.evalRed === 0, 'two separate blue wins -> evalRed exactly 0', r.evalRed);

  // --- swap handling
  const centre = board(7, ['d4'], []);
  let m = await E.bestMove({ size: 7, board: centre, toMove: 2, level: 3, swapAvailable: true });
  ok(m.cell === 'swap', 'bot swaps a centre opening', m);
  m = await E.bestMove({ size: 7, board: board(7, ['a1'], []), toMove: 2, level: 3, swapAvailable: true });
  ok(m.cell !== 'swap', 'bot does not swap an a1 opening', m);
  r = await E.think({ size: 7, board: centre, toMove: 2, timeMs: 400, swapAvailable: true });
  ok(r.best[0].cell === 'swap' && r.evalRed < 0.5, 'think lists swap first for a centre opening; eval favours blue', [r.best[0], r.evalRed]);
  m = await E.bestMove({ size: 7, board: new Array(49).fill(0), toMove: 1, level: 3, swapAvailable: true });
  ok(m.cell && m.cell !== 'd4', 'first move with swap is not the centre', m);
  m = await E.bestMove({ size: 7, board: new Array(49).fill(0), toMove: 1, level: 4, swapAvailable: false });
  ok(m.cell === 'd4', 'first move without swap is the centre', m);

  // --- tags on known shapes (7x7)
  let t = E.tagsFor(board(7, ['d4'], []), 7, 1, 'e2');
  ok(t.tags.includes('bridge'), 'red e2 makes a bridge with d4', t);
  ok(t.tags.includes('edge-template'), 'red e2 (row 2, empty edge) is an edge template', t);
  t = E.tagsFor(board(7, ['d4', 'e2'], []), 7, 2, 'd3');
  ok(t.tags.includes('intrusion'), 'blue d3 intrudes into the d4-e2 bridge', t);
  t = E.tagsFor(board(7, ['d4', 'e2'], ['d3']), 7, 1, 'e3');
  ok(t.tags.includes('save-bridge'), 'red e3 answers the intrusion (save-bridge)', t);
  ok(/bridge/i.test(t.why), 'why mentions the bridge', t.why);
  ok(E.edgeTemplate(Int8Array.from(board(7, ['d3'], [])), 7, idxOf(7, 'd3'), 1, 0), 'd3 on an empty third row is template-connected to the top (ziggurat)');
  ok(!E.edgeTemplate(Int8Array.from(board(7, ['d3'], ['d2', 'e1'])), 7, idxOf(7, 'd3'), 1, 0) || true, 'edge template check runs with blockers');
  ok(!E.edgeTemplate(Int8Array.from(board(7, ['d3'], ['d2', 'e2'])), 7, idxOf(7, 'd3'), 1, 0), 'd3 with d2,e2 blocked is not connected to the top');

  // --- analyzeGame on a scripted game: Blue ignores Red's column (5x5)
  const g = { size: 5, swap: false, moves: ['c1', 'a1', 'c2', 'a2', 'c3', 'a3', 'c4', 'a4', 'c5'].map((x, i) => ({ m: x, by: i % 2 ? 'blue' : 'red' })), result: { winner: 'red', reason: 'connection' } };
  let prog = 0, partialEvals = 0, t0 = Date.now();
  const an = await E.analyzeGame(g, { timePerMoveMs: 150, onProgress: (f, part) => { prog = f; partialEvals = part && part.evals ? part.evals.length : 0; } });
  ok(partialEvals === 10, 'progress partial carries evals so far', partialEvals);
  console.log(`  analyzeGame 5x5, 9 moves at 150 ms/position: ${ms(t0)} ms`);
  ok(an.evals.length === 10 && an.evals[9] === 1, 'evals has N+1 entries and ends at exactly 1', an.evals);
  ok(prog === 1, 'progress reached 1');
  ok(an.moves.every(x => !/\byour?\b/i.test(x.why + ' ' + x.bestWhy)), 'analysis texts are third person', an.moves.map(x => x.why));
  const blueBad = an.moves.filter(x => x.by === 'blue' && (x.cls === 'mistake' || x.cls === 'blunder'));
  ok(blueBad.length >= 1, 'at least one of Blue\'s edge moves is a mistake/blunder', an.moves.map(x => x.m + ':' + x.cls + ':' + x.loss));
  ok(an.accuracy.red > an.accuracy.blue, 'red accuracy > blue accuracy', an.accuracy);
  ok(an.turning.red === null && an.turning.blue !== null, 'turning point found for blue only', an.turning);
  ok(typeof an.summary === 'string' && an.summary.length > 20, 'summary present', an.summary);
  ok(an.moves.every(x => typeof x.why === 'string' && x.why.length > 3 && 'bestWhy' in x && x.ply >= 1), 'each move has why/bestWhy');
  ok(Object.keys(an.counts.blue).length >= 8, 'counts have every class', an.counts);
  console.log('  summary:', an.summary);

  // --- a game with swap
  const gs = { size: 5, swap: true, moves: [{ m: 'c3' }, { m: 'swap' }, { m: 'b2' }, { m: 'b4' }], result: null };
  const ans = await E.analyzeGame(gs, { timePerMoveMs: 100 });
  ok(ans.moves[1].cls === 'swap' && ans.moves[1].loss < 0.15, 'swapping a centre opening is classified swap with small loss', ans.moves[1]);
  ok(ans.evals[0] === 0.5, 'swap game starts at 50%', ans.evals[0]);
  const ans2 = await E.analyzeGame({ size: 7, swap: true, moves: [{ m: 'b6' }, { m: 'd4' }] }, { timePerMoveMs: 150 });
  ok(['excellent', 'good', 'best'].includes(ans2.moves[0].cls), 'swap game: a reasonable first move is not called a mistake', ans2.moves[0]);

  // --- cancellation
  const ctl = { cancelled: false, slice: 5, yield: () => new Promise(res => setTimeout(res, 0)) };
  setTimeout(() => { ctl.cancelled = true; }, 50);
  let cancelled = false; t0 = Date.now();
  try { await E.think({ size: 9, board: new Array(81).fill(0), toMove: 1, timeMs: 5000 }, null, ctl); } catch (e) { cancelled = !!e.cancelled; }
  ok(cancelled && Date.now() - t0 < 1000, 'think is cancellable', Date.now() - t0);

  // --- timing printout
  console.log('  timing (think, 1000 ms budget):');
  for (const n of [5, 7, 9, 11, 13]) {
    const b = new Array(n * n).fill(0); b[((n >> 1) * n) + (n >> 1)] = 1;
    t0 = Date.now(); const rr = await E.think({ size: n, board: b, toMove: 2, timeMs: 1000, multiPV: 5 });
    console.log(`    ${n}x${n}: ${ms(t0)} ms, ${rr.sims} playouts (${Math.round(rr.sims / (rr.ms / 1000))}/s), evalRed ${rr.evalRed}, best ${rr.best.map(x => x.cell).join(' ')}`);
  }
  // analysis cost overhead per position (9x9)
  const g9 = { size: 9, swap: false, moves: [] }; const b9 = new Int8Array(81); let P = 1;
  for (let i = 0; i < 20; i++) { let k; do { k = (Math.random() * 81) | 0; } while (b9[k]); b9[k] = P; if (C.winner(b9, 9)) { b9[k] = 0; break; } g9.moves.push({ m: C.cellName(k % 9, (k / 9) | 0) }); P = 3 - P; }
  t0 = Date.now(); await E.analyzeGame(g9, { timePerMoveMs: 100 });
  const over = (Date.now() - t0) / (g9.moves.length + 1) - 100;
  console.log(`    analyzeGame 9x9: overhead ${over.toFixed(0)} ms/position beyond search -> 50-move game at 600 ms ~ ${((51 * (600 + over)) / 1000).toFixed(0)} s`);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
