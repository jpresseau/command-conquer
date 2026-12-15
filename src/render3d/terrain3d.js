/* render3d/terrain3d.js - the ground as materials, not as a baked picture. Part of rts.render3d.

   THIS IS WHERE THE GAME STOPS BEING RED ALERT. Until now the 3D ground was the 2D renderer's
   baked terrain canvas - Red Alert's own format, twenty-four art pixels a cell - magnified onto
   a heightfield. Up close that is a mosaic of eight-pixel squares, and everything since has been
   a way of living with it: NEAREST magnification so the squares stay honest, a grain overlay to
   put back what the stretch took out, the EPX staircase redraw (R3D_PIX_GLSL). The aim now is a
   look of the game's own - warm, sunlit, built-up ground in the spirit of the later 3D RTS
   games, where grass, sand, paving and dirt are materials that meet in soft natural borders.

   SO THE GROUND IS COMPUTED PER PIXEL, IN WORLD SPACE. The only texture is R3.groundMap: one texel
   per CELL carrying what the cell IS (its terrain kind) and what has happened to it (scorch,
   crater). Everything the eye sees - a meadow's colour drifting over twenty metres, clumps, the
   dirt showing through, pebbles, sand ripples, flagstones and their mortar, cracks in rock, leaf
   litter under the trees - is noise and pattern evaluated at the pixel's own world position, so
   it is as sharp at the closest zoom as at the furthest and never shows a texel.

   BORDERS. The four cells around a pixel are read and blended by their bilinear weights - pushed
   through a noise warp so a border wanders instead of following the grid, and sharpened so it
   reads as an edge rather than a smear. The noise every material is made of is evaluated once
   for the pixel, and each corner's material is a few mixes of it.

   LIGHT. The materials carry a height as well as a colour, and the dominant one's SLOPE is
   worked out at the pixel - not differenced, which costs three evaluations - to give a bump
   normal lit by the same sun as everything else: relative to flat, like the relief term in the
   vertex stage, so the flats keep their brightness and the texture gains depth.

   window.RTS_GROUND_LEGACY puts the baked Red Alert ground back, for comparison and for the
   specs that measure it. */

/* How far fine detail survives with distance: below this many device pixels per world unit the
   finest patterns (blades, pebbles, mortar) fade out rather than shimmer. */
var R3D_MAT_DETAIL_PX = 18;

/* ...and how near "close to" is: the blades of grass come in from R3D_NEAR_PX[0] device pixels a
   world unit and are whole by [1] */
