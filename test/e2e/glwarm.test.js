/* A RENDERER THE TITLE MADE AND LOST - render3d/glwarm.js, present3d.js _r3dStart. The title makes
   the 3D renderer ahead of the first battle; a phone may take its context away before any battle
   draws with it (the title left in the background, the screen turned). The start then makes a fresh
   one in its place at once, rather than opening the battle on a blank field while render3d/lost3d.js
   waits for the old one to come back. The context is lost here the way e2e/ctxlost loses one:
   WEBGL_lose_context, and never handed back. */
var { chromium } = require('playwright');
var { Suite } = require('../lib/assert.js');
var { openPage } = require('../lib/game.js');

var S = new Suite('glwarm');

(async function () {
  var browser = await chromium.launch();
  var g = await openPage(browser, { width: 1000, height: 700 });
  var P = g.page;
  await P.waitForFunction(function () { return !!window._R3D && !_R3D_GLWARM; }, null, { timeout: 120000 }).catch(function () {});
  var t = await P.evaluate(function () {
    var R3 = window._R3D;
    if (!R3) return { made: false };
    var ext = R3.gl.getExtension('WEBGL_lose_context');
    window.__lost = R3;
    if (ext) ext.loseContext();
    return { made: true, on: !!R3.on, ext: !!ext, lost: R3.gl.isContextLost() };
  });
  S.ok('the title made the renderer, before any battle (population)', t.made && !t.on, JSON.stringify(t));
  S.ok('...and its context is lost now (population)', t.ext && t.lost, JSON.stringify(t));
  /* the renderer the start picks, read the moment _r3dStart returns - before any frame: render3d/
     lost3d.js puts a fresh one in R3D_LOST_WAIT after a loss anyway, and on a loaded machine a start
     can take that long, so reading it later cannot tell "made again at once" from "waited it out" */
  var b = await P.evaluate(function () {
    var keep = _r3dStart, R3 = null;
    _r3dStart = function () { var ok = keep.apply(this, arguments); R3 = R3 || window._R3D; return ok; };
    try { rtsOpen(7); } finally { _r3dStart = keep; }
    var slot = document.getElementById('rtsCv3d');
    return { fresh: !!R3 && R3 !== window.__lost, live: !!R3 && !R3.gl.isContextLost(), on: !!(R3 && R3.on),
             inSlot: !!R3 && slot === R3.cv && !!slot.parentNode, lostMark: !!(R3 && R3.lost) };
  });
  S.ok('the battle started on a fresh renderer, not the lost one', b.fresh && b.on, JSON.stringify(b));
  S.ok('...a live one, in the battle\'s slot', b.live && b.inSlot && !b.lostMark, JSON.stringify(b));
  S.ok('no page errors', !g.errors.length, g.errors.join(' | ') || 'none');
  await g.close();
  await browser.close();
  require('../lib/report.js')(S);
})().catch(function (e) { console.error(e); process.exit(1); });
