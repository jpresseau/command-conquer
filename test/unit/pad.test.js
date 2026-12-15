/* A CONTROLLER, THE PURE PART (ui/pad.js, ui/padnav.js): the sticks' deadzone and curve, a button's
   press counted once, which way the camera goes for which stick, which button the d-pad's ring goes
   to, and the one layout table the Controls list and the first hint are both made from.
   e2e/pad plays it with a pad standing in for the browser's. */
var { Suite } = require('../lib/assert.js');
var { load } = require('../lib/sandbox.js');
var S = new Suite('pad');
var g = load(['src/ui/padnav.js', 'src/ui/pad.js', 'src/ui/padarmy.js', 'src/ui/padradar.js']);

/* the stick */
var D = g.RTS_PAD_DEAD;
S.ok('a stick resting inside the deadzone is centred', g._rtsPadAxis(D * 0.9, D) === 0 && g._rtsPadAxis(-D, D) === 0 && g._rtsPadAxis(undefined, D) === 0);
S.ok('...past it, it starts from nothing and keeps its sign', g._rtsPadAxis(D + 0.01, D) > 0 && g._rtsPadAxis(D + 0.01, D) < 0.02 && g._rtsPadAxis(-0.5, D) < 0);
S.ok('...full travel is exactly 1, and beyond is held there', g._rtsPadAxis(1, D) === 1 && g._rtsPadAxis(-1.2, D) === -1);
var half = g._rtsPadAxis(D + (1 - D) / 2, D);
S.ok('...and the curve is finer at first (half the travel, under half the speed)', half > 0.3 && half < 0.5, half.toFixed(3));
var st = g._rtsPadSticks([1, -1, 0.5, -1]);
S.ok('left stick right and forward: across and up the screen; right stick up: zoom in', st.px === 1 && st.py === 1 && st.turn > 0 && st.zoom === 1, JSON.stringify(st));
S.ok('a trigger counts as far as it is pulled, a button as pressed', g._rtsPadBtn({ value: 0.4, pressed: false }) === 0.4 && g._rtsPadBtn({ value: 0, pressed: true }) === 1 && g._rtsPadBtn(null) === 0);

/* a press is one press */
var prev = [], down = [{ pressed: true, value: 1 }], up = [{ pressed: false, value: 0 }];
var e1 = g._rtsPadEdges(down, prev)[0], e2 = g._rtsPadEdges(down, prev)[0], e3 = g._rtsPadEdges(up, prev)[0], e4 = g._rtsPadEdges(down, prev)[0];
S.ok('a button held down is one press, and pressing it again is the next', e1 === true && e2 === false && e3 === false && e4 === true, [e1, e2, e3, e4].join());
var pv = [], u1 = g._rtsPadEdges(down, pv).up[0], u2 = g._rtsPadEdges(down, pv).up[0], u3 = g._rtsPadEdges(up, pv).up[0], u4 = g._rtsPadEdges(up, pv).up[0];
S.ok('...and letting it go is one release (LB acts as it is let go)', u1 === false && u2 === false && u3 === true && u4 === false, [u1, u2, u3, u4].join());

/* teams on LB with the d-pad, and the radar's cursor */
S.ok('the d-pad\'s up, right, down and left are teams 1 to 4; nothing else is a team', g._rtsPadTeamOf(12) === 0 && g._rtsPadTeamOf(15) === 1 && g._rtsPadTeamOf(13) === 2 && g._rtsPadTeamOf(14) === 3 &&
     g._rtsPadTeamOf(0) === -1 && g._rtsPadTeamOf(4) === -1);
var m1 = g._rtsPadMiniStep(0.5, 0.5, { px: 1, py: 1 }, 0.5), m2 = g._rtsPadMiniStep(0.95, 0.02, { px: 1, py: 1 }, 1);
S.ok('the radar\'s cursor goes the stick\'s way - pushed up is north, the radar\'s top - and stays on the radar',
     m1.fx > 0.5 && m1.fz < 0.5 && Math.abs((m1.fx - 0.5) - g.RTS_PADMINI_SPEED * 0.5) < 1e-9 && m2.fx === 1 && m2.fz === 0, JSON.stringify([m1, m2]));

/* the d-pad's ring */
var c = { x: 100, y: 100, w: 20, h: 20 };
var R = [{ x: 140, y: 100, w: 20, h: 20 }, { x: 100, y: 160, w: 20, h: 20 }, { x: 40, y: 104, w: 20, h: 20 }, { x: 100, y: 30, w: 20, h: 20 }, null];
S.ok('the ring goes to the button that lies each way', g._rtsPadPick(c, R, 'r') === 0 && g._rtsPadPick(c, R, 'd') === 1 && g._rtsPadPick(c, R, 'l') === 2 && g._rtsPadPick(c, R, 'u') === 3);
S.ok('...and nowhere when nothing lies that way', g._rtsPadPick(c, [{ x: 40, y: 100, w: 20, h: 20 }], 'r') === -1);
var near = [{ x: 200, y: 100, w: 20, h: 20 }, { x: 150, y: 140, w: 20, h: 20 }];
S.ok('...counting the distance across the way twice: the one straight on beats a nearer one off to the side', g._rtsPadPick(c, near, 'r') === 0);

/* the layout */
var L = g.RTS_PAD_LAYOUT, keys = L.map(function (r) { return r[0]; });
var need = ['ls', 'rs', 'a', 'abox', 'lta', 'x', 'ltx', 'b', 'y', 'lbrb', 'team', 'dpad', 'radar', 'menu'];
S.ok('the layout has a row for each control, once (population: ' + need.length + ' it must name)', L.length >= need.length &&
     need.every(function (k) { return keys.indexOf(k) >= 0; }) && keys.every(function (k, i) { return keys.indexOf(k) === i; }) &&
     L.every(function (r) { return r.length === 4 && r[1] && r[2]; }), keys.join());
var hint = g._rtsPadHintLine(), marked = L.filter(function (r) { return r[3]; });
S.ok('the first hint is made from it: each row marked for it, in a few words, short enough for the message line',
     marked.length >= 4 && marked.every(function (r) { return hint.indexOf(r[1] + ' ' + r[3]) >= 0; }) && hint.length < 90, hint.length + ': ' + hint);
require('../lib/report.js')(S);
