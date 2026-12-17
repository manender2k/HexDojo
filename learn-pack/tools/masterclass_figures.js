/*
 * masterclass_figures.js - every illustration of "Hex Masterclass.docx".
 * Used by build_masterclass.js. Each figure is rendered to images/masterclass/<id>.png.
 *
 * All positions come from the coordinates in source/research_notes/*.md (HexWiki / Seymour).
 * Every adjacency or bridge that a caption relies on is asserted in code below (see `check*`),
 * so a typo in a coordinate stops the build instead of producing a wrong picture.
 */
const path = require('path');
const fs = require('fs');
const hk = require('./hexkit.js');

const P = (s) => hk.parseCell(s);
const N = (c, r) => hk.cellName(c, r);

// ---------- geometry checks ----------
const checks = [];
function nbrs(cell) {
  const p = P(cell);
  return [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [-1, 1]]
    .map(([dc, dr]) => [p.c + dc, p.r + dr]).filter(([c, r]) => c >= 0 && r >= 0).map(([c, r]) => N(c, r));
}
function isAdj(a, b) { return nbrs(a).includes(b); }
function common(a, b) { return nbrs(a).filter(x => nbrs(b).includes(x)).sort(); }
function checkAdj(a, b, why) {
  if (!isAdj(a, b)) throw new Error(`CHECK FAILED: ${a} and ${b} are not adjacent (${why})`);
  checks.push(`adjacent ${a}-${b}: ${why}`);
}
function checkChain(cells, why) { for (let i = 1; i < cells.length; i++) checkAdj(cells[i - 1], cells[i], why); }
function checkBridge(a, b, cells, why) {
  const got = common(a, b), want = cells.slice().sort();
  if (isAdj(a, b) || got.join() !== want.join()) throw new Error(`CHECK FAILED: ${a}~${b} is not a bridge through ${want} (got ${got}) (${why})`);
  checks.push(`bridge ${a}~${b} via ${want.join('+')}: ${why}`);
}
function checkDisjoint(sets, why) {
  const all = sets.flat(); if (new Set(all).size !== all.length) throw new Error('CHECK FAILED: sets overlap: ' + why);
  checks.push('disjoint cell sets: ' + why);
}
function checkNoCommonCell(sets, why) {
  const inter = sets[0].filter(x => sets.every(s => s.includes(x)));
  if (inter.length) throw new Error(`CHECK FAILED: cell ${inter} lies in all sets (${why})`);
  checks.push('no cell lies in all carriers: ' + why);
}
function checkSpec(spec, id) {
  const cols = spec.cols || spec.size, rows = spec.rows || spec.size;
  const hidden = new Set(spec.hide || []);
  const seen = {};
  const inside = (cell) => { const p = P(cell); return p && p.c >= 0 && p.c < cols && p.r >= 0 && p.r < rows && !hidden.has(cell); };
  for (const col of ['red', 'blue']) for (const s of (spec[col] || [])) {
    if (!inside(s)) throw new Error(`CHECK FAILED [${id}]: stone ${s} is off the board`);
    if (seen[s]) throw new Error(`CHECK FAILED [${id}]: two stones on ${s}`);
    seen[s] = col;
  }
  for (const k of [...Object.keys(spec.marks || {}), ...Object.keys(spec.shade || {}), ...Object.keys(spec.numbers || {})])
    if (!inside(k)) throw new Error(`CHECK FAILED [${id}]: mark/shade ${k} is off the board`);
  for (const k of Object.keys(spec.numbers || {})) if (!seen[k]) throw new Error(`CHECK FAILED [${id}]: number on empty cell ${k}`);
  for (const lk of (spec.links || [])) if (!seen[lk[0]] || !seen[lk[1]]) throw new Error(`CHECK FAILED [${id}]: link end without stone ${lk}`);
}

// ---------- small helpers ----------
function rng(a, b) { // cells from a to b on one row, e.g. rng('c2','g2')
  const p = P(a), q = P(b); const out = [];
  for (let c = p.c; c <= q.c; c++) out.push(N(c, p.r));
  return out;
}
function shadeOf(map) { const o = {}; for (const colour in map) for (const c of map[colour]) o[c] = colour; return o; }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
/** play a numbered sequence on top of a base spec. seq = [['c4','b'],['d3','r'],...] */
function withMoves(base, seq, upto, startNum) {
  const s = clone(base); s.red = s.red || []; s.blue = s.blue || []; s.numbers = s.numbers || {};
  const n = upto === undefined ? seq.length : upto;
  for (let i = 0; i < n; i++) {
    const [cell, col] = seq[i];
    (col === 'r' ? s.red : s.blue).push(cell); s.numbers[cell] = (startNum || 1) + i; s.last = cell;
  }
  return s;
}
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function wrap(text, maxChars) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > maxChars) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w; }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

/**
 * Compose panels into one SVG. panels = [{spec, label, tone}] ; tone: 'bad' | 'good' | undefined.
 * All boards keep the same cell size, so stones look the same in every panel.
 */
function compose(id, panels, opt) {
  opt = opt || {};
  const perRow = opt.perRow || panels.length;
  const gap = 34, margin = 18, fsz = 23, lh = 29, minW = opt.minW || 330;
  const items = panels.map((p, i) => {
    checkSpec(p.spec, id + '#' + (i + 1));
    const svg = hk.renderSVG(Object.assign({}, p.spec, { title: undefined, caption: undefined }));
    const m = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
    const w = +m[1], h = +m[2];
    const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace('<rect width="100%" height="100%" fill="#ffffff"/>', '');
    const boxW = Math.max(w, minW);
    const lines = p.label ? wrap(p.label, Math.floor(boxW / (fsz * 0.52))) : [];
    return { w, h, inner, boxW, lines, tone: p.tone };
  });
  const rows = []; for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
  const rowDims = rows.map(r => ({
    w: r.reduce((a, it) => a + it.boxW, 0) + gap * (r.length - 1),
    labH: Math.max(...r.map(it => it.lines.length)) * lh + (r.some(it => it.lines.length) ? 14 : 0),
    h: Math.max(...r.map(it => it.h))
  }));
  const W = Math.max(...rowDims.map(d => d.w)) + margin * 2;
  const H = rowDims.reduce((a, d) => a + d.labH + d.h, 0) + margin * 2 + 14 * (rows.length - 1);
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif"><rect width="100%" height="100%" fill="#ffffff"/>`;
  let y = margin;
  rows.forEach((r, ri) => {
    const d = rowDims[ri]; let x = (W - d.w) / 2;
    for (const it of r) {
      const colour = it.tone === 'bad' ? '#b3261e' : it.tone === 'good' ? '#1b7a3d' : '#22201c';
      if (it.tone) o += `<rect x="${x}" y="${y}" width="${it.boxW}" height="${d.labH + d.h}" rx="14" fill="${it.tone === 'bad' ? '#fdf3f2' : '#f1f9f3'}" stroke="${colour}" stroke-width="2.5"/>`;
      it.lines.forEach((ln, k) => { o += `<text x="${x + it.boxW / 2}" y="${y + 28 + k * lh}" text-anchor="middle" font-size="${fsz}" font-weight="bold" fill="${colour}">${esc(ln)}</text>`; });
      o += `<g transform="translate(${(x + (it.boxW - it.w) / 2).toFixed(1)},${(y + d.labH + (d.h - it.h)).toFixed(1)})">${it.inner}</g>`;
      x += it.boxW + gap;
    }
    y += d.labH + d.h + 14;
  });
  return { svg: o + '</svg>', W, H };
}

// ======================================================================
//                               FIGURES
// ======================================================================
const FIG = {}; // id -> {panels, opt} or {raw}
const fig = (id, panels, opt) => { FIG[id] = { panels: Array.isArray(panels) ? panels : [{ spec: panels }], opt }; };
const rawfig = (id, f) => { FIG[id] = { raw: f }; };

