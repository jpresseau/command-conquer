/* lsmove.js - THE GAME'S SETTINGS LIVE UNDER ITS OWN PREFIX. Six apps share this origin and so
   one localStorage, and the game's settings had grown four spellings: bw. for most, rts and rcc for
   some, and the army choice under rcg - RC Garage's own prefix, from when the game lived inside its
   page, so it rode along in RC Garage's and HighWall's backups. They are all bw. now, and this
   moves a value kept under an old name to its new one, once, before anything reads it: the new
   name wins if both are there, and the old one goes only once the copy has been written. The
   saves stay under rccmd. (rts.save.js): already the game's alone, and moving a 700 KB save
   would need room for two of it. unit/lsmove holds every key the source names to the two. */
var RTS_LS_MOVED = {
  rtsGfxQ: 'bw.gfxQ', rtsGfxScale: 'bw.gfxScale', rtsSky: 'bw.sky', rtsSoundVol: 'bw.soundVol',
  'rcc.keysOpen': 'bw.keysOpen', rcgVoxSide: 'bw.voxSide'
};
function _rtsLsMove(ls) {
  var n = 0;
  if (!ls) return n;
  for (var old in RTS_LS_MOVED) {
    try {
      var v = ls.getItem(old);
      if (v === null) continue;
      if (ls.getItem(RTS_LS_MOVED[old]) === null) ls.setItem(RTS_LS_MOVED[old], v);
      ls.removeItem(old); n++;
    } catch (e) {}
  }
  return n;
}
try { _rtsLsMove(window.localStorage); } catch (e) {}
