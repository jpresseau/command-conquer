/* render3d/worldwarm.js - the next battle's trees, rock and grass, made on the title while the
   player chooses.

   With the ground baked on the title (render/groundwarm.js), the largest cost left in opening a
   battle was the static world's mesh (render3d/world3d.js _r3dWorldBuild): 0.8 s here on the first
   frame, more on a phone, and taps made then waited for it. Its arrays need only the map, not the
   GL context, so the title makes them for the map its preview shows, a step at a time in tasks of
   RTS_WORLD_SLICE ms, and the battle's first frame only uploads them - if its map and scenery plan
   are the same ones (the key); any other map is built as before. A start that comes while the
   job is part done finishes it there. window.RTS_WORLD_OFF turns it off. */
var RTS_WORLD_SLICE = 8;
var _r3dWorld = null;                                /* { key, it, parts, G, claim } - one map at a time */

/* Everything the world's arrays read: the map's cells, heights and ore, the scenery plan's claims,
   the map size and the two before-picture switches. */
function _r3dWorldKey(G, claim) {
  if (!G || !G.terrain) return '';
  var h = 2166136261 >>> 0, R3 = window._R3D, k;
  function mix(v) { h = Math.imul(h ^ (v | 0), 16777619) >>> 0; }
  [G.terrain, G.height, G.scrap].forEach(function (A, n) {
    mix(n + 1000);
    if (A) for (var i = 0; i < A.length; i++) mix(A[i]);
  });
  mix(-1);
  if (claim) for (k in claim) { mix(+k); mix(claim[k]); }
  return [RTS_N, G.terrain.length, h, !!(R3 && R3.bagOff), !!(R3 && R3.liftShared)].join('|');
}

/* A chunk's arrays made in pieces, joined: the same bytes as one _r3dMeshArrays over all of its
   faces, because that walks the faces one at a time and in order. */
function _r3dMeshJoin(bits) {
  if (bits.length === 1) return bits[0];
  var nv = 0, top = 0, i, o = 0;
  for (i = 0; i < bits.length; i++) { nv += bits[i].verts; if (bits[i].top > top) top = bits[i].top; }
  var pos = new Float32Array(nv * 3), nrm8 = new Int8Array(nv * 3), col8 = new Uint8Array(nv * 3);
  for (i = 0; i < bits.length; i++) {
    pos.set(bits[i].pos, o); nrm8.set(bits[i].nrm8, o); col8.set(bits[i].col8, o);
    o += bits[i].verts * 3;
  }
  return { pos: pos, nrm8: nrm8, col8: col8, verts: nv, top: top };
}

function _r3dWorldWarm(G) {
  if (window.RTS_WORLD_OFF || !G || !G.terrain || typeof _r3dSceneryPlan !== 'function') return;
  var keep = window._rtsG, claim;
  window._rtsG = G;                                 /* the plan reads the map's heights too */
  try { claim = _r3dSceneryPlan(G).claim; } finally { window._rtsG = keep; }
  var key = _r3dWorldKey(G, claim);
  if (!key || (_r3dWorld && _r3dWorld.key === key)) return;
  var job = _r3dWorld = { key: key, it: _r3dWorldSteps(G, claim), parts: null, G: G, claim: claim };
  (function slice() {
    if (_r3dWorld !== job || job.parts) return;
    var home = document.getElementById('rtsHome');
    if (!home || home.classList.contains('gone')) return;   /* a battle is up: it builds its own */
    var t0 = Date.now(), r;
    do { r = job.it.next(); } while (!r.done && Date.now() - t0 < RTS_WORLD_SLICE);
    if (r.done) job.parts = r.value; else setTimeout(slice, 0);
  })();
}

/* The world's arrays for G if the title made them (finishing a part-done job), else null. Taken
   once, and dropped either way: they are tens of megabytes and the battle has its own now. */
function _r3dWorldTake(G, claim) {
  var job = _r3dWorld;
  _r3dWorld = null;
  if (!job || window.RTS_WORLD_OFF || job.key !== _r3dWorldKey(G, claim)) return null;
  if (!job.parts) { var r; do r = job.it.next(); while (!r.done); job.parts = r.value; }
  window._r3dWorldTook = job.key;                   /* for e2e/startcost */
  return job.parts;
}
