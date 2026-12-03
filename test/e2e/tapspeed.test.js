/* A TAP IS ANSWERED AT ONCE WHILE THE TITLE MAKES THE NEXT BATTLE - render/groundwarm.js,
   render3d/worldwarm.js, preview.js. The title bakes the next battle's ground and builds its trees
   and rock in tasks of a few ms, so a finger that lands meanwhile waits at most one of them. This
   holds that: real touches through CDP, each one's input delay read in the page as the time from
   the event's own timeStamp to its first listener, while the jobs are known to be running.
   RTS_TAP_WAIT is the ceiling; one slice is 8 ms, and the rest is room for a loaded machine. A
   job that ran whole - the old way - kept a tap waiting most of a second here. */
var { chromium } = require('playwright');
var { Suite } = require('../lib/assert.js');
var { openPage } = require('../lib/game.js');

var S = new Suite('tapspeed');
var RTS_TAP_WAIT = 120;

(async function () {
  var browser = await chromium.launch();
  var g = await openPage(browser, { device: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 } });
  var P = g.page, T = await g.touch();
  await P.evaluate(function () {
    window.__tapWait = [];
    document.addEventListener('touchstart', function (ev) {
      window.__tapWait.push({ ms: performance.now() - ev.timeStamp, busy: !!(_r3dWorld && !_r3dWorld.parts) || !!(_rtsGround && !_rtsGround.cv) });
    }, true);
  });
  await P.waitForFunction(function () { var s = document.getElementById('rtsPrevSeed'); return s && /\d/.test(s.textContent); }, null, { timeout: 60000 });

  /* ANOTHER MAP starts the jobs over for a new map; then taps on bare title while they run */
  var roll = await P.evaluate(function () { var r = document.getElementById('rtsPrevRoll').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  var bare = await P.evaluate(function () {
    var h = document.getElementById('rtsHome').getBoundingClientRect();
    for (var y = h.top + 4; y < h.bottom; y += 6) for (var x = h.left + 4; x < h.right; x += 6) {
      var e = document.elementFromPoint(x, y);
      if (e && !e.closest('button,a,input,select,canvas')) return [x, y];
    }
    return null;
  });
  await T.start(roll[0], roll[1]); await T.end();
  for (var i = 0; i < 12; i++) {
    await T.start(bare[0], bare[1]); await T.end();
    await P.waitForTimeout(25);
  }
  var w = await P.evaluate(function () { return window.__tapWait; });
  var during = w.slice(1).filter(function (x) { return x.busy; }), long = 0;
  during.forEach(function (x) { long = Math.max(long, x.ms); });
  var ok = w.every(function (x) { return isFinite(x.ms) && x.ms >= -1; });

  S.ok('a bare spot on the title to tap (population)', !!bare, JSON.stringify(bare));
  S.ok('the taps were made while the next battle was being made (population)', during.length >= 6 && ok,
       during.length + ' of ' + (w.length - 1) + ' taps during the jobs');
  S.ok('every one of them was answered within ' + RTS_TAP_WAIT + ' ms', long < RTS_TAP_WAIT,
       'longest wait ' + Math.round(long) + ' ms: ' + during.map(function (x) { return Math.round(x.ms); }).join(','));
  S.ok('no page errors', !g.errors.length, g.errors.join(' | ') || 'none');

  await g.close();
  await browser.close();
  require('../lib/report.js')(S);
})().catch(function (e) { console.error(e); process.exit(1); });
