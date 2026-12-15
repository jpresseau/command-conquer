/* ui/padarmy.js - THE ARMY FROM A CONTROLLER, BEYOND ONE CLICK (ui/pad.js): a box swept with A
   held, and four teams on LB with the d-pad.

   THE BOX. The mouse drags one from where its button went down. A controller's ring never moves -
   the map moves under it - so the box runs from the ground point where A went down, which the map
   carries away as the stick pans, to the ring. It is the mouse's own box (U.drag, drawn by
   ui/hud.js and taken by ui/select.js _rtsBoxSelect), so it selects as the mouse's does: your
   units inside it, added to what was selected with LT held. A acts as it goes down, so a press
   that never opened into a box was a click and has already done what a click does. The anchor is
   kept as an offset from where it first projected, so a still press is a box of nothing even where
   the ground's pick and its projection disagree by a pixel or two.

   TEAMS. The keyboard keeps ten (Ctrl+digit saves, the digit selects: ui/keys.js _rtsHandleTeam).
   A controller keeps four, on LB with the d-pad: up, right, down and left are teams 1 to 4. A tap
   selects the team, a second tap soon after looks at it, and holding the direction for
   RTS_PAD_TEAM_HOLD saves the selection as that team. While LB is down the d-pad is the teams'
   and not the buttons' ring's (ui/padnav.js), and LB pressed and let go with no team touched is
   still the tab before (ui/pad.js). */
var RTS_PAD_TEAM_HOLD = 0.5;     /* seconds a direction is held, with LB, to save the selection */
var RTS_PAD_TEAM_TWICE = 0.45;   /* seconds within which a second tap looks at the team */
var RTS_PAD_BOX_MIN = 6;         /* px the box must open before it is one (the mouse's is 4) */
var RTS_PAD_TEAM_DIR = { 12: 0, 15: 1, 13: 2, 14: 3 };   /* d-pad up, right, down, left: teams 1-4 */
var RTS_PAD_TEAM_WAY = ['up', 'right', 'down', 'left'];

/* PURE: the team a d-pad button stands for, or -1 */
function _rtsPadTeamOf(b) { var t = RTS_PAD_TEAM_DIR[b]; return t === undefined ? -1 : t; }

/* A went down at the ring with nothing armed: a box may open from here */
function _rtsPadBoxStart(a, add) {
  var U = window._rtsUI, P = _RTS_PAD, g = _rtsGroundAt(a.x, a.y);
  if (!g) return;
  var s = _rtsWorldToScreen(g.x, _rtsElev(g.x, g.z), g.z);
  P.box = { x: g.x, z: g.z, ox: s.x - a.x, oy: s.y - a.y,
            dg: { x0: a.x, y0: a.y, x1: a.x, y1: a.y, add: !!add, moved: false, pad: true } };
  U.drag = P.box.dg;
}
/* once a frame while A is held: the box from where it went down to the ring; let go, it selects */
function _rtsPadBoxTick(p, a) {
  var U = window._rtsUI, P = _RTS_PAD, B = P.box;
  if (!B) return;
  if (U.drag !== B.dg) { P.box = null; return; }   /* the mouse took the box over */
  if (_rtsPadBtn(p.buttons && p.buttons[0]) <= 0.5) { _rtsPadBoxEnd(true); return; }
  var s = _rtsWorldToScreen(B.x, _rtsElev(B.x, B.z), B.z), dg = B.dg;
  dg.x0 = s.x - B.ox; dg.y0 = s.y - B.oy; dg.x1 = a.x; dg.y1 = a.y;
  if (Math.abs(dg.x1 - dg.x0) > RTS_PAD_BOX_MIN || Math.abs(dg.y1 - dg.y0) > RTS_PAD_BOX_MIN) dg.moved = true;
}
/* the box put away; `take`: and what is in it selected, if it ever opened */
function _rtsPadBoxEnd(take) {
  var U = window._rtsUI, P = _RTS_PAD, B = P.box;
  P.box = null;
  if (!B || !U || U.drag !== B.dg) return;
  U.drag = null;
  if (take && B.dg.moved) {
    _rtsBoxSelect(B.dg);
    if (window._rtsG.sel.length && typeof _rtsSfx === 'function') _rtsSfx('select');
  }
}

/* once a frame (ui/pad.js): the teams on LB with the d-pad. True while the d-pad is theirs - LB is
   down, or a team's direction has not been let go yet. */
function _rtsPadTeams(p, E, lb) {
  var P = _RTS_PAD, now = performance.now(), T, b;
  if (E[4]) P.lbUsed = false;                       /* a fresh LB: a tab, unless a team is touched */
  if (lb) for (b in RTS_PAD_TEAM_DIR) if (E[b]) { P.team = { team: RTS_PAD_TEAM_DIR[b], b: +b, t0: now, saved: false }; P.lbUsed = true; }
  T = P.team;
  if (T && !T.saved && _rtsPadBtn(p.buttons && p.buttons[T.b]) > 0.5 && now - T.t0 >= RTS_PAD_TEAM_HOLD * 1000) {
    T.saved = true;
    _rtsHandleTeam(T.team, 2);                      /* held: the selection is this team now */
    _rtsPadBuzz('team');
  }
  if (T && E.up[T.b]) {
    P.team = null;
    if (!T.saved) {                                 /* a tap: the team, and a second tap looks at it */
      var L = P.teamLast, twice = !!L && L.team === T.team && now - L.t < RTS_PAD_TEAM_TWICE * 1000;
      _rtsHandleTeam(T.team, twice ? 3 : 0);
      P.teamLast = twice ? null : { team: T.team, t: now };
    }
  }
  return lb || !!P.team;
}
/* how to save a team from the controller, for the line an empty team says (ui/keys.js) */
function _rtsPadTeamHow(team) {
  return _RTS_PAD.used && team >= 0 && team < RTS_PAD_TEAM_WAY.length
    ? 'hold LB and ' + RTS_PAD_TEAM_WAY[team] + ' on the d-pad to save the selection.' : '';
}
