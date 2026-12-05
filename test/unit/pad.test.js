/* A CONTROLLER, THE PURE PART (ui/pad.js, ui/padnav.js): the sticks' deadzone and curve, a button's
   press counted once, which way the camera goes for which stick, which button the d-pad's ring goes
   to, and the one layout table the Controls list and the first hint are both made from.
   e2e/pad plays it with a pad standing in for the browser's. */
var { Suite } = require('../lib/assert.js');
var { load } = require('../lib/sandbox.js');
var S = new Suite('pad');
var g = load(['src/ui/padnav.js', 'src/ui/pad.js']);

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

/* the d-pad's ring */
var c = { x: 100, y: 100, w: 20, h: 20 };
var R = [{ x: 140, y: 100, w: 20, h: 20 }, { x: 100, y: 160, w: 20, h: 20 }, { x: 40, y: 104, w: 20, h: 20 }, { x: 100, y: 30, w: 20, h: 20 }, null];
S.ok('the ring goes to the button that lies each way', g._rtsPadPick(c, R, 'r') === 0 && g._rtsPadPick(c, R, 'd') === 1 && g._rtsPadPick(c, R, 'l') === 2 && g._rtsPadPick(c, R, 'u') === 3);
S.ok('...and nowhere when nothing lies that way', g._rtsPadPick(c, [{ x: 40, y: 100, w: 20, h: 20 }], 'r') === -1);
var near = [{ x: 200, y: 100, w: 20, h: 20 }, { x: 150, y: 140, w: 20, h: 20 }];
S.ok('...counting the distance across the way twice: the one straight on beats a nearer one off to the side', g._rtsPadPick(c, near, 'r') === 0);

/* the layout */
var L = g.RTS_PAD_LAYOUT, idx = L.map(function (r) { return r[0]; }).filter(function (i) { return i >= 0; });
S.ok('the layout names every button once (population: A, B, X, Y, the bumpers, Menu)', L.length >= 12 && [0, 1, 2, 3, 4, 9].every(function (i) { return idx.indexOf(i) >= 0; }) &&
     idx.length === idx.filter(function (i, k) { return idx.indexOf(i) === k; }).length, idx.join());
var hint = g._rtsPadHintLine();
S.ok('the first hint is made from it: each row marked for it, in a few words', L.filter(function (r) { return r[3]; }).every(function (r) { return hint.indexOf(r[1] + ' ') >= 0; }) && hint.length < 200, hint);
require('../lib/report.js')(S);