// ---- 1. the board ----
const DIAG = ['a11', 'b10', 'c9', 'd8', 'e7', 'f6', 'g5', 'h4', 'i3', 'j2', 'k1'];
checkChain(DIAG, 'short diagonal a11..k1');
fig('board', {
  size: 11, shade: Object.assign(shadeOf({ yellow: DIAG, pink: ['a1', 'k11'] }), { f6: 'orange', k1: 'green', a11: 'green' }),
  marks: { a1: 'A', k11: 'A', k1: 'O', a11: 'O', f6: '+' }
});
fig('neighbours', {
  cols: 5, rows: 5, red: ['c3'],
  shade: shadeOf({ yellow: ['b3', 'd3', 'c2', 'd2', 'c4', 'b4'] }),
  marks: { b3: 'b3', d3: 'd3', c2: 'c2', d2: 'd2', c4: 'c4', b4: 'b4' }
});
if (nbrs('c3').slice().sort().join() !== ['b3', 'd3', 'c2', 'd2', 'c4', 'b4'].sort().join()) throw new Error('neighbour rule broken');

// a full 5x5 board (deterministic pseudo-random fill) - exactly one side connects
rawfig('nodraw', () => {
  const n = 5; let seed = 20261217; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const idx = [...Array(n * n).keys()]; for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const board = new Int8Array(n * n); idx.forEach((v, k) => { board[v] = k < 13 ? 1 : 2; });
  const rw = hk.redWins(board, n), bw = hk.blueWins(board, n);
  if (rw === bw) throw new Error('CHECK FAILED: a full board must have exactly one winner');
  const col = rw ? 1 : 2;
  // breadth-first search for one winning chain
  const prev = new Int32Array(n * n).fill(-2); const q = [];
  for (let i = 0; i < n; i++) { const s0 = col === 1 ? i : i * n; if (board[s0] === col) { prev[s0] = -1; q.push(s0); } }
  let end = -1;
  while (q.length) {
    const v = q.shift(); const c = v % n, r = (v - c) / n;
    if (col === 1 ? r === n - 1 : c === n - 1) { end = v; break; }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [-1, 1]]) {
      const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue;
      const j = rr * n + cc; if (prev[j] === -2 && board[j] === col) { prev[j] = v; q.push(j); }
    }
  }
  const chain = []; for (let v = end; v >= 0; v = prev[v]) chain.push(N(v % n, (v - v % n) / n));
  const spec = { size: n, red: [], blue: [], shade: shadeOf({ yellow: chain }) };
  for (let i = 0; i < n * n; i++) (board[i] === 1 ? spec.red : spec.blue).push(N(i % n, (i - i % n) / n));
  const out = compose('nodraw', [{ spec }]); out.winner = rw ? 'Red' : 'Blue'; out.chain = chain.reverse();
  return out;
});

// ---- 2. openings ----
fig('noswap', { size: 11, red: ['f6'], shade: Object.assign(shadeOf({ yellow: DIAG.filter(c => c !== 'f6') }), { d5: 'green' }), marks: { d5: 'd5' }, last: 'f6' });

const TOPZ = ['b1', 'c1', 'd1', 'e1', 'b2', 'c2', 'd2', 'b3'], BOTZ = ['d3', 'b4', 'c4', 'd4', 'a5', 'b5', 'c5', 'd5'];
checkDisjoint([TOPZ, BOTZ], '5x5 centre opening: top and bottom ziggurats share no cell');
checkAdj('c3', 'b4', '5x5: c3 steps down-left to b4'); checkBridge('c3', 'd4', ['d3', 'c4'], '5x5: c3 bridges to d4');
checkAdj('c3', 'd2', '5x5: c3 steps up-right to d2'); checkBridge('c3', 'b2', ['b3', 'c2'], '5x5: c3 bridges to b2');
fig('centre5', { size: 5, red: ['c3'], shade: shadeOf({ sky: TOPZ, green: BOTZ }) });

const LONG7 = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7'];
fig('swapmech', [
  { spec: { size: 7, red: ['c2'], last: 'c2', shade: shadeOf({ grey: LONG7 }) }, label: '1. Red opens at c2' },
  { spec: { size: 7, blue: ['b3'], last: 'b3', shade: shadeOf({ grey: LONG7 }), marks: { c2: 'o' } }, label: '2. Blue says "swap": the stone becomes Blue at b3' }
]);

const centreBlock = []; for (let r = 4; r <= 8; r++) for (const c of 'defgh') centreBlock.push(c + r);
fig('swapmap', {
  size: 11,
  shade: shadeOf({ grey: [...rng('c1', 'j1'), ...rng('b11', 'k11')], pink: ['a1', 'b1'], orange: centreBlock, green: ['c2', 'a3', 'i2', 'a11'] }),
  marks: { a1: 'x', b1: 'x', c2: 'c2', a3: 'a3', i2: 'i2', a11: 'a11', f6: 'S' }
});

fig('corners', {
  size: 11,
  shade: shadeOf({ green: ['h4', 'd8'], yellow: ['g5', 'e7'], sky: ['e4', 'd5', 'g8', 'h7'] }),
  marks: { h4: '4-4', d8: '4-4', g5: '5-5', e7: '5-5', e4: '5-4', d5: '5-4', g8: '5-4', h7: '5-4' }
});

// ---- 3. the bridge ----
checkBridge('b2', 'c3', ['c2', 'b3'], 'the basic bridge');
checkChain(['b2', 'b3', 'c3'], 'bridge restored through b3');
const BR = { cols: 4, rows: 4, red: ['b2', 'c3'] };
fig('bridge', Object.assign({}, BR, { shade: shadeOf({ yellow: ['c2', 'b3'] }), marks: { c2: '*', b3: '*' }, links: [['b2', 'c3', 'red']] }));
fig('bridge_intrusion', [
  { spec: Object.assign({}, BR, { shade: shadeOf({ yellow: ['c2', 'b3'] }), links: [['b2', 'c3', 'red']] }), label: '1. A bridge: two shared empty cells' },
  { spec: Object.assign({}, BR, { blue: ['c2'], numbers: { c2: 1 }, last: 'c2', shade: shadeOf({ yellow: ['b3'] }), marks: { b3: '?' } }), label: '2. Blue intrudes at c2' },
  { spec: Object.assign({}, BR, { red: ['b2', 'c3', 'b3'], blue: ['c2'], numbers: { c2: 1, b3: 2 }, last: 'b3' }), label: '3. Red takes the other cell: solid' }
]);
checkChain(['e1', 'e2', 'd3'], 'adjacent chain'); checkBridge('e2', 'd4', ['e3', 'd3'], 'bridge chain'); checkBridge('d4', 'c6', ['d5', 'c5'], 'bridge chain');
fig('bridge_speed', [
  { spec: { size: 7, red: ['e1', 'e2', 'd3'], numbers: { e1: 1, e2: 2, d3: 3 } }, label: 'Three adjacent stones: 3 rows covered' },
  { spec: { size: 7, red: ['e2', 'd4', 'c6'], numbers: { e2: 1, d4: 2, c6: 3 }, links: [['e2', 'd4', 'red'], ['d4', 'c6', 'red']], shade: shadeOf({ yellow: ['e3', 'd3', 'd5', 'c5'] }) }, label: 'Three bridged stones: rows 2 to 6 covered' }
]);
checkBridge('c2', 'd3', ['d2', 'c3'], 'U-turn first bridge'); checkBridge('d3', 'b4', ['c3', 'c4'], 'U-turn second bridge');
const UT = { cols: 5, rows: 5, red: ['c2', 'd3', 'b4'], blue: ['b3'] };
fig('uturn', [
  { spec: Object.assign({}, UT, { links: [['c2', 'd3', 'red'], ['d3', 'b4', 'red']], shade: shadeOf({ yellow: ['d2', 'c4'], pink: ['c3'] }), marks: { c3: 'x' } }), label: 'Two bridges that both need c3 (x)' },
  { spec: withMoves(UT, [['c3', 'b'], ['d2', 'r'], ['c4', 'b']]), label: 'Blue 1 at c3: Red saves one bridge (2), Blue cuts the other (3)' }
]);

