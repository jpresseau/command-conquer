/* test/lib/pad.js - A CONTROLLER FOR THE SPECS (e2e/pad, e2e/padarmy). A standard-mapping pad
   stands in for the browser's own (navigator.getGamepads) and is announced the way a real one is
   (gamepadconnected). Every step waits until the page's own poll (ui/pad.js) has seen it - a press
   seen going down and coming up, a stick held for so many ms of the poll's own clock - never a
   fixed delay. opts.rumble gives it a vibrationActuator that writes what it is asked to play into
   window.__buzz. */
async function padInstall(P, opts) {
  await P.evaluate(function (o) {
    var b = []; for (var i = 0; i < 17; i++) b.push({ pressed: false, value: 0 });
    window.__pad = { id: 'spec pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: b };
    window.__buzz = [];
    if (o.rumble) window.__pad.vibrationActuator = { playEffect: function (type, q) {
      window.__buzz.push({ type: type, s: q.strongMagnitude, w: q.weakMagnitude, ms: q.duration });
      return Promise.resolve('complete');
    } };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: function () { return [window.__pad]; } });
    window.dispatchEvent(new Event('gamepadconnected'));
  }, opts || {});
  function set(list, on) {
    return P.evaluate(function (a) { a[0].forEach(function (k) { var b = window.__pad.buttons[k]; b.pressed = a[1]; b.value = a[1] ? 1 : 0; }); }, [list, on]);
  }
  async function seen(i, on) {
    await P.waitForFunction(function (a) { return !!_RTS_PAD.prev[a[0]] === a[1]; }, [i, on], { timeout: 20000 });
  }
  /* the poll's clock moved on by `ms` (and at least two frames) */
  async function wait(ms) {
    await P.evaluate(function () { window.__padT0 = _RTS_PAD.last; });
    await P.waitForFunction(function (ms) { return _RTS_PAD.last - window.__padT0 >= ms; }, ms || 0, { timeout: 30000 });
    await P.waitForFunction(function () { var t = _RTS_PAD.last; return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { r(_RTS_PAD.last > t); }); }); }); });
  }
  return {
    seen: seen, wait: wait,
    down: async function (i) { await set([i], true); await seen(i, true); },
    up: async function (i) { await set([i], false); await seen(i, false); },
    /* button i pressed and let go; `hold`, another held with it through the press (LT for X) */
    press: async function (i, hold) {
      await set(hold === undefined ? [i] : [i, hold], true); await seen(i, true);
      await set(hold === undefined ? [i] : [i, hold], false); await seen(i, false);
    },
    /* the sticks at `axes` for `ms` of the poll's clock, then centred and seen centred */
    stick: async function (axes, ms) {
      await P.evaluate(function (a) { window.__pad.axes = a; }, axes);
      await wait(ms);
      await P.evaluate(function () { window.__pad.axes = [0, 0, 0, 0]; });
      await wait(0);
    }
  };
}
module.exports = { padInstall: padInstall };
