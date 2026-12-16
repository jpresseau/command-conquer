/* THE DAILY BATTLE'S RULES (src/daily.js), without a browser:

     ONE A DAY     the same date gives the same battle - seed, army, difficulty - every time, on
                   any machine; another date gives another; the date is the UTC day
     A FAIR MIX    over a year the days give both armies, and spread seeds rather than repeating
     THE BEST      any victory beats any defeat, a faster victory a slower one, a longer defeat a
                   shorter one - and only a better result replaces the day's record
     THE LINE      says the date, the outcome, the time and the tallies, and the run of days won
     THE RECORD    across the days: played and won, the run up to today (or yesterday, while today
                   is still to win), the fastest victory; and each day counts its tries */

var { Suite } = require('../lib/assert.js');
var { load } = require('../lib/sandbox.js');

var S = new Suite('daily');
var g = load(['src/rules', 'src/core', 'src/daily.js', 'src/rts.save.js']);

/* ---------------- one a day ---------------- */
var a = g.rtsDailySpec('2026-10-04'), b = g.rtsDailySpec('2026-10-04'), c = g.rtsDailySpec('2026-10-05');
S.ok('the same date gives the same battle', JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a));
S.ok('...and the next day another', a.seed !== c.seed, a.seed + ' then ' + c.seed);
S.ok('...on a real difficulty and a real army', !!g.RTS_DIFF[a.diff] && g.RTS_ARMY_SIDES.indexOf(a.army) >= 0, a.diff + ', ' + a.army);
S.eq('the date is the UTC day, whatever the clock\'s zone', g.rtsDailyDate(new Date(Date.UTC(2026, 9, 4, 23, 30))), '2026-10-04');

/* ---------------- a fair mix ---------------- */
var armies = {}, seeds = {};
for (var d = 0; d < 365; d++) {
  var s = g.rtsDailySpec(g.rtsDailyDate(new Date(Date.UTC(2026, 0, 1) + d * 864e5)));
  armies[s.army] = (armies[s.army] || 0) + 1; seeds[s.seed] = 1;
}
S.ok('over a year the days give both armies, near evenly', armies.allied > 140 && armies.soviet > 140, JSON.stringify(armies));
S.ok('...and spread their maps rather than repeating', Object.keys(seeds).length > 355, Object.keys(seeds).length + ' different seeds in 365 days');

/* ---------------- the best ---------------- */
var B = g.rtsDailyBetter;
S.ok('any victory beats any defeat', B({ won: true, secs: 900 }, { won: false, secs: 1200 }) && !B({ won: false, secs: 1200 }, { won: true, secs: 900 }), '');
S.ok('...a faster victory a slower one', B({ won: true, secs: 400 }, { won: true, secs: 500 }) && !B({ won: true, secs: 500 }, { won: true, secs: 400 }), '');
S.ok('...a longer defeat a shorter one', B({ won: false, secs: 500 }, { won: false, secs: 400 }) && !B({ won: false, secs: 400 }, { won: false, secs: 500 }), '');
S.ok('...and anything beats no record', B({ won: false, secs: 1 }, null), '');

g.window._RTS_DAILY = g.rtsDailySpec('2026-10-04');
function over(won, secs) { return { over: won ? 'win' : 'lose', t: secs, stats: { killed: 30, lostU: 12 } }; }
var r1 = g.rtsDailyResult(over(false, 300));
var r2 = g.rtsDailyResult(over(true, 700));
var r3 = g.rtsDailyResult(over(true, 900));
var stored = JSON.parse(g.window.localStorage.getItem('bw.daily.2026-10-04'));
S.ok('a first result is the day\'s best; a victory replaces a defeat; a slower victory does not', r1.isBest && r2.isBest && !r3.isBest && stored.won && stored.secs === 700,
     [r1.isBest, r2.isBest, r3.isBest].join(',') + ' -> stored ' + JSON.stringify(stored));
S.ok('...and every result knows the day\'s best', r3.best.secs === 700, JSON.stringify(r3.best));
S.ok('...and counts the tries it took: three finished, the best kept', stored.tries === 3 && r1.best.tries === 1 && r3.best.tries === 3, JSON.stringify(stored));
S.ok('no daily under way, no result', (g.window._RTS_DAILY = null, g.rtsDailyResult(over(true, 10)) === null), '');