var R3D_NEAR_PX = [9, 20];
function _r3dNear(px) { return Math.max(0, Math.min(1, (px - R3D_NEAR_PX[0]) / (R3D_NEAR_PX[1] - R3D_NEAR_PX[0]))); }
var R3D_MAT_GLSL =
  'uniform sampler2D uMap; uniform vec4 uMat;' +          /* on, 1/N, N/2 - 0.5, detail */
  'uniform float uSnow;' +                                 /* the SNOW sky: sky3d.js */
  'uniform sampler2D uOreT;' +                             /* the ore field: colour, richness in .a */
  'uniform float uTileInv;' +
  'uniform float uNear;' +                                /* how close the camera is: _r3dNear */
  /* the apron past the map's edge (apron3d.js) reflects the land and not what was built on it:
     no paving, concrete or track, no road paint, no scars */
  'uniform float uApr;' +
  'float _aprK(float k){ return (uApr > 0.5 && ((k > 3.5 && k < 4.5) || k > 5.5)) ? 0.0 : k; }' +
  /* the noise, and the border's wander, are render3d/noise3d.js's - shared with the sea */
  R3D_NOISE_GLSL +
  R3D_ROAD_GLSL +                                          /* the roads' paint: road3d.js */
  R3D_SCAR_GLSL +                                          /* scorch and craters: scar3d.js */
  /* ---- the materials. Each returns colour (sRGB, 0..1) and a height in .a ---- */
  /* ROUND GRAINS: one per lattice cell, at a random spot, only in some cells. Thresholding value
     noise instead gives blobs that snap to the noise's own grid and read as dashes. Returns
     the grain's coverage, and its slope in gg; `r` its radius as a share of the cell, `keep`
     the share of cells lit. */
  'float _grainG(vec2 p, float r, float keep, out vec2 gg){ vec2 gi = floor(p);' +
  '  vec2 go = vec2(_h2(gi + vec2(4.0, 1.0)), _h2(gi + vec2(9.0, 6.0))) * (1.0 - 2.0 * r) + r;' +
  '  vec2 dv = fract(p) - go; float l = length(dv), on = step(1.0 - keep, _h2(gi));' +
  '  float t = clamp((l - r * 0.55) / (r * 0.45), 0.0, 1.0);' +
  '  gg = -on * 6.0 * t * (1.0 - t) / (r * 0.45) * dv / max(l, 1e-4);' +
  '  return (1.0 - t * t * (3.0 - 2.0 * t)) * on; }' +
  /* COBBLES: a jittered Voronoi, so every stone has its own shape and nothing lines up. Returns
     the distance to the nearest stone's centre, the gap to the next one (small on a seam) and
     a per-stone tone - and the offsets to both centres, which is what the relief's slope is
     made of. */
  'vec3 _vorR(vec2 p, out vec2 r1, out vec2 r2){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; vec2 id = i;' +
  '  r1 = vec2(0.0); r2 = vec2(0.0);' +
  '  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {' +
  '    vec2 g = vec2(float(x), float(y));' +
  '    vec2 o = vec2(_h2(i + g), _h2(i + g + vec2(7.3, 1.7))) * 0.8 + 0.1;' +
  '    vec2 r = g + o - f; float d = dot(r, r);' +
  '    if (d < d1) { d2 = d1; r2 = r1; d1 = d; r1 = r; id = i + g; } else if (d < d2) { d2 = d; r2 = r; } }' +
  '  return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), _h2(id + vec2(3.7, 9.1))); }' +
  /* ---- the materials: colour (sRGB, 0..1) and a height in .a, each a few mixes of the noise
     _groundAt evaluates once for the pixel -
       N.x  broad drift           fbm, 14 units      grass meadow, dirt, sand
       N.y  patches               fbm, 9 units       bare grass, rock, forest floor, worn paving
       N.z  clumps                value, 1.1 units   grass clumps, rock cracks
       N.w  blades                value, a quarter   grass blades, leaf litter
       M.x  weathering            value, 0.7 units   dirt, concrete, a stone's face
       M.y  wind ripples          sin, bent          sand
       M.z  pebbles               grains, 2.4 a unit dirt, gravel on a track   ---- */
  /* GRASS IS A MEADOW, NOT A CARPET. It is most of the picture, and it was one loud yellow-green
     with a ripple a unit across cut into every part of it - the busiest thing on the screen, under
     the units a player has to find. Three greens over the broad drift now, lush to sun-dried, the
     clumps a soft mottle and the blades a grain that is only there close to; its relief (below)
     is a tenth of what it was. R3.grassLegacy (uMeadow 0) is the before-picture. */
  'uniform float uMeadow;' +
  'vec4 _grass(vec2 w, vec4 N, vec4 M, float det){' +
  '  vec3 c0 = mix(vec3(0.33, 0.45, 0.17), vec3(0.50, 0.58, 0.24), smoothstep(0.30, 0.72, N.x));' +
  '  c0 *= 0.86 + 0.26 * N.z;' +
  '  c0 *= 1.0 + (N.w - 0.5) * 0.22 * det;' +
  '  vec3 c = mix(vec3(0.275, 0.405, 0.160), vec3(0.405, 0.520, 0.210), smoothstep(0.22, 0.78, N.x));' +
  '  c = mix(c, vec3(0.53, 0.56, 0.28), smoothstep(0.50, 0.26, N.y) * 0.42);' +   /* sun-dried drifts */
  '  c *= 0.94 + 0.07 * N.z + 0.06 * M.x;' +                /* clumps: a mottle, not a ripple */
  '  c *= 1.0 + (N.w - 0.5) * 0.13 * det;' +                /* blades, faded with distance */
  /* CLOSE TO, GRASS IS BLADES. The finest noise the meadow had is a quarter of a world unit, and
     at the nearest zoom that is a dozen pixels: the ground a unit stands on was a soft blur. Two
     sets of strokes, long and thin and crossing, turned off the grid, come in as the camera does
     (uNear) and are gone by the default zoom, where they would only shimmer. */
  '  if (uNear > 0.0) {' +
  '    vec2 q = vec2(w.x * 0.8 - w.y * 0.6, w.x * 0.6 + w.y * 0.8) + (vec2(N.z, M.x) - 0.5) * 0.9;' +
  '    float bl = _vn(vec2(q.x * 13.0, q.y * 2.4)) * 0.55 + _vn(vec2(q.x * 3.1 + 5.0, q.y * 15.0 + 3.0)) * 0.45 - 0.5;' +
  '    c *= 1.0 + bl * 0.34 * uNear;' +
  '    c += vec3(0.035, 0.045, 0.0) * max(bl, 0.0) * uNear;' +
  '  }' +
  '  c = mix(c0, c, uMeadow);' +
  /* bare patches: the ground showing through, soft-edged */
  '  c = mix(c, vec3(0.55, 0.47, 0.31) * (0.9 + 0.2 * N.z), smoothstep(0.60, 0.70, N.y) * 0.85);' +
  '  return vec4(c, N.z * 0.6 + N.w * 0.25 * det); }' +
  'vec4 _dirt(vec4 N, vec4 M, float det){' +
  '  vec3 c = mix(vec3(0.47, 0.38, 0.24), vec3(0.62, 0.52, 0.34), N.x);' +
  '  c = mix(c, vec3(0.64, 0.58, 0.47), M.z * 0.45 * det);' +
  '  c *= 0.93 + 0.14 * M.x;' +
  '  return vec4(c, N.x * 0.5 + M.z * 0.5 * det); }' +
  'vec4 _sand(vec2 w, vec4 N, vec4 M, float det){' +
  '  vec3 c = mix(vec3(0.74, 0.64, 0.44), vec3(0.86, 0.77, 0.56), N.x);' +
  '  c *= 1.0 + M.y * 0.045 * det;' +                       /* wind ripples, bent by noise */
  /* close to, sand is grains: coarse and fine, and a darker fleck here and there (uNear, as the
     blades of grass) - it was a smooth sheet with ripples drawn on it */
  '  if (uNear > 0.0) {' +
  '    float gr = _vn(w * 21.0) * 0.6 + _vn(w * 8.3 + 4.0) * 0.4 - 0.5;' +
  '    c *= 1.0 + gr * 0.16 * uNear;' +
  '    c *= 1.0 - smoothstep(0.80, 0.92, _vn(w * 13.0 + 9.0)) * 0.12 * uNear;' +
  '  }' +
  '  return vec4(c, (M.y * 0.5 + 0.5) * 0.35 * det + N.x * 0.2); }' +
  /* worn: where the paving is thin the stones are missing and the sand shows through */
  'vec4 _paving(vec4 N, vec4 M, vec3 v, float det){' +
  '  float stone = smoothstep(0.03, 0.14, v.y);' +          /* 0 in the seam, 1 on the stone */
  '  vec3 c = mix(vec3(0.60, 0.55, 0.45), vec3(0.80, 0.74, 0.62), v.z);' +
  '  c *= 0.9 + 0.14 * M.x;' +                              /* weathering across a stone */
  '  c *= 1.0 - v.x * 0.18;' +                              /* each stone domed: its rim darker */
  '  float wr = smoothstep(0.58, 0.72, N.y);' +
  '  c = mix(vec3(0.50, 0.43, 0.31), c, stone * (1.0 - wr));' +   /* sand packed in the seams */
  '  return vec4(c, (stone * (1.0 - v.x * 0.5)) * (1.0 - wr) * 0.9 + 0.1); }' +
  /* a dirt track: packed, paler down the middle where the wheels run, gravel through it - the
     shoulder either side of a painted road, and the whole road on a loaded map */
  'vec4 _track(vec4 N, vec4 M, float det){' +
  '  vec4 d = _dirt(N, M, det);' +
  '  d.rgb = mix(d.rgb * vec3(1.08, 1.05, 1.0), vec3(0.66, 0.61, 0.52), M.z * 0.35 * det);' +
  '  return vec4(d.rgb, d.a * 0.7 + M.z * 0.1 * det); }' +
  'vec4 _rockg(vec4 N, vec4 M, float det){' +
  '  vec3 c = mix(vec3(0.46, 0.42, 0.35), vec3(0.64, 0.59, 0.49), N.y);' +
  '  float cr = 1.0 - abs(N.z * 2.0 - 1.0);' +              /* ridged: cracks where it peaks */
  '  c *= 1.0 - smoothstep(0.86, 0.98, cr) * 0.45 * det;' +
  '  return vec4(c, N.y * 0.8 - smoothstep(0.86, 0.98, cr) * 0.5); }' +
  'vec4 _forest(vec4 N, vec4 M, float det){' +
  '  vec3 c = mix(vec3(0.20, 0.27, 0.11), vec3(0.31, 0.36, 0.16), N.y);' +
  '  c = mix(c, vec3(0.45, 0.33, 0.17), smoothstep(0.62, 0.8, N.w) * 0.55 * det);' +   /* leaf litter */
  '  return vec4(c, N.y * 0.5 + N.w * 0.3 * det); }' +
  /* kind codes are RTS_T_*: grass 0, tree 1, rock 2, water 3, road 4, sand 5, wall 6 - and one
     of the ground map's own, 7: PAVED, laid round the buildings - see _r3dGroundMap */
  'vec4 _mat(float k, vec2 w, vec4 N, vec4 M, vec3 v, float det){' +
  '  if (k < 0.5) return _grass(w, N, M, det);' +
  '  if (k < 1.5) return _forest(N, M, det);' +
  '  if (k < 2.5) return _rockg(N, M, det);' +
  '  if (k < 3.5) return _sand(w, N, M, det) * vec4(0.62, 0.66, 0.66, 1.0);' +   /* seabed, under the sea */
  '  if (k < 4.5) return _track(N, M, det);' +
  '  if (k < 5.5) return _sand(w, N, M, det);' +
  '  if (k < 6.5) return _track(N, M, det);' +                                  /* trodden earth under the sandbags: world3d.js */
  '  return _paving(N, M, v, det); }' +
  /* ---- the ground at one world position ---- */
  /* kdom: the kind that won the blend here, which the bump then differences - asked of the SAME
     warped, height-blended weights as the colour, or the relief changes on a grid line the
     colour does not (it did: a straight seam wherever two materials' bumps differed) */
  'vec4 _groundAt(vec2 w, out float kdom, out float oreM, out vec2 grad){' +
  '  float det = uMat.w;' +
  '  vec2 cc = w * uTileInv + uMat.z;' +
  /* the border wanders - the same warp the sea cuts its shoreline with (noise3d.js) */
  '  cc += _gwarp(w);' +
  '  vec2 i0 = floor(cc), f = fract(cc);' +
  '  vec4 a = texture2D(uMap, (i0 + vec2(0.5, 0.5)) * uMat.y);' +
  '  vec4 b = texture2D(uMap, (i0 + vec2(1.5, 0.5)) * uMat.y);' +
  '  vec4 c = texture2D(uMap, (i0 + vec2(0.5, 1.5)) * uMat.y);' +
  '  vec4 d = texture2D(uMap, (i0 + vec2(1.5, 1.5)) * uMat.y);' +
  '  float ka = floor(a.r * 255.0 / 16.0 + 0.5), kb = floor(b.r * 255.0 / 16.0 + 0.5);' +
  '  float kc = floor(c.r * 255.0 / 16.0 + 0.5), kd = floor(d.r * 255.0 / 16.0 + 0.5);' +
  '  ka = _aprK(ka); kb = _aprK(kb); kc = _aprK(kc); kd = _aprK(kd);' +
  /* THE NOISE, ONCE. Every material is a few mixes of the same handful of noises, so they are
     evaluated here, once for the pixel, and the corners' materials are arithmetic on them. Per
     material, a pixel on a border paid for up to four materials' noise - and the harness's
     software rasteriser, which runs every branch, for all eight at each of four corners: a
     frame took 2.3s where the baked ground took 1.1, and real clicks timed out waiting for it.
     The cobbles' Voronoi, the one expensive noise only one kind needs, is only worked out where
     a corner is paved. */
  '  vec4 N = vec4(_fbm(w * 0.07), _fbm(w * 0.11 + vec2(31.0, 5.0)), _vn(w * 0.87), _vn(w * 4.2 + vec2(3.1, 7.7)));' +
  '  float arg = dot(w, vec2(0.83, 0.56)) * 2.6 + _vn(w * 0.25) * 7.0;' +
  '  vec2 gg; float pb = _grainG(w * 2.4, 0.22, 0.35, gg);' +
  '  vec4 M = vec4(_vn(w * 1.5), sin(arg), pb, 0.0);' +
  '  vec3 v = vec3(0.5); vec2 r1 = vec2(0.0), r2 = vec2(0.0);' +
  '  if (max(max(ka, kb), max(kc, kd)) > 6.5) v = _vorR(w * 1.3, r1, r2);' +
  /* HEIGHT-BLENDED, the way a painter would do it: at a border the HIGHER material wins -
     cobbles poke up through thinning grass, clumps of grass sit up out of sand - so the edge is
     crisp and organic instead of a cross-fade. */
  '  vec4 mA = _mat(ka, w, N, M, v, det), mB = mA, mC = mA, mD = mA;' +
  '  if (kb != ka) { mB = _mat(kb, w, N, M, v, det); }' +
  '  if (kc != ka) { if (kc == kb) { mC = mB; } else { mC = _mat(kc, w, N, M, v, det); } }' +
  '  if (kd != ka) { if (kd == kb) { mD = mB; } else if (kd == kc) { mD = mC; } else { mD = _mat(kd, w, N, M, v, det); } }' +
  '  vec4 bw = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);' +
  '  vec4 hs = bw + vec4(mA.a, mB.a, mC.a, mD.a) * 0.32;' +
  '  float hm = max(max(hs.x, hs.y), max(hs.z, hs.w));' +
  '  vec4 wt = max(hs - hm + 0.12, 0.0); wt /= (wt.x + wt.y + wt.z + wt.w);' +
  '  vec4 col = mA * wt.x + mB * wt.y + mC * wt.z + mD * wt.w;' +
  '  kdom = ka; float wb = wt.x;' +
  '  if (wt.y > wb) { wb = wt.y; kdom = kb; }' +
  '  if (wt.z > wb) { wb = wt.z; kdom = kc; }' +
  '  if (wt.w > wb) { kdom = kd; }' +
  /* THE RELIEF of the kind that won, its slope worked out rather than differenced. Grass, forest
     floor and rock are gradient noise (_gnd); sand is the ripples' own slope, a track its
     pebbles', paving its stones' domes and seams from the Voronoi's offsets. */
  '  grad = vec2(0.0);' +
  '  if (kdom < 2.5) {' +
  '    vec3 d1 = _gnd(w * 0.85), d2 = _gnd(w * 4.2 + vec2(3.1, 7.7));' +
  '    if (kdom < 0.5) { grad = d1.yz * mix(0.51, 0.10, uMeadow) + d2.yz * mix(0.75, 0.34, uMeadow) * det; }' +
  '    else if (kdom < 1.5) { grad = d1.yz * 0.15 + d2.yz * 0.78 * det; }' +
  '    else { float x = 1.0 - abs(d1.x * 2.0 - 1.0), t = clamp((x - 0.86) / 0.12, 0.0, 1.0);' +
  '      grad = d1.yz * 0.2 + 50.0 * t * (1.0 - t) * sign(d1.x * 2.0 - 1.0) * d1.yz * 0.85; }' +
  '  } else if (kdom > 3.5 && kdom < 4.5) { grad = gg * 2.4 * 0.45 * det; }' +
  '  else if (kdom > 4.5 && kdom < 5.5) { grad = cos(arg) * 2.6 * vec2(0.83, 0.56) * 0.175 * det; }' +
  '  else if (kdom > 6.5) {' +
  '    vec2 g1 = -r1 / max(v.x, 1e-4), g2 = -r2 / max(v.x + v.y, 1e-4);' +
  '    float t = clamp((v.y - 0.03) / 0.11, 0.0, 1.0);' +
  '    grad = (1.0 - smoothstep(0.58, 0.72, N.y)) * det * 1.3 *' +
  '           (6.0 * t * (1.0 - t) / 0.11 * (g2 - g1) * (1.0 - v.x * 0.5) - 0.5 * t * t * (3.0 - 2.0 * t) * g1);' +
  '  }' +
  /* SNOW lies over the ground - thinner where the drift noise says, and on rock's steep faces -
     before the road is painted, so the roads read as the cleared ones, and before the scars, so
     a crater is a black hole in it */
  '  if (uSnow > 0.0) {' +
  '    float cov = uSnow * smoothstep(0.18, 0.5, N.x * 0.7 + N.z * 0.3 + 0.12) * (kdom > 1.5 && kdom < 2.5 ? 0.55 : 0.95);' +
  '    col.rgb = mix(col.rgb, vec3(0.86, 0.89, 0.94) * (0.94 + 0.08 * N.w), cov);' +
  '    grad *= 1.0 - cov * 0.7;' +
  '  }' +
  /* THE ROAD, painted down its own line over the cells' dirt shoulder; flat where it is laid */
  '  if (uApr < 0.5) grad *= 1.0 - _road(w, col.rgb, N, M, det);' +
  /* SCARS - a scorch, a crater - each a mark of its own in its cell: scar3d.js */
  '  float crat = 0.0;' +
  '  if (uApr < 0.5) col.rgb = _scars(col.rgb, cc, i0, wt, a, b, c, d, w, det, grad, crat);' +
  /* ORE SOIL. The field is read from the ore texture - one texel per cell, LINEAR, its colour
     the mineral's and its alpha how much is left (_r3dOreTex) - and laid INTO the ground rather
     than over it: a rich soil in the mineral's colour, darker in its veins, flecked with bright
     grains, breaking up at its edge by noise and thinning as the field is worked. */
  '  vec4 ore = texture2D(uOreT, (w * uTileInv + uMat.z + 0.5) * uMat.y);' +
  '  oreM = 0.0;' +
  '  if (ore.a > 0.004 && uApr < 0.5) {' +
  /* coverage follows what is LEFT, steeply: a full cell is soil, a worked-out one is the ground
     it lay on again (e2e/ore3d: the map has to say where the ore still is) */
  '    float om = smoothstep(0.30, 0.72, ore.a * 1.25 + (_fbm(w * 0.45 + vec2(2.0, 5.0)) - 0.5) * 0.55);' +
  '    oreM = om;' +
  '    float ov = _fbm(w * 0.3 + vec2(9.0, 1.0));' +
  /* earthy, not paint: the mineral's colour carried by a brown soil */
  '    vec3 soil = mix(vec3(0.30, 0.24, 0.16), mix(vec3(0.52, 0.42, 0.28), ore.rgb, 0.55), ov);' +
  /* grains: one per lattice cell at a random spot, round, and only in some cells */
  '    vec2 gp = w * 3.2, gi = floor(gp);' +
  '    vec2 go = vec2(_h2(gi + vec2(4.0, 1.0)), _h2(gi + vec2(9.0, 6.0))) * 0.6 + 0.2;' +
  '    float fl = (1.0 - smoothstep(0.05, 0.12, length(fract(gp) - go))) * step(0.55, _h2(gi));' +
  '    soil = mix(soil, min(ore.rgb * 1.6 + 0.15, vec3(1.0)), fl * det * 0.85);' +
  '    col.rgb = mix(col.rgb, soil, om);' +
  '  }' +
  '  col.a -= smoothstep(0.0, 0.6, crat) * 1.5;' +
  '  return col; }' +
  'vec4 _groundLit(vec2 w, vec3 L){' +
  '  float k, om; vec2 gr;' +
  '  vec4 g = _groundAt(w, k, om, gr);' +
  '  gr *= 0.12;' +
  /* under ore soil the grass's clumps are not there to cast relief */
  '  vec3 n = normalize(vec3(-gr.x * 3.2, 1.0, -gr.y * 3.2) * vec3(1.0 - om * 0.8, 1.0, 1.0 - om * 0.8));' +
  '  float lit = clamp(dot(n, L) / max(L.y, 0.2), 0.55, 1.35);' +
  '  return vec4(g.rgb * lit, 1.0); }';

