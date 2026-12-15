/* ui/padnav.js - THE PAGE'S BUTTONS FROM A CONTROLLER (ui/pad.js).

   The d-pad moves a ring from button to button and A presses the one in it; on the title the left
   stick moves it as well (in a battle the stick is the map's). B takes the ring away, and in a
   battle so does moving the stick: A is the battlefield's again.

   WHAT IT MAY GO TO IS THE PAGE ITSELF, never a list kept here: every button, link or summary
   showing whose own centre a tap would land on - one covered by the pause screen or a panel is not
   reachable, so it is not offered - and one inside a scrolling list that is itself on screen, so a
   row scrolled out of view is reached and scrolled to. Which way is which is _rtsPadPick's: the
   nearest one whose centre lies that way, counting the distance across the way twice. Held, the
   d-pad repeats. The same shape as HighWall's (render3d/gamepad-nav.js on the site), which has
   had it in use longest. */
var _RTS_PADNAV = { el: null, key: null, hold: null, next: 0 };
var RTS_PADNAV_SEL = 'button,[role="button"],summary,a[href],#rtsMini';   /* and the radar: ui/padradar.js */
var RTS_PADNAV_FIRST = 400;     /* ms a d-pad direction is held before it repeats */
var RTS_PADNAV_EVERY = 150;     /* ms between repeats */

/* PURE: from rect c ({x,y,w,h}), the index in R of the one to go to towards d ('l','r','u','d'),
   or -1 when there is none that way; a null in R is skipped */
function _rtsPadPick(c, R, d) {
  var cx = c.x + c.w / 2, cy = c.y + c.h / 2, best = -1, bs = Infinity, i;
  for (i = 0; i < R.length; i++) {
    var r = R[i];
    if (!r) continue;
    var dx = r.x + r.w / 2 - cx, dy = r.y + r.h / 2 - cy, a, b;
    if (d === 'r') { a = dx; b = Math.abs(dy); } else if (d === 'l') { a = -dx; b = Math.abs(dy); }
    else if (d === 'd') { a = dy; b = Math.abs(dx); } else { a = -dy; b = Math.abs(dx); }
    if (!(a > 1)) continue;
    var s = a + 2 * b;
    if (s < bs) { bs = s; best = i; }
  }
  return best;
}
function _rtsPadRect(el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
function _rtsPadScroller(el) {
  for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    var cs = getComputedStyle(p);
    if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) &&
        (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return p;
  }
  return null;
}
function _rtsPadHits(el, x, y) { var t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)); }
/* a tap at its centre would land on it - or it is in a list on screen that would scroll to it */
function _rtsPadReach(el) {
  if (!el || !el.isConnected || el.disabled) return false;
  var r = el.getBoundingClientRect();
  if (!(r.width > 2 && r.height > 2)) return false;
  var cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.pointerEvents === 'none') return false;
  var x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && _rtsPadHits(el, x, y)) return true;
  var S = _rtsPadScroller(el);
  if (!S) return false;
  var q = S.getBoundingClientRect();
  return _rtsPadHits(S, q.left + q.width / 2, q.top + Math.min(q.height / 2, 20));
}
function _rtsPadCands(root) {
  var L = (root || document).querySelectorAll(RTS_PADNAV_SEL), out = [], i;
  for (i = 0; i < L.length; i++) if (_rtsPadReach(L[i])) out.push(L[i]);
  return out;
}
/* A LIST DRAWN AGAIN UNDER THE RING (the sidebar's is, as what can be built changes) replaces the
   button the ring was on with one just like it: the ring finds that one by what it is - its id, or
   its data- attributes (else its words) under the nearest ancestor with an id */
