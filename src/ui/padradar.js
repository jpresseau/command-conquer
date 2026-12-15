/* ui/padradar.js - THE RADAR FROM A CONTROLLER (ui/pad.js, ui/padnav.js).

   The mouse clicks a point on the radar to look there, and right-clicks one to send the selection
   there - the way to command across the map without scrolling to it (ui/input.js _rtsMiniLook,
   _rtsMiniOrder). A controller reaches it with the d-pad: the radar is one of the places the
   buttons' ring stops, and A on it puts a cursor on the radar where the view is now. The left
   stick moves the cursor; A looks there, X orders the selection there (LT with it: attack-move)
   and B puts the cursor away. Each of those ends the aiming, and A is the battlefield's again.
   A dark radar - no Radar Post, or too little power - says so and is not aimed, as it answers the
   mouse; one that goes dark while aimed puts the cursor away. */
var RTS_PADMINI_SPEED = 0.7;       /* of the radar's width a second at a full stick */
var _RTS_PADMINI = { on: false, fx: 0.5, fz: 0.5 };

/* PURE: the cursor (fractions across the radar) moved by the stick ({px, py}: across, up) for dt
   seconds, kept on the radar. Up the screen is north, the radar's top. */
function _rtsPadMiniStep(fx, fz, s, dt) {
  function cl(v) { return Math.max(0, Math.min(1, v)); }
  return { fx: cl(fx + s.px * RTS_PADMINI_SPEED * dt), fz: cl(fz - s.py * RTS_PADMINI_SPEED * dt) };
}
/* A on the radar: the cursor, where the view is now */
function _rtsPadMiniOn() {
  if (!_rtsRadarLit()) {
    _rtsSay('No radar — build a Radar Post to command from the map.');
    if (typeof _rtsSfx === 'function') _rtsSfx('deny');
    return false;
  }
  var M = _RTS_PADMINI, R = _rtsR, span = RTS_N * RTS_TILE;
  M.fx = Math.max(0, Math.min(1, R.focus.x / span + 0.5));
  M.fz = Math.max(0, Math.min(1, R.focus.z / span + 0.5));
  M.on = true;
  _rtsPadMiniSync();
  return true;
}
function _rtsPadMiniOff() { _RTS_PADMINI.on = false; _rtsPadMiniSync(); }
/* the cursor on the radar: inside the radar's own frame (style.css .rts-radar, positioned) */
function _rtsPadMiniSync() {
  var M = _RTS_PADMINI, mini = document.getElementById('rtsMini'), el = document.getElementById('rtsPadMiniRet');
  if (!M.on || !mini || !mini.parentElement) { if (el && !el.hidden) el.hidden = true; return; }
  var host = mini.parentElement;
  if (!el || el.parentElement !== host) {
    if (el) el.remove();
    el = document.createElement('div'); el.id = 'rtsPadMiniRet'; el.setAttribute('aria-hidden', 'true');
    host.appendChild(el);
  }
  var r = mini.getBoundingClientRect(), h = host.getBoundingClientRect();
  el.hidden = false;
  el.style.left = Math.round(r.left - h.left + M.fx * r.width) + 'px';
  el.style.top = Math.round(r.top - h.top + M.fz * r.height) + 'px';
}
/* once a frame (ui/pad.js): true while the radar is being aimed, which takes the frame */
function _rtsPadMini(p, E, dt, lt) {
  var M = _RTS_PADMINI;
  if (!M.on) return false;
  if (!document.getElementById('rtsMini') || !_rtsRadarLit()) { _rtsPadMiniOff(); return false; }
  var n = _rtsPadMiniStep(M.fx, M.fz, _rtsPadSticks(p.axes), dt);
  M.fx = n.fx; M.fz = n.fz;
  var w = _rtsMiniAt(M.fx, M.fz);
  if (E[0]) { _rtsMiniLook(w); _rtsPadMiniOff(); if (typeof _rtsSfx === 'function') _rtsSfx('click'); }
  else if (E[2]) { _rtsMiniOrder(w, lt); _rtsPadMiniOff(); }
  else if (E[1]) _rtsPadMiniOff();
  else _rtsPadMiniSync();
  return true;
}