/* THE GROUND MAP: one texel per cell. R = ground kind * 16, G = scorch (0..1), B = crater.
   Rebuilt only when what it encodes has changed - hashed off the source arrays, the same way the
   shroud is (see _r3dFog in ground3d.js for why a dirty flag is not good enough here).

   THE BASE STANDS ON PAVING. A kind of the ground map's own, R3D_KIND_PAVED, laid under and
   round every building: its footprint and R3D_PAVE_RING cells beyond on open ground, and road
   within R3D_PAVE_ROAD cells of it - so a base grows a cobbled plaza with streets running out
   of it; out in the country a road's cells are its dirt shoulder, and the carriageway is painted
   down its line over them (road3d.js). It follows the base as it is built
   and razed: the buildings are part of the key. */
var R3D_KIND_PAVED = 7;
var R3D_PAVE_RING = 1;
var R3D_PAVE_ROAD = 4;
function _r3dPaved(G) {
  var N = RTS_N, out = new Uint8Array(N * N);
  for (var i = 0; i < G.ents.length; i++) {
    var e = G.ents[i];
    if (e.dead || e.type !== 'struct') continue;
    var d = rtsStructDef(e.def);
    if (!d || d.wall) continue;
    var R = R3D_PAVE_ROAD;
    for (var tz = e.tz - R; tz < e.tz + d.h + R; tz++) {
      for (var tx = e.tx - R; tx < e.tx + d.w + R; tx++) {
        if (!_rtsInB(tx, tz)) continue;
        var k = _rtsIdx(tx, tz), kind = G.terrain[k];
        var inner = tx >= e.tx - R3D_PAVE_RING && tx < e.tx + d.w + R3D_PAVE_RING &&
                    tz >= e.tz - R3D_PAVE_RING && tz < e.tz + d.h + R3D_PAVE_RING;
        if (kind === RTS_T_ROAD || (inner && (kind === RTS_T_GRASS || kind === RTS_T_SAND))) out[k] = 1;
      }
    }
  }
  return out;
}
function _r3dGroundMap(gl, R3, G) {
  var N = RTS_N, i, h = 2166136261 >>> 0;
  for (i = 0; i < N * N; i++) {
    h = Math.imul(h ^ G.terrain[i], 16777619) >>> 0;
    if (G.scorch && G.scorch[i]) h = Math.imul(h ^ (G.scorch[i] + 7 * i), 16777619) >>> 0;
  }
  for (i = 0; i < G.ents.length; i++) {
    var se = G.ents[i];
    if (se.type !== 'struct' || se.dead) continue;
    h = Math.imul(h ^ (se.tx * 131 + se.tz * 7 + 1), 16777619) >>> 0;
  }
  if (R3.groundMapTex && R3.groundMapKey === h && R3.groundMapN === N) return R3.groundMapTex;
  var d = new Uint8Array(N * N * 4), paved = _r3dPaved(G);
  for (i = 0; i < N * N; i++) {
    var sv = G.scorch ? G.scorch[i] : 0;
    d[i * 4] = Math.min(255, (paved[i] ? R3D_KIND_PAVED : G.terrain[i]) * 16);
    d[i * 4 + 1] = sv ? Math.min(255, 90 + ((sv & 7) * 28)) : 0;
    d[i * 4 + 2] = (sv & 8) ? 255 : 0;
    d[i * 4 + 3] = 255;
  }
  var t = R3.groundMapTex || gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  /* NEAREST: a kind code is a label, and averaging two labels invents a third */
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  R3.groundMapTex = t; R3.groundMapKey = h; R3.groundMapN = N;
  R3.groundMapBuilds = (R3.groundMapBuilds || 0) + 1;
  return t;
}