// ---- 4. edge templates ----
checkAdj('b1', 'a2', 'template II'); checkAdj('b1', 'b2', 'template II');
const T2 = { cols: 4, rows: 2, edges: { bottom: 'red' }, red: ['b1'] };
fig('template2', [
  { spec: Object.assign({}, T2, { shade: shadeOf({ yellow: ['a2', 'b2'] }), marks: { a2: '*', b2: '*' } }), label: 'Second row: two free cells below' },
  { spec: Object.assign({}, T2, { blue: ['a2'], red: ['b1', 'b2'], numbers: { a2: 1, b2: 2 }, last: 'b2' }), label: 'Blue takes one, Red takes the other' }
]);
const ZA = ['b2', 'a3', 'b3'], ZB = ['d1', 'c2', 'd2', 'c3', 'd3'];
checkAdj('c1', 'b2', 'ziggurat route A'); checkAdj('b2', 'a3', 'ziggurat route A'); checkAdj('b2', 'b3', 'ziggurat route A');
checkBridge('c1', 'd2', ['d1', 'c2'], 'ziggurat route B'); checkAdj('d2', 'c3', 'ziggurat route B'); checkAdj('d2', 'd3', 'ziggurat route B');
checkDisjoint([ZA, ZB], 'ziggurat: the two routes share no cell');
const ZG = { cols: 4, rows: 3, edges: { bottom: 'red' }, red: ['c1'] };
fig('ziggurat', Object.assign({}, ZG, { shade: shadeOf({ green: ZA, sky: ZB, grey: ['a1', 'b1', 'a2'] }), marks: { b2: 'A', d2: 'B' } }));
fig('ziggurat_defence', [
  { spec: Object.assign({}, ZG, { blue: ['b2'], red: ['c1', 'd2'], numbers: { b2: 1, d2: 2 }, last: 'd2', links: [['c1', 'd2', 'red']], shade: shadeOf({ sky: ['d1', 'c2', 'c3', 'd3'], grey: ['a1', 'b1', 'a2'] }) }), label: 'Blue blocks route A, Red takes route B' },
  { spec: Object.assign({}, ZG, { blue: ['d2'], red: ['c1', 'b2'], numbers: { d2: 1, b2: 2 }, last: 'b2', shade: shadeOf({ green: ['a3', 'b3'], grey: ['a1', 'b1', 'a2'] }) }), label: 'Blue blocks route B, Red takes route A' }
]);
const C4 = ['f1', ...rng('c2', 'g2'), ...rng('b3', 'g3'), ...rng('a4', 'g4')];
const NOT4 = ['a1', 'b1', 'c1', 'd1', 'g1', 'a2', 'b2', 'a3'];
if (C4.length !== 19) throw new Error('IV1a should have 19 empty carrier cells');
const T4 = { cols: 7, rows: 4, edges: { bottom: 'red' }, red: ['e1'] };
fig('template4', Object.assign({}, T4, { shade: shadeOf({ yellow: C4, grey: NOT4 }) }));
const T4A = ['c2', ...rng('b3', 'd3'), ...rng('a4', 'd4')];           // ziggurat under d2
const T4B = ['f1', 'e2', 'g2', ...rng('e3', 'g3'), ...rng('d4', 'g4')]; // bridge to f2 + ziggurat under f2
const T4C = ['d2', 'f2', ...rng('c3', 'f3'), 'b4', 'c4', 'e4', 'f4'];  // template III1b under e2
checkAdj('e1', 'd2', 'IV1a threat 1'); checkBridge('e1', 'f2', ['f1', 'e2'], 'IV1a threat 2'); checkAdj('e1', 'e2', 'IV1a threat 3');
checkNoCommonCell([[...T4A, 'd2'], [...T4B, 'f2'], [...T4C, 'e2']], 'IV1a three threats');
for (const s of [T4A, T4B, T4C]) for (const c of s) if (!C4.includes(c)) throw new Error('IV1a threat cell outside carrier: ' + c);
fig('template4_threats', [
  { spec: Object.assign({}, T4, { red: ['e1', 'd2'], numbers: { d2: 'A' }, shade: shadeOf({ green: T4A, grey: NOT4 }) }), label: 'Threat A: step to d2, ziggurat below' },
  { spec: Object.assign({}, T4, { red: ['e1', 'f2'], numbers: { f2: 'B' }, links: [['e1', 'f2', 'red']], shade: shadeOf({ sky: T4B, grey: NOT4 }) }), label: 'Threat B: bridge to f2, ziggurat below' },
  { spec: Object.assign({}, T4, { red: ['e1', 'e2'], numbers: { e2: 'C' }, shade: shadeOf({ purple: T4C, grey: NOT4 }) }), label: 'Threat C: step to e2, template III1b below' }
], { perRow: 1 });
fig('template_widths', [
  { spec: { cols: 2, rows: 2, edges: { bottom: 'red' }, red: ['b1'], shade: shadeOf({ yellow: ['a2', 'b2'], grey: ['a1'] }), coords: false }, label: 'Row 2: 2 edge cells' },
  { spec: { cols: 4, rows: 3, edges: { bottom: 'red' }, red: ['c1'], shade: shadeOf({ yellow: [...ZA, ...ZB], grey: ['a1', 'b1', 'a2'] }), coords: false }, label: 'Row 3 (ziggurat): 4 edge cells' },
  { spec: Object.assign({}, T4, { shade: shadeOf({ yellow: C4, grey: NOT4 }), coords: false }), label: 'Row 4: 7 edge cells' }
], { minW: 250 });

// intrusions into a ziggurat (HexWiki Intrusion): Blue a3, Red c2; bottom = Red edge, right = Blue edge
const ZI = { cols: 6, rows: 4, edges: { bottom: 'red', right: 'blue' }, red: ['c2'], blue: ['a3'] };
checkBridge('c2', 'b4', ['c3', 'b3'], 'ziggurat intrusion: Red answers d3 with b4');
fig('intrusion_map', [
  { spec: Object.assign({}, ZI, { shade: shadeOf({ green: ['d3'], yellow: ['b4', 'd2'], pink: ['d4', 'c3'] }), marks: { d3: 'A', b4: 'B', d2: 'B', d4: 'x', c3: 'x' } }), label: 'Where should Blue intrude?' },
  { spec: Object.assign({}, ZI, { blue: ['a3', 'd3'], red: ['c2', 'b4'], numbers: { d3: 1, b4: 2 }, last: 'b4', links: [['c2', 'b4', 'red']] }), label: 'Best: outside at d3 (1). Red reconnects at b4 (2); Blue keeps a useful stone' }
]);
// forcing move that breaks a ziggurat (HexWiki Forcing move), 5x5 board
checkChain(['a3', 'b2', 'c1'], 'forcing-move position: Blue chain');
if (common('c3', 'b2').filter(x => x !== 'b3').join() !== 'c2') throw new Error('forcing: c2 must be the only link c3-b2');
checks.push('forcing-move position: with Red on b3, c2 is the only cell joining Blue c3 to Blue b2');
const FM = { size: 5, blue: ['a3', 'b2', 'c1', 'c3'], red: ['a5', 'a4', 'b3', 'd5'] };
fig('forcing', [
  { spec: Object.assign({}, FM, { shade: shadeOf({ sky: ['d2', 'd3', 'd4', 'c4', 'e1', 'e2', 'e3', 'e4'] }) }), label: 'Blue c3 owns a ziggurat to the right edge' },
  { spec: withMoves(FM, [['d2', 'r'], ['c2', 'b'], ['e3', 'r']]), label: 'Red 1 intrudes AND threatens c2. Blue 2 must answer; Red 3 breaks in' }
]);

