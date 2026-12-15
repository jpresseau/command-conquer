/* render3d/glwarm.js - THE 3D RENDERER, MADE ON THE TITLE.

   The renderer - its WebGL context, its programs and the targets the shadow and the occlusion draw
   into - outlives a battle (render3d/present3d.js _r3dStart puts its canvas in each new battle's
   slot), so only the first battle of a visit made it. That battle paid for it inside its start: the
   context and ten programs, four of them on the first frame (the shadow cache, the ground's
   material, the units' footing shade, the effects). And the first of those four to check its link
   was also the first call that waited for the GPU to finish everything queued before it - the
   ground's upload and the frame so far: 0.4-0.7 s here of a 1.5 s start, booked to a two-line
   shader. With every program made ahead there is nothing in the first frame that waits.

   So the title makes it while the player chooses, a step in each task of RTS_GL_SLICE ms, on a
   canvas of its own that the battle's start then puts in its slot. A start that comes first
   finishes the job (_r3dGlFinish); a context lost on the title before any battle used it is
   dropped there and made again (present3d.js). e2e/startcost holds that the first battle compiles
   no program at all. window.RTS_GLWARM_OFF turns it off. */
var RTS_GL_SLICE = 8;
var _R3D_GLWARM = null;            /* the title's job while it runs */

function* _r3dGlWarmSteps() {
  var cv = document.createElement('canvas');
  cv.id = 'rtsCv3d'; cv.style.display = 'none';    /* as the battle's shell writes its own */
  var R3 = yield* _r3dInitSteps(cv);
  if (!R3) return null;
  yield; _r3dShadowCacheInit(R3);                  /* the first frame's four: shadowcache3d.js, */
  yield; _r3dMatMake(R3.gl, R3);                   /* terrain3d.js, */
  yield; _r3dFootMake(R3.gl, R3);                  /* footing3d.js */
  yield; _r3dFx2Make(R3.gl, R3);                   /* and fx3d.js, the effects' shaded path */
  return R3;
}
function _r3dGlWarm() {
  if (window._R3D || _R3D_GLWARM || window.RTS_GLWARM_OFF) return;
  var job = _R3D_GLWARM = _r3dGlWarmSteps();
  (function slice() {
    if (_R3D_GLWARM !== job) return;
    var home = document.getElementById('rtsHome');
    if (!home || home.classList.contains('gone')) return;   /* a battle is up: _r3dStart finishes it */
    var t0 = Date.now(), r;
    try { do { r = job.next(); } while (!r.done && Date.now() - t0 < RTS_GL_SLICE); }
    catch (e) { _R3D_GLWARM = null; return; }                /* the battle makes its own, as it did */
    if (r.done) _R3D_GLWARM = null; else setTimeout(slice, 0);
  })();
}
/* The title's renderer for the battle that is starting, finished here if it was part made; null
   when the title made none. */
function _r3dGlFinish() {
  var job = _R3D_GLWARM, r;
  _R3D_GLWARM = null;
  if (!job) return null;
  try { do r = job.next(); while (!r.done); } catch (e) { return null; }
  return window._R3D || null;
}