/* THE MATERIALS HAVE A PROGRAM OF THEIR OWN. They were a branch in the ground's textured
   program, which the fog and the ore stain share - and a branch is not free everywhere: the
   harness's software renderer runs both sides of it, so the shroud, drawn over the whole screen,
   paid for every material under it and a frame took three times as long as before the ground
   changed (a real mouse click then took 50s to land - e2e/savebuttons). Two programs is also
   what a GPU prefers: the shroud's is a texture lookup again, and this one carries no pixel-art
   path it never takes. Built on first use and allowed to fail on its own, so a device that
   cannot compile it draws the baked ground rather than no 3D at all. */
function _r3dMatFS() {
  return 'precision highp float; varying vec2 vT; varying float vShade; varying vec2 vW; varying float vY; varying float vO;' +
    /* the apron (apron3d.js): the horizon it fades to and over what distance, and the sea mask */
    'uniform vec4 uHz; uniform vec2 uHzF; uniform sampler2D uSeaA; uniform float uSeaOn;' +
    R3D_MAT_GLSL + R3D_SHELF_K_GLSL +
    R3D_SHADOW_GLSL + R3D_PLIGHT_GLSL +
    /* the hour and the weather (sky3d.js): darker than day by uDarkL/uDarkS - unset, day */
    'uniform vec3 uDarkL; uniform vec3 uDarkS; uniform vec4 uHaze; uniform vec3 uWet; uniform float uGndL; uniform vec3 uSunD;' +
    'void main(){' +
    '  vec4 c = _groundLit(vW, vec3(' + R3_LIGHT[0].toFixed(4) + ', ' + R3_LIGHT[1].toFixed(4) + ', ' +
         R3_LIGHT[2].toFixed(4) + ') + uSunD);' +
    /* the ground's own shade and relief, exactly as the textured program applies them */
    '  vec3 lit = c.rgb * mix(vec3(0.575, 0.600, 0.655) * (vec3(1.0) - uDarkS), vec3(1.0) - uDarkL, _shadowAt());' +
    '  lit *= vShade;' +
    /* WET: the ground darkens as it soaks, and the hollows hold water - a puddle is the sky,
       dimmed, with the rain ringing it while it rains (uWet.z). Drying, the puddles shrink back
       into the deepest hollows before they go (uWet.x, the showers in sky3d.js) */
    '  if (uWet.x > 0.0) {' +
    '    lit *= 1.0 - 0.2 * uWet.x;' +
    '    float dry = 0.22 * (1.0 - uWet.x);' +
    '    float pm = smoothstep(0.6 + dry, 0.67 + dry, _fbm(vW * 0.08 + vec2(13.0, 4.0))) * min(1.0, uWet.x * 1.5);' +
    '    if (pm > 0.0) {' +
    '      vec2 gc = floor(vW * 0.8), gf = fract(vW * 0.8) - 0.5;' +
    '      float ph = fract(uWet.y * 1.3 + _h2(gc));' +
    '      float ring = smoothstep(0.06, 0.0, abs(length(gf) - ph * 0.45)) * (1.0 - ph) * step(0.35, _h2(gc + 7.0)) * uWet.z;' +
    '      vec3 sky = uHaze.rgb * 0.55 + vec3(0.16, 0.18, 0.22);' +
    '      lit = mix(lit, lit * 0.3 + sky * 0.55 + ring * 0.22, pm * 0.85);' +
    '    }' +
    '  }' +
    /* the lamps, the headlights and the fires, when the lamps are on (fxlight3d.js) */
    '  if (uGndL > 0.0 && uApr < 0.5) lit += _plight(c.rgb, vec3(0.0, 1.0, 0.0), vec3(vW.x, vY + 0.05, vW.y)) * uGndL;' +
    /* the apron's sea: the ground under the mirrored water is the seabed, and the sea itself
       is a mesh that does not reach out here - so it is painted, deep and still, from the mask */
    '  if (uSeaOn > 0.5) {' +
    '    vec2 ms = texture2D(uSeaA, (vW * uTileInv + uMat.z + 0.5) * uMat.y).rg; float wm = ms.r;' +
    '    vec3 sea = vec3(0.07, 0.21, 0.37) * mix(vec3(0.62, 0.66, 0.74) * (vec3(1.0) - uDarkS), vec3(1.0) - uDarkL, 0.8);' +
    '    sea *= (0.92 + 0.16 * _vn(vW * 0.05)) * mix(vec3(1.0), vec3(' + R3D_SHELF_TINT.map(function (k) { return k.toFixed(3); }).join(', ') + '), _shelfK(ms.g) * (uSeaOn - 1.0));' +   /* shallow: shelf3d.js */
    '    lit = mix(lit, sea, smoothstep(0.46, 0.62, wm));' +
    '  }' +
    '  lit = mix(lit, uHaze.rgb, uHaze.a);' +
    '  if (uHz.a > 0.0) lit = mix(lit, uHz.rgb, smoothstep(uHzF.x, uHzF.y, vO));' +
    '  gl_FragColor = vec4(lit, 1.0);' +
    '}';
}

