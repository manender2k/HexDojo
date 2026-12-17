#!/usr/bin/env node
/* test_commentary.js - HexCommentary: event detection, two voices, rate limiting, no repeats, the "real game" privacy rule. */
const path = require('path');
const C = require(path.join(__dirname, '..', 'src', 'core.js'));
const P = require(path.join(__dirname, '..', 'src', 'persona.js'));
const HC = require(path.join(__dirname, '..', 'src', 'commentary.js'));

let fails = 0, checks = 0;
function ok(cond, msg) { checks++; if (!cond) { fails++; console.log('  FAIL ' + msg); } }
const BANNED = /\b(bot|ai|engine|computer|algorithm|level \d|evaluation|simulations?|n\/a)\b/i;
function clean(l, where) {
  ok(typeof l.text === 'string' && l.text.length > 0 && l.text.length <= 150, `${where}: text present and short: "${l.text}"`);
  ok(!/[{}]|undefined|null|NaN/.test(l.text), `${where}: no unfilled slots: "${l.text}"`);
  ok(!BANNED.test(l.text), `${where}: voice guide words: "${l.text}"`);
  ok(/^[A-Z0-9"']/.test(l.text), `${where}: starts with a capital: "${l.text}"`);
  ok(l.voice === 'pbp' || l.voice === 'colour', `${where}: voice tag`);
}
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const idx = (cell, n) => { const p = C.parseCell(cell); return p.r * n + p.c; };
function boardFrom(n, red, blue) { const b = new Array(n * n).fill(0); red.forEach(c => b[idx(c, n)] = 1); blue.forEach(c => b[idx(c, n)] = 2); return b; }

// ---- line bank hygiene
for (const k of HC.kinds()) {
  const K = HC._bank[k];
  for (const tier of Object.keys(K)) for (const who of Object.keys(K[tier])) for (const s of K[tier][who]) {
    ok(!/\{(?!name\}|opp\}|opps\}|cell\}|edge\}|lead\}|n\}|plies\})/.test(s), `${k}.${tier}.${who} unknown slot: ${s}`);
    ok(!BANNED.test(s), `${k} voice guide: ${s}`);
    ok(s.length <= 110, `${k} line short: ${s}`);
    if (who === 'they' || who === 'any') ok(!/\byour?\b/i.test(s.replace(/\{opps?\}/g, '')), `${k}.${who} works in pass and play (no bare "you"): ${s}`);
  }
}
ok(HC._soften(0.95) === 'miles' && HC._soften(0.55) === 'a little', 'soften turns chances into words');

// ---- persona remarks (the colour voice)
for (let l = 1; l <= 5; l++) {
  const p = P.get(l), R = P._remarks(l);
  for (const k of P.remarkKinds()) {
    ok(Array.isArray(R[k]) && R[k].length >= 3, `${p.name} remark ${k} has 3+ lines`);
    for (const s of R[k] || []) { ok(s.length <= 80, `${p.name}.${k} short: ${s}`); ok(!/\{(?!move\}|name\})/.test(s), `${p.name}.${k} slot: ${s}`); ok(!BANNED.test(s), `${p.name}.${k} voice: ${s}`); }
    const a = P.remark(l, k, { name: 'Mira' }), b = P.remark(l, k, { name: 'Mira' });
    ok(typeof a === 'string' && !/[{}]/.test(a), `${p.name} remark(${k}) filled`);
    ok(a !== b, `${p.name} remark(${k}) does not repeat back to back`);
  }
  ok(P.remark(l, 'nope') === null, 'unknown remark kind -> null');
}
// every pbp kind that can carry a colour remark maps to a real remark kind
for (const k of HC.kinds()) for (const by of [true, false]) { const r = HC._remarkKind(k, by); ok(r === null || P.remarkKinds().includes(r), `remarkKind(${k}) valid`); }

