/* ui/press.js - A BUTTON SHOWS IT IS PRESSED THE MOMENT A FINGER LANDS ON IT.

   On a phone a button said nothing until its handler had run: two :active rules for every button
   on the title and in the battle, and :active on iOS needs a touch listener to fire at all. A tap
   whose handler takes a while (a new map, a battle opening) looked like a tap that missed, and
   was tapped again. So any button a finger comes down on takes .rts-press at once - a dim, in
   title.css, which needs no layout - and gives it up when the finger lifts, slides off
   RTS_TAP_SLOP (ui/tap.js) or a second finger lands. It only marks: what the tap does is still
   the click's or ui/tap.js's. Hover styles sit under @media (hover:hover), so a tap does not leave
   a button lit as if a mouse were over it (unit/hover). Bound once, by title.js at load. */
function _rtsPressBind() {
  if (_rtsPressBind.done) return;
  _rtsPressBind.done = true;
  var on = null, x0 = 0, y0 = 0;
  function off() { if (on) { on.classList.remove('rts-press'); on = null; } }
  function first(ev) { return ev.changedTouches && ev.changedTouches[0]; }
  document.addEventListener('touchstart', function (ev) {
    off();
    var t = first(ev), b = ev.target && ev.target.closest ? ev.target.closest('button') : null;
    if (!t || !b || b.disabled || ev.touches.length > 1) return;
    on = b; x0 = t.clientX; y0 = t.clientY;
    b.classList.add('rts-press');
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', function (ev) {
    var t = on && first(ev);
    if (t && (Math.abs(t.clientX - x0) > RTS_TAP_SLOP || Math.abs(t.clientY - y0) > RTS_TAP_SLOP)) off();
  }, { passive: true, capture: true });
  document.addEventListener('touchend', off, { passive: true, capture: true });
  document.addEventListener('touchcancel', off, { passive: true, capture: true });
}
