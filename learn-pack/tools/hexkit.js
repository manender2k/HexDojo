#!/usr/bin/env node
/*
 * hexkit.js - Hex referee, analyser and diagram renderer.
 *
 * Convention (same as HexWiki): RED connects TOP to BOTTOM and moves first.
 * BLUE connects LEFT to RIGHT. Cells are column letter + row number (a1 = top-left).
 * Each row is shifted half a cell to the right of the row above.
 * Neighbours of (c,r): (c-1,r) (c+1,r) (c,r-1) (c+1,r-1) (c,r+1) (c-1,r+1).
 * Swap rule ("swap pieces"): on move 2 Blue may play "swap": the red stone at (c,r)
 * is removed and a blue stone is placed at the mirrored cell (r,c). Colours stay.
 *
 * CLI:
 *   node hexkit.js new <game.json> <size> <swap|noswap> [redName] [blueName]
 *   node hexkit.js play <game.json> <cell|swap> [note text...]
 *   node hexkit.js undo <game.json>
 *   node hexkit.js show <game.json> [uptoMove]
 *   node hexkit.js analyze <game.json> [sims=30000]      (Monte Carlo tree search advice)
 *   node hexkit.js try <game.json> <cell> [sims=30000]    (evaluate a candidate without playing it)
 *   node hexkit.js render <spec.json> <out.png|out.svg> [pixelWidth=1100]
 *   node hexkit.js render-game <game.json> <uptoMove|all> <out.png> [pixelWidth=1100]
 *
 * Module: require('./hexkit.js') -> { renderSVG, svgToPng, renderToFile, loadGame,
 *   positionAt, cellName, parseCell, redWins, blueWins, winner, analyze }
 */
const fs = require('fs');
const path = require('path');

// ---------- basics ----------
const L = 'abcdefghijklmnopqrstuvwxyz';
function cellName(c, r) { return L[c] + (r + 1); }
function parseCell(s) {
  const m = /^([a-z])(\d{1,2})$/.exec(String(s).trim().toLowerCase());
  if (!m) return null;
  return { c: L.indexOf(m[1]), r: parseInt(m[2], 10) - 1 };
}
const NB = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]; // cyclic order

function connected(board, n, colour) {
  // colour 1 (red): top row -> bottom row. colour 2 (blue): left col -> right col.
  const seen = new Uint8Array(n * n);
  const stack = [];
  for (let i = 0; i < n; i++) {
    const idx = colour === 1 ? i : i * n;
    if (board[idx] === colour) { seen[idx] = 1; stack.push(idx); }
  }
  while (stack.length) {
    const idx = stack.pop();
    const c = idx % n, r = (idx - c) / n;
    if (colour === 1 ? r === n - 1 : c === n - 1) return true;
    for (let k = 0; k < 6; k++) {
      const cc = c + NB[k][0], rr = r + NB[k][1];
      if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue;
      const j = rr * n + cc;
      if (!seen[j] && board[j] === colour) { seen[j] = 1; stack.push(j); }
    }
  }
  return false;
}
const redWins = (b, n) => connected(b, n, 1);
const blueWins = (b, n) => connected(b, n, 2);
function winner(b, n) { return redWins(b, n) ? 1 : blueWins(b, n) ? 2 : 0; }

