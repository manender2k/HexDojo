#!/usr/bin/env node
/*
 * test_core.js - logic tests for Hex Dojo. Run from the repo root:  npm test   (or: node tests/test_core.js [--fresh] [--list])
 * Covers: neighbour rule, win detection, winning-chain extraction, swap handling, legal-move handling, solver sanity
 * (known counts of winning openings), tree-search sanity, and every lesson and drill answer.
 * If dist/index.html exists it also extracts the inline scripts and syntax-checks them.
 */
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const SRC = path.join(__dirname, '..', 'src');
const C = require(path.join(SRC, 'core.js')), S = require(path.join(SRC, 'solver.js')), { verifyAll } = require(path.join(SRC, 'verify.js'));
const content = require(path.join(SRC, 'content.js'));
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.log('FAIL  ' + name); } };
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + ` (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);
const board = (n, red, blue) => { const b = new Int8Array(n * n); const put = (l, v) => l.forEach(s => { const p = C.parseCell(s); b[p.r * n + p.c] = v; }); put(red, 1); put(blue, 2); return b; };

// --- neighbour rule
eq(C.neighbours(2, 2, 5, 5).map(x => C.cellName(x[0], x[1])).sort(), ['b3', 'b4', 'c2', 'c4', 'd2', 'd3'], 'neighbours of c3 are b3 d3 c2 d2 c4 b4');
eq(C.neighbours(0, 0, 5, 5).map(x => C.cellName(x[0], x[1])).sort(), ['a2', 'b1'], 'acute corner a1 has two neighbours');
eq(C.neighbours(4, 0, 5, 5).map(x => C.cellName(x[0], x[1])).sort(), ['d1', 'd2', 'e2'], 'obtuse corner e1 has three neighbours');
eq(C.bridgeLinks(1, 1, 4, 4).filter(l => C.cellName(l.to[0], l.to[1]) === 'c3')[0].via.map(v => C.cellName(v[0], v[1])).sort(), ['b3', 'c2'], 'b2 and c3 form a bridge through b3 and c2');
eq(C.bridgeLinks(5, 5, 11, 11).length, 6, 'an interior cell has six bridge partners');

// --- win detection
ok(C.winner(board(3, ['a1', 'a2', 'a3'], []), 3) === 1, 'red column wins');
ok(C.winner(board(3, [], ['a2', 'b2', 'c2']), 3) === 2, 'blue row wins');
ok(C.winner(board(3, ['c1', 'b2', 'a3'], []), 3) === 1, 'red wins along the short diagonal (c1-b2-a3 are adjacent)');
ok(C.winner(board(3, ['a1', 'b2', 'c3'], []), 3) === 0, 'a1-b2-c3 (long diagonal) is NOT connected');
ok(C.winner(board(3, ['a1', 'a2', 'a3'], ['b1', 'b2', 'b3']), 3) === 1, 'blue column does not win for blue');
ok(C.winner(board(4, ['b1', 'b2', 'c3'], ['a1']), 4) === 0, 'unfinished chain is no win');
eq(C.winPath(board(4, ['d1', 'c2', 'b3', 'a4', 'a1'], []), 4, 1).map(i => C.cellName(i % 4, (i - i % 4) / 4)), ['d1', 'c2', 'b3', 'a4'], 'winning chain is extracted in order');
ok(C.winPath(board(4, ['d1', 'c2'], []), 4, 1) === null, 'no chain, no path');
// no draws: random full boards have exactly one winner
let exact = true; for (let t = 0; t < 300; t++) { const n = 3 + (t % 5), b = new Int8Array(n * n); for (let i = 0; i < n * n; i++) b[i] = Math.random() < 0.5 ? 1 : 2; if (C.connected(b, n, 1) === C.connected(b, n, 2)) exact = false; }
ok(exact, 'every full board has exactly one winner (300 random boards)');

// --- swap and legality
const g = { size: 5, swap: true, moves: [{ m: 'b4' }] };
eq(C.illegalReason(g, 'swap'), '', 'swap legal as move 2');
g.moves.push({ m: 'swap' });
let pos = C.positionAt(g);
ok(pos.board[3 * 5 + 1] === 0 && pos.board[1 * 5 + 3] === 2 && pos.toMove === 1 && pos.swapped, 'swap: red b4 removed, blue stone on d2, red to move');
eq(pos.placed, [{ cell: 'd2', colour: 2, num: 2 }], 'swap: stone list shows one blue stone numbered 2');
ok(C.illegalReason(g, 'swap') !== '', 'swap illegal as move 3');
ok(C.illegalReason(g, 'd2') !== '', 'occupied cell rejected');
eq(C.illegalReason(g, 'b4'), '', 'the vacated cell b4 is playable again after a swap');
ok(C.illegalReason(g, 'f1') !== '' && C.illegalReason(g, 'a6') !== '' && C.illegalReason(g, 'zz') !== '', 'cells off the board rejected');
ok(C.illegalReason({ size: 5, swap: false, moves: [{ m: 'c3' }] }, 'swap') !== '', 'swap rejected when the rule is off');
ok(C.illegalReason({ size: 3, swap: false, moves: ['a1', 'b1', 'a2', 'b2', 'a3'].map(m => ({ m })) }, 'c3') !== '', 'no move after the game is over');
// random games including swaps: positions stay consistent (stone counts, alternation, at most one winner)
let consistent = true;
for (let t = 0; t < 200 && consistent; t++) {
  const n = 4 + (t % 4), gg = { size: n, swap: true, moves: [] }, cells = []; for (let i = 0; i < n * n; i++) cells.push(C.cellName(i % n, (i - i % n) / n));
  cells.sort(() => Math.random() - 0.5);
  for (const cell of cells) {
    if (gg.moves.length === 1 && t % 2 === 0) gg.moves.push({ m: 'swap' });
    if (C.illegalReason(gg, cell)) continue;
    gg.moves.push({ m: cell });
    const a = C.positionAt(gg); let r1 = 0, b1 = 0; for (const v of a.board) { if (v === 1) r1++; else if (v === 2) b1++; }
    const plies = gg.moves.length, swapped = gg.moves[1] && gg.moves[1].m === 'swap';
    if (a.toMove !== (plies % 2 === 0 ? 1 : 2) || r1 + b1 !== plies - (swapped ? 1 : 0) || (C.connected(a.board, n, 1) && C.connected(a.board, n, 2))) consistent = false;
    if (C.winner(a.board, n)) break;
  }
}
ok(consistent, 'positions stay consistent over 200 random games with swaps');

// --- solver sanity against published counts (OEIS A212188: 5 of 9 on 3x3, 4 of 16 on 4x4)
const t3 = S.moveTable({ cols: 3, rows: 3, board: new Int8Array(9), toMove: 1, attacker: 1 });
eq(t3.win.length, 5, '3x3 has 5 winning openings');
const t4 = S.moveTable({ cols: 4, rows: 4, board: new Int8Array(16), toMove: 1, attacker: 1 });
eq(t4.win.slice().sort(), ['a4', 'b3', 'c2', 'd1'], '4x4 winning openings are exactly the short diagonal');
ok(S.makeSolver(S.fromSpec({ id: 'z', cols: 4, rows: 3, wall: ['a1', 'b1'], red: ['c1'], blue: [], toMove: 'blue', goal: { attacker: 'red', from: ['c1'] } }), 1e6).solve(2) === 1, 'ziggurat holds with the defender to move');
ok(S.makeSolver(S.fromSpec({ id: 'b', cols: 2, rows: 3, wall: ['a1', 'b3'], red: ['b1', 'a3'], blue: [], toMove: 'blue', goal: { attacker: 'red', from: ['b1'], to: ['a3'] } }), 1e6).solve(2) === 1, 'bridge holds with the defender to move');

// --- tree search sanity
let r = C.analyze(board(5, ['c1', 'c2', 'c3', 'c4'], ['b1', 'b2', 'b3', 'd4']), 5, 1, 3000);
ok(['c5', 'b5'].includes(r[0].cell) && r[0].winrate > 0.9, 'search finds the winning last step (got ' + r[0].cell + ')');
r = C.analyze(board(5, ['c1', 'c2', 'c3', 'c4'], ['b1', 'b2', 'b3']), 5, 2, 4000);
ok(r[0].winrate < 0.2, 'search knows a lost position is lost');
// Monte Carlo search is randomised: allow up to three attempts before calling it a failure
const diag = ['a5', 'b4', 'c3', 'd2', 'e1'], opens = [];
for (let k = 0; k < 3; k++) { r = C.analyze(new Int8Array(25), 5, 1, 6000 * (k + 1)); opens.push(r[0].cell); if (diag.includes(r[0].cell)) break; }
ok(diag.includes(opens[opens.length - 1]), 'search opens on the short diagonal a5-e1 on 5x5 (tries: ' + opens.join(', ') + ')');
eq(C.instantWin(board(3, ['a1', 'a2'], ['b1', 'b2']), 3, 1), 6, 'instant win is found (a3)');
eq(C.instantWin(board(3, ['a1'], ['b1']), 3, 1), -1, 'no instant win when there is none');
const s2 = new C.Search(new Int8Array(49), 7, 1); s2.run(500); s2.run(500);
ok(s2.sims === 1000 && s2.result().reduce((a, x) => a + x.visits, 0) === 1000, 'incremental search accumulates across chunks');

// --- every lesson and drill
console.log('Verifying lessons and drills...');
const rep = verifyAll(content, { fresh: process.argv.includes('--fresh') });
rep.errors.forEach(e => { fail++; console.log('FAIL  ' + e); });
pass += rep.rows.length - new Set(rep.errors.map(e => e.split(':')[0])).size;
ok(content.lessons.length >= 8 && content.lessons.length <= 10, '8 to 10 lessons');
ok(content.drills.length >= 24, 'at least 24 drills (' + content.drills.length + ')');
if (process.argv.includes('--list')) rep.rows.forEach((x, i) => console.log(`${String(i + 1).padStart(2)}. ${x.id} | ${x.title} | ${x.verify} | ${x.how}`));

// --- generated file: extract inline scripts and syntax-check them
const htmlFile = path.resolve(__dirname, '..', 'dist', 'index.html');
if (fs.existsSync(htmlFile)) {
  const html = fs.readFileSync(htmlFile, 'utf8'); const re = /<script[^>]*>([\s\S]*?)<\/script>/g; let m, i = 0, bad = 0;
  while ((m = re.exec(html))) { const f = path.join(os.tmpdir(), `hexdojo_check_${process.pid}_${i++}.js`); fs.writeFileSync(f, m[1]); const res = cp.spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' }); if (res.status !== 0) { bad++; console.log(res.stderr); } fs.unlinkSync(f); }
  ok(i >= 3 && bad === 0, `dist/index.html: ${i} inline scripts pass node --check`);
  // net.js is the only module allowed to reference the network (PeerJS CDN/broker for online play)
  const shell = html.replace(/window\.DOJO = [\s\S]*?\n<\/script>/, '').replace(/<script data-module="net\.js">[\s\S]*?<\/script>/, '');
  ok(!/https?:\/\/(?!www\.w3\.org)/.test(shell), 'no external URLs in the page shell outside net.js (offline)');
} else console.log('note: dist/index.html not built yet, syntax check skipped');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