function _rtsPadKey(el) {
  var h = el.parentElement && el.parentElement.closest('[id]'), a = [], i;
  for (i = 0; i < el.attributes.length; i++) { var n = el.attributes[i].name; if (/^data-/.test(n)) a.push(n + '=' + el.attributes[i].value); }
  return { host: h ? h.id : '', id: el.id || '', a: a.join('|'), t: (a.length || el.id) ? '' : (el.textContent || '').trim() };
}
function _rtsPadCur() {
  var N = _RTS_PADNAV, el = N.el, k = N.key, f = null;
  if (!el || el.isConnected || !k) return el;
  if (k.id) f = document.getElementById(k.id);
  else {
    var H = k.host ? document.getElementById(k.host) : document, L = H ? H.querySelectorAll(RTS_PADNAV_SEL) : [], i;
    for (i = 0; i < L.length && !f; i++) { var q = _rtsPadKey(L[i]); if (q.a === k.a && q.t === k.t) f = L[i]; }
  }
  if (f) { N.el = f; f.classList.add('rts-padfocus'); }
  return f;
}
function _rtsPadFocus(el) {
  var N = _RTS_PADNAV;
  if (N.el && N.el.classList) N.el.classList.remove('rts-padfocus');
  N.el = el || null;
  N.key = el ? _rtsPadKey(el) : null;
  if (!el) return;
  el.classList.add('rts-padfocus');
  try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
}
/* the ring into a screen that has just opened (the pause screen), on its first button */
function _rtsPadInto(root) {
  var C = root ? _rtsPadCands(root) : [];
  _rtsPadFocus(C[0] || null);
}
function _rtsPadMove(d) {
  var C = _rtsPadCands(), cur = _rtsPadCur();
  if (!cur || C.indexOf(cur) < 0) {               /* no ring yet: the open screen's, else the tab in use */
    var P = document.getElementById('rtsPause'), inP = P && !P.hidden ? C.filter(function (e) { return P.contains(e); }) : [];
    var on = document.querySelector('#rcgRts .rts-tabs button.on');
    _rtsPadFocus(inP[0] || (C.indexOf(on) >= 0 ? on : C[0]) || null);
    return;
  }
  var k = _rtsPadPick(_rtsPadRect(cur), C.map(function (e) { return e === cur ? null : _rtsPadRect(e); }), d);
  if (k >= 0) _rtsPadFocus(C[k]);
}
/* A presses as a finger does: pointerdown, pointerup, click */
function _rtsPadTap(el) {
  var r = el.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true,
    pointerType: 'mouse', button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  try { el.dispatchEvent(new PointerEvent('pointerdown', o)); } catch (e) {}
  try { el.dispatchEvent(new PointerEvent('pointerup', o)); } catch (e) {}
  if (el.isConnected) el.click();
  if (typeof _rtsSfx === 'function' && window._rtsUI) _rtsSfx('click');
}
/* once a frame (ui/pad.js): true when A or B went to the ring rather than the battlefield. `still`:
   the d-pad is someone else's this frame (the teams', ui/padarmy.js), so it moves nothing. */
function _rtsPadNav(p, E, title, still) {
  var N = _RTS_PADNAV, ax = p.axes || [], btn = p.buttons || [], now = performance.now(), d = null;
  var cur = _rtsPadCur();
  if (cur && !_rtsPadReach(cur)) { _rtsPadFocus(null); cur = null; }   /* its screen closed under it */
  if (still) d = null;
  else if (_rtsPadBtn(btn[12]) > 0.5 || (title && ax[1] < -0.6)) d = 'u';
  else if (_rtsPadBtn(btn[13]) > 0.5 || (title && ax[1] > 0.6)) d = 'd';
  else if (_rtsPadBtn(btn[14]) > 0.5 || (title && ax[0] < -0.6)) d = 'l';
  else if (_rtsPadBtn(btn[15]) > 0.5 || (title && ax[0] > 0.6)) d = 'r';
  if (!d) N.hold = null;
  else if (N.hold !== d) { N.hold = d; N.next = now + RTS_PADNAV_FIRST; _rtsPadMove(d); }
  else if (now >= N.next) { N.next = now + RTS_PADNAV_EVERY; _rtsPadMove(d); }
  if (!N.el) return false;
  if (E[0]) {
    if (N.el.id === 'rtsMini' && typeof _rtsPadMiniOn === 'function') { if (_rtsPadMiniOn()) _rtsPadFocus(null); }
    else _rtsPadTap(N.el);
    return true;
  }
  if (E[1]) { _rtsPadFocus(null); return true; }
  return false;
}