// ---- 5. ladders ----
const LAD = { cols: 10, rows: 4, edges: { bottom: 'red' }, red: ['d1', 'd2', 'j3'], blue: ['c2', 'e2'] };
const LSEQ = [['c4', 'b'], ['d3', 'r'], ['d4', 'b'], ['e3', 'r'], ['e4', 'b'], ['f3', 'r'], ['f4', 'b'], ['g3', 'r'], ['g4', 'b'], ['h3', 'r'], ['h4', 'b'], ['i3', 'r']];
checkChain(['d1', 'd2', 'd3', 'e3', 'f3', 'g3', 'h3', 'i3', 'j3'], 'ladder chain reaches the escape stone');
checkAdj('i3', 'i4', 'ladder arrival'); checkAdj('j3', 'i4', 'ladder arrival'); checkAdj('j3', 'j4', 'ladder arrival');
fig('ladder_frames', [
  { spec: Object.assign(withMoves(LAD, LSEQ, 2), { shade: shadeOf({ green: ['j3'] }) }), label: 'Frame 1. Blue blocks underneath (1), Red steps sideways (2)' },
  { spec: Object.assign(withMoves(LAD, LSEQ, 8), { shade: shadeOf({ green: ['j3'] }) }), label: 'Frame 2. Every Red push forces the next Blue block' },
  { spec: Object.assign(withMoves(LAD, LSEQ, 12), { shade: shadeOf({ green: ['j3'], yellow: ['i4', 'j4'] }), marks: { i4: '*', j4: '*' } }), label: 'Frame 3. Red 12 touches the escape stone j3: two edge cells (*), Blue can take only one' }
], { perRow: 1 });
const LAD0 = Object.assign({}, LAD, { red: ['d1', 'd2'] });
fig('ladder_noescape', [{ spec: Object.assign(withMoves(LAD0, LSEQ, 11), { marks: { i3: '?', j3: '?' } }), label: 'Same ladder, no escape stone: Red has built Blue a wall' }]);

const BN = { cols: 7, rows: 4, edges: { bottom: 'red' }, red: ['e1', 'e2'], blue: ['d2', 'f2', 'd4'] };
checkAdj('e2', 'd3', 'bottleneck'); checkAdj('e2', 'e3', 'bottleneck');
fig('bottleneck', [
  { spec: withMoves(BN, [['d3', 'r'], ['c4', 'b'], ['c3', 'r'], ['b4', 'b']]), label: 'Red goes left: a ladder to the left' },
  { spec: withMoves(BN, [['e3', 'r'], ['e4', 'b'], ['f3', 'r'], ['f4', 'b']]), label: 'Red goes right: a ladder to the right' }
]);

const FK = { size: 7, red: ['a2', 'a3', 'a4', 'a5', 'f2', 'g2'], blue: ['b2', 'c3', 'e4', 'b5', 'd5', 'g6'] };
const FSEQ = [['a6', 'r'], ['a7', 'b'], ['b6', 'r'], ['b7', 'b'], ['c6', 'r'], ['c7', 'b']];
checkChain(['a2', 'a3', 'a4', 'a5', 'a6', 'b6', 'c6', 'd6', 'e6'], 'fork: ladder chain joins e6 through d6');
checkBridge('e6', 'f4', ['e5', 'f5'], 'fork: e6 bridges up to f4'); checkBridge('f4', 'g2', ['f3', 'g3'], 'fork: f4 bridges to g2');
checkAdj('e6', 'e7', 'fork: e6 to the edge'); checkAdj('e6', 'd7', 'fork: e6 to the edge');
fig('fork_start', Object.assign({}, FK, { shade: shadeOf({ yellow: ['a6'] }), marks: { a6: '?' } }));
fig('fork_pair', [
  { spec: withMoves(withMoves(FK, FSEQ), [['d6', 'r'], ['d7', 'b'], ['e6', 'r'], ['e7', 'b']], undefined, 7), label: 'Wrong: keep pushing (7, 9). The ladder runs into Blue g6', tone: 'bad' },
  { spec: Object.assign(withMoves(withMoves(FK, FSEQ), [['e6', 'r']], undefined, 7), { shade: shadeOf({ yellow: ['d6', 'f4'] }), marks: { d6: 'A', f4: 'B' } }), label: 'Right: 7 at e6 skips a cell and threatens both A and B', tone: 'good' }
]);

const TOM = { cols: 7, rows: 5, edges: { bottom: 'red' }, hide: ['a1', 'a2', 'b1', 'f1', 'g1', 'g2'], red: ['b2', 'a3', 'a4'], blue: ['b3', 'a5'] };
checkChain(['b2', 'a3', 'a4'], "Tom's move: Red's left chain"); checkBridge('c2', 'd3', ['d2', 'c3'], "Tom's move: c2 would bridge to d3"); checkAdj('b2', 'c2', "Tom's move");
checkAdj('a4', 'b4', "Tom's move: ladder push"); checkAdj('d3', 'c4', "Tom's move: d3 backs up the ladder"); checkAdj('d3', 'e2', "Tom's move: e2 joins d3");
checkAdj('c3', 'd3', "Tom's move: c3 joins d3"); checkAdj('c3', 'b4', "Tom's move: c3 joins b4");
fig('toms_move', [
  { spec: Object.assign({}, TOM, { shade: shadeOf({ yellow: ['d3'] }), marks: { d3: 'T' } }), label: "1. Two ladders, no escape. Tom's move is T (d3)" },
  { spec: Object.assign({}, TOM, { red: [...TOM.red, 'd3'], numbers: { d3: 1 }, last: 'd3', shade: shadeOf({ green: ['c2'], sky: ['b4', 'c4'] }), marks: { c2: 'A', b4: 'B', c4: 'B' } }), label: '2. It threatens A (c2) and supports the ladder B (b4, then c4)' },
  { spec: Object.assign(withMoves(TOM, [['d3', 'r'], ['c4', 'b'], ['b4', 'r'], ['b5', 'b'], ['e2', 'r']]), { shade: shadeOf({ yellow: ['d1', 'c3'] }), marks: { d1: '*', c3: '*' } }), label: "3. Blue's only real try (2) fails: 3, 4, then 5 at e2" }
], { perRow: 2 });

// ---- 6. blocking ----
const BL = { cols: 8, rows: 6, edges: { bottom: 'red' }, red: ['g1'] };
checkAdj('g1', 'g2', 'adjacent block cell'); checkBridge('g1', 'f3', ['g2', 'f2'], 'near block = bridge cell below g1');
fig('three_blocks', [
  { spec: Object.assign({}, BL, { blue: ['g2'], last: 'g2' }), label: 'Adjacent block (g2)', tone: 'bad' },
  { spec: Object.assign({}, BL, { blue: ['f3'], last: 'f3' }), label: 'Near block (f3)' },
  { spec: Object.assign({}, BL, { blue: ['f4'], last: 'f4' }), label: 'Far block (f4)' }
]);
const WALK = [['g2', 'b'], ['f2', 'r'], ['f3', 'b'], ['e3', 'r'], ['d4', 'b'], ['e4', 'r'], ['d5', 'b'], ['e5', 'r'], ['d6', 'b'], ['e6', 'r']];
checkChain(['g1', 'f2', 'e3', 'e4', 'e5', 'e6'], 'adjacent block: Red walks around to the edge row');
fig('adjacent_fails', [{ spec: withMoves(BL, WALK), label: 'Blue keeps leaning on the head (1, 3, 5, 7, 9). Red just walks around and arrives' }]);