/* The materials program when they are wanted and it builds; null for the baked ground. */
function _r3dMatProgram(gl, R3, G) {
  if (window.RTS_GROUND_LEGACY || !G || !R3.oreTex || R3.matFail) return null;
  if (!R3.matP && !_r3dMatMake(gl, R3)) { R3.matFail = 1; return null; }
  return R3.matP;
}
function _r3dMatMake(gl, R3) {   /* the program itself - the title makes it ahead (render3d/glwarm.js) */
  try { R3.matP = _r3dProgram(gl, R3D_TEX_VS, _r3dMatFS()); } catch (e) { R3.matP = null; }
  return R3.matP;
}

/* The ground mesh onto program P's attributes - the ground, the stain and the shroud all draw it. */
function _r3dGroundBind(gl, R3, P) {
  var at = [['aP', R3.groundBuf, 3], ['aN', R3.groundNB, 3], ['aT', R3.groundUV, 2]];
  for (var i = 0; i < at.length; i++) {
    var a = gl.getAttribLocation(P, at[i][0]);
    if (a < 0) continue;
    gl.bindBuffer(gl.ARRAY_BUFFER, at[i][1]);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, at[i][2], gl.FLOAT, false, 0, 0);
  }
}

/* THE GROUND'S DRAW: the materials, or the baked picture with its grain and its staircase redraw.
   Leaves the textured program bound when that is what drew, which the ore stain draws with. */
