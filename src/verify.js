/* Verification of every lesson and drill position (Node only). Used by build_dojo.js and test_dojo.js.
 *
 * puzzle.verify is one of:
 *   'solve'        exhaustive search of the whole position: the build computes every winning move (puzzle.win)
 *                  and, for each losing move, the opponent's refuting reply (puzzle.refute). All answers must win.
 *   'solve-answer' exhaustive search proves that each stated answer wins (used where a full move table is too slow).
 *   'solve-value'  exhaustive search proves who wins the position (puzzle.expect.winner), for multiple-choice drills;
 *                  expect.win (optional) is the exact list of winning moves.
 *   'rule'         a check function written with the neighbour rule (bridges, carriers, distances).
 *   'source'       position and answer transcribed from the cited source; cells, legality and any check function are tested.
 *   'mcts'         full-board position too large to solve: the tree search must rank a stated answer first.
 * Results of the slow searches are cached in verify_cache.json next to this file.
 */
const fs = require('fs');
const path = require('path');
const Core = require('./core.js');
const Solver = require('./solver.js');
const CACHE_FILE = path.join(__dirname, 'verify_cache.json');

function helpers(pz) {
  const pos = Solver.fromSpec(pz), { cols, rows, board } = pos;
  const P = (s) => Core.parseCell(s), idx = (s) => { const p = P(s); return p.r * cols + p.c; };
  const at = (s) => board[idx(s)];
  /** the two cells between a and b if they are a bridge pair, else null */
  const bridge = (a, b) => { const pa = P(a), pb = P(b); const l = Core.bridgeLinks(pa.c, pa.r, cols, rows).find(x => x.to[0] === pb.c && x.to[1] === pb.r); return l ? l.via.map(v => Core.cellName(v[0], v[1])) : null; };
  const adjacent = (a, b) => { const pa = P(a), pb = P(b); return Core.neighbours(pa.c, pa.r, cols, rows).some(x => x[0] === pb.c && x[1] === pb.r); };
  const emptyBridge = (a, b) => { const v = bridge(a, b); return !!v && v.every(c => at(c) === 0); };
  return { pos, cols, rows, board, at, idx, bridge, adjacent, emptyBridge, Core, Solver };
}

