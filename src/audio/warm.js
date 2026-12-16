/* audio/warm.js - THE SOUND'S DATA, MADE ON THE TITLE.

   Opening the first battle made the sound's heavy data there: the mix's room and the music's room
   (audio/dsp.js _dspRoom: 19 and 43 ms here) and the first ambience loop (rain, 77 ms) - and the
   other loops in the battle's first idle moments, each a long task of its own (wind, 91 ms). All
   of it is samples from a seed and a sample rate, so the title makes them while the player chooses,
   in steps (dsp.js _dspRoomSteps, loops.js _rtsLoopSteps), and the battle takes what was made for
   its context's rate, each array once (_dspRoomAt, _rtsLoopAt). The same samples either way.

   NO AUDIO ON THE TITLE: no AudioContext is made here, so nothing about the device's sound changes
   before START. The rate is the one this device's last context ran at (RTS_AUDIO_RATE_LS, kept by
   rts.audio.js), or 48 kHz - a phone's - before there has been one; made at another rate, the arrays
   are simply not taken. The music's room is made for every battle, as music.js makes one each start;
   the mix's room and the loops only until a battle has made the context, which keeps them.
   window.RTS_SND_OFF turns it off. */
var RTS_AUDIO_RATE_LS = 'bw.audioRate';
var RTS_SND_SLICE = 8;
var _RTS_SND = { room: {}, loop: {}, job: null };

function _rtsSndRate() {
  if (_rtsA && _rtsA.ctx) return _rtsA.ctx.sampleRate;   /* the live context's, once a battle made one */
  var r = 0;
  try { r = +window.localStorage.getItem(RTS_AUDIO_RATE_LS) || 0; } catch (e) {}
  return r >= 8000 && r <= 384000 ? r : 48000;
}
/* what the title made for these, taken once; else made here, as before */
function _dspRoomAt(sr, room) {
  var k = sr + '|' + room.join('|'), v = _RTS_SND.room[k];
  if (v) { delete _RTS_SND.room[k]; return v; }
  return _dspRoom(sr, room[0], room[1]);
}
function _rtsLoopAt(name, sr) {
  var k = name + '|' + sr, v = _RTS_SND.loop[k];
  if (v) { delete _RTS_SND.loop[k]; return v; }
  return _rtsLoopRender(name, sr);
}
function* _rtsSndSteps(sr) {
  var S = _RTS_SND, mix = sr + '|' + RTS_MIX_ROOM.join('|'), mus = sr + '|' + RTS_MUS_ROOM.join('|'), k;
  if (!_rtsA && !S.room[mix]) S.room[mix] = yield* _dspRoomSteps(sr, RTS_MIX_ROOM[0], RTS_MIX_ROOM[1]);   /* with the context: once */
  if (!S.room[mus]) { yield; S.room[mus] = yield* _dspRoomSteps(sr, RTS_MUS_ROOM[0], RTS_MUS_ROOM[1]); }   /* every battle's */
  if (_rtsA && _rtsA.amb) return;                   /* the loops are loaded, and kept */
  for (k in RTS_LOOPS) {
    var lr = sr / (RTS_LOOPS[k].div || 1);          /* the rate the ambience plays it at (rts.ambience.js) */
    if (S.loop[k + '|' + lr]) continue;
    yield;
    S.loop[k + '|' + lr] = yield* _rtsLoopSteps(k, lr);
  }
}
function _rtsSndWarm() {
  if (_RTS_SND.job || window.RTS_SND_OFF) return;
  var job = _RTS_SND.job = _rtsSndSteps(_rtsSndRate());
  (function slice() {
    if (_RTS_SND.job !== job) return;
    var home = document.getElementById('rtsHome');
    if (!home || home.classList.contains('gone')) { _RTS_SND.job = null; return; }   /* a battle makes what is missing */
    var t0 = Date.now(), r;
    do { r = job.next(); } while (!r.done && Date.now() - t0 < RTS_SND_SLICE);
    if (r.done) _RTS_SND.job = null; else setTimeout(slice, 0);
  })();
}