function _r3dGroundDraw(gl, R3, G, cam, invD) {
  _r3dOreTex(G);                                    /* the materials read the ore field too */
  var M = _r3dMatProgram(gl, R3, G), P = M || R3.texP;
  R3.matOn = !!M;
  gl.useProgram(P);
  gl.uniform4fv(gl.getUniformLocation(P, 'uCam'), cam);
  _r3dCamU(gl, P);
  gl.uniform1f(gl.getUniformLocation(P, 'uInvD'), invD);
  if (M) {
    _r3dMatSet(gl, R3, M, G);
    R3.grainMag = 0; R3.pixMag = 0;
  } else {
    gl.uniform1f(gl.getUniformLocation(P, 'uA'), 1);
    gl.uniform1f(gl.getUniformLocation(P, 'uRecv'), 1);        /* the ground takes the world's shadows */
    /* the grain the magnification destroyed, and the staircases redrawn - see R3D_TEX_FS */
    R3.grainMag = _r3dGrainSet(gl, R3, P);
    R3.pixMag = _r3dPixSet(gl, R3, P, true);
  }
  _r3dShadowBind(P, 1);
  _r3dGroundBind(gl, R3, P);
  /* the baked picture is only read by the baked ground; the materials take their scars from the
     ground map - so it goes up only when it is drawn (upload3d.js) */
  if (!M) _r3dTerrainUpload(gl, R3, window._rtsR && _rtsR.terrain);
  gl.bindTexture(gl.TEXTURE_2D, R3.terrainTex);
  gl.drawArrays(gl.TRIANGLES, 0, R3.groundVerts);
}