const CB = { size: 11, red: ['h1', 'h2', 'h3', 'g4', 'g5', 'g6'] };
checkChain(CB.red, 'classic-block position: Red chain');
checkAdj('g6', 'g7', 'classic block: g7 is adjacent to the head'); checkBridge('g6', 'f8', ['g7', 'f7'], 'classic block: f8 is the bridge cell');
checkBridge('g6', 'h7', ['h6', 'g7'], 'classic block: h7 bridges at an angle'); checkBridge('g6', 'e7', ['f6', 'f7'], 'classic block: e7 bridges the other way');
checkAdj('f7', 'f8', 'adjacent block fails'); checkAdj('g6', 'f7', 'adjacent block fails');
fig('classic_block', [
  { spec: Object.assign({}, CB, { shade: shadeOf({ pink: ['g7'], yellow: ['f8'], green: ['f9', 'e9'] }), marks: { g7: 'A', f8: 'N', f9: 'C', e9: 'C' } }), label: 'Three places to block the head at g6: A adjacent, N near, C classic' },
  { spec: withMoves(CB, [['g7', 'b'], ['f7', 'r'], ['e8', 'b'], ['f8', 'r']]), label: 'A fails: Red steps round every time', tone: 'bad' },
  { spec: Object.assign(withMoves(CB, [['f8', 'b'], ['h7', 'r']]), { links: [['g6', 'h7', 'red']], shade: shadeOf({ yellow: ['h8', 'g9'] }), marks: { h8: '*', g9: '*' } }), label: 'N is better, but Red bridges round at an angle (2). Blue must answer at one of the * cells' },
  { spec: Object.assign({}, CB, { blue: ['f9'], last: 'f9', shade: shadeOf({ redtint: ['f8', 'h7', 'e7'], bluetint: ['e9', 'h8', 'd8'] }), marks: { f8: 'a', h7: 'b', e7: 'c', e9: 'A', h8: 'B', d8: 'C' } }), label: 'C works: whatever Red tries (a, b, c) Blue has the matching reply (A, B, C)', tone: 'good' }
], { perRow: 2 });
checkBridge('g1', 'e2', ['f1', 'f2'], 'near-then-adjacent: Red answers f3 with e2'); checkAdj('e2', 'd3', 'near-then-adjacent'); checkAdj('e2', 'e3', 'near-then-adjacent');
checkBridge('e3', 'd5', ['e4', 'd4'], 'near-then-adjacent: d5 is the bridge cell under e3'); checkBridge('f2', 'e4', ['f3', 'e3'], 'adjacent-then-near: e4 is the bridge cell under f2');
fig('block_combos', [
  { spec: withMoves(BL, [['f3', 'b'], ['e2', 'r'], ['d3', 'b'], ['e3', 'r'], ['d5', 'b']]), label: 'Near, then adjacent: Red is squeezed into a bottleneck and only gets ladders' },
  { spec: withMoves(BL, [['g2', 'b'], ['f2', 'r'], ['e4', 'b']]), label: 'Adjacent, then near: a one-sided bottleneck' }
]);

// ---- 7. weakest link, minimaxing, intrusions, dead cells ----
const WL = { size: 11, red: ['h2', 'g4', 'e8', 'd10'], blue: ['b5', 'c6', 'h5', 'i6'] };
checkBridge('h2', 'g4', ['h3', 'g3'], 'weakest link'); checkBridge('e8', 'd10', ['e9', 'd9'], 'weakest link');
checkBridge('b5', 'c6', ['c5', 'b6'], 'weakest link'); checkBridge('h5', 'i6', ['i5', 'h6'], 'weakest link');
checkBridge('g4', 'f6', ['g5', 'f5'], 'weakest link: Red f6 bridges to g4'); checkBridge('f6', 'e8', ['f7', 'e7'], 'weakest link: Red f6 bridges to e8');
checkBridge('f6', 'h5', ['g5', 'g6'], 'weakest link: Blue f6 bridges to h5');
checkAdj('h2', 'h1', 'h2 to top edge'); checkAdj('h2', 'i1', 'h2 to top edge'); checkAdj('d10', 'd11', 'd10 to bottom edge'); checkAdj('d10', 'c11', 'd10 to bottom edge');
const WLlinks = [['h2', 'g4', 'red'], ['e8', 'd10', 'red'], ['b5', 'c6', 'blue'], ['h5', 'i6', 'blue']];
fig('weakest_link', Object.assign({}, WL, { links: WLlinks, shade: shadeOf({ yellow: ['f6'] }), marks: { f6: '*' } }));
fig('weakest_link_pair', [
  { spec: Object.assign({}, WL, { red: [...WL.red, 'f6'], last: 'f6', links: [...WLlinks, ['g4', 'f6', 'red'], ['f6', 'e8', 'red']], shade: shadeOf({ green: ['h1', 'i1', 'd11', 'c11'] }) }), label: 'Red plays f6: one chain of bridges from top to bottom' },
  { spec: Object.assign({}, WL, { blue: [...WL.blue, 'f6'], last: 'f6', links: [...WLlinks, ['f6', 'h5', 'blue']] }), label: 'Blue plays f6: Red is cut in two and Blue links up' }
]);

const MM = { cols: 5, rows: 5, edges: { bottom: 'red', left: 'blue' }, red: ['c3'], blue: ['d4'] };
checkBridge('c3', 'b5', ['c4', 'b4'], 'minimaxing: reply 1'); checkAdj('c3', 'b4', 'minimaxing: reply 2'); checkAdj('c3', 'b3', 'minimaxing: reply 3');
const III2A = ['a4', 'b4', 'c4', 'a5', 'b5', 'c5'];
fig('minimax', [
  { spec: Object.assign({}, MM, { last: 'd4', shade: shadeOf({ pink: ['b5'], yellow: ['b4'], green: ['b3'] }), marks: { b5: '1', b4: '2', b3: '3' } }), label: 'Blue has intruded at d4. Three ways to stay connected' },
  { spec: Object.assign({}, MM, { red: ['c3', 'b3'], last: 'b3', shade: shadeOf({ green: III2A }) }), label: 'Best is 3 (b3): still connected through the shaded cells, and stronger towards the top' }
]);
fig('minimax_pair', [
  { spec: Object.assign({}, MM, { red: ['c3', 'b5'], numbers: { d4: 1, b5: 2 }, last: 'b5', shade: shadeOf({ pink: ['b4'] }), marks: { b4: 'e' } }), label: 'Wrong: the most direct reconnection. Blue later gets e (b4) for free', tone: 'bad' },
  { spec: Object.assign({}, MM, { red: ['c3', 'b3'], numbers: { d4: 1, b3: 2 }, last: 'b3', shade: shadeOf({ green: III2A }) }), label: 'Right: connected, and the new stone faces the centre', tone: 'good' }
]);

checkBridge('c1', 'b3', ['b2', 'c2'], 'bolstered bridge c1~b3 (b1 is the extra stone)');
checkAdj('a2', 'a3', 'bad intrusion: the two cells left to the Blue stone touch each other');
const BI = { cols: 4, rows: 3, red: ['b1', 'c1', 'b3'] };
fig('intrusion_pair', [
  { spec: Object.assign({}, BI, { blue: ['b2'], red: [...BI.red, 'c2'], numbers: { b2: 1, c2: 2 }, last: 'c2', shade: shadeOf({ grey: ['a2', 'a3'] }) }), label: 'Wrong side: after Red 2 the Blue stone is dead (only two touching cells left)', tone: 'bad' },
  { spec: Object.assign({}, BI, { blue: ['c2'], red: [...BI.red, 'b2'], numbers: { c2: 1, b2: 2 }, last: 'b2', shade: shadeOf({ sky: ['d1', 'd2', 'c3'] }) }), label: 'Right side: the Blue stone stays alive and faces open space', tone: 'good' }
]);

