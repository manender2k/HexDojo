/* HexNet: multiplayer transport for Hex Dojo (window.HexNet). No dependencies on other modules.
 *
 * Transports
 *   'peerjs' : WebRTC data channel, signalled through the free public PeerJS broker (0.peerjs.com).
 *              The PeerJS library is loaded lazily from a CDN (pinned version) only when host/join is called.
 *   'local'  : BroadcastChannel between two tabs/windows of the same browser (testing, same-device play, offline).
 *
 * PRIVACY
 *   - WebRTC reveals each player's IP addresses (local and public) to the other player. Only play with people you trust
 *     with that, or use a VPN.
 *   - The PeerJS broker sees the peer ids ("hexdojo-<CODE>" and a random id for the guest) and the connection
 *     metadata (SDP / ICE candidates, which contain IP addresses) needed to set up the call. No game data ever passes
 *     through the broker: moves and chat travel peer to peer over the encrypted (DTLS) data channel.
 *   - Public STUN servers (Google, used by PeerJS defaults) see your public IP address.
 *   - Messages carry only game data (moves, clocks, names, chat). Received data is validated, rebuilt field by field,
 *     and never evaluated.
 *
 * SELF-HOSTING A BROKER LATER
 *   npm i -g peer && peerjs --port 9000 --key hexdojo --path /myapp   (or deploy the "peer" package to any Node host)
 *   then set, before host/join:
 *     HexNet.config.peerOptions = { host: 'your.host', port: 443, path: '/myapp', key: 'hexdojo', secure: true };
 *   For players behind strict NATs add a TURN server:
 *     HexNet.config.peerOptions.config = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' },
 *                                          { urls: 'turn:your.turn:3478', username: 'u', credential: 'p' }] };
 *
 * API (see docs/CONTRACTS.md)
 *   const room = await HexNet.host({ name, settings, transport? }, handlers)   // room.code, room.link
 *   const room = await HexNet.join(code, { name, transport? }, handlers)
 *   handlers = {
 *     onOpen(peerInfo)        // peer said hello. peerInfo = { name, settings, role, transport, reconnected:false }
 *     onMessage(msg)          // validated game message ({t:'start'|'move'|'resign'|'timeout'|'rematch?'|'rematch!'|'chat'|'sync'})
 *     onClose(reason)         // 'left' (peer closed), 'lost' (no reconnect within 60 s), 'closed' (you called close), 'full'
 *     onError(err)            // err.code: 'cdn' | 'broker' | 'not-found' | 'taken' | 'timeout' | 'unsupported' | 'webrtc'
 *     onPeerLost()            // optional: connection dropped, trying to reconnect for up to 60 s (show "reconnecting...")
 *     onReconnect(peerInfo)   // optional: peer is back (peerInfo.reconnected = true). Host: send {t:'sync', game}.
 *     getSync()               // optional, host only: return the current game record; HexNet then sends {t:'sync', game}
 *                             // automatically on reconnect (before onReconnect is called).
 *   }
 *   room.send(msg)  -> true if sent now, false if queued (peer currently lost; queue flushed on reconnect)
 *   room.close()
 *   room.code, room.link, room.role ('host'|'guest'), room.transport, room.status ('waiting'|'open'|'lost'|'closed')
 *   HexNet.transports() -> ['peerjs', 'local']
 *   HexNet.parseJoinHash(location.hash) -> { code, transport } | null      // link format: #join=CODE  or  #join=CODE&t=local
 *   HexNet.normalizeCode(text) -> 'ABC234' | null
 */
