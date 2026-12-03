/* A FINGER ON A BUTTON SHOWS AT ONCE - ui/press.js, the @media (hover:hover) rules in style.css
   and title.css. Real touch through CDP, on the title and in a battle: the button dims while the
   finger is down, and not after it lifts or slides off; the tap still does what it did. */
var { chromium } = require('playwright');
var { Suite } = require('../lib/assert.js');
var { openPage } = require('../lib/game.js');

var S = new Suite('press');

(async function () {
  var browser = await chromium.launch();
  var g = await openPage(browser, { device: { viewport: { width: 900, height: 640 }, deviceScaleFactor: 1 } });
  var P = g.page, T = await g.touch();
  function centre(sel) {
    return P.evaluate(function (s) { var r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
  }
  function state(sel) {
    return P.evaluate(function (s) { var b = document.querySelector(s); return { on: b.classList.contains('rts-press'), filter: getComputedStyle(b).filter }; }, sel);
  }
  await P.waitForFunction(function () { var s = document.getElementById('rtsPrevSeed'); return s && /\d/.test(s.textContent); }, null, { timeout: 60000 });

  /* the title: ANOTHER MAP */
  var c = await centre('#rtsPrevRoll'), seed0 = await P.evaluate(function () { return document.getElementById('rtsPrevSeed').textContent; });
  await T.start(c[0], c[1]);
  var down = await state('#rtsPrevRoll');
  await T.end();
  await P.waitForFunction(function (s0) { return document.getElementById('rtsPrevSeed').textContent !== s0; }, seed0, { timeout: 20000 }).catch(function () {});
  var up = await state('#rtsPrevRoll'), seed1 = await P.evaluate(function () { return document.getElementById('rtsPrevSeed').textContent; });
  S.ok('TITLE: a finger on ANOTHER MAP dims it at once', down.on && /brightness\(0\.72\)/.test(down.filter), JSON.stringify(down));
  S.ok('...and lifting it takes the dim off', !up.on && !/brightness\(0\.72\)/.test(up.filter), JSON.stringify(up));
  S.ok('...and the tap still did what it does (a new map)', seed1 !== seed0, seed0 + ' -> ' + seed1);

  /* a slide off the button is not a press, and is not shown as one */
  await T.start(c[0], c[1]);
  var slid0 = await state('#rtsPrevRoll');
  await T.move(c[0] + 40, c[1] + 40);
  var slid1 = await state('#rtsPrevRoll');
  await T.end();
  S.ok('a finger that slides off takes the dim with it', slid0.on && !slid1.on, JSON.stringify([slid0.on, slid1.on]));

  /* the battle: a build tab */
  await g.start(7, 20, { freeze: true });
  var sel = await P.evaluate(function () {
    var b = document.querySelector('#rcgRts .rts-tabs button:not(.on)');
    b.id = b.id || 'pressTab'; return '#' + b.id;
  });
  var bc = await centre(sel);
  await T.start(bc[0], bc[1]);
  var bdown = await state(sel);
  await T.end();
  var bup = await state(sel), bon = await P.evaluate(function (s) { return document.querySelector(s).classList.contains('on'); }, sel);
  S.ok('BATTLE: a finger on a build tab dims it at once', bdown.on && /brightness/.test(bdown.filter), JSON.stringify(bdown));
  S.ok('...lifting it takes the dim off, and the tab is pressed', !bup.on && bon, JSON.stringify({ up: bup.on, on: bon }));

  /* hover styles are for a mouse: this context has none */
  var hov = await P.evaluate(function () { return matchMedia('(hover:hover)').matches; });
  S.ok('the touch context reports no hover (so the hover rules are off here)', hov === false, String(hov));
  S.ok('no page errors', !g.errors.length, g.errors.join(' | ') || 'none');

  await g.close();
  await browser.close();
  require('../lib/report.js')(S);
})().catch(function (e) { console.error(e); process.exit(1); });