// ---------- game files ----------
function loadGame(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function saveGame(file, g) { fs.writeFileSync(file, JSON.stringify(g, null, 2)); }

/** Position after the first `upto` moves. Returns {board, n, toMove, placed:[{cell,colour,num}], last, swapped} */
function positionAt(g, upto) {
  const n = g.size;
  const board = new Int8Array(n * n);
  const count = upto === undefined || upto === 'all' ? g.moves.length : Math.min(upto, g.moves.length);
  let placed = [];
  let swapped = false;
  let last = null;
  for (let i = 0; i < count; i++) {
    const mv = g.moves[i].m;
    const colour = i % 2 === 0 ? 1 : 2;
    if (mv === 'swap') {
      const first = parseCell(g.moves[0].m);
      board[first.r * n + first.c] = 0;
      board[first.c * n + first.r] = 2;
      placed = [{ cell: cellName(first.r, first.c), colour: 2, num: 2 }];
      last = cellName(first.r, first.c);
      swapped = true;
    } else {
      const p = parseCell(mv);
      board[p.r * n + p.c] = colour;
      placed.push({ cell: mv, colour, num: i + 1 });
      last = mv;
    }
  }
  return { board, n, toMove: count % 2 === 0 ? 1 : 2, placed, last, swapped, count };
}

function ascii(board, n) {
  let out = '   ' + L.slice(0, n).split('').join(' ') + '      (RED = R, top-bottom | BLUE = B, left-right)\n';
  for (let r = 0; r < n; r++) {
    let line = ' '.repeat(r) + String(r + 1).padStart(2, ' ') + ' ';
    for (let c = 0; c < n; c++) line += '.RB'[board[r * n + c]] + ' ';
    out += line + String(r + 1) + '\n';
  }
  out += ' '.repeat(n + 3) + L.slice(0, n).split('').join(' ') + '\n';
  return out;
}

function status(g) {
  const pos = positionAt(g);
  const w = winner(pos.board, pos.n);
  let s = ascii(pos.board, pos.n);
  s += `Moves played: ${g.moves.length}: ` + g.moves.map((m, i) => `${i + 1}.${m.m}`).join(' ') + '\n';
  if (w) s += `GAME OVER: ${w === 1 ? 'RED' : 'BLUE'} has connected and WINS.\n`;
  else s += `To move: ${pos.toMove === 1 ? 'RED (top-bottom)' : 'BLUE (left-right)'}` +
    (g.swap && g.moves.length === 1 ? '  [Blue may play "swap"]' : '') + '\n';
  return s;
}

function play(g, moveStr, note) {
  const pos = positionAt(g);
  if (winner(pos.board, pos.n)) throw new Error('Game is already over.');
  const mv = String(moveStr).trim().toLowerCase();
  if (mv === 'swap') {
    if (!g.swap) throw new Error('Swap rule is not in effect in this game.');
    if (g.moves.length !== 1) throw new Error('Swap is only legal as move 2.');
  } else {
    const p = parseCell(mv);
    if (!p || p.c < 0 || p.c >= g.size || p.r >= g.size || p.r < 0) throw new Error('Illegal cell: ' + moveStr);
    if (pos.board[p.r * g.size + p.c] !== 0) throw new Error('Cell is occupied: ' + mv);
  }
  const entry = { m: mv, by: pos.toMove === 1 ? 'red' : 'blue' };
  if (note) entry.note = note;
  g.moves.push(entry);
  const after = positionAt(g);
  const w = winner(after.board, after.n);
  if (w) g.result = w === 1 ? 'red' : 'blue';
  return g;
}

// ---------- Monte Carlo tree search with RAVE and bridge-saving playouts ----------
function analyze(board0, n, toMove, sims, forcedFirst) {
  const N2 = n * n;
  const mk = (move) => ({ move, children: null, N: 0, W: 0, rN: 0, rW: 0 });
  const root = mk(-1);
  const owner = new Int8Array(N2);
  const b = new Int8Array(N2);
  const order = new Int32Array(N2);
  const K = 400;
  const expand = (node) => {
    node.children = [];
    for (let i = 0; i < N2; i++) if (b[i] === 0) node.children.push(mk(i));
  };
  for (let s = 0; s < sims; s++) {
    b.set(board0); owner.fill(0);
    let node = root, player = toMove;
    const pathNodes = [root], pathPlayers = [];
    let last = -1;
    // selection / expansion
    for (;;) {
      if (node.children === null) {
        if (node === root && forcedFirst !== undefined) node.children = [mk(forcedFirst)];
        else expand(node);
      }
      if (node.children.length === 0) break;
      let best = null, bestV = -1;
      for (const ch of node.children) {
        let v;
        if (ch.N === 0 && ch.rN === 0) v = 1.5 + Math.random();
        else {
          const beta = Math.sqrt(K / (3 * ch.N + K));
          const q = ch.N ? ch.W / ch.N : 0.5;
          const qr = ch.rN ? ch.rW / ch.rN : q;
          v = (1 - beta) * q + beta * qr + 0.25 * Math.sqrt(Math.log(node.N + 2) / (ch.N + 1)) + Math.random() * 1e-6;
        }
        if (v > bestV) { bestV = v; best = ch; }
      }
      b[best.move] = player; owner[best.move] = player; last = best.move;
      pathPlayers.push(player);
      pathNodes.push(best);
      player = 3 - player;
      const fresh = best.N === 0;
      node = best;
      if (fresh) break;
    }
    // playout
    let m = 0;
    for (let i = 0; i < N2; i++) if (b[i] === 0) order[m++] = i;
    for (let i = m - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = order[i]; order[i] = order[j]; order[j] = t; }
    let ptr = 0, remaining = m;
    while (remaining > 0) {
      let mv = -1;
      if (last >= 0) {
        // bridge save: the previous move (by the other player) intruded into one of my bridges
        const c = last % n, r = (last - c) / n;
        const start = (Math.random() * 6) | 0;
        for (let k = 0; k < 6 && mv < 0; k++) {
          const i0 = (start + k) % 6, i1 = (i0 + 1) % 6, i2 = (i0 + 2) % 6;
          const c0 = c + NB[i0][0], r0 = r + NB[i0][1];
          const c1 = c + NB[i1][0], r1 = r + NB[i1][1];
          const c2 = c + NB[i2][0], r2 = r + NB[i2][1];
          if (c1 < 0 || r1 < 0 || c1 >= n || r1 >= n) continue;
          if (c0 < 0 || r0 < 0 || c0 >= n || r0 >= n) continue;
          if (c2 < 0 || r2 < 0 || c2 >= n || r2 >= n) continue;
          if (b[r0 * n + c0] === player && b[r2 * n + c2] === player && b[r1 * n + c1] === 0) mv = r1 * n + c1;
        }
      }
      if (mv < 0) { while (b[order[ptr]] !== 0) ptr++; mv = order[ptr++]; }
      b[mv] = player; owner[mv] = player; last = mv; player = 3 - player; remaining--;
    }
    const win = connected(b, n, 1) ? 1 : 2;
    // backpropagation
    root.N++;
    for (let i = 0; i < pathPlayers.length; i++) {
      const p = pathPlayers[i];
      const parent = pathNodes[i], child = pathNodes[i + 1];
      child.N++; if (win === p) child.W++;
      for (const ch of parent.children) {
        if (owner[ch.move] === p) { ch.rN++; if (win === p) ch.rW++; }
      }
    }
  }
  const kids = root.children.slice().sort((a, c) => c.N - a.N);
  return kids.map(k => ({ cell: cellName(k.move % n, (k.move - (k.move % n)) / n), visits: k.N, winrate: k.N ? k.W / k.N : 0 }));
}

// ---------- rendering ----------
const COL = { red: '#d8362b', blue: '#2563c9', cell: '#fbf7ee', line: '#8a8371', ink: '#22201c', hi: '#ffe27a' };
const NAMED = { yellow: '#ffe27a', green: '#b9e6b0', pink: '#f7c1c1', sky: '#bcd9f7', grey: '#dedbd2', orange: '#ffc98a', purple: '#dcc6f2', redtint: '#f6cfca', bluetint: '#cbdcf6' };
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

/**
 * spec = {
 *   size: 11                      // square board, or use cols/rows for a fragment
 *   cols: 7, rows: 4,             // fragment dimensions (columns a.., rows 1..)
 *   edges: {top:'red',bottom:'red',left:'blue',right:'blue'} // which borders to draw; default all for `size`, none for fragments unless given
 *   hide: ['a1','b1'],            // cells not drawn (for template shapes)
 *   red: ['c3'], blue: ['d4'],    // stones
 *   numbers: {c3: 1, d4: 2},      // number printed on a stone (move numbers)
 *   marks: {e5: 'A', f6: '*'},    // text on an empty cell (or on a stone if no number)
 *   shade: {e5: 'yellow'},        // cell background: yellow green pink sky grey orange purple redtint bluetint or #hex
 *   last: 'd4',                   // ring around the last move
 *   arrows: [['c3','e4','#22201c']], // optional arrows from cell to cell
 *   links: [['c3','d5','red']],   // optional dashed link lines between stones (e.g. to show a bridge)
 *   title: '...', caption: '...', // text above / below
 *   coords: true                  // show column letters / row numbers
 * }
 */
function renderSVG(spec) {
  const cols = spec.cols || spec.size, rows = spec.rows || spec.size;
  const full = !!spec.size && !spec.cols && !spec.rows;
  const edges = spec.edges || (full ? { top: 'red', bottom: 'red', left: 'blue', right: 'blue' } : {});
  const s = 30, w = Math.sqrt(3) * s;
  const padL = 46, padT = (spec.title ? 62 : 22) + 30, padR = 46, padB = (spec.caption ? 30 + 24 * Math.ceil(String(spec.caption).length / 80) : 16) + 30;
  const cx = (c, r) => padL + w / 2 + w * (c + r / 2);
  const cy = (c, r) => padT + s + 1.5 * s * r;
  const W = padL + padR + w * (cols + (rows - 1) / 2), H = padT + padB + s * (1.5 * (rows - 1) + 2);
  const hidden = new Set((spec.hide || []).map(x => x.toLowerCase()));
  const corner = (c, r, k) => { const a = (-90 + 60 * k) * Math.PI / 180; return [cx(c, r) + s * Math.cos(a), cy(c, r) + s * Math.sin(a)]; };
  const pt = (p) => p[0].toFixed(1) + ',' + p[1].toFixed(1);
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}" font-family="Arial, Helvetica, sans-serif">`;
  o += `<rect width="100%" height="100%" fill="#ffffff"/>`;
  if (spec.title) o += `<text x="${W / 2}" y="36" text-anchor="middle" font-size="24" font-weight="bold" fill="${COL.ink}">${esc(spec.title)}</text>`;
  const shade = {}; for (const k in (spec.shade || {})) shade[k.toLowerCase()] = NAMED[spec.shade[k]] || spec.shade[k];
  // cells
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const name = cellName(c, r); if (hidden.has(name)) continue;
    const pts = [0, 1, 2, 3, 4, 5].map(k => pt(corner(c, r, k))).join(' ');
    o += `<polygon points="${pts}" fill="${shade[name] || COL.cell}" stroke="${COL.line}" stroke-width="1.5"/>`;
  }
  // edges
  const seg = (c, r, k1, k2, colour) => { const a = corner(c, r, k1), b2 = corner(c, r, k2); return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b2[0].toFixed(1)}" y2="${b2[1].toFixed(1)}" stroke="${COL[colour] || colour}" stroke-width="7" stroke-linecap="round"/>`; };
  for (let c = 0; c < cols; c++) {
    if (edges.top && !hidden.has(cellName(c, 0))) o += seg(c, 0, 5, 0, edges.top) + seg(c, 0, 0, 1, edges.top);
    if (edges.bottom && !hidden.has(cellName(c, rows - 1))) o += seg(c, rows - 1, 2, 3, edges.bottom) + seg(c, rows - 1, 3, 4, edges.bottom);
  }
  for (let r = 0; r < rows; r++) {
    if (edges.left && !hidden.has(cellName(0, r))) o += seg(0, r, 4, 5, edges.left) + seg(0, r, 3, 4, edges.left);
    if (edges.right && !hidden.has(cellName(cols - 1, r))) o += seg(cols - 1, r, 1, 2, edges.right) + seg(cols - 1, r, 0, 1, edges.right);
  }
  // coordinates
  if (spec.coords !== false) {
    for (let c = 0; c < cols; c++) o += `<text x="${cx(c, 0).toFixed(1)}" y="${(cy(c, 0) - s - 12).toFixed(1)}" text-anchor="middle" font-size="16" fill="#555">${L[c]}</text>`;
    for (let r = 0; r < rows; r++) o += `<text x="${(cx(0, r) - w / 2 - 14).toFixed(1)}" y="${(cy(0, r) + 6).toFixed(1)}" text-anchor="end" font-size="16" fill="#555">${r + 1}</text>`;
  }
  const at = (name) => { const p = parseCell(name); return [cx(p.c, p.r), cy(p.c, p.r)]; };
  // links (drawn under stones)
  for (const lk of (spec.links || [])) {
    const a = at(lk[0]), b2 = at(lk[1]);
    o += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b2[0].toFixed(1)}" y2="${b2[1].toFixed(1)}" stroke="${COL[lk[2]] || lk[2] || COL.ink}" stroke-width="4" stroke-dasharray="7 6" opacity="0.75"/>`;
  }
  // stones
  const numbers = {}; for (const k in (spec.numbers || {})) numbers[k.toLowerCase()] = spec.numbers[k];
  const marks = {}; for (const k in (spec.marks || {})) marks[k.toLowerCase()] = spec.marks[k];
  const stoneAt = {};
  for (const colour of ['red', 'blue']) for (const raw of (spec[colour] || [])) {
    const name = raw.toLowerCase(); const [x, y] = at(name); stoneAt[name] = colour;
    o += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.68).toFixed(1)}" fill="${COL[colour]}" stroke="#1c1c1c" stroke-width="1.5"/>`;
    const label = numbers[name] !== undefined ? numbers[name] : marks[name];
    if (label !== undefined) o += `<text x="${x.toFixed(1)}" y="${(y + 6.5).toFixed(1)}" text-anchor="middle" font-size="${String(label).length > 2 ? 14 : 18}" font-weight="bold" fill="#ffffff">${esc(label)}</text>`;
  }
  for (const name in marks) {
    if (stoneAt[name]) continue; const [x, y] = at(name);
    o += `<text x="${x.toFixed(1)}" y="${(y + 7).toFixed(1)}" text-anchor="middle" font-size="${String(marks[name]).length > 2 ? 14 : 20}" font-weight="bold" fill="${COL.ink}">${esc(marks[name])}</text>`;
  }
  if (spec.last) { const [x, y] = at(spec.last); o += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.82).toFixed(1)}" fill="none" stroke="#111" stroke-width="3.5"/>`; }
  // arrows
  if (spec.arrows && spec.arrows.length) {
    o += `<defs><marker id="ah" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>`;
    for (const ar of spec.arrows) {
      const a = at(ar[0]), b2 = at(ar[1]); const col = COL[ar[2]] || ar[2] || COL.ink;
      const dx = b2[0] - a[0], dy = b2[1] - a[1], len = Math.hypot(dx, dy) || 1, k = s * 0.55;
      const x1 = a[0] + dx / len * k, y1 = a[1] + dy / len * k, x2 = b2[0] - dx / len * k, y2 = b2[1] - dy / len * k;
      o += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="4"/>`;
      // explicit arrow head (marker support varies between renderers)
      const ang = Math.atan2(dy, dx), hl = 13;
      const p1 = [x2 - hl * Math.cos(ang - 0.45), y2 - hl * Math.sin(ang - 0.45)], p2 = [x2 - hl * Math.cos(ang + 0.45), y2 - hl * Math.sin(ang + 0.45)];
      o += `<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${pt(p1)} ${pt(p2)}" fill="${col}"/>`;
    }
  }
  if (spec.caption) {
    const words = String(spec.caption).split(/\s+/); const lines = []; let cur = '';
    for (const wd of words) { if ((cur + ' ' + wd).trim().length > 80) { lines.push(cur.trim()); cur = wd; } else cur += ' ' + wd; }
    if (cur.trim()) lines.push(cur.trim());
    lines.forEach((ln, i) => { o += `<text x="${W / 2}" y="${(H - padB + 44 + i * 24).toFixed(1)}" text-anchor="middle" font-size="17" fill="#333">${esc(ln)}</text>`; });
  }
  return o + '</svg>';
}

