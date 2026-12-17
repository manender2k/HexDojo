/* HexBoard: SVG board renderer shared by every view. Depends on HexCore (core.js). */
(function () {
  "use strict";
  var C = HexCore;
  var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var NAME = [null, "red", "blue"];
  /* ---------- board drawing ---------- */
  var S = 30, W = Math.sqrt(3) * S;
  /* o: {cols, rows, board, edges:{top,bottom,left,right}, numbers:{idx:n}, marks:{cell:text}, shade:{cell:colour},
        ghost:[{cell,colour}], links:[[a,b,colour]], last:idx, path:[idx], hint:idx, clickable:bool, coords:bool,
        optional (Arena additions): cls:"extra svg classes", heat:{idx:0..1}, heatColour:"red"|"blue"|"accent",
        badges:[{cell, text, colour:1|2|"gold", cls}] or {idx: {text, cls, colour}}, arrows:[[fromCell, toCell, "red"|"blue"|"gold"|...]], fresh:idx (stone gets class "fresh" for a drop animation),
        dots:[{cell, colour:1|2|"accent", kind:"dot"|"ring", cls}] (quiet suggestion markers on empty cells)}
     Every stone carries data-i="idx"; stones on o.path also get class "inpath" and style --k (order along the chain, 0 = first edge);
     edge lines carry a side class e-top|e-bottom|e-left|e-right; win rings carry --k too. HexBoard.geom gives cell centres for overlays. */
  function boardSVG(o) {
    var cols = o.cols, rows = o.rows, b = o.board, edges = o.edges || {};
    var cx = function (c, r) { return W / 2 + W * (c + r / 2); }, cy = function (c, r) { return S + 1.5 * S * r; };
    var corner = function (c, r, k) { var a = (-90 + 60 * k) * Math.PI / 180; return [cx(c, r) + S * Math.cos(a), cy(c, r) + S * Math.sin(a)]; };
    var f = function (x) { return x.toFixed(1); }, pt = function (p) { return f(p[0]) + ',' + f(p[1]); };
    var at = function (name) { var p = C.parseCell(name); return [cx(p.c, p.r), cy(p.c, p.r)]; };
    var vis = function (c, r) { return c >= 0 && r >= 0 && c < cols && r < rows && b[r * cols + c] !== 3; };
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, c, r, k;
    for (r = 0; r < rows; r++) for (c = 0; c < cols; c++) if (vis(c, r)) {
      minX = Math.min(minX, cx(c, r) - W / 2); maxX = Math.max(maxX, cx(c, r) + W / 2);
      minY = Math.min(minY, cy(c, r) - S); maxY = Math.max(maxY, cy(c, r) + S);
    }
    var coords = o.coords !== false, pad = coords ? 30 : 8;
    var vb = [minX - pad, minY - pad, maxX - minX + pad + 10, maxY - minY + pad + 10];
    var out = '<svg class="board' + (o.clickable ? ' clickable' : '') + (o.cls ? ' ' + esc(o.cls) : '') + '" xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.map(f).join(' ') +
      '" style="max-width:' + Math.round(vb[2] * (o.scale || 1.15)) + 'px" role="img" aria-label="Hex board">';
    var shade = o.shade || {}, marks = o.marks || {}, numbers = o.numbers || {};
    for (r = 0; r < rows; r++) for (c = 0; c < cols; c++) {
      if (!vis(c, r)) continue;
      var name = C.cellName(c, r), pts = [0, 1, 2, 3, 4, 5].map(function (q) { return pt(corner(c, r, q)); }).join(' ');
      out += '<polygon class="cell' + (b[r * cols + c] === 0 ? ' empty' : '') + (shade[name] ? ' s-' + shade[name] : '') + '" data-c="' + name + '" points="' + pts + '"/>';
    }
    if (o.heat) for (k in o.heat) {
      var hi = +k, hv = Math.max(0, Math.min(1, +o.heat[k] || 0)), hc = hi % cols, hr = (hi - hc) / cols;
      if (!vis(hc, hr) || hv <= 0) continue;
      out += '<polygon class="heat heat-' + (o.heatColour || "accent") + '" style="opacity:' + (0.12 + 0.6 * hv).toFixed(2) + '" points="' + [0, 1, 2, 3, 4, 5].map(function (q) { return pt(corner(hc, hr, q)); }).join(" ") + '"/>';
    }
    var seg = function (c, r, k1, k2, col, side) { var a = corner(c, r, k1), z = corner(c, r, k2); return '<line class="edge ' + col + ' e-' + side + '" x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(z[0]) + '" y2="' + f(z[1]) + '"/>'; };
    for (c = 0; c < cols; c++) {
      if (edges.top && vis(c, 0)) out += seg(c, 0, 5, 0, edges.top, 'top') + seg(c, 0, 0, 1, edges.top, 'top');
      if (edges.bottom && vis(c, rows - 1)) out += seg(c, rows - 1, 2, 3, edges.bottom, 'bottom') + seg(c, rows - 1, 3, 4, edges.bottom, 'bottom');
    }
    for (r = 0; r < rows; r++) {
      if (edges.left && vis(0, r)) out += seg(0, r, 4, 5, edges.left, 'left') + seg(0, r, 3, 4, edges.left, 'left');
      if (edges.right && vis(cols - 1, r)) out += seg(cols - 1, r, 1, 2, edges.right, 'right') + seg(cols - 1, r, 0, 1, edges.right, 'right');
    }
    if (coords) {
      for (c = 0; c < cols; c++) { for (r = 0; r < rows; r++) if (vis(c, r)) break; if (r < rows) out += '<text class="coord" x="' + f(cx(c, r) - (r ? W / 4 : 0)) + '" y="' + f(cy(c, r) - S - 8) + '">' + C.L[c] + '</text>'; }
      for (r = 0; r < rows; r++) { for (c = 0; c < cols; c++) if (vis(c, r)) break; if (c < cols) out += '<text class="coord" x="' + f(cx(c, r) - W / 2 - 13) + '" y="' + f(cy(c, r) + 5) + '">' + (r + 1) + '</text>'; }
    }
    (o.links || []).forEach(function (lk) { var a = at(lk[0]), z = at(lk[1]); out += '<line class="link ' + (lk[2] || 'red') + '" x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(z[0]) + '" y2="' + f(z[1]) + '"/>'; });
    var pathK = {}; (o.path || []).forEach(function (i, k) { pathK[i] = k; });
    var stone = function (x, y, col, label, ghost, fresh, i) {
      var pk = i !== undefined ? pathK[i] : undefined;
      var sv = '<circle class="stone ' + NAME[col] + (ghost ? ' ghost' : '') + (fresh ? ' fresh' : '') + (pk !== undefined ? ' inpath' : '') + '"' + (i !== undefined ? ' data-i="' + i + '"' : '') + (pk !== undefined ? ' style="--k:' + pk + '"' : '') + ' cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(S * 0.68) + '"/>';
      if (label !== undefined && label !== null) sv += '<text class="num" x="' + f(x) + '" y="' + f(y + 6) + '" font-size="' + (String(label).length > 2 ? 13 : 17) + '">' + esc(label) + '</text>';
      else if (col === 2) sv += '<circle class="ring" cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(S * 0.42) + '"/>';
      return sv;
    };
    for (r = 0; r < rows; r++) for (c = 0; c < cols; c++) {
      var v = b[r * cols + c]; if (v !== 1 && v !== 2) continue;
      var nm = C.cellName(c, r), lab = numbers[r * cols + c] !== undefined ? numbers[r * cols + c] : marks[nm];
      out += stone(cx(c, r), cy(c, r), v, lab, false, o.fresh === r * cols + c, r * cols + c);
    }
    (o.ghost || []).forEach(function (g) { var p = at(g.cell); out += stone(p[0], p[1], g.colour, g.label, true); });
    (o.dots || []).forEach(function (d) {
      var p = C.parseCell(d.cell); if (!p || !vis(p.c, p.r)) return;
      var dc = d.colour === 1 || d.colour === 2 ? NAME[d.colour] : (d.colour || 'accent'), ring = d.kind === 'ring';
      out += '<circle class="bdot ' + (ring ? 'bring ' : '') + esc(dc) + (d.cls ? ' ' + esc(d.cls) : '') + '" cx="' + f(cx(p.c, p.r)) + '" cy="' + f(cy(p.c, p.r)) + '" r="' + f(S * (ring ? 0.5 : 0.2)) + '"/>';
    });
    for (k in marks) { var pc = C.parseCell(k); if (!pc || !vis(pc.c, pc.r) || b[pc.r * cols + pc.c] !== 0) continue; var m = at(k); out += '<text class="mark" x="' + f(m[0]) + '" y="' + f(m[1] + 7) + '" font-size="' + (String(marks[k]).length > 2 ? 14 : 20) + '">' + esc(marks[k]) + '</text>'; }
    (o.path || []).forEach(function (i, k) { var x = i % cols, y = (i - x) / cols; out += '<circle class="win" style="--k:' + k + '" cx="' + f(cx(x, y)) + '" cy="' + f(cy(x, y)) + '" r="' + f(S * 0.8) + '"/>'; });
    if (o.last !== undefined && o.last !== null && o.last >= 0) { var lx = o.last % cols, ly = (o.last - lx) / cols; out += '<circle class="last" cx="' + f(cx(lx, ly)) + '" cy="' + f(cy(lx, ly)) + '" r="' + f(S * 0.8) + '"/>'; }
    if (o.hint !== undefined && o.hint !== null && o.hint >= 0) { var hx = o.hint % cols, hy = (o.hint - hx) / cols; out += '<circle class="hint" cx="' + f(cx(hx, hy)) + '" cy="' + f(cy(hx, hy)) + '" r="' + f(S * 0.72) + '"/>'; }
    (o.arrows || []).forEach(function (ar, k) {
      var a = at(ar[0]), z = at(ar[1]), dx = z[0] - a[0], dy = z[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / L, uy = dy / L, col = esc(ar[2] || "gold");
      var x1 = a[0] + ux * S * 0.35, y1 = a[1] + uy * S * 0.35, x2 = z[0] - ux * S * 0.55, y2 = z[1] - uy * S * 0.55, hw = S * 0.28;
      out += '<g class="arrow ' + col + '"><line x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '"/><polygon points="' + f(x2 + ux * hw * 1.6) + "," + f(y2 + uy * hw * 1.6) + " " + f(x2 - uy * hw) + "," + f(y2 + ux * hw) + " " + f(x2 + uy * hw) + "," + f(y2 - ux * hw) + '"/></g>';
    });
    var badgeList = o.badges || [];
    if (!Array.isArray(badgeList)) badgeList = Object.keys(badgeList).map(function (i) { var v = o.badges[i] || {}; return { cell: C.cellName(i % cols, (i - i % cols) / cols), text: v.text, cls: v.cls, colour: v.colour }; });
    badgeList.forEach(function (bd) {
      var p = C.parseCell(bd.cell); if (!p || !vis(p.c, p.r)) return;
      var bx = cx(p.c, p.r) + S * 0.52, by = cy(p.c, p.r) - S * 0.5, bc = bd.colour === 1 || bd.colour === 2 ? NAME[bd.colour] : (bd.colour || "gold");
      out += '<g class="badge ' + esc(bc) + (bd.cls ? " " + esc(bd.cls) : "") + '"><circle cx="' + f(bx) + '" cy="' + f(by) + '" r="' + f(S * 0.38) + '"/><text x="' + f(bx) + '" y="' + f(by + 4.5) + '">' + esc(bd.text) + '</text></g>';
    });
    return out + '</svg>';
  }
  function mountBoard(host, o, onCell) {
    host.innerHTML = '<div class="boardwrap">' + boardSVG(o) + '</div>';
    if (onCell) host.firstChild.firstChild.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-c]') : null;
      if (t) onCell(t.getAttribute('data-c'));
    });
  }
  /* board data from a puzzle / diagram spec */
  function specBoard(sp) {
    var cols = sp.cols || sp.size, rows = sp.rows || sp.size, b = new Int8Array(cols * rows);
    var ix = function (s) { var p = C.parseCell(s); return p.r * cols + p.c; };
    (sp.red || []).forEach(function (s) { b[ix(s)] = 1; }); (sp.blue || []).forEach(function (s) { b[ix(s)] = 2; }); (sp.wall || []).forEach(function (s) { b[ix(s)] = 3; });
    var full = !sp.cols && !sp.rows && !(sp.wall && sp.wall.length);
    return { cols: cols, rows: rows, board: b, ix: ix, edges: sp.edges || (full ? { top: 'red', bottom: 'red', left: 'blue', right: 'blue' } : {}) };
  }
  /* geometry for overlays drawn in the same viewBox: centre of cell (c, r), hex radius S */
  var geom = { S: S, W: W, x: function (c, r) { return W / 2 + W * (c + r / 2); }, y: function (c, r) { return S + 1.5 * S * r; } };
  /* the outer outline of a full cols x rows board as a closed list of [x, y] points (same viewBox as svg()),
     clockwise from the top-left corner: top edge, right edge, bottom edge, left edge. Used for overlays. */
  function outline(cols, rows) {
    rows = rows || cols;
    var k = function (c, r, q) { var a = (-90 + 60 * q) * Math.PI / 180; return [geom.x(c, r) + S * Math.cos(a), geom.y(c, r) + S * Math.sin(a)]; };
    var out = [], c, r;
    for (c = 0; c < cols; c++) { out.push(k(c, 0, 5)); out.push(k(c, 0, 0)); }
    for (r = 0; r < rows; r++) { out.push(k(cols - 1, r, 1)); out.push(k(cols - 1, r, 2)); }
    for (c = cols - 1; c >= 0; c--) { out.push(k(c, rows - 1, 3)); out.push(k(c, rows - 1, 4)); }
    for (r = rows - 1; r >= 0; r--) { out.push(k(0, r, 5)); if (r > 0) out.push(k(0, r - 1, 4)); }
    return out;
  }
  window.HexBoard = { svg: boardSVG, mount: mountBoard, specBoard: specBoard, geom: geom, outline: outline };
})();