function verifyAll(content, opts) {
  opts = opts || {};
  const log = opts.log || (() => {});
  let cache = {};
  if (!opts.fresh && fs.existsSync(CACHE_FILE)) { try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch (e) { cache = {}; } }
  const report = { errors: [], rows: [], cached: 0, computed: 0 };
  const memo = (key, fn) => {
    if (cache[key] !== undefined) { report.cached++; return cache[key]; }
    const v = fn(); cache[key] = v; report.computed++;
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
    return v;
  };
  const posKey = (pos, extra) => JSON.stringify([pos.cols, pos.rows, Array.from(pos.board).join(''), pos.toMove, pos.attacker, pos.from, pos.to, extra || '']);
  const seen = new Set();
  const all = content.lessons.map(l => Object.assign(l.puzzle, { id: l.puzzle.id || l.id })).concat(content.drills);
  for (const pz of all) {
    const fail = (m) => report.errors.push(`${pz.id}: ${m}`);
    try {
      if (seen.has(pz.id)) fail('duplicate id'); seen.add(pz.id);
      const H = helpers(pz), pos = H.pos, me = pos.toMove;
      const inBoard = (s) => { const p = Core.parseCell(s); return p && p.c < pos.cols && p.r < pos.rows; };
      for (const k of ['marks', 'shade', 'wrong', 'also']) for (const c in (pz[k] || {})) if (!inBoard(c)) fail(`${k} uses a cell off the board: ${c}`);
      if (!pz.choices) {
        if (!pz.answer || !pz.answer.length) fail('no answer');
        for (const a of pz.answer || []) if (!inBoard(a) || H.at(a) !== 0) fail(`answer ${a} is not an empty cell`);
        for (const a in (pz.wrong || {})) if ((pz.answer || []).includes(a)) fail(`cell ${a} is both an answer and a listed wrong move`);
      } else if (pz.choices.filter(c => c.correct).length !== 1) fail('a choice puzzle needs exactly one correct choice');
      if (!pz.prompt || !pz.explain && !pz.choices) fail('missing prompt or explanation');
      let how = '';
      if (pz.verify === 'solve') {
        const t = memo(posKey(pos, 'table'), () => { const r = Solver.moveTable(pos, 4e7); return { value: r.value, win: r.win, refute: r.refute, nodes: r.nodes }; });
        if (!t.win.length) fail('the side to move has no winning move');
        for (const a of pz.answer) if (!t.win.includes(a)) fail(`stated answer ${a} does not win; winning moves are [${t.win.join(' ')}]`);
        if (pz.unique && t.win.length !== 1) fail(`expected a unique answer, winning moves are [${t.win.join(' ')}]`);
        for (const a in (pz.wrong || {})) if (t.win.includes(a)) fail(`cell ${a} is described as wrong but wins`);
        pz.win = t.win; pz.refute = t.refute;
        how = `exhaustive search of the position (${t.nodes.toLocaleString('en')} nodes): ${t.win.length === 1 ? 'the only winning move is ' + t.win[0] : 'winning moves are ' + t.win.join(', ')}; each other move has a stored refutation`;
      } else if (pz.verify === 'solve-answer') {
        for (const a of pz.answer) {
          const r = memo(posKey(pos, 'answer:' + a), () => { const s = Solver.makeSolver(pos, 6e7); s.play(H.idx(a), me); const w = s.solve(3 - me); return { w, nodes: s.nodes }; });
          if (r.w !== me) fail(`stated answer ${a} does not win`);
          how += `exhaustive search proves ${a} wins against every reply (${r.nodes.toLocaleString('en')} nodes); `;
        }
        how += 'other moves were not classified';
      } else if (pz.verify === 'solve-value') {
        const want = pz.expect.winner === 'red' ? 1 : 2;
        if (pz.expect.win) {
          const t = memo(posKey(pos, 'table'), () => { const r = Solver.moveTable(pos, 4e7); return { value: r.value, win: r.win, refute: r.refute, nodes: r.nodes }; });
          if (t.value !== want) fail(`expected ${pz.expect.winner} to win`);
          if (t.win.slice().sort().join() !== pz.expect.win.slice().sort().join()) fail(`winning moves are [${t.win.join(' ')}], expected [${pz.expect.win.join(' ')}]`);
          how = `exhaustive search (${t.nodes.toLocaleString('en')} nodes): ${pz.expect.winner} wins; winning moves for the side to move: ${t.win.join(', ') || 'none'}`;
        } else {
          const r = memo(posKey(pos, 'value'), () => { const s = Solver.makeSolver(pos, 6e7); const w = s.solve(me); return { w, nodes: s.nodes }; });
          if (r.w !== want) fail(`expected ${pz.expect.winner} to win, solver says the other side`);
          how = `exhaustive search (${r.nodes.toLocaleString('en')} nodes): ${pz.expect.winner} wins with best play`;
        }
      } else if (pz.verify === 'rule' || pz.verify === 'source') {
        if (pz.verify === 'rule' && typeof pz.check !== 'function') fail('rule puzzles need a check function');
        if (pz.check) { const r = pz.check(H, memo, posKey); if (r !== true) fail('check failed: ' + r); }
        if (pz.line) { // cited continuation: must be legal alternating play starting with the answer
          const b = Int8Array.from(pos.board); let col = me;
          for (const c of pz.line) { if (!inBoard(c) || b[H.idx(c)] !== 0) { fail(`line move ${c} is not legal`); break; } b[H.idx(c)] = col; col = 3 - col; }
        }
        how = (pz.verify === 'rule' ? 'neighbour-rule check in code' : 'transcribed from the source; cells and legality checked') + (pz.checked ? ': ' + pz.checked : '');
      } else if (pz.verify === 'mcts') {
        if (pos.cols !== pos.rows) fail('mcts needs a square board');
        const r = memo(posKey(pos, 'mcts:' + pz.mcts), () => { const res = Core.analyze(pos.board, pos.cols, me, pz.mcts); return res.slice(0, 3).map(x => [x.cell, x.visits, +x.winrate.toFixed(3)]); });
        if (!pz.answer.includes(r[0][0])) fail(`tree search prefers ${r[0][0]} (${r[0][2]}), not the stated answer`);
        if (pz.line) { const b = Int8Array.from(pos.board); let col = me; for (const c of pz.line) { if (!inBoard(c) || b[H.idx(c)] !== 0) { fail(`line move ${c} is not legal`); break; } b[H.idx(c)] = col; col = 3 - col; } if (pz.lineWins && !Core.connect(b, pos.cols, pos.rows, me, null, null, false, false)) fail('the cited line does not end in a connection'); }
        how = `source position; tree search (${pz.mcts.toLocaleString('en')} simulations) ranks ${r[0][0]} first with ${(r[0][2] * 100).toFixed(0)}% for the mover` + (pz.line ? '; the cited line was replayed' + (pz.lineWins ? ' to a completed connection' : '') : '');
      } else fail('unknown verify mode ' + pz.verify);
      if (!pz.checked) pz.checked = { solve: 'exhaustive search', 'solve-answer': 'exhaustive search', 'solve-value': 'exhaustive search', rule: 'neighbour rule', source: 'cited source', mcts: 'tree search and cited line' }[pz.verify];
      report.rows.push({ id: pz.id, title: pz.title || '', verify: pz.verify, how });
      log(`${pz.id.padEnd(18)} ${pz.verify.padEnd(12)} ok`);
    } catch (e) { fail('exception: ' + e.message); }
  }
  return report;
}
module.exports = { verifyAll, helpers };
