/* sprites/assemble.js - _rtsSprites: bakes the whole sheet once and hands it back.
   Part of rts.sprites, the sprite baker. */

function _rtsSprites() {
  if (_RTS_SPR) return _RTS_SPR;
  var it = _RTS_SPR_JOB || _rtsSpriteSteps(), r;     /* the title's, part done, is finished here */
  _RTS_SPR_JOB = null;
  do r = it.next(); while (!r.done);
  _RTS_SPR = r.value;
  return _RTS_SPR;
}
/* THE SHEET A PIECE A STEP. Opening a battle baked it whole - 170 ms here, the largest piece of the
   start that is neither the map nor the GPU - and closing one throws it away (render/icons.js
   _rtsRDispose), so every battle paid it. The title bakes it while the player chooses, in tasks of
   RTS_SPR_SLICE ms (_rtsSpritesWarm), and the battle takes it. The same canvases either way: the
   steps are the old body's, in its order, with a yield between them. window.RTS_SPR_OFF turns the
   title's bake off. */
var RTS_SPR_SLICE = 8;
var _RTS_SPR_JOB = null;
function* _rtsSpriteSteps() {
  var S = { ore: _sprOre(RTS_PAL.ore, false), gem: null, bld: {}, unit: {}, prone: {}, fx: null, pad: {} };
  yield;
  S.gem = _sprOre(RTS_PAL.gem, true); S.fx = _sprFx();
  yield;
  for (var i = 0; i < RTS_STRUCTS.length; i++) { var d = RTS_STRUCTS[i]; S.pad[d.key] = _sprPad(d.w, d.h); if (i % 4 === 3) yield; }
  S.bag = _sprSandbag();
  /* The forest. In the sheet rather than stamped into the ground canvas since the trees left
     the terrain bake - see the note on _sprTrees in sprites/scenery.js. */
  S.tree = yield* _sprTreeSteps();
  yield;
  S.wave = _sprWaterCycle();
  S.scorch = _sprScorch();
  S.crater = _sprCrater();
  S.crate = _sprCrate();
  S.fire = _sprFire();
  S.corpse = _sprCorpse();
  yield;
  _sprBakeSide(S, 'player');
  yield;
  _sprBakeSide(S, 'enemy');
  /* One flame set, referenced twice. `_sprFx` cannot call `_sprFire()` itself without
     baking a second identical set of canvases - same pixels, twice the memory, and two
     things that are supposed to be the same fire drifting apart the moment either is
     retuned. Assigned here, where both already exist. */
  S.fx.fire = S.fire;
  return S;
}
/* the title's bake of the sheet, while it is up (render3d/worldwarm.js and render/groundwarm.js
   are its others) */
function _rtsSpritesWarm() {
  if (_RTS_SPR || _RTS_SPR_JOB || window.RTS_SPR_OFF) return;
  var job = _RTS_SPR_JOB = _rtsSpriteSteps();
  (function slice() {
    if (_RTS_SPR_JOB !== job) return;
    var home = document.getElementById('rtsHome');
    if (!home || home.classList.contains('gone')) return;   /* a battle is up: _rtsSprites finishes it */
    var t0 = Date.now(), r;
    do { r = job.next(); } while (!r.done && Date.now() - t0 < RTS_SPR_SLICE);
    if (r.done) { _RTS_SPR = r.value; _RTS_SPR_JOB = null; } else setTimeout(slice, 0);
  })();
}
/* One seat's buildings, units and prone men in its own colours. The two that always play are baked
   with the sheet; an ally's or a second foe's only when a battle has one (_rtsSpritesFor), so the
   title screen pays nothing for seats a battle may never use. */
function _sprBakeSide(S, side) {
  S.bld[side] = {}; S.unit[side] = {};
  /* each building baked on first read: the radar's blip and the cameo read them (props.js _sprUnit) */
  RTS_STRUCTS.forEach(function (d) {
    var o = S.bld[side];
    Object.defineProperty(o, d.key, { configurable: true, enumerable: true, get: function () {
      var v = _sprBuilding(d.key, side);
      Object.defineProperty(o, d.key, { value: v, writable: true, configurable: true, enumerable: true });
      return v;
    } });
  });
  S.hull = S.hull || {}; S.turret = S.turret || {};
  S.hull[side] = {}; S.turret[side] = {};
  RTS_UNITS.forEach(function (d) {
    if (RTS_TURRETED[d.key]) {
      /* A turreted unit is only ever DRAWN as hull + turret, so baking the combined body as
         well was pure waste - 32 canvases per unit per side that nothing referenced. `unit`
         aliases the hull instead of duplicating it. */
      S.hull[side][d.key] = _sprUnit(d.key, side, false, 'hull');
      S.turret[side][d.key] = _sprUnit(d.key, side, false, 'turret');
      S.unit[side][d.key] = S.hull[side][d.key];
    } else {
      S.unit[side][d.key] = _sprUnit(d.key, side);
    }
  });
  S.prone[side] = {};
  RTS_UNITS.forEach(function (d) {
    if (d.kind === 'infantry') S.prone[side][d.key] = _sprUnit(d.key, side, true);
  });
}
function _rtsSpritesFor(sides) {
  var S = _rtsSprites();
  (sides || []).forEach(function (side) { if (!S.bld[side]) _sprBakeSide(S, side); });
  return S;
}
