/* Bridges UCI text between OpenPlay and Fairy-Stockfish (GPL-3.0) running in this worker. */
importScripts('fairy-stockfish.js');
var engine = null, pending = [];
Stockfish({
  locateFile: function (f) { return f.indexOf('fairy-') === 0 ? f : 'fairy-' + f; },
  mainScriptUrlOrBlob: new URL('fairy-stockfish.js', self.location.href).href,
}).then(function (m) {
  engine = m;
  m.addMessageListener(function (line) { postMessage(line); });
  pending.forEach(function (c) { m.postMessage(c); });
  pending = [];
}, function (e) { postMessage('info string engine failed ' + e); });
onmessage = function (e) { if (engine) engine.postMessage(e.data); else pending.push(e.data); };
