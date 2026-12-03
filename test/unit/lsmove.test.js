/* THE GAME'S STORAGE KEYS ARE ITS OWN (lsmove.js). Six apps share this origin's localStorage, so
   every key the source names starts with bw. (settings, records) or rccmd. (saves), and nothing
   is kept under another app's prefix. A value kept under one of the six old names moves to its
   new one, once: the new name wins if both are there, and the old one stays if the copy failed. */
var fs = require('fs'), path = require('path');
var { Suite } = require('../lib/assert.js');
var { load, ROOT } = require('../lib/sandbox.js');
var S = new Suite('lsmove');

/* every key the source names: the RTS_*_LS constants, the save slots, literal get/set/remove */
function js(dir) {
  var out = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    var p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(js(p)); else if (/\.js$/.test(e.name) && e.name !== 'lsmove.js') out.push(p);
  });
  return out;
}
var keys = [];
js(path.join(ROOT, 'src')).forEach(function (f) {
  var s = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), m;
  var re = /\b(RTS_\w+_LS|RTS_SAVE_KEY|RTS_SAVE_INFO)\s*=\s*'([^']+)'|\b(?:body|info):\s*'([^']+)'|localStorage\.(?:get|set|remove)Item\('([^']+)'/g;
  while ((m = re.exec(s))) keys.push({ k: m[2] || m[3] || m[4], f: path.relative(ROOT, f) });
});
var bad = keys.filter(function (x) { return !/^(bw|rccmd)\./.test(x.k); });
S.ok('the source names its storage keys (population)', keys.length >= 20, keys.length + ' keys');
S.ok('...and every one is the game\'s own: bw. or rccmd.', !bad.length, bad.map(function (x) { return x.f + ': ' + x.k; }).join(' | ') || 'all');

/* the move */
var g = load(['src/lsmove.js']);
var olds = Object.keys(g.RTS_LS_MOVED);
S.ok('six old names, each moved to a bw. name the source uses', olds.length === 6 && olds.every(function (o) {
  var n = g.RTS_LS_MOVED[o]; return /^bw\./.test(n) && keys.some(function (x) { return x.k === n; });
}), JSON.stringify(g.RTS_LS_MOVED));
function store(init, failSet) {
  var d = Object.assign({}, init);
  return { d: d, getItem: function (k) { return k in d ? d[k] : null; },
           setItem: function (k, v) { if (failSet) throw new Error('quota'); d[k] = String(v); }, removeItem: function (k) { delete d[k]; } };
}
var a = store({ rtsGfxQ: 'low', rcgVoxSide: 'allied', 'bw.sky': 'night', rtsSky: 'day', other: 'x' });
var n = g._rtsLsMove(a);
S.ok('an old value moves to its new name, and the old name goes', a.d['bw.gfxQ'] === 'low' && a.d['bw.voxSide'] === 'allied' &&
     !('rtsGfxQ' in a.d) && !('rcgVoxSide' in a.d), JSON.stringify(a.d));
S.ok('...a new name already there wins', a.d['bw.sky'] === 'night' && !('rtsSky' in a.d) && n === 3, JSON.stringify(a.d));
S.ok('...and a key that is not one of the six is left alone', a.d.other === 'x');
var b = store({ rtsSoundVol: '{"sfx":0.5}' }, true);
g._rtsLsMove(b);
S.ok('a copy that fails keeps the old value where it was', b.d.rtsSoundVol === '{"sfx":0.5}' && !('bw.soundVol' in b.d), JSON.stringify(b.d));
var c = store({ rtsGfxScale: '2' });
g._rtsLsMove(c); g._rtsLsMove(c);
S.ok('moving twice is moving once', c.d['bw.gfxScale'] === '2' && Object.keys(c.d).length === 1, JSON.stringify(c.d));

require('../lib/report.js')(S);