(function () {
  "use strict";

  var PEERJS_VERSION = "1.5.4";
  var PEERJS_URLS = [
    "https://unpkg.com/peerjs@" + PEERJS_VERSION + "/dist/peerjs.min.js",
    "https://cdn.jsdelivr.net/npm/peerjs@" + PEERJS_VERSION + "/dist/peerjs.min.js"
  ];
  var ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I, L, O, 0, 1
  var CODE_LEN = 6;
  var PREFIX = "hexdojo-";
  var PING_MS = 5000, DEAD_MS = 15000, GRACE_MS = 60000, RETRY_MS = 3000, CONNECT_TIMEOUT_MS = 15000;
  var MAX_RAW = 256 * 1024;

  var config = { peerOptions: {}, debug: false, peerjsUrls: PEERJS_URLS }; // peerjsUrls: override to self-host the library

  function log() { if (config.debug && window.console) console.log.apply(console, ["[HexNet]"].concat([].slice.call(arguments))); }
  function err(code, message) { var e = new Error(message); e.code = code; return e; }
  function call(h, name) {
    if (h && typeof h[name] === "function") {
      try { return h[name].apply(null, [].slice.call(arguments, 2)); } catch (e) { if (window.console) console.error("[HexNet] handler " + name + " threw", e); }
    }
  }
  function rand(n) {
    var out = "", a = new Uint32Array(n);
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (var i = 0; i < n; i++) out += ALPHABET[a[i] % ALPHABET.length];
    return out;
  }
  function newCode() { return rand(CODE_LEN); }
  function normalizeCode(s) {
    if (typeof s !== "string") return null;
    s = s.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (s.length !== CODE_LEN) return null;
    for (var i = 0; i < s.length; i++) if (ALPHABET.indexOf(s[i]) < 0) return null;
    return s;
  }
  function pageUrl() { var h = location.href, i = h.indexOf("#"); return i < 0 ? h : h.slice(0, i); }
  function makeLink(code, transport) { return pageUrl() + "#join=" + code + (transport === "local" ? "&t=local" : ""); }
  function parseJoinHash(hash) {
    var m = /[#&]join=([A-Za-z0-9-]+)/.exec(hash || "");
    if (!m) return null;
    var code = normalizeCode(m[1]);
    if (!code) return null;
    return { code: code, transport: /[#&]t=local\b/.test(hash) ? "local" : "peerjs" };
  }

  /* ---------------- message validation (never eval, rebuild only known fields) ---------------- */
  var isObj = function (o) { return o !== null && typeof o === "object" && !Array.isArray(o); };
  var isNum = function (x) { return typeof x === "number" && isFinite(x); };
  var str = function (x, max) { return typeof x === "string" && x.length <= max; };
  function plain(o, maxLen) {
    // deep copy of a JSON-safe object, bounded size; returns undefined if not acceptable
    if (o === undefined || o === null) return o === null ? null : undefined;
    try { var s = JSON.stringify(o); if (!s || s.length > maxLen) return undefined; return JSON.parse(s); } catch (e) { return undefined; }
  }
  var CELL_RE = /^(swap|[a-z]{1,2}[1-9][0-9]?)$/;
  function cleanMsg(m) {
    if (!isObj(m) || typeof m.t !== "string") return null;
    switch (m.t) {
      case "hello": {
        var h = { t: "hello", name: str(m.name, 40) ? m.name : "Opponent" };
        if (m.settings !== undefined) { var st = plain(m.settings, 4000); if (!isObj(st)) return null; h.settings = st; }
        return h;
      }
      case "start": {
        var s = plain(m.settings, 4000); if (!isObj(s)) return null;
        if (m.hostColour !== "red" && m.hostColour !== "blue" && m.hostColour !== 1 && m.hostColour !== 2) return null;
        return { t: "start", settings: s, hostColour: m.hostColour };
      }
      case "move": {
        if (typeof m.m !== "string" || !CELL_RE.test(m.m)) return null;
        if (!isNum(m.ply) || m.ply < 1 || m.ply > 1000 || Math.floor(m.ply) !== m.ply) return null;
        var mv = { t: "move", m: m.m, ply: m.ply };
        if (m.clock !== undefined && m.clock !== null) { if (!isNum(m.clock)) return null; mv.clock = m.clock; }
        if (m.ms !== undefined) { if (!isNum(m.ms)) return null; mv.ms = m.ms; }
        return mv;
      }
      case "resign": case "timeout": case "rematch?": case "rematch!": case "ping":
        return { t: m.t };
      case "chat":
        if (typeof m.text !== "string" || !m.text.length) return null;
        return { t: "chat", text: m.text.slice(0, 500) };
      case "sync": {
        var g = plain(m.game, 200000);
        if (!isObj(g) || !Array.isArray(g.moves) || g.moves.length > 1000 || !isNum(g.size)) return null;
        return { t: "sync", game: g };
      }
      case "bye":
        return { t: "bye", reason: str(m.reason, 20) ? m.reason : "left" };
      default:
        return null;
    }
  }
  // wire envelope: {hd:1, sid, s, msg}
  function parseEnvelope(raw) {
    if (typeof raw !== "string" || raw.length > MAX_RAW) return null;
    var e; try { e = JSON.parse(raw); } catch (x) { return null; }
    if (!isObj(e) || e.hd !== 1 || !str(e.sid, 40) || !isNum(e.s)) return null;
    var msg = cleanMsg(e.msg);
    if (!msg) return null;
    return { sid: e.sid, s: e.s, msg: msg };
  }

  /* ---------------- Session: protocol shared by all transports ----------------
     A "pipe" is { send(rawString), close() } supplied by a transport. The transport calls
     session.receive(raw, pipe) for incoming data and session.pipeDown(pipe) when a pipe closes. */
  function Session(role, transport, info, handlers) {
    var self = this;
    this.role = role; this.transport = transport; this.info = info || {}; this.h = handlers || {};
    this.sid = rand(12); this.seq = 0;
    this.pipe = null; this.pending = null;   // pending: pipe awaiting hello (host side)
    this.peerSid = null; this.peerSeq = -1; this.peerInfo = null;
    this.status = "waiting"; this.lastHeard = 0; this.queue = []; this.graceTimer = null; this.everOpen = false;
    this.onLost = null;   // transport hook (guest: start reconnecting)
    this.onBack = null;   // transport hook
    this.onEnd = null;    // transport cleanup
    this.timer = setInterval(function () { self.tick(); }, PING_MS);
  }
  Session.prototype.wrap = function (msg) { return JSON.stringify({ hd: 1, sid: this.sid, s: ++this.seq, msg: msg }); };
  Session.prototype.rawSend = function (pipe, msg) {
    try { pipe.send(this.wrap(msg)); return true; } catch (e) { log("send failed", e); return false; }
  };
  Session.prototype.helloMsg = function () {
    var m = { t: "hello", name: String(this.info.name || (this.role === "host" ? "Host" : "Guest")).slice(0, 40) };
    if (this.role === "host" && this.info.settings) m.settings = this.info.settings;
    return m;
  };
  // guest: a new pipe is ready, introduce ourselves
  Session.prototype.attach = function (pipe) {
    if (this.status === "closed") { try { pipe.close(); } catch (e) {} return; }
    if (this.pending && this.pending !== pipe) { try { this.pending.close(); } catch (e) {} }
    this.pending = pipe;
    this.rawSend(pipe, this.helloMsg());
  };
  Session.prototype.receive = function (raw, pipe) {
    if (this.status === "closed") return;
    var env = parseEnvelope(raw);
    if (!env) { log("dropped malformed message"); return; }
    var msg = env.msg;
    if (pipe !== this.pipe) {
      // only a hello may arrive on a not-yet-adopted pipe
      if (msg.t === "bye" && pipe === this.pending && this.status === "waiting") {
        if (this.rejectOpen) this.rejectOpen(err("full", "This room already has two players."));
        this.end("full", false); return;
      }
      if (msg.t !== "hello") return;
      return this.adopt(pipe, env);
    }
    if (env.sid !== this.peerSid) return;            // stale sender
    if (env.s <= this.peerSeq) return;               // duplicate / replay
    this.peerSeq = env.s; this.lastHeard = Date.now();
    if (msg.t === "ping" || msg.t === "hello") return;
    if (msg.t === "bye") { this.end(msg.reason === "full" ? "full" : "left", true); return; }
    call(this.h, "onMessage", msg);
  };
  Session.prototype.adopt = function (pipe, env) {
    var msg = env.msg, alive = this.pipe && this.status === "open" && Date.now() - this.lastHeard < DEAD_MS;
    if (this.role === "host" && this.peerSid && env.sid !== this.peerSid && alive) {
      // somebody else while our guest is connected: room is full
      this.rawSend(pipe, { t: "bye", reason: "full" });
      setTimeout(function () { try { pipe.close(); } catch (e) {} }, 300);
      return;
    }
    var reconnected = !!this.peerSid && env.sid === this.peerSid;
    if (!reconnected) { this.peerSeq = -1; }
    if (env.s <= this.peerSeq) return;
    var old = this.pipe;
    this.pipe = pipe; this.pending = null;
    if (old && old !== pipe) { try { old.close(); } catch (e) {} }
    this.peerSid = env.sid; this.peerSeq = env.s; this.lastHeard = Date.now();
    if (this.role === "host") this.rawSend(pipe, this.helloMsg());
    clearTimeout(this.graceTimer); this.graceTimer = null;
    var wasOpen = this.everOpen;
    this.status = "open"; this.everOpen = true;
    this.peerInfo = { name: msg.name, settings: msg.settings, role: this.role === "host" ? "guest" : "host", transport: this.transport, reconnected: reconnected };
    var q = this.queue; this.queue = [];
    for (var i = 0; i < q.length; i++) this.rawSend(pipe, q[i]);
    if (this.onBack) this.onBack();
    if (reconnected && wasOpen) {
      if (this.role === "host" && typeof this.h.getSync === "function") {
        var g; try { g = this.h.getSync(); } catch (e) { g = null; }
        if (g) this.rawSend(pipe, { t: "sync", game: g });
      }
      call(this.h, "onReconnect", this.peerInfo);
    } else {
      if (this.resolveOpen) this.resolveOpen();
      call(this.h, "onOpen", this.peerInfo);
    }
  };
  Session.prototype.send = function (msg) {
    if (this.status === "closed") return false;
    var clean = cleanMsg(msg);
    if (!clean || clean.t === "bye" || clean.t === "hello") throw err("bad-message", "HexNet: invalid message " + JSON.stringify(msg));
    if (this.status === "open" && this.pipe) return this.rawSend(this.pipe, clean);
    this.queue.push(clean);
    if (this.queue.length > 200) this.queue.shift();
    return false;
  };
  Session.prototype.tick = function () {
    if (this.status !== "open" || !this.pipe) return;
    this.rawSend(this.pipe, { t: "ping" });
    if (Date.now() - this.lastHeard > DEAD_MS) this.lost("silence");
  };
  Session.prototype.pipeDown = function (pipe) {
    if (pipe === this.pending) this.pending = null;
    if (pipe === this.pipe && this.status === "open") this.lost("closed");
  };
  Session.prototype.lost = function (why) {
    if (this.status !== "open") return;
    var self = this;
    log("peer lost:", why);
    this.status = "lost";
    try { this.pipe && this.pipe.close(); } catch (e) {}
    this.pipe = null;
    call(this.h, "onPeerLost", why);
    this.graceTimer = setTimeout(function () { self.end("lost", true); }, GRACE_MS);
    if (this.onLost) this.onLost();
  };
  Session.prototype.end = function (reason, notify) {
    if (this.status === "closed") return;
    var p = this.pipe;
    if (reason === "closed" && p) this.rawSend(p, { t: "bye", reason: "left" });
    this.status = "closed";
    clearInterval(this.timer); clearTimeout(this.graceTimer);
    this.pipe = null;
    var self = this;
    setTimeout(function () { try { p && p.close(); } catch (e) {} if (self.onEnd) self.onEnd(); }, 200);
    if (notify) call(this.h, "onClose", reason);
  };

  function makeRoom(session, code) {
    var room = {
      code: code, link: makeLink(code, session.transport), role: session.role, transport: session.transport,
      send: function (msg) { return session.send(msg); },
      close: function () { session.end("closed", false); },
      get peer() { return session.peerInfo; },
      _drop: function () { var p = session.pipe; if (p) { try { p.close(); } catch (e) {} session.pipeDown(p); } } // testing: simulate a dropped connection
    };
    Object.defineProperty(room, "status", { get: function () { return session.status; }, set: function () {}, enumerable: true });
    return room;
  }

  /* ---------------- transport: local (BroadcastChannel) ---------------- */
  function localHost(info, handlers) {
    if (typeof BroadcastChannel === "undefined") return Promise.reject(err("unsupported", "This browser has no BroadcastChannel."));
    var tries = 0;
    function attempt() {
      var code = newCode(), ch = new BroadcastChannel(PREFIX + code), me = rand(10);
      return new Promise(function (resolve, reject) {
        var taken = false;
        ch.onmessage = function (ev) { var d = ev.data; if (d && d.k === "taken" && d.to === me) taken = true; };
        ch.postMessage({ k: "probe", from: me });
        setTimeout(function () {
          if (taken) { ch.close(); if (++tries > 5) reject(err("taken", "Could not find a free room code.")); else attempt().then(resolve, reject); return; }
          var s = new Session("host", "local", info, handlers), pipes = {};
          ch.onmessage = function (ev) {
            var d = ev.data; if (!d || typeof d !== "object") return;
            if (d.k === "probe") { ch.postMessage({ k: "taken", to: d.from }); return; }
            if (d.k === "close" && pipes[d.from]) { var p0 = pipes[d.from]; delete pipes[d.from]; s.pipeDown(p0); return; }
            if (d.k !== "data" || (d.to !== me && d.to !== null) || typeof d.from !== "string") return;
            var p = pipes[d.from];
            if (!p) {
              var peerId = d.from;
              p = pipes[peerId] = {
                send: function (raw) { ch.postMessage({ k: "data", from: me, to: peerId, raw: raw }); },
                close: function () { if (pipes[peerId] === p) { delete pipes[peerId]; ch.postMessage({ k: "close", from: me, to: peerId }); } }
              };
            }
            s.receive(d.raw, p);
          };
          ch.postMessage({ k: "host", from: me }); // tell waiting guests (reconnect) we exist
          s.onEnd = function () { try { ch.close(); } catch (e) {} };
          window.addEventListener("pagehide", function () { if (s.status !== "closed") { ch.postMessage({ k: "close", from: me }); } });
          resolve(makeRoom(s, code));
        }, 250);
      });
    }
    return attempt();
  }

  function localJoin(code, info, handlers) {
    if (typeof BroadcastChannel === "undefined") return Promise.reject(err("unsupported", "This browser has no BroadcastChannel."));
    var ch = new BroadcastChannel(PREFIX + code), me = rand(10), s = new Session("guest", "local", info, handlers);
    var hostId = null, pipe = null, retry = null;
    function connect() {
      // broadcast hello to whoever hosts this code; host answers from its id
      pipe = { send: function (raw) { ch.postMessage({ k: "data", from: me, to: hostId, raw: raw }); },
               close: function () { if (hostId) ch.postMessage({ k: "close", from: me }); } };
      s.attach(pipe);
    }
    ch.onmessage = function (ev) {
      var d = ev.data; if (!d || typeof d !== "object") return;
      if (d.k === "close" && d.from === hostId && (!d.to || d.to === me)) { s.pipeDown(pipe); return; }
      if (d.k !== "data" || d.to !== me) return;
      if (!hostId || s.status !== "open") hostId = d.from;
      if (d.from !== hostId) return;
      s.receive(d.raw, pipe);
    };
    s.onLost = function () {
      hostId = null;
      retry = setInterval(function () { if (s.status === "lost") connect(); else clearInterval(retry); }, RETRY_MS);
    };
    s.onBack = function () { clearInterval(retry); };
    s.onEnd = function () { clearInterval(retry); try { ch.close(); } catch (e) {} };
    window.addEventListener("pagehide", function () { if (s.status !== "closed") ch.postMessage({ k: "close", from: me }); });
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { if (s.status === "waiting") { s.end("closed", false); reject(err("not-found", "No room " + code + " in this browser (local rooms only work between tabs of the same browser).")); } }, 2500);
      s.resolveOpen = function () { clearTimeout(t); resolve(makeRoom(s, code)); };
      s.rejectOpen = function (e) { clearTimeout(t); reject(e); };
      connect();
    });
  }

  /* ---------------- transport: peerjs (WebRTC) ---------------- */
  var peerLoad = null;
  function loadPeerJS() {
    if (window.Peer) return Promise.resolve(window.Peer);
    if (peerLoad) return peerLoad;
    peerLoad = new Promise(function (resolve, reject) {
      var i = 0;
      (function next() {
        if (i >= config.peerjsUrls.length) { peerLoad = null; reject(err("cdn", "Could not load the PeerJS library from the CDN (offline or blocked). Online play needs internet; try the 'local' mode for same-browser play.")); return; }
        var sc = document.createElement("script");
        sc.src = config.peerjsUrls[i++]; sc.async = true; sc.crossOrigin = "anonymous";
        sc.onload = function () { if (window.Peer) resolve(window.Peer); else next(); };
        sc.onerror = function () { sc.remove(); next(); };
        document.head.appendChild(sc);
      })();
    });
    return peerLoad;
  }
  function brokerError(e) {
    var t = e && e.type;
    if (t === "unavailable-id") return err("taken", "Room code already in use.");
    if (t === "peer-unavailable") return err("not-found", "Room not found. Check the code, or ask the host to keep the page open.");
    if (t === "browser-incompatible") return err("unsupported", "This browser does not support WebRTC.");
    if (t === "network" || t === "server-error" || t === "socket-error" || t === "socket-closed")
      return err("broker", "Cannot reach the matchmaking server (PeerJS broker). Check your connection or try again later.");
    if (t === "webrtc") return err("webrtc", "WebRTC connection failed (a firewall may block peer-to-peer).");
    return err(t || "error", (e && e.message) || "Connection error");
  }
  function wireConn(conn, s) {
    var pipe = {
      send: function (raw) { if (conn.open) conn.send(raw); else throw new Error("not open"); },
      close: function () { try { conn.close(); } catch (e) {} }
    };
    conn.on("data", function (d) { s.receive(typeof d === "string" ? d : "", pipe); });
    conn.on("close", function () { s.pipeDown(pipe); });
    conn.on("error", function () { s.pipeDown(pipe); });
    return pipe;
  }
  function newPeer(Peer, id) {
    var opts = {}; for (var k in config.peerOptions) opts[k] = config.peerOptions[k];
    if (opts.debug === undefined) opts.debug = 0;
    return id ? new Peer(id, opts) : new Peer(opts);
  }

  function peerHost(info, handlers) {
    return loadPeerJS().then(function (Peer) {
      var tries = 0;
      return new Promise(function (resolve, reject) {
        (function attempt() {
          var code = newCode(), peer = newPeer(Peer, PREFIX + code), opened = false;
          var t = setTimeout(function () { if (!opened) { peer.destroy(); reject(err("broker", "The matchmaking server did not answer in time.")); } }, CONNECT_TIMEOUT_MS);
          peer.on("error", function (e) {
            if (!opened) {
              clearTimeout(t); peer.destroy();
              if (e.type === "unavailable-id" && ++tries < 5) return attempt();
              return reject(brokerError(e));
            }
            log("peer error", e.type);
            if (e.type !== "peer-unavailable") call(handlers, "onError", brokerError(e));
          });
          peer.on("open", function () {
            opened = true; clearTimeout(t);
            var s = new Session("host", "peerjs", info, handlers);
            peer.on("connection", function (conn) {
              var pipe = wireConn(conn, s);
              conn.on("open", function () {});
              // pipe is adopted when its hello arrives
              void pipe;
            });
            peer.on("disconnected", function () {
              // lost the broker; existing data channels keep working, but new guests/reconnects need it
              if (s.status === "closed") return;
              setTimeout(function () { if (s.status !== "closed" && peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch (e) {} } }, 2000);
            });
            s.onEnd = function () { try { peer.destroy(); } catch (e) {} };
            resolve(makeRoom(s, code));
          });
        })();
      });
    });
  }

  function peerJoin(code, info, handlers) {
    return loadPeerJS().then(function (Peer) {
      var s = new Session("guest", "peerjs", info, handlers), peer = null, retry = null;
      return new Promise(function (resolve, reject) {
        var settled = false;
        var fail = function (e) { if (settled) return; settled = true; clearTimeout(t); s.end("closed", false); reject(e); };
        var t = setTimeout(function () { fail(err("timeout", "Could not connect to room " + code + " in time.")); }, CONNECT_TIMEOUT_MS + 5000);
        s.resolveOpen = function () { if (settled) return; settled = true; clearTimeout(t); resolve(makeRoom(s, code)); };
        s.rejectOpen = function (e) { if (settled) return; settled = true; clearTimeout(t); reject(e); };
        function dial() {
          if (s.status === "closed") return;
          if (!peer || peer.destroyed) return startPeer();
          if (peer.disconnected) { try { peer.reconnect(); } catch (e) {} return; }
          var conn = peer.connect(PREFIX + code, { reliable: true, serialization: "raw" });
          var pipe = wireConn(conn, s);
          conn.on("open", function () { s.attach(pipe); });
        }
        function startPeer() {
          peer = newPeer(Peer);
          peer.on("open", dial);
          peer.on("error", function (e) {
            log("peer error", e.type);
            if (s.status === "waiting") return fail(brokerError(e));
            if (s.status === "lost") return; // keep retrying during the grace period
            if (e.type !== "peer-unavailable") call(handlers, "onError", brokerError(e));
          });
          peer.on("disconnected", function () {
            if (s.status === "open") setTimeout(function () { if (peer && peer.disconnected && !peer.destroyed && s.status !== "closed") { try { peer.reconnect(); } catch (e) {} } }, 2000);
          });
        }
        s.onLost = function () { clearInterval(retry); retry = setInterval(function () { if (s.status === "lost") dial(); else clearInterval(retry); }, RETRY_MS); };
        s.onBack = function () { clearInterval(retry); };
        s.onEnd = function () { clearInterval(retry); try { peer && peer.destroy(); } catch (e) {} };
        startPeer();
      });
    });
  }

  /* ---------------- public API ---------------- */
  function pick(info) { var t = info && info.transport; return t === "local" ? "local" : "peerjs"; }
  var HexNet = {
    version: 1,
    config: config,
    transports: function () { return ["peerjs", "local"]; },
    host: function (info, handlers) {
      info = info || {};
      var p = pick(info) === "local" ? localHost(info, handlers) : peerHost(info, handlers);
      return p.catch(function (e) { call(handlers, "onError", e); throw e; });
    },
    join: function (code, info, handlers) {
      info = info || {};
      var c = normalizeCode(code);
      if (!c) { var e = err("not-found", "Invalid room code (6 letters/digits)."); call(handlers, "onError", e); return Promise.reject(e); }
      var p = pick(info) === "local" ? localJoin(c, info, handlers) : peerJoin(c, info, handlers);
      return p.catch(function (e) { call(handlers, "onError", e); throw e; });
    },
    parseJoinHash: parseJoinHash,
    normalizeCode: normalizeCode,
    _validate: cleanMsg
  };
  window.HexNet = HexNet;
})();
