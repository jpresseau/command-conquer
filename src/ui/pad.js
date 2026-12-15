/* ui/pad.js - A CONTROLLER PLAYS THE BATTLE.

   Nothing here read a gamepad: the battle took a mouse, a finger and the keyboard. A controller now
   does what those do, the way console strategy games do it: a ring sits at the middle of the
   battlefield and the map moves under it. The left stick pans, the right stick zooms (up and down)
   and turns the 3D camera (across); A is a click at the ring - select, or place, sell, repair, fire
   an armed weapon - and X the order there (attack, harvest, move; with LT held, attack-move). The
   d-pad moves a second ring over the page's own buttons - the sidebar, the pause screen, the title
   - and A presses the one in it (ui/padnav.js); moving the stick hands A back to the battlefield.
   What each button does is RTS_PAD_LAYOUT, once: the Controls list on the title and the hint the
   battle shows the first time a controller plays it are both made from it. Beyond one click: A held
   while the stick moves sweeps a box, LB with the d-pad keeps four teams (ui/padarmy.js), the
   d-pad's ring reaches the radar to look or order across the map (ui/padradar.js), and the pad
   rumbles for what should be felt (RTS_PAD_RUMBLE).

   The browser's standard mapping, which an Xbox or PlayStation pad reports: axes 0/1 the left
   stick, 2/3 the right; buttons 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 L3,
   11 R3, 12-15 the d-pad. A browser reports a pad only once a button on it has been pressed with
   the page open, and nothing here runs until one has: a page with no controller pays nothing. Its
   frames are its own (requestAnimationFrame), so it works on the title, in a battle and paused,
   and stops when the last pad goes. The keyboard, the mouse and touch keep working beside it. */
var RTS_PAD_DEAD = 0.15;    /* of a stick's travel, read as centred: sticks rest a few hundredths off */
var RTS_PAD_TRIG = 0.3;     /* of a trigger's travel, read as held */
var RTS_PAD_PAN = 1.15;     /* the view's distances a second at a full stick - the arrow keys' (ui/camera.js) */
var RTS_PAD_ZOOM = 2.4;     /* rungs a second at a full stick - a held + or - (ui/camera.js) */
var RTS_PAD_TURN = 1.6;     /* radians a second at a full stick - Q and E (ui/orbit.js RTS_ORBIT_KEY) */
var _RTS_PAD = { raf: 0, prev: [], last: 0, used: false, hinted: false };

/* [key, its name, what it does in a battle, its words in the first hint ('' for none)] - the one place */
var RTS_PAD_LAYOUT = [
  ['ls', 'Left stick', 'pan the map under the ring', 'pans'],
  ['rs', 'Right stick', 'zoom (up / down); in 3D, turn (across)', ''],
  ['a', 'A', 'click at the ring: select (twice: all of that type on screen), place, sell, repair, fire', 'selects'],
  ['abox', 'Hold A + left stick', 'sweep a box from where A went down: your units in it', ''],
  ['lta', 'LT + A', 'add to the selection, the box\u2019s too', ''],
  ['x', 'X', 'order at the ring: attack, harvest, move', 'orders'],
  ['ltx', 'LT + X', 'attack-move', ''],
  ['b', 'B', 'cancel a placement or an armed cursor, else drop the selection', ''],
  ['y', 'Y', 'select your whole army', ''],
  ['lbrb', 'LB / RB', 'the sidebar\u2019s tabs', ''],
  ['team', 'LB + d-pad', 'teams 1\u20134 (up, right, down, left): tap selects, twice looks at it, hold saves the selection', 'teams'],
  ['dpad', 'D-pad', 'move between the buttons on screen; A presses, the stick goes back to the map', ''],
  ['radar', 'D-pad to the radar, A', 'aim across the map with the stick: A looks there, X orders there, B puts it away', ''],
  ['rt', 'RT', 'centre on the selection (or your command yard)', ''],
  ['view', 'View', 'the idle army', ''],
  ['l3', 'L3', 'look at the last attack on your base', ''],
  ['r3', 'R3', '3D: face north', ''],
  ['menu', 'Menu', 'pause', 'pause']];

