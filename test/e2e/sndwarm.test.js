/* THE SOUND'S DATA, MADE ON THE TITLE - audio/warm.js. The title makes the mix's and the music's rooms
   and every ambience loop at this device's sample rate, in steps, and touches no audio to do it; the
   battle takes them and makes none itself, the same samples it would have made; back on the title,
   only the next battle's music room is made again. The rate is the browser's own, read once here
   and kept where the game keeps it - as a first battle would have. */
var { chromium } = require('playwright');
var { Suite } = require('../lib/assert.js');
var { openPage } = require('../lib/game.js');

var S = new Suite('sndwarm');

(async function () {
  var browser = await chromium.launch();
  var g = await openPage(browser, { width: 1000, height: 700 });
  var P = g.page;
  await P.waitForFunction(function () { var s = document.getElementById('rtsPrevSeed'); return s && /\d/.test(s.textContent); }, null, { timeout: 60000 });
  /* the title starts it by itself, at the rate it can guess before any battle */
  await P.waitForFunction(function () { return !_RTS_SND.job; }, null, { timeout: 120000 }).catch(function () {});
  var own = await P.evaluate(function () { return { rooms: Object.keys(_RTS_SND.room).length, loops: Object.keys(_RTS_SND.loop).length, stored: localStorage.getItem(RTS_AUDIO_RATE_LS) }; });
  S.ok('the title makes the sound\'s data by itself, before any battle (population)', own.rooms === 2 && own.loops >= 10 && own.stored === null, JSON.stringify(own));
  var t = await P.evaluate(function () {
    var o = { ctxBefore: typeof _rtsA !== 'undefined' && !!_rtsA };
    var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), sr = ac.sampleRate;
    try { ac.close(); } catch (e) {}
    localStorage.setItem(RTS_AUDIO_RATE_LS, String(sr));
    _RTS_SND.job = null; _RTS_SND.room = {}; _RTS_SND.loop = {};
    _rtsSndWarm();
    o.sr = sr;
    return o;
  });
  await P.waitForFunction(function () { return !_RTS_SND.job; }, null, { timeout: 120000 });
  var made = await P.evaluate(function (sr) {
    var rooms = Object.keys(_RTS_SND.room).sort(), loops = Object.keys(_RTS_SND.loop).length;
    function same(a, b) { a = [].concat(a); b = [].concat(b); if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) { if (a[i].length !== b[i].length) return false; for (var j = 0; j < a[i].length; j++) if (a[i][j] !== b[i][j]) return false; } return true; }
    return { rooms: rooms, loops: loops, want: Object.keys(RTS_LOOPS).length,
             roomSame: same(_RTS_SND.room[sr + '|' + RTS_MUS_ROOM.join('|')], _dspRoom(sr, RTS_MUS_ROOM[0], RTS_MUS_ROOM[1])),
             loopSame: ['rain', 'wind', 'hum'].every(function (k) { var lr = sr / (RTS_LOOPS[k].div || 1); return same(_RTS_SND.loop[k + '|' + lr], _rtsLoopRender(k, lr)); }),
             ctx: typeof _rtsA !== 'undefined' && !!_rtsA };
  }, t.sr);
  S.ok('the title made both rooms and every loop at the device\'s rate (population)', made.rooms.length === 2 && made.rooms.every(function (k) { return k.indexOf(t.sr + '|') === 0; }) &&
       made.loops === made.want && made.want >= 10, JSON.stringify({ sr: t.sr, rooms: made.rooms, loops: made.loops }));
  S.ok('...the samples a fresh make gives', made.roomSame && made.loopSame, JSON.stringify({ room: made.roomSame, loops: made.loopSame }));
  S.ok('...and touched no audio to do it: no context on the title', !t.ctxBefore && !made.ctx, JSON.stringify({ before: t.ctxBefore, after: made.ctx }));

  /* the battle takes them, and makes none - and keeps its rate for the title next time */
  var open = await P.evaluate(function () {
    localStorage.removeItem(RTS_AUDIO_RATE_LS);
    var m = { room: 0, loop: 0 }, kr = _dspRoom, kl = _rtsLoopRender;
    _dspRoom = function () { m.room++; return kr.apply(this, arguments); };
    _rtsLoopRender = function () { m.loop++; return kl.apply(this, arguments); };
    window.__made = m;
    rtsOpen(7);
    return { room: m.room, loop: m.loop, rate: _rtsA && _rtsA.ctx.sampleRate, kept: localStorage.getItem(RTS_AUDIO_RATE_LS) };
  });
  await P.waitForFunction(function () { return _rtsA && _rtsA.amb && !_rtsA.amb.q.length; }, null, { timeout: 120000 }).catch(function () {});
  var later = await P.evaluate(function () { return { made: window.__made, left: Object.keys(_RTS_SND.loop).length + Object.keys(_RTS_SND.room).length, queued: _rtsA.amb.q.length }; });
  S.ok('the battle made no room of its own: it took the title\'s', open.room === 0 && open.rate === t.sr, JSON.stringify(open));
  S.ok('...and kept its context\'s rate for the title to make them at next time', open.kept === String(t.sr), JSON.stringify(open));
  S.ok('...nor any loop, then or as the ambience loaded the rest', later.made.loop === 0 && later.queued === 0 && later.left === 0, JSON.stringify(later));

  /* back on the title: only the next battle's music room */
  await P.evaluate(function () { rtsClose(); _rtsSndWarm(); });
  await P.waitForFunction(function () { return !_RTS_SND.job; }, null, { timeout: 120000 });
  var again = await P.evaluate(function () { return { rooms: Object.keys(_RTS_SND.room), loops: Object.keys(_RTS_SND.loop).length }; });
  S.ok('back on the title, only the next battle\'s music room is made again', again.rooms.length === 1 && again.rooms[0] === t.sr + '|2.2|23' && again.loops === 0, JSON.stringify(again));
  S.ok('no page errors', !g.errors.length, g.errors.join(' | ') || 'none');
  await g.close();
  await browser.close();
  require('../lib/report.js')(S);
})().catch(function (e) { console.error(e); process.exit(1); });