const UTR = { size: 7, red: ['c5', 'd7', 'f7'], blue: ['b5', 'c4', 'd4', 'd5', 'e7'] };
(function () {
  const occ = new Set([...UTR.red, ...UTR.blue]);
  const freeC5 = nbrs('c5').filter(x => !occ.has(x)).sort(); const freeE7 = nbrs('e7').filter(x => !occ.has(x) && P(x).r < 7).sort();
  if (freeC5.join() !== 'b6,c6' || freeE7.join() !== 'e6,f6') throw new Error('useless triangle cells wrong: ' + freeC5 + ' / ' + freeE7);
  checkAdj('b6', 'c6', 'useless triangle under Red c5'); checkAdj('e6', 'f6', 'useless triangle above Blue e7');
})();
fig('useless_triangle', Object.assign({}, UTR, { shade: shadeOf({ grey: ['b6', 'c6', 'e6', 'f6'] }), marks: { c5: 'x', e7: 'x', b6: '-', c6: '-', e6: '-', f6: '-' } }));

checkBridge('d1', 'c3', ['d2', 'c2'], 'safe chain'); checkBridge('c3', 'b5', ['c4', 'b4'], 'safe chain');
fig('bridge_safe_pair', [
  { spec: Object.assign({}, UT, { links: [['c2', 'd3', 'red'], ['d3', 'b4', 'red']], shade: shadeOf({ pink: ['c3'] }), marks: { c3: 'x' } }), label: 'Wrong: two bridges that share a cell. One Blue stone at x breaks one of them', tone: 'bad' },
  { spec: { cols: 5, rows: 5, red: ['d1', 'c3', 'b5'], links: [['d1', 'c3', 'red'], ['c3', 'b5', 'red']], shade: shadeOf({ yellow: ['d2', 'c2', 'c4', 'b4'] }) }, label: 'Right: each bridge has its own two cells. Blue cannot break both', tone: 'good' }
]);
fig('block_pair', [
  { spec: withMoves(CB, [['g7', 'b'], ['f7', 'r'], ['e8', 'b'], ['f8', 'r']]), label: 'Wrong: lean on the head of the chain. Red walks round', tone: 'bad' },
  { spec: Object.assign({}, CB, { blue: ['f9'], numbers: { f9: 1 }, last: 'f9', shade: shadeOf({ bluetint: ['e9', 'h8', 'd8'] }) }), label: 'Right: block at a distance (f9), keeping a reply ready on the shaded cells', tone: 'good' }
]);

// ---- 8. cheat-sheet strip ----
fig('cheat_strip', [
  { spec: Object.assign({}, BR, { shade: shadeOf({ yellow: ['c2', 'b3'] }), links: [['b2', 'c3', 'red']], coords: false }), label: 'BRIDGE: they take one, you take the other' },
  { spec: { cols: 4, rows: 3, edges: { bottom: 'red' }, red: ['c1'], shade: shadeOf({ green: ZA, sky: ZB, grey: ['a1', 'b1', 'a2'] }), coords: false }, label: 'ZIGGURAT: row 3 is already home' },
  { spec: Object.assign({}, BL, { shade: shadeOf({ pink: ['g2'], yellow: ['f3'], green: ['f4'] }), marks: { g2: 'no', f3: 'ok', f4: 'yes' }, coords: false }), label: 'BLOCK: from a distance, not adjacent' },
  { spec: Object.assign(withMoves(LAD, LSEQ, 12), { shade: shadeOf({ green: ['j3'], yellow: ['i4', 'j4'] }), coords: false }), label: 'LADDER: only push if an escape stone (green) is waiting' }
], { perRow: 3 });

// ---- 9. puzzles (Q) and answers (A) ----
const PUZ = [];
function puzzle(n, title, task, qspec, answer, aspec, explain) {
  fig('q' + n, [{ spec: qspec }]); fig('a' + n, [{ spec: aspec }]);
  PUZ.push({ n, title, task, answer, explain });
}
puzzle(1, 'The intruder', 'Blue has just played c2 between your two stones. Red to play.',
  Object.assign({}, BR, { blue: ['c2'], last: 'c2' }), 'b3',
  Object.assign({}, BR, { red: ['b2', 'c3', 'b3'], blue: ['c2'], numbers: { b3: 1 }, last: 'b3' }),
  'A bridge has two shared cells. Blue took one, so you take the other and the two stones are solidly joined. This reply should become a reflex.');
checkAdj('b4', 'a5', 'puzzle 2'); checkAdj('b4', 'b5', 'puzzle 2');
puzzle(2, 'Centre of a 5x5 board', 'Red owns c3. Blue has just played c4. Red to play and stay connected to the bottom edge.',
  { size: 5, red: ['c3'], blue: ['c4'], last: 'c4' }, 'b4',
  { size: 5, red: ['c3', 'b4'], blue: ['c4'], numbers: { b4: 1 }, last: 'b4', shade: shadeOf({ green: ['a5', 'b5'] }), marks: { a5: '*', b5: '*' } },
  'The stone on c3 had two routes down (a ziggurat): step to b4, or bridge to d4. Blue c4 spoils the bridge, so take the other route. From b4 the two edge cells a5 and b5 cannot both be stopped.');
puzzle(3, 'Find the cut', 'Red hopes the stones c2, d3 and b4 are connected by two bridges. Blue to play.',
  Object.assign({}, UT, { links: [['c2', 'd3', 'red'], ['d3', 'b4', 'red']] }), 'c3',
  Object.assign({}, UT, { blue: ['b3', 'c3'], numbers: { c3: 1 }, last: 'c3', shade: shadeOf({ yellow: ['d2', 'c4'] }), marks: { d2: '*', c4: '*' } }),
  'Both bridges need c3. After Blue c3, Red must choose: d2 saves the upper bridge, c4 saves the lower one. Blue then takes the other starred cell. Always look for a cell shared by two of the opponent\'s links.');
puzzle(4, 'The cell both sides want', 'Each side has two bridges. Red to play. One cell decides the game.',
  Object.assign({}, WL, { links: WLlinks }), 'f6',
  Object.assign({}, WL, { red: [...WL.red, 'f6'], numbers: { f6: 1 }, last: 'f6', links: [...WLlinks, ['g4', 'f6', 'red'], ['f6', 'e8', 'red']] }),
  'f6 bridges to g4 above and to e8 below, so Red has one chain of bridges from the top edge to the bottom edge. It is also the cell Blue needed. HexWiki: whoever plays f6 has a forced win.');
puzzle(5, 'Push or pivot?', 'Red has pushed the ladder along the sixth row (moves 1 to 6). Red to play.',
  withMoves(FK, FSEQ), 'e6 (not d6)',
  Object.assign(withMoves(withMoves(FK, FSEQ), [['e6', 'r']], undefined, 7), { shade: shadeOf({ yellow: ['d6', 'f4'] }), marks: { d6: 'A', f4: 'B' } }),
  'Pushing on with d6 runs into Blue\'s stone at g6. The fork at e6 threatens A (d6, joining the ladder) and B (f4, bridging up to the stones at f2 and g2). Blue cannot stop both.');
puzzle(6, 'Stop the chain', 'Red\'s chain is heading for the bottom edge. Blue to play. Where do you block?',
  CB, 'f9 (e9 is also given)',
  Object.assign({}, CB, { blue: ['f9'], numbers: { f9: 1 }, last: 'f9', shade: shadeOf({ pink: ['g7'], bluetint: ['e9', 'h8', 'd8'] }), marks: { g7: 'no' } }),
  'The classic block sits one cell beyond the bridge cell. From f9 Blue answers f8 with e9, h7 with h8 and e7 with d8. The adjacent block g7 just lets Red step round.');