/* The materials' inputs: the ground map on texture unit 4, the ore field on 5, and how much fine
   detail survives at this zoom. */
function _r3dMatSet(gl, R3, P, G) {
  var u = gl.getUniformLocation(P, 'uMat');
  if (!u) return false;
  var px = (typeof _rtsZoom === 'function' ? _rtsZoom() : 0) * (R3.scale || 1);
  gl.activeTexture(gl.TEXTURE0 + 4);
  gl.bindTexture(gl.TEXTURE_2D, _r3dGroundMap(gl, R3, G));
  gl.uniform1i(gl.getUniformLocation(P, 'uMap'), 4);
  gl.activeTexture(gl.TEXTURE0 + 5);
  gl.bindTexture(gl.TEXTURE_2D, R3.oreTex);
  gl.uniform1i(gl.getUniformLocation(P, 'uOreT'), 5);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1f(gl.getUniformLocation(P, 'uTileInv'), 1 / RTS_TILE);
  gl.uniform1f(gl.getUniformLocation(P, 'uNear'), R3.grassLegacy || R3.bladesOff ? 0 : _r3dNear(px));   /* R3.bladesOff: without them */
  gl.uniform1f(gl.getUniformLocation(P, 'uMeadow'), R3.grassLegacy ? 0 : 1);   /* the grass before it was a meadow */
  var ss = _r3dScarSun();                          /* scar3d.js: on (0 the old blotches), and the sun's way */
  gl.uniform3f(gl.getUniformLocation(P, 'uScar'), R3.scarAmt === 0 ? 0 : 1, ss[0], ss[1]);
  _r3dRoadSet(gl, R3, P, G);
  _r3dFxLightPut(gl, R3, P);                       /* the night's lamps reach the ground: sky3d.js */
  gl.uniform4f(u, 1, 1 / RTS_N, RTS_N / 2 - 0.5, Math.min(1, px / R3D_MAT_DETAIL_PX));
  return true;
}