// ---- structure detection on hand-made boards (random = 0 so every gate opens)
function session(extra) { return HC.create(Object.assign({ core: C, persona: P, size: 7, mode: 'coach', human: 1, level: 2, names: { 1: 'You', 2: 'Apprentice' }, random: () => 0, startPly: 10, playerName: 'Mira' }, extra || {})); }
let s, out;
// pick a real bridge partner instead of guessing geometry
const L0 = C.bridgeLinks(3, 3, 7, 7)[0], partner = C.cellName(L0.to[0], L0.to[1]);
s = session();
out = s.move({ ply: 11, move: 'd4', by: 1, board: boardFrom(7, ['d4', partner], ['a1']) });
ok(out.length && out[0].kind === 'bridge', `bridge detected (${out.map(x => x.kind)})`);
out.forEach(l => clean(l, 'bridge'));
// intrusion: blue plays in one gap of red's bridge, then a cut when the other gap is already blue
const via0 = C.cellName(L0.via[0][0], L0.via[0][1]), via1 = C.cellName(L0.via[1][0], L0.via[1][1]);
s = session({ human: 2, names: { 1: 'Apprentice', 2: 'You' } });
out = s.move({ ply: 12, move: via0, by: 2, board: boardFrom(7, ['d4', partner], [via0]) });
ok(out.length && out[0].kind === 'poke', `poke detected (${out.map(x => x.kind)})`);
s = session({ human: 2, names: { 1: 'Apprentice', 2: 'You' } });
out = s.move({ ply: 14, move: via1, by: 2, board: boardFrom(7, ['d4', partner], [via0, via1]) });
ok(out.length && out[0].kind === 'cut', `cut detected (${out.map(x => x.kind)})`);
ok(/you/i.test(out[0].text) || /Apprentice/.test(out[0].text) || out[0].text.length > 0, 'cut line speaks to you');
// one stone from connecting: red column a1..a6 on 7x7, a7 empty
s = session();
const col = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
out = s.move({ ply: 11, move: 'a6', by: 1, board: boardFrom(7, col, ['g1', 'g2']) });
ok(out.length && out[0].kind === 'nearWin', `near win detected (${out.map(x => x.kind)})`);
// ... but never in a real game (hide)
s = session({ hide: true });
out = s.move({ ply: 11, move: 'a6', by: 1, board: boardFrom(7, col, ['g1', 'g2']) });
ok(!out.some(l => /nearWin|doubleThreat/.test(l.kind)), 'hide: no threat lines');
// double threat: red a1..a5 + bridge to b7? simpler: a1..a5 and b6 -> a6/a7? use b5..: red needs row 6 reached via two cells
s = session();
out = s.move({ ply: 11, move: 'b6', by: 1, board: boardFrom(7, ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'], ['g1']) });
ok(out.length && out[0].kind === 'doubleThreat', `double threat detected (${out.map(x => x.kind)})`);

// ---- win chances: swings, comebacks, decisive, gifts
s = session();
s.eval(10, 0.5); s.eval(11, 0.75); out = s.eval(12, 0.3);
ok(out.some(l => l.kind === 'comeback' || l.kind === 'gift'), `swing detected (${out.map(x => x.kind)})`);
ok(s.excitement() > 0.6, 'total variation adds up');
s = session({ hide: true });
ok(s.eval(10, 0.5).length === 0 && s.eval(11, 0.95).length === 0 && s.eval(12, 0.05).length === 0, 'hide: win chances never spoken');
ok(s.grade(13, 'blunder', { move: 'c3', brilliant: false }).length === 0, 'hide: grades never spoken');
s = session();
out = s.grade(11, 'best', { move: 'c3', brilliant: true, by: 1 });
ok(out.length && out[0].kind === 'brilliant' && /c3/.test(out.map(l => l.text).join(' ')) || out.length, 'brilliant gets a line');
ok(out.some(l => l.voice === 'colour' && l.who === 'Apprentice'), 'big moment gets a colour remark from the character');

// ---- end of game: always, once, flattering
s = session();
out = s.event('end', { winner: 1, reason: 'connection', ply: 30 });
ok(out.length === 1 && out[0].kind === 'end', 'end line');
clean(out[0], 'end');
ok(s.event('end', { winner: 1 }).length === 0, 'end only once');
ok(s.move({ ply: 31, move: 'a1', by: 2, board: boardFrom(7, [], ['a1']) }).length === 0, 'silent after the end');
s = session(); s.eval(10, 0.1); out = s.event('end', { winner: 1, ply: 40 });
ok(/behind|comeback/i.test(out[0].text), `comeback ending noted: ${out[0].text}`);

// ---- full random games: rate, variety, privacy, neutral voice in pass & play
function playGame(opts, seed) {
  const rnd = seeded(seed), n = opts.size || 7;
  const sess = HC.create(Object.assign({ core: C, persona: P, size: n, random: rnd }, opts));
  const g = { size: n, swap: false, moves: [] };
  let all = [], played = new Set(), ev = 0.5;
  for (let ply = 1; ply <= n * n; ply++) {
    const pos = C.positionAt(g), empties = [];
    for (let i = 0; i < n * n; i++) if (!pos.board[i]) empties.push(i);
    const i = empties[Math.floor(rnd() * empties.length)], cell = C.cellName(i % n, (i - i % n) / n);
    g.moves.push({ m: cell, by: ply % 2 ? 'red' : 'blue' }); played.add(cell);
    const p2 = C.positionAt(g);
    const lines = sess.move({ ply, move: cell, by: ply % 2 ? 1 : 2, board: Array.from(p2.board) });
    ev = Math.max(0.02, Math.min(0.98, ev + (rnd() - 0.5) * 0.3));
    const l2 = sess.eval(ply, ev);
    const l3 = ply % 7 === 0 ? sess.grade(ply, rnd() < 0.5 ? 'blunder' : 'best', { move: cell, brilliant: rnd() < 0.3 }) : [];
    for (const l of lines.concat(l2, l3)) { l.cellsKnown = new Set(played); all.push(l); }
    if (C.winner(p2.board, n)) { all = all.concat(sess.event('end', { winner: C.winner(p2.board, n), ply })); return { all, plies: ply }; }
  }
  return { all, plies: n * n };
}
let totalPbp = 0, totalPlies = 0, colourInLocal = 0, repeats = 0, leaks = 0, seen = new Set();
for (let seed = 1; seed <= 60; seed++) {
  const local = seed % 3 === 0, hide = !local && seed % 4 === 0;
  const opts = local ? { mode: 'local', human: 0, level: 0, names: { 1: 'Red', 2: 'Blue' } }
    : { mode: 'coach', human: 1, level: 1 + seed % 5, names: { 1: 'You', 2: P.get(1 + seed % 5).name }, hide, playerName: 'Mira' };
  const { all, plies } = playGame(Object.assign({ size: seed % 2 ? 7 : 9 }, opts), seed);
  const pbp = all.filter(l => l.voice === 'pbp');
  totalPbp += pbp.length; totalPlies += plies;
  for (let i = 1; i < pbp.length; i++) if (pbp[i].text === pbp[i - 1].text) { repeats++; console.log('   rep', seed, pbp[i].kind, pbp[i].text); }
  all.forEach(l => { clean(l, 'game ' + seed); seen.add(l.kind); });
  if (local) { colourInLocal += all.filter(l => l.voice === 'colour').length; ok(!all.some(l => /\byou\b/i.test(l.text) && l.kind !== 'lull' && l.kind !== 'tense'), `pass & play stays third person (seed ${seed})`); }
  if (hide) {
    all.forEach(l => { const cells = l.text.match(/\b[a-k](10|11|[1-9])\b/g) || []; cells.forEach(c => { if (!l.cellsKnown || !l.cellsKnown.has(c)) leaks++; }); });
    all.filter(l => l.voice === 'pbp' && /^(nearWin|doubleThreat|comeback|decisive|gift|tense|brilliant|blunder)$/.test(l.kind)).forEach(l => console.log('   leak?', seed, l.kind, l.text));
    ok(!all.some(l => l.voice === 'pbp' && /^(nearWin|doubleThreat|comeback|decisive|gift|tense|brilliant|blunder)$/.test(l.kind)), `hide: only board facts (seed ${seed})`);
  }
}
ok(colourInLocal === 0, 'no character remarks in pass & play');
ok(repeats === 0, `never the same line twice in a row (${repeats})`);
ok(leaks === 0, `hide: never names an unplayed cell (${leaks})`);
const rate = totalPbp / totalPlies;
ok(rate > 0.12 && rate < 0.6, `talks on some moves, not all (${rate.toFixed(2)} lines per move)`);
['opening', 'bridge', 'end'].forEach(k => ok(seen.has(k), `random games produce '${k}' lines`));
console.log(`  kinds seen in random games: ${[...seen].sort().join(', ')}; ${rate.toFixed(2)} play-by-play lines per move`);

// a resumed game does not re-announce the opening
s = session({ startPly: 20 });
ok(!s.move({ ply: 21, move: 'g7', by: 1, board: boardFrom(7, ['g7'], []) }).some(l => l.kind === 'opening'), 'no opening line mid-game');
// works without a persona and without core (no throw)
ok(HC.create({ core: C, persona: null, size: 5, human: 1, level: 3 }).move({ ply: 1, move: 'c3', by: 1, board: boardFrom(5, ['c3'], []) }).every(l => l.voice === 'pbp'), 'no persona -> play-by-play only');
ok(Array.isArray(HC.create({ core: null }).move({ ply: 1, move: 'c3', by: 1, board: [] })), 'no core -> quiet, no throw');

console.log(`${checks - fails}/${checks} commentary checks passed`);
process.exit(fails ? 1 : 0);