puzzle(7, 'Answer the intrusion', 'Blue has intruded at d4 under your stone c3 (the bottom is Red\'s edge). Red to play the best reply.',
  Object.assign({}, MM, { last: 'd4' }), 'b3',
  Object.assign({}, MM, { red: ['c3', 'b3'], numbers: { b3: 1 }, last: 'b3', shade: shadeOf({ green: III2A }) }),
  'b5 and b4 also keep the connection, but b3 keeps it with a two-stone edge template (shaded) and adds strength towards the top. This is minimaxing: the minimum to stay connected, the maximum in the other direction.');
puzzle(8, 'Break the template', 'Blue\'s stone c3 seems safely connected to the right edge. Red to play.',
  FM, 'd2',
  withMoves(FM, [['d2', 'r'], ['c2', 'b'], ['e3', 'r']]),
  'd2 is inside Blue\'s template and also threatens c2, the only cell joining c3 to the rest of Blue\'s chain. Blue must play c2 (2), and Red gets a second move inside the template at e3 (3). Only a forcing move can defeat a template.');
puzzle(9, 'No escape stone', 'Red has ladders on the second and fourth rows but nothing waiting ahead. Red to play.',
  TOM, 'd3 (Tom\'s move)',
  Object.assign({}, TOM, { red: [...TOM.red, 'd3'], numbers: { d3: 1 }, last: 'd3', shade: shadeOf({ green: ['c2'], sky: ['b4'] }), marks: { c2: 'A', b4: 'B' } }),
  'd3 threatens A (c2, joining the fourth-row stone) and backs up the second-row ladder B. HexWiki gives Blue only one real try, c4, which fails to b4, b5 and then e2.');
const L9 = { size: 9, red: ['e3', 'd4', 'd5', 'c6', 'c7', 'h8'], blue: ['b8', 'b9', 'd7', 'e6', 'f6'] };
const L9SEQ = [['c8', 'r'], ['c9', 'b'], ['d8', 'r'], ['d9', 'b'], ['e8', 'r'], ['e9', 'b'], ['f8', 'r'], ['f9', 'b'], ['g8', 'r']];
checkChain(['e3', 'd4', 'd5', 'c6', 'c7', 'c8', 'd8', 'e8', 'f8', 'g8', 'h8'], 'puzzle 10: ladder chain reaches h8');
checkAdj('g8', 'g9', 'puzzle 10'); checkAdj('h8', 'g9', 'puzzle 10'); checkAdj('h8', 'h9', 'puzzle 10');
puzzle(10, 'Is the ladder worth it?', 'Red to play. Can the chain reach the bottom edge?',
  L9, 'c8, and keep pushing: h8 is an escape',
  Object.assign(withMoves(L9, L9SEQ), { shade: shadeOf({ green: ['h8'], yellow: ['g9', 'h9'] }), marks: { g9: '*', h9: '*' } }),
  'Before pushing, look ahead along the row: the stone at h8 is waiting. Red pushes c8, d8, e8, f8 and g8, each answered underneath, and g8 touches h8. Two edge cells (*) remain and Blue can take only one.');

// ======================================================================
//                    hand-drawn cards (own SVG)
// ======================================================================
const T = (x, y, s, size, o) => `<text x="${x}" y="${y}" font-size="${size}" ${o && o.bold ? 'font-weight="bold"' : ''} text-anchor="${(o && o.anchor) || 'start'}" fill="${(o && o.fill) || '#22201c'}">${esc(s)}</text>`;

const MIND = [
  { t: 'Before the game', c: '#8a5a00', bg: '#fff4d6', side: 'L', items: ['Swap rule or not?', '  No swap: open in the centre', '  Swap: open modestly near the edge', '  Second player: swap central moves', 'Board size?', '  Small: templates, exact reading', '  Large: corners and efficiency'] },
  { t: 'Every move', c: '#6b3fa0', bg: '#f1e8fb', side: 'L', items: ['Is anything forced?', 'My weakest link', 'Their weakest link', 'Ladders and escapes on every edge', 'Does it keep the initiative?'] },
  { t: 'Building', c: '#b3261e', bg: '#fde9e7', side: 'L', items: ['Bridges over solid chains', 'Edge templates, rows 2 to 4', 'Stay off my own edge', 'Minimax when answering', 'Solid moves once ahead'] },
  { t: 'Stopping', c: '#1f4fa8', bg: '#e6eefb', side: 'R', items: ['Never block adjacent', 'Block at a distance', 'Block where threats overlap', 'Do not block the already connected'] },
  { t: 'Ladders', c: '#1b7a3d', bg: '#e6f5ea', side: 'R', items: ['No escape, no push', 'Place escapes early', 'Fork: escape plus second threat', 'Pivot before pushing too far'] },
  { t: 'Initiative', c: '#a8480c', bg: '#fdebdc', side: 'R', items: ['Two purposes per move', 'Intrude only for gain', 'Leave questions open', 'Play elsewhere when in doubt'] },
  { t: 'Attitude', c: '#0e6f78', bg: '#e0f4f6', side: 'R', items: ['Offence equals defence', 'Their key point is mine', 'Trade stones, no attachment', 'Do not defend the indefensible'] }
];
rawfig('mindmap', () => {
  const W = 1330, bw = 470, lh = 31, head = 50, pad = 16, gap = 22;
  const hOf = (b) => head + b.items.length * lh + pad;
  const colH = (side) => MIND.filter(b => b.side === side).reduce((a, b) => a + hOf(b) + gap, -gap);
  const H = Math.max(colH('L'), colH('R')) + 130;
  const cx = W / 2, cy = H / 2 + 20;
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif"><rect width="100%" height="100%" fill="#ffffff"/>`;
  o += T(W / 2, 46, 'The expert\'s mindset on one page', 34, { bold: true, anchor: 'middle' });
  let boxes = '';
  for (const side of ['L', 'R']) {
    let y = 80 + (H - 130 - colH(side)) / 2;
    for (const b of MIND.filter(m => m.side === side)) {
      const x = side === 'L' ? 40 : W - 40 - bw, h = hOf(b);
      const ax = side === 'L' ? x + bw : x, ay = y + h / 2;
      const mx = side === 'L' ? cx - 100 : cx + 100;
      o += `<path d="M ${mx} ${cy} C ${(mx + ax) / 2} ${cy}, ${(mx + ax) / 2} ${ay}, ${ax} ${ay}" fill="none" stroke="${b.c}" stroke-width="7" stroke-linecap="round" opacity="0.8"/>`;
      boxes += `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="16" fill="${b.bg}" stroke="${b.c}" stroke-width="3"/>`;
      boxes += `<path d="M ${x} ${y + head} L ${x} ${y + 16} Q ${x} ${y} ${x + 16} ${y} L ${x + bw - 16} ${y} Q ${x + bw} ${y} ${x + bw} ${y + 16} L ${x + bw} ${y + head} Z" fill="${b.c}"/>`;
      boxes += T(x + bw / 2, y + 34, b.t.toUpperCase(), 25, { bold: true, anchor: 'middle', fill: '#ffffff' });
      b.items.forEach((it, i) => {
        const sub = it.startsWith('  ');
        if (!sub) boxes += `<circle cx="${x + 24}" cy="${y + head + 22 + i * lh}" r="5" fill="${b.c}"/>`;
        boxes += T(x + (sub ? 62 : 40), y + head + 30 + i * lh, (sub ? '- ' : '') + it.trim(), sub ? 21 : 23, { fill: sub ? '#444' : '#22201c' });
      });
      y += h + gap;
    }
  }
  o += boxes;
  const R = 150; const pts = [0, 1, 2, 3, 4, 5].map(k => { const a = (60 * k) * Math.PI / 180; return (cx + R * Math.cos(a)).toFixed(1) + ',' + (cy + R * Math.sin(a)).toFixed(1); }).join(' ');
  o += `<polygon points="${pts}" fill="#22201c" stroke="#ffe27a" stroke-width="8"/>`;
  o += T(cx, cy - 24, 'HEX', 42, { bold: true, anchor: 'middle', fill: '#ffe27a' });
  o += T(cx, cy + 14, 'think in links,', 25, { bold: true, anchor: 'middle', fill: '#ffffff' });
  o += T(cx, cy + 46, 'not stones', 25, { bold: true, anchor: 'middle', fill: '#ffffff' });
  return { svg: o + '</svg>', W, H };
});

