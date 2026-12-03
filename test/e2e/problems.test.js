/* WHAT WENT WRONG ON THIS DEVICE - problems.js. An uncaught error and a rejected promise are kept
   in bw.problems with where and which build, the same one again counts up, the title says how many
   with COPY and CLEAR, and the list survives a reload. */
var { chromium } = require('playwright');
var { Suite } = require('../lib/assert.js');
var { openPage } = require('../lib/game.js');

var S = new Suite('problems');

(async function () {
  var browser = await chromium.launch();
  var g = await openPage(browser, { width: 1000, height: 700, dpr: 1 });
  var P = g.page;
  var before = await P.evaluate(function () { var el = document.getElementById('rtsProblems'); return { hidden: !!(el && el.hidden), n: _rtsProblems().length }; });
  await P.evaluate(function () {
    for (var i = 0; i < 2; i++) setTimeout(function () { throw new Error('probe: thrown'); }, 0);
    Promise.reject(new Error('probe: rejected'));
  });
  await P.waitForFunction(function () { return _rtsProblems().length >= 2; }, null, { timeout: 10000 }).catch(function () {});
  var got = await P.evaluate(function () {
    var el = document.getElementById('rtsProblems'), r = el.getBoundingClientRect();
    return { list: _rtsProblems(), text: _rtsProblemsText(), shown: !el.hidden && r.height > 0, label: el.querySelector('.n').textContent, build: document.getElementById('rtsBuild').textContent.trim() };
  });
  var thrown = got.list.filter(function (p) { return /probe: thrown/.test(p.m); })[0], rej = got.list.filter(function (p) { return /probe: rejected/.test(p.m); })[0];
  S.ok('nothing logged on a clean start, and the line is hidden', before.n === 0 && before.hidden, JSON.stringify(before));
  S.ok('an uncaught error is kept, with its line and column and the build', !!thrown && /:\d+:\d+$/.test(thrown.w) && thrown.b === got.build && !!got.build, JSON.stringify(thrown));
  S.ok('...the same one again counts up rather than adding a line', !!thrown && thrown.n === 2, JSON.stringify(thrown));
  S.ok('a rejected promise is kept too', !!rej && /^unhandled rejection: probe: rejected/.test(rej.m), JSON.stringify(rej));
  S.ok('the title says how many, on screen', got.shown && got.label === '2 problems', JSON.stringify({ shown: got.shown, label: got.label }));
  S.ok('the copied text names each one, its build and its count', /probe: thrown/.test(got.text) && /x2/.test(got.text) && got.text.indexOf('build ' + got.build) >= 0, got.text.slice(0, 200));
  await P.reload({ waitUntil: 'load' });
  var kept = await P.evaluate(function () { return { n: _rtsProblems().length, shown: !document.getElementById('rtsProblems').hidden }; });
  S.ok('...and they are still there after a reload', kept.n === 2 && kept.shown, JSON.stringify(kept));
  var cleared = await P.evaluate(function () { document.querySelector('#rtsProblems .upd:last-child').click(); return { n: _rtsProblems().length, hidden: document.getElementById('rtsProblems').hidden }; });
  S.ok('CLEAR empties the list and hides the line', cleared.n === 0 && cleared.hidden, JSON.stringify(cleared));
  S.ok('no page errors but the probes', g.errors.every(function (e) { return /probe:/.test(e); }), g.errors.join(' | ') || 'none');

  await g.close();
  await browser.close();
  require('../lib/report.js')(S);
})().catch(function (e) { console.error(e); process.exit(1); });