function svgToPng(svg, pixelWidth) {
  const { Resvg } = require('@resvg/resvg-js');
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: pixelWidth || 1100 }, font: { loadSystemFonts: true, defaultFontFamily: 'Arial' }, background: '#ffffff' });
  const img = r.render();
  return { png: img.asPng(), width: img.width, height: img.height };
}

/** Renders a spec to .png or .svg; returns {width,height} in pixels (png) */
function renderToFile(spec, out, pixelWidth) {
  const svg = renderSVG(spec);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  if (/\.svg$/i.test(out)) { fs.writeFileSync(out, svg); return {}; }
  const res = svgToPng(svg, pixelWidth);
  fs.writeFileSync(out, res.png);
  return { width: res.width, height: res.height };
}

/** Spec for a game position after `upto` moves (numbers on stones). Extra spec fields can be merged in. */
function gameSpec(g, upto, extra) {
  const pos = positionAt(g, upto);
  const spec = { size: g.size, red: [], blue: [], numbers: {}, last: pos.last };
  for (const p of pos.placed) { (p.colour === 1 ? spec.red : spec.blue).push(p.cell); spec.numbers[p.cell] = p.num; }
  return Object.assign(spec, extra || {});
}

module.exports = { renderSVG, svgToPng, renderToFile, gameSpec, loadGame, saveGame, positionAt, play, status, ascii, cellName, parseCell, redWins, blueWins, winner, analyze, connected };