const SEVEN = [
  ['Is anything forced?', 'Did the last move threaten a link I cannot lose, or can I ignore it?', '#b3261e'],
  ['Where is the weakest link?', 'Mine and theirs. Is there one cell that serves both?', '#a8480c'],
  ['What about ladders?', 'Which ladders exist or are coming, and who owns the escape on each edge?', '#8a5a00'],
  ['What are my candidates?', 'Their key point, a distant block, a bridge extension, a two-purpose move.', '#1b7a3d'],
  ['Does it keep the initiative?', 'If it is an intrusion, what does the stone left behind gain?', '#0e6f78'],
  ['What is their best reply?', 'Especially a minimaxing reply. How do the links grade afterwards?', '#1f4fa8'],
  ['Nothing urgent?', 'Take the biggest open point away from my own edge.', '#6b3fa0']
];
rawfig('checklist', () => {
  const W = 1300, rowH = 112, top = 130, H = top + SEVEN.length * rowH + 80;
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif"><rect width="100%" height="100%" fill="#ffffff"/>`;
  o += `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="26" fill="#fbf7ee" stroke="#22201c" stroke-width="4"/>`;
  o += T(W / 2, 66, 'SEVEN QUESTIONS BEFORE EVERY MOVE', 36, { bold: true, anchor: 'middle' });
  o += T(W / 2, 104, 'Ask them in order. Stop at the first one that gives you a move.', 24, { anchor: 'middle', fill: '#555' });
  o += `<line x1="92" y1="${top + 40}" x2="92" y2="${top + (SEVEN.length - 1) * rowH + 40}" stroke="#c9c2b0" stroke-width="6"/>`;
  SEVEN.forEach((s, i) => {
    const y = top + i * rowH;
    o += `<rect x="150" y="${y}" width="${W - 200}" height="${rowH - 18}" rx="14" fill="#ffffff" stroke="${s[2]}" stroke-width="3"/>`;
    o += `<circle cx="92" cy="${y + 46}" r="36" fill="${s[2]}"/>` + T(92, y + 60, i + 1, 40, { bold: true, anchor: 'middle', fill: '#ffffff' });
    o += T(176, y + 40, s[0], 29, { bold: true, fill: s[2] });
    o += T(176, y + 76, s[1], 23, { fill: '#333' });
  });
  o += T(W / 2, H - 42, 'Coaching synthesis of the cited principles, not a published checklist.', 21, { anchor: 'middle', fill: '#666' });
  return { svg: o + '</svg>', W, H };
});

rawfig('packmap', () => {
  const W = 1320, H = 520;
  const B = [
    ['1  LEARN', 'Hex Masterclass.docx', ['This document: the ideas,', 'pictures, plan and puzzles'], '#b3261e', '#fde9e7'],
    ['2  DRILL', 'Hex Dojo.html', ['Interactive drills and', 'game replays in a browser'], '#1b7a3d', '#e6f5ea'],
    ['3  WATCH', 'Grandmaster Games.docx', ['Four annotated expert', 'games: guess each move'], '#1f4fa8', '#e6eefb'],
    ['4  FEEL', 'Manga file', ['One game told as a story,', 'with the players\' thoughts'], '#6b3fa0', '#f1e8fb']
  ];
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif"><rect width="100%" height="100%" fill="#ffffff"/>`;
  o += T(W / 2, 48, 'Four files, one loop', 34, { bold: true, anchor: 'middle' });
  const bw = 282, gap = 46, x0 = (W - 4 * bw - 3 * gap) / 2, y = 90, bh = 250;
  B.forEach((b, i) => {
    const x = x0 + i * (bw + gap);
    o += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="20" fill="${b[4]}" stroke="${b[3]}" stroke-width="4"/>`;
    o += `<rect x="${x}" y="${y}" width="${bw}" height="62" rx="20" fill="${b[3]}"/><rect x="${x}" y="${y + 40}" width="${bw}" height="24" fill="${b[3]}"/>`;
    o += T(x + bw / 2, y + 43, b[0], 28, { bold: true, anchor: 'middle', fill: '#ffffff' });
    o += T(x + bw / 2, y + 112, b[1], 20, { bold: true, anchor: 'middle' });
    b[2].forEach((ln, k) => { o += T(x + bw / 2, y + 162 + k * 32, ln, 21, { anchor: 'middle', fill: '#333' }); });
    if (i < 3) { const ax = x + bw + 8, ay = y + bh / 2; o += `<line x1="${ax}" y1="${ay}" x2="${ax + gap - 22}" y2="${ay}" stroke="#22201c" stroke-width="6"/><polygon points="${ax + gap - 10},${ay} ${ax + gap - 28},${ay - 12} ${ax + gap - 28},${ay + 12}" fill="#22201c"/>`; }
  });
  const yb = y + bh + 70, xl = x0 + bw / 2, xr = x0 + 3 * (bw + gap) + bw / 2;
  o += `<path d="M ${xr} ${y + bh + 8} L ${xr} ${yb} L ${xl} ${yb} L ${xl} ${y + bh + 26}" fill="none" stroke="#22201c" stroke-width="6" stroke-linejoin="round"/>`;
  o += `<polygon points="${xl},${y + bh + 8} ${xl - 13},${y + bh + 28} ${xl + 13},${y + bh + 28}" fill="#22201c"/>`;
  o += `<rect x="${W / 2 - 330}" y="${yb - 30}" width="660" height="60" rx="30" fill="#ffe27a" stroke="#22201c" stroke-width="3"/>`;
  o += T(W / 2, yb + 9, '5  PLAY real games, then come back and review', 25, { bold: true, anchor: 'middle' });
  o += T(W / 2, H - 28, '15 to 25 minutes a day. The 14-day plan in this document tells you which file to open.', 21, { anchor: 'middle', fill: '#555' });
  return { svg: o + '</svg>', W, H };
});

// ---------- render everything ----------
// Same output as hexkit.svgToPng, but loads only Arial instead of every system font (about 20x faster).
function toPng(svg, pixelWidth) {
  const fonts = ['arial.ttf', 'arialbd.ttf'].map(n => path.join(process.env.WINDIR || 'C:/Windows', 'Fonts', n)).filter(p => fs.existsSync(p));
  if (!fonts.length) return hk.svgToPng(svg, pixelWidth);
  const { Resvg } = require('@resvg/resvg-js');
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: pixelWidth }, font: { loadSystemFonts: false, fontFiles: fonts, defaultFontFamily: 'Arial' }, background: '#ffffff' }).render();
  return { png: img.asPng(), width: img.width, height: img.height };
}
function renderAll(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const out = {};
  for (const id of Object.keys(FIG)) {
    const f = FIG[id];
    const r = f.raw ? f.raw() : compose(id, f.panels, f.opt);
    const px = Math.max(700, Math.min(2000, Math.round(r.W * 1.6)));
    const png = toPng(r.svg, px);
    const file = path.join(outDir, id + '.png');
    fs.writeFileSync(file, png.png);
    out[id] = { file, pxW: png.width, pxH: png.height, natW: r.W, natH: r.H, winner: r.winner, chain: r.chain };
  }
  return out;
}

module.exports = { renderAll, checks, PUZ, FIG };

if (require.main === module) {
  const res = renderAll(path.resolve(__dirname, '..', 'images', 'masterclass'));
  console.log(Object.keys(res).length + ' figures rendered, ' + checks.length + ' geometry checks passed');
  if (res.nodraw) console.log('nodraw winner:', res.nodraw.winner, res.nodraw.chain.join(' '));
}
