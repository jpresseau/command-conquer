/* A CONTROLLER PLAYS - ui/pad.js, ui/padnav.js. A standard-mapping pad stood in for the browser's
   own (navigator.getGamepads), announced the way a real one is (gamepadconnected), and each press
   held until the page's own poll has seen it go down and come up. On the title the d-pad moves a
   ring between buttons and A presses; in a battle the sticks pan, zoom and turn, A selects at the
   battlefield's ring, X orders there (LT with it: attack-move), B cancels, LB/RB change tab, Menu
   pauses with the ring on the pause screen, and the stick hands A back to the battlefield. */
var { chromium } = require('playwright');
var { Suite } = require('../lib/assert.js');
var { openPage } = require('../lib/game.js');

var S = new Suite('pad');

(async function () {
  var browser = await chromium.launch();
  var g = await openPage(browser, { width: 1100, height: 700 });
  var P = g.page;
  await P.waitForFunction(function () { var s = document.getElementById('rtsPrevSeed'); return s && /\d/.test(s.textContent); }, null, { timeout: 60000 });

  /* no controller yet: nothing polls */
  var idle = await P.evaluate(function () { return _RTS_PAD.raf; });
  S.ok('with no controller the page polls nothing', idle === 0, String(idle));

  await P.evaluate(function () {
    var b = []; for (var i = 0; i < 17; i++) b.push({ pressed: false, value: 0 });
    window.__pad = { id: 'spec pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: b };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: function () { return [window.__pad]; } });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  async function seen(i, on) {
    await P.waitForFunction(function (a) { return !!_RTS_PAD.prev[a[0]] === a[1]; }, [i, on], { timeout: 20000 });
  }
  async function press(i, hold) {
    await P.evaluate(function (a) { var b = window.__pad.buttons[a[0]]; b.pressed = true; b.value = 1; if (a[1] !== undefined) { var h = window.__pad.buttons[a[1]]; h.pressed = true; h.value = 1; } }, [i, hold]);
    await seen(i, true);
    await P.evaluate(function (a) { [a[0], a[1]].forEach(function (k) { if (k === undefined) return; var b = window.__pad.buttons[k]; b.pressed = false; b.value = 0; }); }, [i, hold]);
    await seen(i, false);
  }
  async function stick(axes, ms) {
    await P.evaluate(function (a) { window.__pad.axes = a; window.__padT0 = _RTS_PAD.last; }, axes);
    await P.waitForFunction(function (ms) { return _RTS_PAD.last - window.__padT0 >= ms; }, ms, { timeout: 30000 });
    await P.evaluate(function () { window.__pad.axes = [0, 0, 0, 0]; });
    await P.waitForFunction(function () { var t = _RTS_PAD.last; return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { r(_RTS_PAD.last > t); }); }); }); });
  }
  function ring() { return P.evaluate(function () { var e = _RTS_PADNAV.el; return e ? { id: e.id, t: e.textContent.trim().slice(0, 24), on: e.classList.contains('rts-padfocus'), r: e.getBoundingClientRect().toJSON() } : null; }); }

  /* THE TITLE */
  var woke = await P.evaluate(function () { return !!_RTS_PAD.raf; });
  S.ok('a controller announcing itself starts the poll', woke, String(woke));
  var rows = await P.evaluate(function () { return [document.querySelectorAll('#rtsKeys dl dd.pad').length, RTS_PAD_LAYOUT.length]; });
  S.ok('the Controls list has the controller\'s rows, from the layout', rows[0] === rows[1] && rows[1] >= 10, rows.join(' of '));
  await press(13);
  var r0 = await ring();
  await press(13);
  var r1 = await ring();
  S.ok('TITLE: the d-pad puts a ring on a button', !!r0 && r0.on, JSON.stringify(r0));
  S.ok('...and down moves it to another button lower on the page', !!r1 && r1.on && (r1.r.y + r1.r.height / 2) > (r0.r.y + r0.r.height / 2) && (r1.id + r1.t) !== (r0.id + r0.t),
       JSON.stringify([r0 && r0.t, r1 && r1.t]));
  var seed0 = await P.evaluate(function () { _rtsPadFocus(document.getElementById('rtsPrevRoll')); return document.getElementById('rtsPrevSeed').textContent; });
  await press(0);
  await P.waitForFunction(function (s0) { return document.getElementById('rtsPrevSeed').textContent !== s0; }, seed0, { timeout: 20000 }).catch(function () {});
  var seed1 = await P.evaluate(function () { return document.getElementById('rtsPrevSeed').textContent; });
  S.ok('...and A presses the button in the ring (ANOTHER MAP)', seed1 !== seed0, seed0 + ' -> ' + seed1);
  await press(1);
  S.ok('...and B takes the ring away', !(await ring()));

  /* THE BATTLE */
  await g.start(7, 20, { freeze: true });
  var b0 = await P.evaluate(function () {
    var R = _rtsR, R3 = window._R3D;
    return { fx: R.focus.x, fz: R.focus.z, zt: R.zt === undefined ? R.zi : R.zt, yaw: R3 ? R3.yaw : null, cy: R3 ? R3.cy : 1, sy: R3 ? R3.sy : 0, ret: !!document.getElementById('rtsPadRet') };
  });
  await stick([1, 0, 0, 0], 400);
  var b1 = await P.evaluate(function () { return { fx: _rtsR.focus.x, fz: _rtsR.focus.z }; });
  var across = (b1.fx - b0.fx) * b0.cy + (b1.fz - b0.fz) * b0.sy;
  S.ok('BATTLE: the left stick pans the map - pushed right, the view goes right along the screen', across > 1, 'moved ' + across.toFixed(2) + ' across');
  var ret = await P.evaluate(function () { var e = document.getElementById('rtsPadRet'), cv = document.getElementById('rtsCv').getBoundingClientRect(); if (!e || e.hidden) return null; var r = e.getBoundingClientRect(); return { dx: r.left + r.width / 2 - (cv.left + cv.width / 2), dy: r.top + r.height / 2 - (cv.top + cv.height / 2) }; });
  S.ok('...and the battlefield\'s ring shows, at its middle', !b0.ret && !!ret && Math.abs(ret.dx) < 2 && Math.abs(ret.dy) < 2, JSON.stringify({ before: b0.ret, ret: ret }));
  await stick([0, 0, 0, -1], 400);
  var zt = await P.evaluate(function () { return _rtsR.zt; });
  S.ok('the right stick pushed up zooms in', zt > b0.zt, b0.zt + ' -> ' + zt);
  await stick([0, 0, 1, 0], 400);
  var yaw = await P.evaluate(function () { return window._R3D.yaw; });
  S.ok('...and across turns the 3D camera', b0.yaw !== null && Math.abs(yaw - b0.yaw) > 0.05, b0.yaw + ' -> ' + yaw);

  /* A at the ring selects what is under it */
  var aim = await P.evaluate(function () {
    var G = _rtsG, R = _rtsR, a = _rtsPadAim(), p = _rtsGroundAt(a.x, a.y), u = null;
    G.ents.forEach(function (e) { if (!u && _rtsIsArmy(e) && !e.air && e.cls !== 'air') u = e; });
    if (!u || !p) return null;
    window.__u0 = { x: u.x, z: u.z };
    u.x = p.x; u.z = p.z; G.sel.length = 0;
    var h = _rtsPickAt(a.x, a.y);
    window.__u = u;
    return { picked: !!(h && h.ent === u), type: u.kind || u.key };
  });
  S.ok('a unit of yours under the battlefield\'s ring (population)', !!aim && aim.picked, JSON.stringify(aim));
  await press(0);
  var sel = await P.evaluate(function () { return _rtsG.sel.length === 1 && _rtsG.sel[0] === window.__u; });
  S.ok('A selects it', sel);

  /* X orders there: the unit back where it stood, and the ring a few tiles off it on ground it can reach */
  var reach = await P.evaluate(function () {
    var u = window.__u, R = _rtsR, o = [[4, 0], [-4, 0], [0, 4], [0, -4], [4, 4], [-4, -4]], i;
    u.x = window.__u0.x; u.z = window.__u0.z;
    for (i = 0; i < o.length; i++) {
      R.focus.x = u.x + o[i][0] * RTS_TILE; R.focus.z = u.z + o[i][1] * RTS_TILE;
      var a = _rtsPadAim(), p = _rtsGroundAt(a.x, a.y);
      if (p && Math.hypot(p.x - u.x, p.z - u.z) > 2 * RTS_TILE && _rtsPathFor(u, p.x, p.z)) return true;
    }
    return false;
  });
  S.ok('ground the unit can reach under the ring (population)', reach);
  async function order(lt) {
    return P.evaluate(function () { var u = window.__u, a = _rtsPadAim(), p = _rtsGroundAt(a.x, a.y);
      u.order = null; u.goal = null; _rtsG.sel = [u]; window.__p = p; return true; })
      .then(function () { return lt ? press(2, 6) : press(2); })
      .then(function () { return P.evaluate(function () { var u = window.__u, p = window.__p; return { order: u.order, off: u.goal ? +(Math.hypot(u.goal.x - p.x, u.goal.z - p.z) / RTS_TILE).toFixed(2) : null }; }); });
  }
  var mv = await order(false);
  S.ok('X orders the selection to the ring (within two tiles)', mv.order === 'move' && mv.off !== null && mv.off < 2, JSON.stringify(mv));
  var am = await order(true);
  S.ok('...and with LT held it is an attack-move', am.order === 'amove' && am.off !== null, JSON.stringify(am));

  /* B: a selection dropped; a placement cancelled first */
  await press(1);
  S.ok('B drops the selection', await P.evaluate(function () { return _rtsG.sel.length === 0; }));
  await P.evaluate(function () { _rtsUI.place = 'power'; window.__pl = 1; });
  await press(1);
  S.ok('B cancels a placement', await P.evaluate(function () { return _rtsUI.place === null; }));

  /* LB and RB: the tabs */
  var tabs = await P.evaluate(function () { return [].filter.call(document.querySelectorAll('#rcgRts .rts-tabs button'), function (b) { return !b.hidden; }).map(function (b) { return b.getAttribute('data-cat'); }); });
  var c0 = await P.evaluate(function () { return _rtsUI.cat; });
  await press(5);
  var c1 = await P.evaluate(function () { return _rtsUI.cat; });
  await press(4);
  var c2 = await P.evaluate(function () { return _rtsUI.cat; });
  S.ok('RB is the next tab, LB the one before (' + tabs.length + ' showing)', tabs.length >= 2 && c1 === tabs[(tabs.indexOf(c0) + 1) % tabs.length] && c2 === c0, [c0, c1, c2].join(' -> '));

  /* the d-pad's ring in a battle, and the stick taking A back */
  await press(13);
  var br = await ring();
  S.ok('the d-pad puts the ring on a button in the battle', !!br && br.on, JSON.stringify(br));
  S.ok('...and the battlefield\'s ring goes while it is there', await P.evaluate(function () { var e = document.getElementById('rtsPadRet'); return !e || e.hidden; }));
  await stick([0, -1, 0, 0], 150);
  S.ok('...and the stick takes it away: A is the battlefield\'s again', !(await ring()));

  /* Menu: pause, with the ring on the pause screen; Menu again: on */
  await press(9);
  var pz = await P.evaluate(function () { var e = _RTS_PADNAV.el; return { paused: !!_rtsUI.paused, inPause: !!e && document.getElementById('rtsPause').contains(e) }; });
  S.ok('Menu pauses, and the ring is on the pause screen', pz.paused && pz.inPause, JSON.stringify(pz));
  await press(9);
  var pz2 = await P.evaluate(function () { return { paused: !!_rtsUI.paused, ring: !!_RTS_PADNAV.el }; });
  S.ok('...and Menu again plays on, the ring gone with the screen', !pz2.paused && !pz2.ring, JSON.stringify(pz2));

  /* the pad goes: the poll stops with it */
  await P.evaluate(function () { window.__pad.connected = false; window.dispatchEvent(new Event('gamepaddisconnected')); });
  var stopped = await P.waitForFunction(function () { return _RTS_PAD.raf === 0; }, null, { timeout: 20000 }).then(function () { return true; }, function () { return false; });
  S.ok('when the controller goes, the poll stops', stopped);

  S.ok('no page errors', !g.errors.length, g.errors.join(' | ') || 'none');
  await g.close();
  await browser.close();
  require('../lib/report.js')(S);
})().catch(function (e) { console.error(e); process.exit(1); });