/* ---------------- the record across the days ---------------- */
var R = g.rtsDailyRecord, W = function (s) { return { won: true, secs: s }; }, L = { won: false, secs: 600 };
var days = { '2026-10-01': W(500), '2026-10-02': W(450), '2026-10-03': L, '2026-10-04': W(700) };
var rA = R(days, '2026-10-04'), rB = R(days, '2026-10-05'), rC = R({ '2026-09-30': W(1), '2026-10-01': W(2) }, '2026-10-01');
S.ok('days played and won, and the fastest victory with its day', rA.played === 4 && rA.won === 3 && rA.fast.secs === 450 && rA.fast.date === '2026-10-02', JSON.stringify(rA));
S.ok('the run of days won stops at a defeat', rA.streak === 1, String(rA.streak));
S.ok('...is still alive the day after, while that day is not won yet', rB.streak === 1, String(rB.streak));
S.ok('...runs across the end of a month', rC.streak === 2, String(rC.streak));
S.ok('...and stops at a day not played', R({ '2026-10-01': W(1), '2026-10-03': W(1) }, '2026-10-03').streak === 1, '');
S.ok('no days, no record', JSON.stringify(R({}, '2026-10-04')) === JSON.stringify({ played: 0, won: 0, streak: 0, fast: null }), '');
/* read from storage: every bw.daily.<date>, and nothing else under that prefix */
g._store = {}; ['2026-10-01', '2026-10-02'].forEach(function (dt) { g.window.localStorage.setItem('bw.daily.' + dt, JSON.stringify(W(300))); });
g.window.localStorage.setItem('bw.daily.junk', '{"won":true}'); g.window.localStorage.setItem('bw.dailyx.2026-10-03', '{"won":true}');
var dd = g.rtsDailyDays();
S.ok('the days are read from storage: every dated daily, nothing else', JSON.stringify(Object.keys(dd).sort()) === '["2026-10-01","2026-10-02"]', JSON.stringify(Object.keys(dd)));
/* the line says the run once it is two days or more */
g.window._RTS_DAILY = g.rtsDailySpec('2026-10-03');
var r4 = g.rtsDailyResult(over(true, 640));
S.ok('the line says the run of days won, from two', /· 3-day streak$/.test(r4.line) && r4.rec.streak === 3, r4.line);
S.ok('...and the record line says it all', g.rtsDailyRecordLine(r4.rec) === 'Daily record: 3 of 3 days won \u00b7 3 in a row \u00b7 fastest victory 5:00.', g.rtsDailyRecordLine(r4.rec));
g.window._RTS_DAILY = null;

/* ---------------- the line ---------------- */
S.eq('the line says the date, the outcome, the time and the tallies', r2.line, 'Breachwater daily 2026-10-04 · Victory in 11:40 · 30 destroyed, 12 lost');
S.eq('...and a defeat says how long it held', r1.line, 'Breachwater daily 2026-10-04 · Held out 5:00 · 30 destroyed, 12 lost');

/* ---------------- resumed ---------------- */
/* a saved daily resumes AS the daily (rts.save.js _rtsLoadArmy): its army for the battle only, the
   player's stored preference untouched, the result still on the end card */
var LS = g.window.localStorage;
g.rtsSetArmySide('allied');
g.window._RTS_DAILY = null; g.window._RTS_DAILY_PREV = null; g.window._RTS_DIFF = 'easy';
var spec = Object.assign({}, g.rtsDailySpec('2026-10-04'), { army: 'soviet' });
g._rtsLoadArmy({ side: 'soviet', daily: spec });
S.ok('a resumed daily sets its army for the battle only: the stored preference is untouched, and the daily is on again',
     g.window._RTS_ARMY === 'soviet' && LS.getItem('bw.voxSide') === 'allied' && g.window._RTS_DAILY === spec && g.window._RTS_DIFF === 'normal'
     && !!g.window._RTS_DAILY_PREV && g.window._RTS_DAILY_PREV.army === 'allied' && g.window._RTS_DAILY_PREV.diff === 'easy',
     'army ' + g.window._RTS_ARMY + ', stored ' + LS.getItem('bw.voxSide') + ', diff ' + g.window._RTS_DIFF);
g.rtsDailyEnd();
S.ok('...and the battle over, the player has their own army and difficulty back', g.window._RTS_ARMY === 'allied' && g.window._RTS_DIFF === 'easy' && !g.window._RTS_DAILY, g.window._RTS_ARMY + ' ' + g.window._RTS_DIFF);
g._rtsLoadArmy({ side: 'soviet' });
S.ok('an ordinary battle\'s army is stored, as the player\'s choice', g.window._RTS_ARMY === 'soviet' && LS.getItem('bw.voxSide') === 'soviet', '');
var saveSrc = require('fs').readFileSync(require('path').join(__dirname, '../../src/rts.save.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
S.ok('...and a save\'s header carries the daily for the load to read', /daily:window\._RTS_DAILY \|\| null,/.test(saveSrc) && /_rtsLoadArmy\(res\.info\)/.test(saveSrc), '');

require('../lib/report.js')(S);
