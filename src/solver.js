/* Exhaustive Hex solver for small boards and fragments (Node only; used by the build and the tests).
 * Position: {cols, rows, board:Int8Array (0 empty, 1 red, 2 blue, 3 neutral wall), toMove, attacker, from, to}
 * The attacker wins by connecting (top-bottom for red, left-right for blue, or from[] -> to[] cells);
 * the defender wins if that becomes impossible. On a full board without walls this is exactly Hex.
 * Mustplay pruning: when the defender is to move, only cells inside the carrier of every attacker win
 * found so far can still help, so the candidate list shrinks to the intersection of those carriers. */
const Core = require('./core.js');
function makeSolver(pos, limitNodes) {
  const { cols, rows } = pos, N = cols * rows, att = pos.attacker, def = 3 - att;
  const b = Int8Array.from(pos.board);
  const from = pos.from || null, to = pos.to || null;
  const memoA = new Map(), memoD = new Map(); // keyed by position, one map per side to move
  const pow = []; let p3 = 1; for (let i = 0; i < N; i++) { pow.push(p3); p3 *= 3; }
  const useNum = N <= 33;
  let key = 0;
  if (useNum) for (let i = 0; i < N; i++) if (b[i] === 1 || b[i] === 2) key += b[i] * pow[i];
  const hist = [null, new Float64Array(N), new Float64Array(N)];
  let nodes = 0;
  const K = () => useNum ? key : b.join('');
  const bit = (i) => 1n << BigInt(i);
  // Result is from the mover's point of view: >= 0n means the mover wins and the value is the carrier
  // (set of empty cells the winning strategy needs); < 0n means the mover loses and -(value)-1n is the opponent's carrier.
  const symmetric = !from && !to && !b.includes(3);
  function wins(P) { // has P just won?
    if (P === att) return Core.connect(b, cols, rows, att, from, to, false, false);
    if (symmetric) return Core.connect(b, cols, rows, def, null, null, false, false);
    return !Core.connect(b, cols, rows, att, from, to, false, true);
  }
  function rec(P) {
    if (++nodes > limitNodes) throw new Error('node limit');
    const memo = P === att ? memoA : memoD, k = K();
    const hit = memo.get(k); if (hit !== undefined) return hit;
    const moves = []; for (let i = 0; i < N; i++) if (b[i] === 0) moves.push(i);
    const h = hist[P]; moves.sort((x, y) => h[y] - h[x]);
    let res = null, must = null, union = 0n;
    if (moves.length === 0) res = (P === att) === Core.connect(b, cols, rows, att, from, to, false, false) ? 0n : -1n;
    else {
      for (const m of moves) {
        if (must !== null && !(must & bit(m))) continue;
        b[m] = P; if (useNum) key += P * pow[m];
        const r = wins(P) ? -1n : rec(3 - P); // r from the opponent's view
        b[m] = 0; if (useNum) key -= P * pow[m];
        if (r < 0n) { res = (-r - 1n) | bit(m); h[m] += 1; break; }
        union |= r; must = must === null ? r : (must & r);
        if (must === 0n) break;
      }
      if (res === null) res = -union - 1n;
    }
    memo.set(k, res);
    return res;
  }
  return {
    board: b,
    /** winner (1 or 2) with `toMove` to play */
    solve(toMove) {
      if (Core.connect(b, cols, rows, att, from, to, false, false)) return att;
      if (!Core.connect(b, cols, rows, att, from, to, false, true)) return def;
      return rec(toMove) >= 0n ? toMove : 3 - toMove;
    },
    play(i, colour) { b[i] = colour; if (useNum) key += colour * pow[i]; },
    unplay(i) { if (useNum) key -= b[i] * pow[i]; b[i] = 0; },
    get nodes() { return nodes; }
  };
}
/** Full move table: for the side to move, which cells win, and for each losing cell the opponent's refuting reply. */
function moveTable(pos, limitNodes) {
  const S = makeSolver(pos, limitNodes || 3e7), N = pos.cols * pos.rows, me = pos.toMove, opp = 3 - me;
  const name = (i) => Core.cellName(i % pos.cols, (i - (i % pos.cols)) / pos.cols);
  const win = [], refute = {};
  const value = S.solve(me);
  for (let i = 0; i < N; i++) {
    if (S.board[i] !== 0) continue;
    S.play(i, me);
    const w = S.solve(opp);
    if (w === me) win.push(name(i));
    else {
      for (let j = 0; j < N; j++) {
        if (S.board[j] !== 0) continue;
        S.play(j, opp); const w2 = S.solve(me); S.unplay(j);
        if (w2 === opp) { refute[name(i)] = name(j); break; }
      }
    }
    S.unplay(i);
  }
  return { value, win, refute, nodes: S.nodes };
}
/** Build a solver position from a puzzle spec (see content.js). */
function fromSpec(sp) {
  const cols = sp.cols || sp.size, rows = sp.rows || sp.size, board = new Int8Array(cols * rows);
  const idx = (s) => { const p = Core.parseCell(s); if (!p || p.c >= cols || p.r >= rows) throw new Error('bad cell ' + s + ' in ' + sp.id); return p.r * cols + p.c; };
  const put = (list, v) => (list || []).forEach(s => { const i = idx(s); if (board[i] !== 0) throw new Error('cell used twice: ' + s + ' in ' + sp.id); board[i] = v; });
  put(sp.red, 1); put(sp.blue, 2); put(sp.wall, 3);
  const col = (x) => x === 'red' ? 1 : 2;
  const goal = sp.goal || {};
  return { cols, rows, board, toMove: col(sp.toMove), attacker: col(goal.attacker || sp.toMove),
    from: goal.from ? goal.from.map(idx) : null, to: goal.to ? goal.to.map(idx) : null };
}
module.exports = { makeSolver, moveTable, fromSpec };
