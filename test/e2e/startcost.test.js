/* WHAT OPENING A BATTLE PAYS - sprites/props.js _sprUnit, sprites/assemble.js, render/icons.js,
   title.js _rtsOpenSoon. A phone report: START BATTLE said "DEPLOYING..." for one to two minutes
   on a screen that looked frozen. Measured, 17 of the 22 s a start took here was baking every
   unit at every facing for every side, which the WebGL battlefield never draws. Now:

     LAZY    a unit's facings, a building's sprite and a cameo are made on first read, and a
             facing read is the same canvas as one baked the old way
     THE PLATE  the cameo plate is sized from the models' bounds, and that is the size the baked
             sprites need
     COVER   a tap on START puts up a cover with a moving bar before the work, and takes it down
             after
     THE WORLD  the next battle's trees, rock and tufts are made on the title in short steps,
             and its first frame only uploads them
     SOUND   a context left suspended (the battle opens a frame after the tap) wakes on a tap */

var { chromium } = require('playwright');
var { Suite } = require('../lib/assert.js');
var { openPage } = require('../lib/game.js');

var S = new Suite('startcost');

(async function () {
  var browser = await chromium.launch();
  var g = await openPage(browser, { width: 1100, height: 760, dpr: 1 });
  var p = g.page;

  /* ---- the ground, baked on the title ---- */
  await p.waitForFunction(function () { return !!(_rtsGround && _rtsGround.cv); }, null, { timeout: 120000 }).catch(function () {});
  var warm = await p.evaluate(function () {
    var j = _rtsGround; window.__warmCv = j && j.cv;
    return { done: !!(j && j.cv), key: j ? j.key : '' };
  });

  /* ---- the world, made on the title ---- */
  await p.waitForFunction(function () { return !!(_r3dWorld && _r3dWorld.parts); }, null, { timeout: 120000 }).catch(function () {});
  var wwarm = await p.evaluate(function () {
    var j = _r3dWorld, o = { done: !!(j && j.parts), key: j ? j.key : '' };
    if (!o.done) return o;
    /* the same bytes a fresh build of that map makes - here, before a battle changes the map */
    var keepF = R3D_WARM_FACES; R3D_WARM_FACES = 1e9;      /* each chunk in one piece: no join to share a fault with */
    var W = j.parts, F = _r3dWorldRun(j.G, j.claim), wd = 0, wv = 0, joined = W.filter(function (x) { return x.bits > 1; }).length;
    R3D_WARM_FACES = keepF;
    for (var wi = 0; wi < Math.max(W.length, F.length); wi++) {
      var x = W[wi], y = F[wi];
      if (!x || !y || x.verts !== y.verts || x.cast !== y.cast || x.x0 !== y.x0 || x.z0 !== y.z0) { wd++; continue; }
      wv += x.verts;
      ['pos', 'nrm8', 'col8'].forEach(function (f) { for (var q = 0; q < x[f].length; q++) if (x[f][q] !== y[f][q]) { wd++; break; } });
    }
    o.chunks = W.length; o.verts = wv; o.diff = wd; o.joined = joined;
    /* ...and the ore field and the sea's sheet after it, against a fresh make of each */
    function same(x, y, box) {
      if (!x || !y || !x.a !== !y.a) return false;
      if (box && (x.x0 !== y.x0 || x.x1 !== y.x1 || x.z0 !== y.z0 || x.z1 !== y.z1)) return false;
      if (!x.a) return true;
      if (x.a.verts !== y.a.verts) return false;
      return ['pos', 'nrm8', 'col8'].every(function (f) { for (var q = 0; q < x.a[f].length; q++) if (x.a[f][q] !== y.a[f][q]) return false; return true; });
    }
    var J = j.ore || [], od = 0, on = 0;
    for (var k = 0; k < J.length; k++) { if (!same(J[k], _r3dWithMap(j.G, _r3dOreArrays, k), true)) od++; if (J[k] && J[k].a) on++; }
    var wf = _r3dWithMap(j.G, _r3dWaterArrays);
    o.ore = { chunks: J.length, crystals: on, diff: od };
    o.water = { verts: j.water && j.water.a ? j.water.a.verts : 0, same: same(j.water, wf, false) && j.water.tris === wf.tris };
    return o;
  });

  /* ---- the sprite sheet and the 3D renderer, made on the title ---- */
  await p.waitForFunction(function () { return !!_RTS_SPR && !!window._R3D && !_R3D_GLWARM; }, null, { timeout: 120000 }).catch(function () {});
  var gwarm = await p.evaluate(function () {
    var R3 = window._R3D;
    window.__warmSpr = _RTS_SPR; window.__warmR3 = R3; window.__compiles = 0;
    var keep = _r3dProgram, keepOpen = rtsOpen;
    _r3dProgram = function () { window.__compiles++; return keep.apply(this, arguments); };   /* counted from here: the start */
    /* ...and read the moment the start returns, with the map as it opened: the battle runs on while
       the spec waits for its tiles and its cover, and on a loaded machine long enough for a program
       a later moment needs (a tread's first mark) and for walls the AI builds into the ground */
    rtsOpen = function () {
      var r = keepOpen.apply(this, arguments), G = window._rtsG;
      window.__compilesAtOpen = window.__compiles;
      window.__terrainAtOpen = G && G.terrain ? G.terrain.slice() : null;
      return r;
    };
    return { spr: !!_RTS_SPR, r3: !!R3, on: !!(R3 && R3.on),
             progs: R3 ? ['meshP', 'texP', 'shadP', 'matP', 'footP', 'fx2P'].filter(function (k) { return !!R3[k]; }).length : 0,
             cache: !!(R3 && R3.shadowCache !== undefined) };
  });

  /* ---- the cover, on a real START ---- */
  var at = await p.evaluate(function (k) {
    window.__warmKey = k;
    document.getElementById('rtsGo').click();
    var L = document.getElementById('rtsLoad'), i = L && L.querySelector('.bar i');
    return { up: !!L && !L.hidden && getComputedStyle(L).display !== 'none', battle: !!document.getElementById('rcgRts'),
             anim: i ? getComputedStyle(i).animationName : '' };
  }, wwarm.key);
  await p.waitForFunction(function () { return !!window._rtsUI; }, null, { timeout: 120000 });
  var tiles0 = await p.evaluate(function () { return { tiles: document.querySelectorAll('#rtsList .rts-tile').length, imgs: document.querySelectorAll('#rtsList .rts-tile img.ico').length }; });
  await p.waitForFunction(function () { return !document.querySelector('#rtsList .rts-tile .ico.noimg'); }, null, { timeout: 120000 }).catch(function () {});
  var tiles1 = await p.evaluate(function () { var im = document.querySelectorAll('#rtsList .rts-tile img.ico'), ok = 0; for (var i = 0; i < im.length; i++) if (/^data:image\/png/.test(im[i].src)) ok++; return { tiles: document.querySelectorAll('#rtsList .rts-tile').length, imgs: ok }; });
  await p.waitForFunction(function () { var L = document.getElementById('rtsLoad'); return L && L.hidden; }, null, { timeout: 30000 }).catch(function () {});
  var after = await p.evaluate(function () { var L = document.getElementById('rtsLoad'); return { hidden: !!(L && L.hidden), display: L ? getComputedStyle(L).display : '' }; });

  var out = await p.evaluate(function () {
    var o = {}, Sp = _rtsSprites();
    function baked(obj, k) { var d = Object.getOwnPropertyDescriptor(obj, k); return !!d && !d.get; }
    var fr = Sp.unit.enemy.tank;
    o.len = fr.length; o.n = _sprFacings('tank');
    o.tankBaked = [0, 3, 6, 17].map(function (f) { return baked(fr, f); });
    o.bldBaked = baked(Sp.bld.enemy, 'factory');
    var c = fr[3];
    o.after3 = baked(fr, 3); o.other = baked(fr, 4);
    /* the old way, for the same facing */
    var m = _sprUnitModel('tank', 'enemy', false, 'hull'), size = _sprUnitFit('tank', 'enemy');
    var old = _sprUnitFacing(m, size, 3, o.n, 'hull');
    var a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, b = old.getContext('2d').getImageData(0, 0, old.width, old.height).data, diff = 0, ink = 0;
    for (var i = 0; i < a.length; i++) { if (a[i] !== b[i]) diff++; if (i % 4 === 3 && a[i]) ink++; }
    o.same = { w: c.width === old.width && c.height === old.height, diff: diff, ink: ink };
    /* the plate from bounds against the baked sprites */
    var big = 0, k;
    for (k = 0; k < RTS_STRUCTS.length; k++) { var s = Sp.bld.player[RTS_STRUCTS[k].key].c; big = Math.max(big, s.width, s.height); }
    for (k = 0; k < RTS_UNITS.length; k++) { var u = Sp.unit.player[RTS_UNITS[k].key][6]; big = Math.max(big, u.width, u.height); }
    o.plate = _rtsIconPlate(Sp, 'player'); o.plateBaked = Math.max(160, Math.ceil((big + 16) / 16) * 16);
    /* the ground the battle took is the title's, and the same pixels a fresh bake makes */
    o.took = !!window.__warmCv && _rtsR.terrain === window.__warmCv;
    var Gat = Object.assign({}, window._rtsG, { terrain: window.__terrainAtOpen || window._rtsG.terrain });
    var fresh = _rtsBakeTerrain(Gat), A = _rtsR.terrain.getContext('2d').getImageData(0, 0, fresh.width, fresh.height).data,
        B2 = fresh.getContext('2d').getImageData(0, 0, fresh.width, fresh.height).data, gd = 0;
    for (var gi = 0; gi < A.length; gi += 4) if (A[gi] !== B2[gi] || A[gi + 1] !== B2[gi + 1] || A[gi + 2] !== B2[gi + 2]) gd++;
    o.groundDiff = { n: gd, w: fresh.width, same: fresh.width === _rtsR.terrain.width };
    /* the world the battle uploaded is the title's: its key, every chunk */
    var R3 = window._R3D;
    o.world = { took: !!window._r3dWorldTook && window._r3dWorldTook === window.__warmKey && !_r3dWorld, meshes: R3.world.length };
    var L = _R3D_WARM_LEFT;
    o.left = { forThis: !!L && L.G === window._rtsG, oreLeft: L && L.ore ? L.ore.filter(Boolean).length : -1, waterLeft: !!(L && L.water),
               oreMeshes: (R3.ore || []).filter(Boolean).length, water: !!R3.waterMesh };
    /* the steps are short: one per row of a chunk at least, and the longest of them */
    var it = _r3dWorldSteps(window._rtsG, R3.scnPlan.claim), n = 0, long = 0, r;
    do { var t = performance.now(); r = it.next(); long = Math.max(long, performance.now() - t); n++; } while (!r.done);
    o.steps = { n: n, rows: Math.ceil(RTS_N / R3D_CHUNK) * RTS_N, long: Math.round(long) };
    /* the sheet the battle drew from is the title's, and the pictures a fresh bake makes */
    function cv(x) { return !x ? null : x.getContext ? x : x.c ? cv(x.c) : x[0] ? cv(x[0]) : null; }   /* a canvas, a {c}, or a set of either */
    /* each against its own bake, called directly - so a picture under the wrong name is caught - and
       the forest against a fresh bake of it */
    var W2 = window.__warmSpr, pairs = [], sd = 0, sn = 0, yard = rtsStructDef('yard');
    if (W2) {
      pairs = [[W2.ore, _sprOre(RTS_PAL.ore, false)], [W2.gem, _sprOre(RTS_PAL.gem, true)], [W2.bag, _sprSandbag()], [W2.pad.yard, _sprPad(yard.w, yard.h)]];
      var keepT = _RTS_TREES; _RTS_TREES = null;
      var ft = _sprTrees();
      _RTS_TREES = keepT;
      for (k = 0; k < 5; k++) pairs.push([W2.tree[k], ft[k]]);
    }
    pairs.forEach(function (pr) {
      var a1 = cv(pr[0]), b1 = cv(pr[1]);
      if (!a1 || !b1) { sd++; return; }
      if (a1.width !== b1.width || a1.height !== b1.height) { sd++; return; }
      var da = a1.getContext('2d').getImageData(0, 0, a1.width, a1.height).data, db = b1.getContext('2d').getImageData(0, 0, b1.width, b1.height).data;
      for (var q = 0; q < da.length; q++) if (da[q] !== db[q]) { sd++; return; }
      sn++;
    });
    o.spr = { same: !!W2 && _rtsSprites() === W2, compared: sn, diff: sd };
    /* the renderer the battle drew with is the title's, and the start compiled nothing */
    o.gl = { same: window._R3D === window.__warmR3, on: !!window._R3D.on, compiles: window.__compilesAtOpen, later: window.__compiles };
    var ic = window._rtsUI.icons;
    o.iconLazy = !baked(ic, 'cruiser'); var url = ic.cruiser; o.iconMade = baked(ic, 'cruiser') && /^data:image\/png/.test(url);
    return o;
  });

  S.ok('COVER: a tap on START puts the cover up before the battle is made', at.up && !at.battle, JSON.stringify(at));
  S.ok('...with a moving bar (a CSS animation, which runs while script is busy)', at.anim === 'rtsLoadRun', at.anim);
  S.ok('...and it is down once the battle is open', after.hidden && after.display === 'none', JSON.stringify(after));
  S.ok('a tank has its full set of facings (population)', out.len === out.n && out.n === 32, out.len + ' of ' + out.n);
  S.ok('LAZY: the enemy tank\'s facings are not baked by opening a battle', out.tankBaked.every(function (b) { return !b; }), JSON.stringify(out.tankBaked));
  S.ok('...nor the enemy\'s Vehicle Works sprite', !out.bldBaked, String(out.bldBaked));
  S.ok('...reading a facing bakes that one and keeps it, and no other', out.after3 && !out.other, JSON.stringify({ a: out.after3, b: out.other }));
  S.ok('...and it is the same picture the old bake made', out.same.w && out.same.diff === 0 && out.same.ink > 50, JSON.stringify(out.same));
  S.ok('THE PLATE: sized from bounds, it is the size the baked sprites need', out.plate === out.plateBaked, out.plate + ' against ' + out.plateBaked);
  S.ok('a cameo off the tab in view is not made until read, then is a picture', out.iconLazy && out.iconMade, JSON.stringify({ lazy: out.iconLazy, made: out.iconMade }));
  S.ok('GROUND: the title baked the next battle\'s ground while it waited', warm.done && !!warm.key, JSON.stringify(warm));
  S.ok('...the battle took it rather than baking again', out.took, String(out.took));
  S.ok('...and it is the same pixels a fresh bake of that map makes', out.groundDiff.same && out.groundDiff.n === 0 && out.groundDiff.w > 1000, JSON.stringify(out.groundDiff));
  S.ok('TILES: the build list is drawn at once, its pictures not yet made', tiles0.tiles >= 6 && tiles0.imgs < tiles0.tiles, JSON.stringify(tiles0));
  S.ok('...and every tile has its picture soon after', tiles1.tiles === tiles0.tiles && tiles1.imgs === tiles1.tiles, JSON.stringify(tiles1));
  S.ok('WORLD: the title made the next battle\'s trees and rock while it waited', wwarm.done && !!wwarm.key, JSON.stringify(wwarm));
  S.ok('...the battle took them rather than building again', out.world.took, JSON.stringify(out.world));
  S.ok('...every chunk of them', out.world.meshes === wwarm.chunks, out.world.meshes + ' of ' + wwarm.chunks);
  S.ok('...and they are the same bytes a fresh build of that map makes', wwarm.diff === 0 && wwarm.chunks >= 8 && wwarm.verts > 100000 &&
       wwarm.joined > 0, JSON.stringify({ chunks: wwarm.chunks, joined: wwarm.joined, verts: wwarm.verts, diff: wwarm.diff }));
  S.ok('...made in short steps: a yield after every row of every chunk', out.steps.n >= out.steps.rows, JSON.stringify(out.steps));
  S.ok('ORE AND SEA: the title made those too, the same bytes a fresh make gives', !!wwarm.ore && wwarm.ore.diff === 0 && wwarm.ore.crystals >= 3 &&
       wwarm.water.same && wwarm.water.verts > 1000, JSON.stringify({ ore: wwarm.ore, water: wwarm.water }));
  S.ok('...and the battle took every one of them', out.left.forThis && out.left.oreLeft === 0 && !out.left.waterLeft &&
       out.left.oreMeshes === wwarm.ore.crystals && out.left.water, JSON.stringify(out.left));
  /* a context the battle left suspended wakes on the next tap */
  var snd = await p.evaluate(async function () {
    if (!window._rtsA) return { none: true };
    await _rtsA.ctx.suspend(); var was = _rtsA.ctx.state;
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    for (var i = 0; i < 50 && _rtsA.ctx.state !== 'running'; i++) await new Promise(function (r) { setTimeout(r, 20); });
    return { was: was, now: _rtsA.ctx.state };
  });
  S.ok('SPRITES: the title baked the battle\'s sheet while it waited', gwarm.spr, JSON.stringify(gwarm));
  S.ok('...the battle took that sheet rather than baking its own', out.spr.same, JSON.stringify(out.spr));
  S.ok('...and its pictures are the ones a fresh bake makes', out.spr.diff === 0 && out.spr.compared === 9, JSON.stringify(out.spr));
  S.ok('SHADERS: the title made the 3D renderer and its first frame\'s programs while it waited', gwarm.r3 && !gwarm.on && gwarm.progs === 6 && gwarm.cache, JSON.stringify(gwarm));
  S.ok('...the battle drew with that renderer', out.gl.same && out.gl.on, JSON.stringify(out.gl));
  S.ok('...and opening it compiled no program at all', out.gl.compiles === 0, JSON.stringify(out.gl));   /* undefined: the start was not seen */
  S.ok('SOUND: a suspended context is running again after a tap', snd.was === 'suspended' && snd.now === 'running', JSON.stringify(snd));
  S.ok('no page errors', !g.errors.length, g.errors.join(' | ') || 'none');

  await g.close();
  await browser.close();
  require('../lib/report.js')(S);
})().catch(function (e) { console.error(e); process.exit(1); });