/* PURE: a stick axis past its deadzone, from nothing at the deadzone's edge to 1 at full travel,
   curved (60% straight, 40% cubed) so a small push is a fine one */
function _rtsPadAxis(v, dead) {
  v = +v || 0;
  var a = Math.abs(v);
  if (!(a > dead)) return 0;
  var t = Math.min(1, (a - dead) / (1 - dead));
  t = 0.6 * t + 0.4 * t * t * t;
  return v < 0 ? -t : t;
}
/* PURE: how far a button is down, 0..1 - a trigger's value, a button's press */
function _rtsPadBtn(b) {
  if (!b) return 0;
  if (typeof b === 'number') return b;
  var v = +b.value || 0;
  return v > 0 ? v : (b.pressed ? 1 : 0);
}
/* PURE: which buttons went down since the last frame, and (E.up) which came up; `prev` is updated to now */
function _rtsPadEdges(btn, prev) {
  var E = [], i;
  E.up = [];
  for (i = 0; i < 17; i++) { var on = _rtsPadBtn(btn && btn[i]) > 0.5; E[i] = on && !prev[i]; E.up[i] = !on && !!prev[i]; prev[i] = on; }
  return E;
}
/* PURE: the battle's camera from the sticks - `px` across and `py` up (pushed forward is up the
   screen), `zoom` in for the right stick pushed up, `turn` the right stick across */
function _rtsPadSticks(axes) {
  axes = axes || [];
  return { px: _rtsPadAxis(axes[0], RTS_PAD_DEAD), py: -_rtsPadAxis(axes[1], RTS_PAD_DEAD),
           turn: _rtsPadAxis(axes[2], RTS_PAD_DEAD), zoom: -_rtsPadAxis(axes[3], RTS_PAD_DEAD) };
}
/* PURE: the first hint, from the layout */
function _rtsPadHintLine() {
  return '\uD83C\uDFAE ' + RTS_PAD_LAYOUT.filter(function (r) { return r[3]; })
    .map(function (r) { return r[1] + ' ' + r[3]; }).join(' \u00b7 ');
}

/* the first pad in the standard mapping, else the first there is */
function _rtsPadGet() {
  try {
    if (!navigator.getGamepads) return null;
    var L = navigator.getGamepads() || [], f = null, i;
    for (i = 0; i < L.length; i++) {
      var p = L[i];
      if (!p || p.connected === false) continue;
      if (p.mapping === 'standard') return p;
      if (!f) f = p;
    }
    return f;
  } catch (e) { return null; }
}
/* a battle is up (frozen by a spec or not) */
function _rtsPadInBattle() { return !!(window._rtsUI && window._rtsG && document.getElementById('rcgRts')); }

function _rtsPadFrame(t) {
  var P = _RTS_PAD, p = _rtsPadGet();
  P.raf = 0;
  if (!p) { P.last = 0; P.prev = []; _rtsPadRetSync(false); return; }   /* the last pad went: stop */
  P.raf = requestAnimationFrame(_rtsPadFrame);
  var dt = P.last ? Math.min(0.1, Math.max(0, (t - P.last) / 1000)) : 0;
  P.last = t;
  var E = _rtsPadEdges(p.buttons, P.prev);
  if (_rtsPadInBattle()) _rtsPadBattle(p, E, dt);
  else { _rtsPadRetSync(false); _rtsPadNav(p, E, true); }
}
function _rtsPadWake() { if (!_RTS_PAD.raf && _rtsPadGet()) _RTS_PAD.raf = requestAnimationFrame(_rtsPadFrame); }

