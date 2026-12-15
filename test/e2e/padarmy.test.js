/* THE ARMY FROM A CONTROLLER, BEYOND ONE CLICK - ui/padarmy.js, ui/padradar.js and the rumble in
   ui/pad.js, played through a stand-in pad (test/lib/pad.js) in a frozen battle:
   - A is still a click when it does not move: a tap leaves what it selected, LT with it adds;
   - A held while the stick pans sweeps the mouse's own box, from where A went down to the ring,
     and letting go selects exactly the units in it;
   - LB with the d-pad: holding a direction saves the selection as a team, a tap selects it, a
     second tap looks at it, an empty team says how to save one, and LB alone is still a tab;
   - the d-pad's ring stops on the radar: dark, it says so; lit, A puts a cursor where the view is,
     the stick moves it, A looks there, X orders there, B puts it away;
   - the pad rumbles for an attack on the base and a superweapon landing, a weaker one never cuts
     a stronger one short, and nothing rumbles while the controller is not playing. */
var { chromium } = require('playwright');
var { Suite } = require('../lib/assert.js');
var { openPage } = require('../lib/game.js');
var { padInstall } = require('../lib/pad.js');

var S = new Suite('padarmy');

(async function () {
  var browser = await chromium.launch();
  var g = await openPage(browser, { width: 1100, height: 700 });
  var P = g.page;
  await P.waitForFunction(function () { var s = document.getElementById('rtsPrevSeed'); return s && /\d/.test(s.textContent); }, null, { timeout: 60000 });
  var pad = await padInstall(P, { rumble: true });
  await g.start(7, 20, { freeze: true });
  await pad.stick([0.5, 0, 0, 0], 50);             /* the controller is playing now */
  /* page-side helpers: a fresh tank of the player's at the ground under a screen point */
  await P.evaluate(function () {
    window.__tank = function (sx, sy) {
      var p = _rtsGroundAt(sx, sy), u = _rtsSpawnUnit('player', 'tank', p.x, p.z);
      return u;
    };
    window.__ids = function (L) { return L.map(function (e) { return e.id; }).sort(function (a, b) { return a - b; }); };
  });

  /* A STILL PRESS IS A CLICK, NOT A BOX */
  var t = await P.evaluate(function () {
    var a = _rtsPadAim(), u = window.__tank(a.x, a.y), h = _rtsPickAt(a.x, a.y);
    _rtsG.sel.length = 0; window.__u1 = u;
    return { picked: !!(h && h.ent === u) };
  });
  S.ok('a tank of yours under the battlefield\'s ring (population)', t.picked, JSON.stringify(t));
  await pad.press(0);
  var t1 = await P.evaluate(function () { return { sel: window.__ids(_rtsG.sel), u: window.__u1.id, drag: !!_rtsUI.drag, box: !!_RTS_PAD.box }; });
  S.ok('A pressed and let go without moving selects it, and leaves no box behind', t1.sel.length === 1 && t1.sel[0] === t1.u && !t1.drag && !t1.box, JSON.stringify(t1));
  await P.evaluate(function () { window.__u1.x += RTS_TILE * 3; var a = _rtsPadAim(); window.__u2 = window.__tank(a.x, a.y); });
  await pad.press(0, 6);
  var t2 = await P.evaluate(function () { return { sel: window.__ids(_rtsG.sel), want: window.__ids([window.__u1, window.__u2]) }; });
  S.ok('LT with A adds the one under the ring to the selection', JSON.stringify(t2.sel) === JSON.stringify(t2.want), JSON.stringify(t2));

  /* THE BOX */
  await P.evaluate(function () { window.__u2.x += RTS_TILE * 3; _rtsG.sel = [window.__u1]; });
  await pad.down(0);
  var b0 = await P.evaluate(function () { return { box: !!_RTS_PAD.box, drag: !!(_rtsUI.drag && _rtsUI.drag.pad), moved: !!(_rtsUI.drag && _rtsUI.drag.moved) }; });
  S.ok('A held at the ring starts the mouse\'s own box, not yet open', b0.box && b0.drag && !b0.moved, JSON.stringify(b0));
  await pad.stick([0.75, 0.75, 0, 0], 350);
  var dg = await P.evaluate(function () { var d = _rtsUI.drag, a = _rtsPadAim(); return d && { x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, moved: d.moved, ax: a.x, ay: a.y }; });
  S.ok('...and the stick, A still held, opens it from where A went down to the ring', !!dg && dg.moved && Math.abs(dg.x1 - dg.x0) > 30 && Math.abs(dg.y1 - dg.y0) > 20 &&
       Math.abs(dg.x1 - dg.ax) < 1 && Math.abs(dg.y1 - dg.ay) < 1, JSON.stringify(dg));
  var placed = await P.evaluate(function () {
    var d = _rtsUI.drag;
    if (!d || !d.moved) {                          /* no box to put them in: the tanks the steps below need, anyway */
      var a = _rtsPadAim();
      window.__inn = [0, 1, 2].map(function (i) { return window.__tank(a.x + 30 * i, a.y + 20); });
      return { ok: false, want: [], why: 'no open box' };
    }
    var x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
    var inn = [[0.25, 0.3], [0.5, 0.55], [0.75, 0.7]].map(function (f) { return window.__tank(x0 + f[0] * (x1 - x0), y0 + f[1] * (y1 - y0)); });
    function inside(e) { var s = _rtsScreenOf(e); return s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1; }
    window.__inn = inn;
    return { ok: inn.every(inside) && !inside(window.__u1) && !inside(window.__u2), want: window.__ids(inn) };
  });
  S.ok('three tanks inside the box and two outside it (population)', placed.ok, JSON.stringify(placed));
  await pad.up(0);
  var b1 = await P.evaluate(function () { return { sel: window.__ids(_rtsG.sel), drag: !!_rtsUI.drag }; });
  S.ok('letting A go selects exactly the units in the box, in place of what was selected', JSON.stringify(b1.sel) === JSON.stringify(placed.want) && !b1.drag, JSON.stringify(b1));

  /* TEAMS: LB with the d-pad */
  var cat0 = await P.evaluate(function () { _rtsG.sel = [window.__inn[0], window.__inn[1]]; window.__inn.forEach(function (e) { e.team = -1; }); return _rtsUI.cat; });
  await pad.down(4); await pad.down(12); await pad.wait(650); await pad.up(12); await pad.up(4);
  var tm = await P.evaluate(function () { var I = window.__inn; return { teams: I.map(function (e) { return e.team; }), msg: _rtsG.msg, cat: _rtsUI.cat, ring: !!_RTS_PADNAV.el, buzz: window.__buzz.length }; });
  S.ok('LB with up held saves the selection as team 1', tm.teams[0] === 0 && tm.teams[1] === 0 && tm.teams[2] === -1 && /Team 1: 2 units/.test(tm.msg), JSON.stringify(tm));
  S.ok('...the d-pad moved no ring and LB, used, turned no tab', !tm.ring && tm.cat === cat0, JSON.stringify({ ring: tm.ring, cat: tm.cat, was: cat0 }));
  S.ok('...and the pad ticked to say it was saved', tm.buzz >= 1, String(tm.buzz));
  await pad.press(1);
  await pad.down(4); await pad.press(12); await pad.up(4);
  var tr = await P.evaluate(function () { return { sel: window.__ids(_rtsG.sel), want: window.__ids([window.__inn[0], window.__inn[1]]) }; });
  S.ok('LB with up tapped selects team 1', JSON.stringify(tr.sel) === JSON.stringify(tr.want), JSON.stringify(tr));
  var far = await P.evaluate(function () {
    var R = _rtsR, I = window.__inn, cx = (I[0].x + I[1].x) / 2, cz = (I[0].z + I[1].z) / 2;
    R.focus.x = cx + RTS_TILE * 30 * (cx < 0 ? 1 : -1); R.focus.z = cz; _rtsClampFocus();
    return Math.hypot(R.focus.x - cx, R.focus.z - cz) / RTS_TILE;
  });
  await pad.down(4);
  await P.evaluate(function (b) {                  /* two taps as quick as hands make them: in the page, frame by frame */
    function seen(on) { return new Promise(function (r) { (function f() { if (!!_RTS_PAD.prev[b] === on) r(); else requestAnimationFrame(f); })(); }); }
    function set(on) { var x = window.__pad.buttons[b]; x.pressed = on; x.value = on ? 1 : 0; }
    set(true); return seen(true).then(function () { set(false); return seen(false); })
      .then(function () { set(true); return seen(true); }).then(function () { set(false); return seen(false); });
  }, 12);
  await pad.up(4);
  var near = await P.evaluate(function () { var R = _rtsR, I = window.__inn; return Math.hypot(R.focus.x - (I[0].x + I[1].x) / 2, R.focus.z - (I[0].z + I[1].z) / 2) / RTS_TILE; });
  S.ok('...and tapped twice, looks at it', far > 10 && near < far * 0.3, far.toFixed(1) + ' -> ' + near.toFixed(1) + ' tiles away');
  await pad.down(4); await pad.press(14); await pad.up(4);
  var em = await P.evaluate(function () { return _rtsG.msg; });
  S.ok('an empty team says how to save one from the controller', /hold LB and left on the d-pad/.test(em), em);
  var lbt = await P.evaluate(function () { return _rtsUI.cat; });
  await pad.press(4);
  var lbt2 = await P.evaluate(function (c0) {
    var on = [].filter.call(document.querySelectorAll('#rcgRts .rts-tabs button'), function (b) { return !b.hidden; }).map(function (b) { return b.getAttribute('data-cat'); });
    return { cat: _rtsUI.cat, want: on[(on.indexOf(c0) - 1 + on.length) % on.length] };
  }, lbt);
  S.ok('LB alone, let go with no team touched, is still the tab before', lbt2.cat === lbt2.want && lbt2.cat !== lbt, JSON.stringify(lbt2));

  /* THE RADAR */
  var rd = await P.evaluate(function () {
    var m = document.getElementById('rtsMini');
    _rtsG.msg = '';
    _rtsPadFocus(m);
    return { reach: _rtsPadCands().indexOf(m) >= 0, lit: _rtsRadarLit() };
  });
  S.ok('the d-pad\'s ring can stop on the radar, dark at first (population)', rd.reach && !rd.lit, JSON.stringify(rd));
  await pad.press(0);
  var dark = await P.evaluate(function () { return { on: _RTS_PADMINI.on, msg: _rtsG.msg }; });
  S.ok('A on a dark radar says so and aims nothing', !dark.on && /No radar/.test(dark.msg), JSON.stringify(dark));
  var lit = await P.evaluate(function () {
    var yd = _rtsHas('player', 'yard'), keys = ['radar', 'power', 'power', 'power'], k, n = 0;
    for (k = 0; k < keys.length && !_rtsRadarLit(); k++) {
      var placedOne = false;
      for (var r = 3; r < 30 && !placedOne; r++) for (var dz = -r; dz <= r && !placedOne; dz++) for (var dx = -r; dx <= r && !placedOne; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (_rtsCanPlace('player', keys[k], yd.tx + dx, yd.tz + dz)) { _rtsPlaceStruct('player', keys[k], yd.tx + dx, yd.tz + dz, true, 0); placedOne = true; n++; }
      }
    }
    return { lit: _rtsRadarLit(), placed: n };
  });
  S.ok('a Radar Post with the power for it lights the radar (population)', lit.lit, JSON.stringify(lit));
  async function aimRadar() {
    await P.evaluate(function () { _rtsPadFocus(document.getElementById('rtsMini')); });
    await pad.press(0);
  }
  await aimRadar();
  var c0 = await P.evaluate(function () {
    var M = _RTS_PADMINI, m = document.getElementById('rtsMini').getBoundingClientRect(), el = document.getElementById('rtsPadMiniRet'), R = _rtsR, span = RTS_N * RTS_TILE;
    var r = el && !el.hidden ? el.getBoundingClientRect() : null;
    return { on: M.on, ring: !!_RTS_PADNAV.el, fx: M.fx, fz: M.fz, vx: R.focus.x / span + 0.5, vz: R.focus.z / span + 0.5,
             dx: r ? r.left + r.width / 2 - (m.left + M.fx * m.width) : null, dy: r ? r.top + r.height / 2 - (m.top + M.fz * m.height) : null };
  });
  S.ok('A on a lit radar puts a cursor on it where the view is', c0.on && !c0.ring && Math.abs(c0.fx - c0.vx) < 1e-6 && Math.abs(c0.fz - c0.vz) < 1e-6 &&
       c0.dx !== null && Math.abs(c0.dx) <= 1.5 && Math.abs(c0.dy) <= 1.5, JSON.stringify(c0));
  var dir = c0.fx < 0.5 ? 1 : -1;
  await pad.stick([dir, 0, 0, 0], 300);
  var c1 = await P.evaluate(function () { var M = _RTS_PADMINI; return { fx: M.fx, fz: M.fz, on: M.on, w: _rtsMiniAt(M.fx, M.fz), f: { x: _rtsR.focus.x, z: _rtsR.focus.z } }; });
  S.ok('...the stick moves the cursor, and not the map', c1.on && (c1.fx - c0.fx) * dir > 0.08 && Math.abs(c1.fz - c0.fz) < 0.02, JSON.stringify([c0.fx, c1.fx]));
  await pad.press(0);
  var lk = await P.evaluate(function () { return { on: _RTS_PADMINI.on, f: { x: _rtsR.focus.x, z: _rtsR.focus.z } }; });
  var d0 = Math.hypot(c1.f.x - c1.w.x, c1.f.z - c1.w.z), d1 = Math.hypot(lk.f.x - c1.w.x, lk.f.z - c1.w.z);
  S.ok('...A looks there, and the cursor goes', !lk.on && d0 > 0 && d1 < d0 * 0.25, d0.toFixed(1) + ' -> ' + d1.toFixed(1));
  await P.evaluate(function () { var u = window.__inn[2]; _rtsG.sel = [u]; u.order = null; u.goal = null; });
  await aimRadar();
  await pad.stick([-dir, 0.5, 0, 0], 150);
  var w2 = await P.evaluate(function () { var M = _RTS_PADMINI; return _rtsMiniAt(M.fx, M.fz); });
  await pad.press(2);
  var od = await P.evaluate(function (w) { var u = window.__inn[2]; return { on: _RTS_PADMINI.on, order: u.order, off: u.goal ? +(Math.hypot(u.goal.x - w.x, u.goal.z - w.z) / RTS_TILE).toFixed(2) : null }; }, w2);
  S.ok('...X orders the selection there (within two tiles)', !od.on && od.off !== null && od.off < 2, JSON.stringify(od));
  await aimRadar();
  await pad.press(1);
  S.ok('...and B puts the cursor away', await P.evaluate(function () { var el = document.getElementById('rtsPadMiniRet'); return !_RTS_PADMINI.on && (!el || el.hidden); }));

  /* RUMBLE */
  var rb = await P.evaluate(function () {
    var G = _rtsG, yd = _rtsHas('player', 'yard'), P = _RTS_PAD, out = {}, R = RTS_PAD_RUMBLE;
    function last() { var b = window.__buzz[window.__buzz.length - 1]; return b ? [b.s, b.w, b.ms].join() : null; }
    window.__buzz = []; P.buzzUntil = 0;
    G.playerHit = null; _rtsAttacked('player', yd);
    out.alert = last() === R.alert.join();
    _rtsFireNuke('enemy', yd.tx + 3, yd.tz + 3);
    _rtsStrikesTick(RTS_NUKE_DELAY + 0.1);
    out.nuke = last() === R.super.join();
    var n = window.__buzz.length;
    G.playerHit = null; _rtsAttacked('player', yd);
    out.kept = window.__buzz.length === n;
    var n2 = window.__buzz.length;
    P.used = false; P.buzzUntil = 0; G.playerHit = null; _rtsAttacked('player', yd);
    out.idle = window.__buzz.length === n2;
    P.used = true;
    out.log = window.__buzz;
    return out;
  });
  S.ok('the base under attack rumbles', rb.alert, JSON.stringify(rb.log));
  S.ok('a superweapon landing rumbles at full strength', rb.nuke, JSON.stringify(rb.log));
  S.ok('a weaker rumble does not cut it short', rb.kept, JSON.stringify(rb.log));
  S.ok('nothing rumbles while the controller is not playing', rb.idle);

  S.ok('no page errors', !g.errors.length, g.errors.join(' | ') || 'none');
  await g.close();
  await browser.close();
  require('../lib/report.js')(S);
})().catch(function (e) { console.error(e); process.exit(1); });