// ---------- CLI ----------
if (require.main === module) {
  const [cmd, ...a] = process.argv.slice(2);
  try {
    if (cmd === 'new') {
      const g = { size: parseInt(a[1], 10), swap: a[2] === 'swap', red: a[3] || 'Red', blue: a[4] || 'Blue', moves: [] };
      if (!(g.size >= 3 && g.size <= 19)) throw new Error('size must be 3..19');
      saveGame(a[0], g); console.log(status(g));
    } else if (cmd === 'play') {
      const g = loadGame(a[0]); play(g, a[1], a.slice(2).join(' ')); saveGame(a[0], g); console.log(status(g));
    } else if (cmd === 'undo') {
      const g = loadGame(a[0]); g.moves.pop(); delete g.result; saveGame(a[0], g); console.log(status(g));
    } else if (cmd === 'show') {
      const g = loadGame(a[0]);
      if (a[1]) { const pos = positionAt(g, parseInt(a[1], 10)); console.log(ascii(pos.board, pos.n)); } else console.log(status(g));
    } else if (cmd === 'analyze' || cmd === 'try') {
      const g = loadGame(a[0]); const pos = positionAt(g);
      if (winner(pos.board, pos.n)) { console.log(status(g)); process.exit(0); }
      const side = pos.toMove === 1 ? 'RED' : 'BLUE';
      if (cmd === 'analyze') {
        const res = analyze(pos.board, pos.n, pos.toMove, parseInt(a[1] || '30000', 10));
        console.log(`Monte Carlo advice for ${side} to move (win rate is for ${side}; it is a noisy estimate, trust your reading of templates and ladders over it):`);
        res.slice(0, 10).forEach(x => console.log(`  ${x.cell.padEnd(4)} visits ${String(x.visits).padStart(6)}  winrate ${(x.winrate * 100).toFixed(1)}%`));
      } else {
        const p = parseCell(a[1]); if (!p || pos.board[p.r * pos.n + p.c] !== 0) throw new Error('bad or occupied cell');
        const res = analyze(pos.board, pos.n, pos.toMove, parseInt(a[2] || '30000', 10), p.r * pos.n + p.c);
        console.log(`If ${side} plays ${a[1]}: estimated win rate for ${side} = ${(res[0].winrate * 100).toFixed(1)}% (${res[0].visits} simulations)`);
      }
    } else if (cmd === 'render') {
      const spec = JSON.parse(fs.readFileSync(a[0], 'utf8')); const r = renderToFile(spec, a[1], parseInt(a[2] || '1100', 10)); console.log('wrote', a[1], r.width || '', r.height || '');
    } else if (cmd === 'render-game') {
      const g = loadGame(a[0]); const upto = a[1] === 'all' ? undefined : parseInt(a[1], 10);
      const r = renderToFile(gameSpec(g, upto), a[2], parseInt(a[3] || '1100', 10)); console.log('wrote', a[2], r.width || '', r.height || '');
    } else {
      console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]);
    }
  } catch (e) { console.error('ERROR: ' + e.message); process.exit(1); }
}
