/* Hex Dojo core logic. Runs in the page, in the Web Worker and in Node (tests). */
var HexCore = (function () {
  'use strict';
  var L = 'abcdefghijklmnopqrstuvwxyz';
  var NB = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]; // cyclic order
  function cellName(c, r) { return L[c] + (r + 1); }
  function parseCell(s) {
    var m = /^([a-z])(\d{1,2})$/.exec(String(s).trim().toLowerCase());
    if (!m) return null;
    return { c: L.indexOf(m[1]), r: parseInt(m[2], 10) - 1 };
  }
  function neighbours(c, r, cols, rows) {
    var out = [];
    for (var k = 0; k < 6; k++) {
      var cc = c + NB[k][0], rr = r + NB[k][1];
      if (cc >= 0 && rr >= 0 && cc < cols && rr < rows) out.push([cc, rr]);
    }
    return out;
  }
  /* Rectangular connection test. colour 1 (red): top row -> bottom row; colour 2 (blue): left -> right.
     from / to (optional) are arrays of cell indexes that replace the default edges.
     wantPath: return the shortest connecting chain (array of indexes) or null.
     pass: empty cells count as the colour too ("could this colour still connect?"). */
  function connect(board, cols, rows, colour, from, to, wantPath, pass) {
    var N = cols * rows, seen = new Int32Array(N).fill(-2), q = [], i;
    var ok = function (v) { return v === colour || (pass && v === 0); };
    var isTo = null;
    if (to) { isTo = new Uint8Array(N); for (i = 0; i < to.length; i++) isTo[to[i]] = 1; }
    if (from) { for (i = 0; i < from.length; i++) if (ok(board[from[i]])) { seen[from[i]] = -1; q.push(from[i]); } }
    else if (colour === 1) { for (i = 0; i < cols; i++) if (ok(board[i])) { seen[i] = -1; q.push(i); } }
    else { for (i = 0; i < rows; i++) if (ok(board[i * cols])) { seen[i * cols] = -1; q.push(i * cols); } }
    for (var h = 0; h < q.length; h++) {
      var idx = q[h], c = idx % cols, r = (idx - c) / cols;
      var hit = isTo ? isTo[idx] === 1 : (colour === 1 ? r === rows - 1 : c === cols - 1);
      if (hit) {
        if (!wantPath) return true;
        var path = []; for (var p = idx; p >= 0; p = seen[p]) path.push(p);
        return path.reverse();
      }
      for (var k = 0; k < 6; k++) {
        var cc = c + NB[k][0], rr = r + NB[k][1];
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        var j = rr * cols + cc;
        if (seen[j] === -2 && ok(board[j])) { seen[j] = idx; q.push(j); }
      }
    }
    return wantPath ? null : false;
  }
  function connected(board, n, colour) { return connect(board, n, n, colour, null, null, false, false); }
  function winner(board, n) { return connected(board, n, 1) ? 1 : connected(board, n, 2) ? 2 : 0; }
  function winPath(board, n, colour) { return connect(board, n, n, colour, null, null, true, false); }

  /* Position after the first `upto` moves of a game {size, moves:[{m}]}. Same rules as hexkit.js. */
  function positionAt(g, upto) {
    var n = g.size, board = new Int8Array(n * n);
    var count = upto === undefined || upto === 'all' ? g.moves.length : Math.min(upto, g.moves.length);
    var placed = [], swapped = false, last = null;
    for (var i = 0; i < count; i++) {
      var mv = g.moves[i].m, colour = i % 2 === 0 ? 1 : 2;
      if (mv === 'swap') {
        var first = parseCell(g.moves[0].m);
        board[first.r * n + first.c] = 0;
        board[first.c * n + first.r] = 2;
        placed = [{ cell: cellName(first.r, first.c), colour: 2, num: 2 }];
        last = cellName(first.r, first.c); swapped = true;
      } else {
        var p = parseCell(mv);
        board[p.r * n + p.c] = colour;
        placed.push({ cell: mv, colour: colour, num: i + 1 });
        last = mv;
      }
    }
    return { board: board, n: n, toMove: count % 2 === 0 ? 1 : 2, placed: placed, last: last, swapped: swapped, count: count };
  }
  /* Is `mv` ("d4" or "swap") legal as the next move of game g? Returns '' if legal, else the reason. */
  function illegalReason(g, mv) {
    var pos = positionAt(g);
    if (winner(pos.board, pos.n)) return 'The game is already over.';
    mv = String(mv).trim().toLowerCase();
    if (mv === 'swap') {
      if (!g.swap) return 'The swap rule is off in this game.';
      if (g.moves.length !== 1) return 'Swap is only legal as move 2.';
      return '';
    }
    var p = parseCell(mv);
    if (!p || p.c < 0 || p.c >= g.size || p.r < 0 || p.r >= g.size) return 'Not a cell on this board.';
    if (pos.board[p.r * g.size + p.c] !== 0) return 'That cell is occupied.';
    return '';
  }

  /* Monte Carlo tree search with RAVE and bridge-saving playouts (port of hexkit.js analyze, made incremental). */
  function Search(board0, n, toMove) {
    var N2 = n * n;
    var mk = function (move) { return { move: move, children: null, N: 0, W: 0, rN: 0, rW: 0 }; };
    var root = mk(-1), owner = new Int8Array(N2), b = new Int8Array(N2), order = new Int32Array(N2), K = 400;
    var seen = new Uint8Array(N2), stack = new Int32Array(N2);
    function redConnected() {
      seen.fill(0); var sp = 0, i;
      for (i = 0; i < n; i++) if (b[i] === 1) { seen[i] = 1; stack[sp++] = i; }
      while (sp) {
        var idx = stack[--sp], c = idx % n, r = (idx - c) / n;
        if (r === n - 1) return true;
        for (var k = 0; k < 6; k++) {
          var cc = c + NB[k][0], rr = r + NB[k][1];
          if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue;
          var j = rr * n + cc;
          if (!seen[j] && b[j] === 1) { seen[j] = 1; stack[sp++] = j; }
        }
      }
      return false;
    }
    this.sims = 0;
    this.run = function (sims) {
      for (var s = 0; s < sims; s++) {
        b.set(board0); owner.fill(0);
        var node = root, player = toMove, pathNodes = [root], pathPlayers = [], last = -1, i;
        for (;;) {
          if (node.children === null) { node.children = []; for (i = 0; i < N2; i++) if (b[i] === 0) node.children.push(mk(i)); }
          if (node.children.length === 0) break;
          var best = null, bestV = -1, lg = Math.log(node.N + 2);
          for (i = 0; i < node.children.length; i++) {
            var ch = node.children[i], v;
            if (ch.N === 0 && ch.rN === 0) v = 1.5 + Math.random();
            else {
              var beta = Math.sqrt(K / (3 * ch.N + K));
              var q = ch.N ? ch.W / ch.N : 0.5, qr = ch.rN ? ch.rW / ch.rN : q;
              v = (1 - beta) * q + beta * qr + 0.25 * Math.sqrt(lg / (ch.N + 1)) + Math.random() * 1e-6;
            }
            if (v > bestV) { bestV = v; best = ch; }
          }
          b[best.move] = player; owner[best.move] = player; last = best.move;
          pathPlayers.push(player); pathNodes.push(best);
          player = 3 - player;
          var fresh = best.N === 0;
          node = best;
          if (fresh) break;
        }
        var m = 0;
        for (i = 0; i < N2; i++) if (b[i] === 0) order[m++] = i;
        for (i = m - 1; i > 0; i--) { var jj = (Math.random() * (i + 1)) | 0; var t = order[i]; order[i] = order[jj]; order[jj] = t; }
        var ptr = 0, remaining = m;
        while (remaining > 0) {
          var mv = -1;
          if (last >= 0) {
            var c = last % n, r = (last - c) / n, start = (Math.random() * 6) | 0;
            for (var k = 0; k < 6 && mv < 0; k++) {
              var i0 = (start + k) % 6, i1 = (i0 + 1) % 6, i2 = (i0 + 2) % 6;
              var c0 = c + NB[i0][0], r0 = r + NB[i0][1], c1 = c + NB[i1][0], r1 = r + NB[i1][1], c2 = c + NB[i2][0], r2 = r + NB[i2][1];
              if (c1 < 0 || r1 < 0 || c1 >= n || r1 >= n) continue;
              if (c0 < 0 || r0 < 0 || c0 >= n || r0 >= n) continue;
              if (c2 < 0 || r2 < 0 || c2 >= n || r2 >= n) continue;
              if (b[r0 * n + c0] === player && b[r2 * n + c2] === player && b[r1 * n + c1] === 0) mv = r1 * n + c1;
            }
          }
          if (mv < 0) { while (b[order[ptr]] !== 0) ptr++; mv = order[ptr++]; }
          b[mv] = player; owner[mv] = player; last = mv; player = 3 - player; remaining--;
        }
        var win = redConnected() ? 1 : 2;
        root.N++;
        for (i = 0; i < pathPlayers.length; i++) {
          var p = pathPlayers[i], parent = pathNodes[i], child = pathNodes[i + 1];
          child.N++; if (win === p) child.W++;
          var kids = parent.children;
          for (var x = 0; x < kids.length; x++) { var kc = kids[x]; if (owner[kc.move] === p) { kc.rN++; if (win === p) kc.rW++; } }
        }
      }
      this.sims += sims;
    };
    this.result = function () {
      if (!root.children) return [];
      return root.children.slice().sort(function (a, c) { return c.N - a.N; }).map(function (k) {
        return { idx: k.move, cell: cellName(k.move % n, (k.move - (k.move % n)) / n), visits: k.N, winrate: k.N ? k.W / k.N : 0 };
      });
    };
  }
  /* A move that wins on the spot for `player`, or -1. */
  function instantWin(board, n, player) {
    for (var i = 0; i < n * n; i++) {
      if (board[i] !== 0) continue;
      board[i] = player; var w = connected(board, n, player); board[i] = 0;
      if (w) return i;
    }
    return -1;
  }
  function analyze(board, n, toMove, sims) { var s = new Search(board, n, toMove); s.run(sims); return s.result(); }

  /* Bridge partners of a cell: the cells two steps away that share exactly two neighbours with it. */
  function bridgeLinks(c, r, cols, rows) {
    var out = [];
    for (var k = 0; k < 6; k++) {
      var a = NB[k], b2 = NB[(k + 1) % 6];
      var tc = c + a[0] + b2[0], tr = r + a[1] + b2[1];
      if (tc < 0 || tr < 0 || tc >= cols || tr >= rows) continue;
      out.push({ to: [tc, tr], via: [[c + a[0], r + a[1]], [c + b2[0], r + b2[1]]] });
    }
    return out;
  }
  return { L: L, NB: NB, cellName: cellName, parseCell: parseCell, neighbours: neighbours, connect: connect, connected: connected,
    winner: winner, winPath: winPath, positionAt: positionAt, illegalReason: illegalReason, Search: Search, analyze: analyze,
    instantWin: instantWin, bridgeLinks: bridgeLinks };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HexCore;
