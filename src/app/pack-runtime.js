/* OpenPlay game pack runtime (API 1). It runs inside the sandboxed frame, before the pack's own
 * scripts, and gives them one global: OpenPlay. Everything a pack can do outside its frame goes
 * through window.parent.postMessage and is checked by the app (see src/app/PackRunner.tsx).
 * The full API is described in docs/GAME-PACKS.md. */
(function () {
  'use strict';
  var host = window.parent;
  var send = function (m) { host.postMessage(m, '*'); };
  var MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
    mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', webm: 'audio/webm', mp4: 'video/mp4',
    json: 'application/json', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', html: 'text/plain',
    woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', wasm: 'application/wasm', glb: 'model/gltf-binary', gltf: 'model/gltf+json',
  };
  var urls = new Map(), bytes = new Map(), handlers = {}, readyFns = [], pending = new Map();
  var started = false, seq = 0, props = null, manifest = null, held = new Set();
  var norm = function (p) { return String(p).replace(/^\.?\//, ''); };
  var fire = function (name, data) { (handlers[name] || []).slice().forEach(function (f) { try { f(data); } catch (e) { report(e); } }); };
  function report(e) { send({ t: 'error', message: String((e && (e.stack || e.message)) || e).slice(0, 2000) }); }

  /** a small seeded random number generator (mulberry32), so a seed replays the same game */
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  var OpenPlay = {
    api: 1,
    /** the element to build the game in: it fills the frame */
    root: document.getElementById('game'),
    get manifest() { return manifest; },
    get seed() { return props.seed; },
    get level() { return props.level; },
    get players() { return props.players; },
    get humans() { return props.humans.slice(); },
    get options() { return Object.assign({}, props.options); },
    get settings() { return Object.assign({}, props.settings); },
    get theme() { return Object.assign({}, props.theme); },
    /** random numbers from the game's seed */
    random: Math.random,
    /** keys held down right now (KeyboardEvent.key values) */
    keys: held,
    /** run fn once the pack is loaded (straight away if it already is) */
    ready: function (fn) { if (started) setTimeout(function () { fn(OpenPlay); }); else readyFns.push(fn); },
    /** report the result: { won, draw, score, lowIsBetter, time, text } — the app shows it and keeps statistics */
    end: function (r) {
      r = r || {};
      send({ t: 'end', won: r.won === undefined ? undefined : !!r.won, draw: !!r.draw, score: typeof r.score === 'number' ? r.score : undefined, lowIsBetter: !!r.lowIsBetter, time: typeof r.time === 'number' ? r.time : undefined, text: r.text == null ? undefined : String(r.text).slice(0, 300) });
    },
    /** play one of the app's sound effects */
    sound: function (name, volume) { send({ t: 'sfx', name: String(name), vol: volume == null ? 1 : +volume }); },
    /** a blob: URL for a file in the pack — use it for <img>, Image, Audio, @font-face, fetch() … */
    asset: function (path) { var u = urls.get(norm(path)); if (!u) throw new Error('There is no file "' + path + '" in this pack'); return u; },
    /** a file in the pack as bytes, text or parsed JSON */
    bytes: function (path) { var b = bytes.get(norm(path)); if (!b) throw new Error('There is no file "' + path + '" in this pack'); return b.slice(); },
    text: function (path) { return new TextDecoder().decode(OpenPlay.bytes(path)); },
    json: function (path) { return JSON.parse(OpenPlay.text(path)); },
    /** a list of every file in the pack */
    files: function () { return Array.from(urls.keys()); },
    /** keep a value (anything JSON can hold) on this device, for this pack only */
    save: function (key, value) { send({ t: 'save', key: String(key), value: value === undefined ? null : JSON.stringify(value) }); },
    /** read back a saved value: a promise of the value, or null */
    load: function (key) { return new Promise(function (res) { var id = ++seq; pending.set(id, res); send({ t: 'load', id: id, key: String(key) }); }); },
    /** listen for 'pause', 'resume', 'resize' and 'theme' */
    on: function (name, fn) { (handlers[name] = handlers[name] || []).push(fn); return function () { handlers[name] = (handlers[name] || []).filter(function (f) { return f !== fn; }); }; },
    /** a canvas that fills the frame, sharp on high-density screens. Draw in CSS pixels; width and
     *  height follow the frame, and onResize(fn) tells you when they change. */
    canvas: function (opts) {
      opts = opts || {};
      var c = document.createElement('canvas'), ctx = c.getContext(opts.context || '2d', opts.attributes), fns = [];
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
      OpenPlay.root.appendChild(c);
      var view = { canvas: c, ctx: ctx, width: 0, height: 0, dpr: 1, onResize: function (fn) { fns.push(fn); fn(view); } };
      var fit = function () {
        var dpr = Math.min(3, window.devicePixelRatio || 1), w = OpenPlay.root.clientWidth || 300, h = OpenPlay.root.clientHeight || 300;
        c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
        view.width = w; view.height = h; view.dpr = dpr;
        if (ctx && ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        fns.forEach(function (f) { try { f(view); } catch (e) { report(e); } });
      };
      new ResizeObserver(fit).observe(OpenPlay.root); fit();
      return view;
    },
    /** call fn(dt, t) every frame with the seconds since the last one (at most 0.05); returns a stop function */
    loop: function (fn) {
      var last = performance.now(), on = true, id = 0, paused = false;
      var tick = function (now) { if (!on) return; id = requestAnimationFrame(tick); var dt = Math.min(0.05, (now - last) / 1000); last = now; if (!paused) { try { fn(dt, now / 1000); } catch (e) { on = false; report(e); } } };
      var offP = OpenPlay.on('pause', function () { paused = true; }), offR = OpenPlay.on('resume', function () { paused = false; last = performance.now(); });
      id = requestAnimationFrame(tick);
      return function () { on = false; cancelAnimationFrame(id); offP(); offR(); };
    },
  };
  Object.defineProperty(window, 'OpenPlay', { value: OpenPlay });

  addEventListener('keydown', function (e) { held.add(e.key); if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) >= 0) e.preventDefault(); });
  addEventListener('keyup', function (e) { held.delete(e.key); });
  addEventListener('blur', function () { held.clear(); });
  addEventListener('error', function (e) { report(e.error || e.message); });
  addEventListener('unhandledrejection', function (e) { report(e.reason); });
  addEventListener('resize', function () { fire('resize'); });

  function run(path, module) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      if (module) s.type = 'module';
      s.src = urls.get(path);
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error('Could not run ' + path)); };
      document.body.appendChild(s);
    });
  }
  function theme(t) {
    props.theme = t;
    var r = document.documentElement.style;
    Object.keys(t).forEach(function (k) { r.setProperty('--' + k, t[k]); });
    document.documentElement.dataset.theme = props.settings.theme;
  }
  addEventListener('message', function (e) {
    if (e.source !== host || !e.data || typeof e.data !== 'object') return;
    var d = e.data;
    if (d.t === 'boot' && !manifest) {
      manifest = d.manifest; props = d.props;
      OpenPlay.random = rng(props.seed);
      theme(props.theme);
      Object.keys(d.files).forEach(function (p) {
        var ext = (p.split('.').pop() || '').toLowerCase(), b = new Uint8Array(d.files[p]);
        bytes.set(p, b); urls.set(p, URL.createObjectURL(new Blob([b], { type: MIME[ext] || 'application/octet-stream' })));
      });
      var list = d.scripts.slice();
      (function next() {
        if (!list.length) { started = true; send({ t: 'started' }); readyFns.splice(0).forEach(function (f) { try { f(OpenPlay); } catch (e) { report(e); } }); return; }
        var p = list.shift();
        run(p, manifest.module && !list.length).then(next, report);
      })();
    } else if (d.t === 'loaded') { var f = pending.get(d.id); if (f) { pending.delete(d.id); f(d.value == null ? null : JSON.parse(d.value)); } }
    else if (d.t === 'event') { if (d.name === 'theme') theme(d.data); fire(d.name, d.data); }
  });
  // say hello until the app answers (its listener may not be ready the moment this frame loads)
  var tries = 0;
  (function hello() { if (manifest || tries++ > 40) return; send({ t: 'hello', api: 1 }); setTimeout(hello, 250); })();
})();