/* The sea's shoreline switch, for the water draw in scene3d.js: on, with the mask bound on unit
   6 and blending for the shallows; off again afterwards, for everything else the mesh program
   draws. See R3D_MESH_FS. */
function _r3dSeaSet(gl, R3, P, on) {
  var u = gl.getUniformLocation(P, 'uSea');
  if (!u) return;
  /* on whichever ground is drawn: the sheet reaches a cell past the shore either way, so the
     cut is what keeps it off the land. RTS_SEA_CUT_OFF is e2e/terrainmat's before-picture. */
  if (!on || !R3.seaMaskTex || window.RTS_SEA_CUT_OFF) {
    gl.uniform4f(u, 0, 0, 0, 0); gl.disable(gl.BLEND); return;
  }
  gl.activeTexture(gl.TEXTURE0 + 6);
  gl.bindTexture(gl.TEXTURE_2D, R3.seaMaskTex);
  gl.uniform1i(gl.getUniformLocation(P, 'uSeaM'), 6);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform4f(u, 1, 1 / RTS_N, RTS_N / 2 - 0.5, 1 / RTS_TILE);
  /* R3.rippleAmt takes the chop out and leaves the swell, so e2e/sea can still see the swell */
  gl.uniform1f(gl.getUniformLocation(P, 'uRip'), R3.rippleAmt === undefined ? 1 : R3.rippleAmt);
  gl.uniform1f(gl.getUniformLocation(P, 'uSurf'), R3.surfAmt === undefined ? 1 : R3.surfAmt);
  gl.uniform2f(gl.getUniformLocation(P, 'uShelf'), R3.shelfAmt === 0 ? 0 : 1, R3.causticAmt === 0 ? 0 : _rtsZoom() * (R3.scale || 1));   /* shelf3d.js */
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
}