/* the ring's point on the battlefield canvas, in its own pixels */
function _rtsPadAim() {
  var cv = document.getElementById('rtsCv'), r = cv ? cv.getBoundingClientRect() : null;
  return r && r.width > 0 ? { x: r.width / 2, y: r.height / 2, cx: r.left + r.width / 2, cy: r.top + r.height / 2 } : null;
}
/* the ring itself: shown while a controller is playing the battle and A is the battlefield's */
function _rtsPadRetSync(on) {
  var el = document.getElementById('rtsPadRet');
  if (!on) { if (el && !el.hidden) el.hidden = true; return; }
  var a = _rtsPadAim(), cv = document.getElementById('rtsCv'), host = cv && cv.parentElement;
  if (!a || !host) return;
  if (!el || el.parentElement !== host) {           /* in the battle's stage, under its pause screen */
    if (el) el.remove();
    el = document.createElement('div'); el.id = 'rtsPadRet'; el.setAttribute('aria-hidden', 'true');
    host.appendChild(el);
  }
  var hr = host.getBoundingClientRect(), x = Math.round(a.cx - hr.left) + 'px', y = Math.round(a.cy - hr.top) + 'px';
  if (el.hidden) el.hidden = false;
  if (el.style.left !== x) el.style.left = x;
  if (el.style.top !== y) el.style.top = y;
}

/* a click at the ring: what a tap does (ui/input.js _tEnd), and placing where the ring is; `add`
   (LT held) adds to the selection, as Shift does to a click */
function _rtsPadClick(mx, my, add) {
  var U = window._rtsUI;
  if (U.superArm) _rtsSuperClick(mx, my);
  else if (U.mode) _rtsModeClick(mx, my);
  else if (U.place) _rtsTryPlace(mx, my);
  else _rtsClickSelect(mx, my, !!add);
}
/* the order at the ring: a right-click that did not drag (ui/navigate.js), attack-move with LT */
function _rtsPadOrder(mx, my, am) {
  var U = window._rtsUI;
  if (U.place || U.superArm) return;
  _rtsGrabClick({ x0: mx, y0: my, hit: _rtsPickAt(mx, my), am: !!am });
}
/* B: Escape's list (ui/keys.js), but with nothing armed it drops the selection - it never leaves the battle */
function _rtsPadCancel() {
  var U = window._rtsUI, G = window._rtsG, SP = document.getElementById('rtsSoundPanel');
  if (SP && !SP.hidden) rtsSoundPanel(false);
  else if (U.mode) rtsMode(U.mode);
  else if (U.place) { U.place = null; _rtsGhostHide(); }
  else if (U.superArm) _rtsSuperDisarm();
  else if (G.sel.length) G.sel.length = 0;
}
/* LB and RB: the sidebar's tabs, the ones showing, round and round */
function _rtsPadTab(d) {
  var U = window._rtsUI, ts = document.querySelectorAll('#rcgRts .rts-tabs button'), on = [], i;
  for (i = 0; i < ts.length; i++) if (!ts[i].hidden) on.push(ts[i].getAttribute('data-cat'));
  if (!on.length) return;
  i = on.indexOf(U.cat);
  rtsTab(on[((i < 0 ? 0 : i + d) + on.length) % on.length]);
}
function _rtsPadHome() {
  if (_rtsCenterOnSel()) return;
  var yd = _rtsHas('player', 'yard');
  if (yd) { _rtsR.focus.x = yd.x; _rtsR.focus.z = yd.z; _rtsClampFocus(); }
}

