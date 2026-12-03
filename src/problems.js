/* problems.js - WHAT WENT WRONG ON THIS DEVICE, where the player can see it and pass it on.

   A phone has no console, and nothing caught an error: one that broke a battle on a phone left
   no trace anywhere, and the only report was "it stopped working". So an uncaught error or a
   rejected promise is written to bw.problems - the message, where in the page, the build and
   when; the same one again counts up rather than filling the list; the newest RTS_PROB_MAX are
   kept - and the title says how many there are, with COPY (the text, ready to paste into a
   report) and CLEAR. It only listens: nothing is cancelled, so the console and the tests see
   every error as before. Bound once, by title.js at load. */
var RTS_PROB_LS = 'bw.problems', RTS_PROB_MAX = 20;
function _rtsProblems() {
  try { var a = JSON.parse(localStorage.getItem(RTS_PROB_LS) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function _rtsProblemNote(msg, where) {
  var a = _rtsProblems(), last = a[a.length - 1], b = document.getElementById('rtsBuild');
  msg = String(msg || 'unknown error').slice(0, 300); where = String(where || '').slice(0, 160);
  if (last && last.m === msg && last.w === where) { last.n = (last.n || 1) + 1; last.t = Date.now(); }
  else a.push({ t: Date.now(), m: msg, w: where, b: b ? b.textContent.trim() : '', n: 1 });
  while (a.length > RTS_PROB_MAX) a.shift();
  try { localStorage.setItem(RTS_PROB_LS, JSON.stringify(a)); } catch (e) {}
  rtsProblemsShow();
}
function _rtsProblemsText() {
  return _rtsProblems().map(function (p) {
    return new Date(p.t).toISOString() + '  build ' + p.b + (p.n > 1 ? '  x' + p.n : '') + '\n  ' + p.m + (p.w ? '\n  at ' + p.w : '');
  }).join('\n');
}
function rtsProblemsShow() {
  var el = document.getElementById('rtsProblems'), n = _rtsProblems().length;
  if (!el) return;
  el.hidden = !n;
  var c = el.querySelector('.n'); if (c) c.textContent = n === 1 ? '1 problem' : n + ' problems';
}
function rtsProblemsCopy(btn) {
  var t = _rtsProblemsText(), done = function () { if (btn) btn.textContent = 'COPIED'; };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { window.prompt('Copy this:', t); });
  else window.prompt('Copy this:', t);
}
function rtsProblemsClear() {
  try { localStorage.removeItem(RTS_PROB_LS); } catch (e) {}
  rtsProblemsShow();
}
function _rtsProblemsBind() {
  if (_rtsProblemsBind.done) return;
  _rtsProblemsBind.done = true;
  window.addEventListener('error', function (ev) {
    var f = String(ev.filename || '').split('/').pop();
    _rtsProblemNote(ev.message || (ev.error && ev.error.message), f + (ev.lineno ? ':' + ev.lineno + ':' + ev.colno : ''));
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason, st = r && r.stack ? String(r.stack).split('\n')[1] : '';
    _rtsProblemNote('unhandled rejection: ' + (r && r.message ? r.message : String(r)), st ? st.trim() : '');
  });
  rtsProblemsShow();
}