function _rtsPadBattle(p, E, dt) {
  var U = window._rtsUI, G = window._rtsG, R = _rtsR, P = _RTS_PAD, N = _RTS_PADNAV, btn = p.buttons || [];
  var s = _rtsPadSticks(p.axes), lt = _rtsPadBtn(btn[6]) > RTS_PAD_TRIG, lb = _rtsPadBtn(btn[4]) > 0.5;
  if (s.zoom) _rtsZoomToward(s.zoom * RTS_PAD_ZOOM * dt, R.W / 2, R.H / 2);
  if (s.turn) _rtsOrbitBy(s.turn * RTS_PAD_TURN * dt, 0);
  if (E[9]) {                                       /* Menu: pause, and the ring into its screen */
    _rtsPadMiniOff(); _rtsPadBoxEnd(false);
    rtsPauseToggle();
    _rtsPadInto(U.paused ? document.getElementById('rtsPause') : null);
    return;
  }
  if (_rtsPadMini(p, E, dt, lt)) { _rtsPadRetSync(false); return; }   /* aiming across the radar: ui/padradar.js */
  if (s.px || s.py) {
    P.used = true;
    if (N.el) _rtsPadFocus(null);                   /* the stick hands A back to the battlefield */
    _rtsPanBy(s.px, s.py, R.dist * RTS_PAD_PAN * dt);
    _rtsClampFocus();
  }
  var teams = _rtsPadTeams(p, E, lb);               /* LB with the d-pad: ui/padarmy.js */
  var nav = _rtsPadNav(p, E, false, teams), a = _rtsPadAim();
  _rtsPadRetSync(P.used && !N.el && !G.over);
  if (!a || G.over) { _rtsPadBoxEnd(false); return; }
  _rtsPadBoxTick(p, a);                             /* A held while the map moves: the box, ui/padarmy.js */
  if (nav) return;                                  /* A or B went to the buttons' ring */
  if (E.some(function (x) { return x; })) P.used = true;
  if (P.used && !P.hinted) { P.hinted = true; _rtsSay(_rtsPadHintLine(), 10); }
  if (U.place) _rtsGhostAt(a.x, a.y);
  if (E.up[4] && !P.lbUsed) _rtsPadTab(-1);         /* LB as it is let go: held, it is the teams' key */
  if (E[0]) {
    var armed = !!(U.place || U.mode || U.superArm);
    _rtsPadClick(a.x, a.y, lt);
    if (!armed) _rtsPadBoxStart(a, lt);
  }
  else if (E[2]) _rtsPadOrder(a.x, a.y, lt);
  else if (E[1]) _rtsPadCancel();
  else if (E[3]) _rtsSelectAllArmy();
  else if (E[5]) _rtsPadTab(1);
  else if (E[7]) _rtsPadHome();
  else if (E[8]) rtsSelectIdle();
  else if (E[10]) _rtsGoAlert();
  else if (E[11]) _rtsOrbitReset();
}

/* RUMBLE, for what a player should feel as well as see: [strong, weak, ms] each. The base or the
   forces under attack (core/response.js), a superweapon landing and a bolt of called thunder
   (core/supers.js, core/wxsupers.js), a team saved (ui/padarmy.js). Only while a controller plays
   the battle, only on a pad that can (vibrationActuator; Safari's cannot), and a weaker one never
   cuts a stronger one short. */
var RTS_PAD_RUMBLE = { alert: [0.45, 0.7, 280], hit: [0.2, 0.45, 160], super: [1, 1, 900], bolt: [0.3, 0.5, 150], team: [0, 0.35, 70] };
function _rtsPadBuzz(kind) {
  var P = _RTS_PAD, r = RTS_PAD_RUMBLE[kind];
  if (!r || !P.used || !P.raf || !_rtsPadInBattle()) return false;
  var p = _rtsPadGet(), A = p && p.vibrationActuator, now = performance.now();
  if (!A || typeof A.playEffect !== 'function') return false;
  if (now < (P.buzzUntil || 0) && r[0] + r[1] < (P.buzzLevel || 0)) return false;
  P.buzzUntil = now + r[2]; P.buzzLevel = r[0] + r[1];
  try {
    var q = A.playEffect('dual-rumble', { startDelay: 0, duration: r[2], strongMagnitude: r[0], weakMagnitude: r[1] });
    if (q && typeof q.catch === 'function') q.catch(function () {});
  } catch (e) { return false; }
  return true;
}

/* the Controls list on the title gets the controller's rows, from the layout */
function _rtsPadKeys() {
  var dl = document.querySelector('#rtsKeys dl');
  if (!dl || dl.querySelector('.pad')) return;
  var h = '<dt class="hd pad">Controller</dt>';
  RTS_PAD_LAYOUT.forEach(function (r) { h += '<dt class="pad">' + r[1] + '</dt><dd class="pad">' + r[2] + '</dd>'; });
  dl.insertAdjacentHTML('beforeend', h);
}
/* bound once, by title.js at load */
function _rtsPadBind() {
  if (_rtsPadBind.done) return;
  _rtsPadBind.done = true;
  _rtsPadKeys();
  window.addEventListener('gamepadconnected', _rtsPadWake);
  _rtsPadWake();                                    /* a pad pressed before this page loaded */
}
