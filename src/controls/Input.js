// Centralised input: keyboard (rebindable), mouse + pointer lock, touch deck, gamepad.
// Gameplay code only reads the abstract state below; it never sees raw events.
import { settings } from '../settings/Settings.js';
import { bus } from '../core/EventBus.js';
import { clamp } from '../utils/math.js';

const ACTIONS = ['interact', 'pause', 'archive', 'hint', 'objective', 'crouch'];

export class Input {
  constructor(stage) {
    this.stage = stage;
    this.keys = new Set();
    this.pressed = new Set();      // actions pressed this frame
    this.held = new Set();         // actions currently held
    this.look = { x: 0, y: 0 };
    this.move = { x: 0, y: 0 };
    this.runToggle = false;
    this.enabled = false;          // gameplay input (movement/look)
    this.lastDevice = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
    this.touch = { joyId: null, joyOrigin: null, joyVec: { x: 0, y: 0 }, lookId: null, lookLast: null };
    this.gamepadPrev = {};
    this.rebindTarget = null;
    this.#bindKeyboard();
    this.#bindMouse();
    this.#bindTouch();
    window.addEventListener('gamepadconnected', () => { this.lastDevice = 'gamepad'; bus.emit('device', 'gamepad'); });
  }

  actionFor(code) {
    const b = settings.get('bindings');
    const out = [];
    for (const [a, codes] of Object.entries(b)) if (codes.includes(code)) out.push(a);
    return out;
  }

  #press(action) { this.pressed.add(action); this.held.add(action); bus.emit('action', action); }
  #release(action) { this.held.delete(action); bus.emit('action:up', action); }

  #bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (this.rebindTarget) { e.preventDefault(); const t = this.rebindTarget; this.rebindTarget = null; t(e.code); return; }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      this.lastDevice = 'keyboard';
      const acts = this.actionFor(e.code);
      if (acts.length && (this.enabled || acts.some((a) => a === 'pause' || a === 'archive'))) e.preventDefault();
      if (e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      for (const a of acts) if (ACTIONS.includes(a)) this.#press(a);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      for (const a of this.actionFor(e.code)) if (ACTIONS.includes(a)) this.#release(a);
    });
    window.addEventListener('blur', () => { this.keys.clear(); for (const a of [...this.held]) this.#release(a); });
  }

  #bindMouse() {
    const st = this.stage;
    let dragging = false, last = null;
    // Phones send a fake "mouse" click after every tap (e.g. on a dialogue choice). Never treat
    // that as a desktop click: grabbing pointer lock on a touch device freezes all touch input.
    this.lastTouch = 0;
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      this.lastTouch = performance.now();
      if (document.pointerLockElement) document.exitPointerLock?.();
    }, true);
    const fromTouch = (e) => e.sourceCapabilities?.firesTouchEvents || performance.now() - this.lastTouch < 1000;
    st.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.button !== 0 || fromTouch(e)) return;
      this.lastDevice = 'keyboard';
      if (document.pointerLockElement !== st && st.requestPointerLock && !this.noPointerLock) {
        const p = st.requestPointerLock();
        if (p?.catch) p.catch(() => { this.noPointerLock = true; });
        return;
      }
      if (document.pointerLockElement === st) { this.#press('interact'); return; }
      dragging = true; last = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button !== 0) return;
      dragging = false;
      if (this.held.has('interact') && document.pointerLockElement === st) this.#release('interact');
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled || fromTouch(e)) return;
      if (document.pointerLockElement === st) { this.look.x += e.movementX; this.look.y += e.movementY; }
      else if (dragging && last) { this.look.x += (e.clientX - last.x) * 1.4; this.look.y += (e.clientY - last.y) * 1.4; last = { x: e.clientX, y: e.clientY }; }
    });
    document.addEventListener('pointerlockchange', () => bus.emit('pointerlock', document.pointerLockElement === st));
  }

  unlockPointer() { if (document.pointerLockElement) document.exitPointerLock?.(); }

  #bindTouch() {
    const deck = document.getElementById('touch-deck');
    const joy = document.getElementById('joy');
    const knob = document.getElementById('joy-knob');
    const lookZone = document.getElementById('look-zone');
    if (!deck) return;
    const radius = () => joy.getBoundingClientRect().width / 2;

    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault(); this.lastDevice = 'touch';
      try { joy.setPointerCapture(e.pointerId); } catch { /* capture refused: the stick still works without it */ }
      const r = joy.getBoundingClientRect();
      this.touch.joyId = e.pointerId; this.touch.joyOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      moveJoy(e);
    });
    const moveJoy = (e) => {
      if (e.pointerId !== this.touch.joyId) return;
      const R = radius();
      let dx = e.clientX - this.touch.joyOrigin.x, dy = e.clientY - this.touch.joyOrigin.y;
      const len = Math.hypot(dx, dy); if (len > R) { dx *= R / len; dy *= R / len; }
      this.touch.joyVec = { x: dx / R, y: dy / R };
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    joy.addEventListener('pointermove', moveJoy);
    const endJoy = (e) => { if (e.pointerId !== this.touch.joyId) return; this.touch.joyId = null; this.touch.joyVec = { x: 0, y: 0 }; knob.style.transform = ''; };
    joy.addEventListener('pointerup', endJoy); joy.addEventListener('pointercancel', endJoy);
    // If the browser drops the touch without a pointerup (overlay, rotation, OS gesture),
    // release it anyway; otherwise the stick or the camera stays stuck until reload.
    joy.addEventListener('lostpointercapture', endJoy);

    // Look by dragging on the look zone or directly on the game view (the natural gesture,
    // and the only one in portrait, where the controls sit below the picture).
    const lookDown = (el) => (e) => {
      if (e.pointerType === 'mouse') return;
      // Leave taps on HUD controls inside the game view (choices, subtitle skip) alone.
      if (el === this.stage && e.target.closest?.('button, a, input, #choices, #subtitle')) return;
      e.preventDefault(); this.lastDevice = 'touch';
      if (this.touch.lookId !== null) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      this.touch.lookId = e.pointerId; this.touch.lookLast = { x: e.clientX, y: e.clientY, t: performance.now(), sx: e.clientX, sy: e.clientY };
    };
    const lookMove = (e) => {
      if (e.pointerId !== this.touch.lookId || !this.enabled) return;
      const l = this.touch.lookLast;
      this.look.x += (e.clientX - l.x) * 2.2; this.look.y += (e.clientY - l.y) * 2.2;
      l.x = e.clientX; l.y = e.clientY;
    };
    const endLook = (e) => {
      if (e.pointerId !== this.touch.lookId) return;
      const l = this.touch.lookLast;
      // A quick tap interacts too (natural "tap the thing" gesture).
      if (e.type === 'pointerup' && this.enabled && l && performance.now() - l.t < 220 && Math.hypot(e.clientX - l.sx, e.clientY - l.sy) < 12) { this.#press('interact'); setTimeout(() => this.#release('interact'), 60); }
      this.touch.lookId = null; this.touch.lookLast = null;
    };
    for (const el of [lookZone, this.stage]) {
      el.addEventListener('pointerdown', lookDown(el));
      el.addEventListener('pointermove', lookMove);
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, endLook);
    }

    const btn = (id, action, { toggle } = {}) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation(); this.lastDevice = 'touch'; try { el.setPointerCapture(e.pointerId); } catch { /* capture refused */ }
        el.classList.add('is-down');
        if (toggle) { this.runToggle = !this.runToggle; el.classList.toggle('is-on', this.runToggle); return; }
        this.#press(action);
      });
      const up = (e) => { el.classList.remove('is-down'); if (!toggle) this.#release(action); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    };
    btn('t-interact', 'interact'); btn('t-crouch', 'crouch'); btn('t-run', 'run', { toggle: true });
    btn('t-pause', 'pause'); btn('t-archive', 'archive'); btn('t-hint', 'hint');
    // Stop browser gestures (pull-to-refresh, pinch-zoom, double-tap zoom) on the play surface.
    for (const ev of ['touchmove', 'gesturestart']) document.addEventListener(ev, (e) => { if (this.enabled && e.cancelable) e.preventDefault(); }, { passive: false });
  }

  #pollGamepad() {
    const pads = navigator.getGamepads?.() || [];
    const gp = [...pads].find(Boolean);
    if (!gp) return null;
    const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v);
    const btns = { interact: 0, crouch: 1, archive: 3, pause: 9, hint: 2, objective: 8 };
    for (const [a, i] of Object.entries(btns)) {
      const now = !!gp.buttons[i]?.pressed, prev = !!this.gamepadPrev[a];
      if (now && !prev) { this.lastDevice = 'gamepad'; this.#press(a); }
      if (!now && prev) this.#release(a);
      this.gamepadPrev[a] = now;
    }
    // D-pad up/down for menus
    const up = !!gp.buttons[12]?.pressed, down = !!gp.buttons[13]?.pressed;
    if (up && !this.gamepadPrev.up) bus.emit('nav', -1);
    if (down && !this.gamepadPrev.down) bus.emit('nav', 1);
    this.gamepadPrev.up = up; this.gamepadPrev.down = down;
    const mx = dz(gp.axes[0] || 0), my = dz(gp.axes[1] || 0), lx = dz(gp.axes[2] || 0), ly = dz(gp.axes[3] || 0);
    if (mx || my || lx || ly) this.lastDevice = 'gamepad';
    return { mx, my, lx, ly, run: !!gp.buttons[10]?.pressed || (gp.buttons[6]?.value || 0) > 0.5 };
  }

  update(dt) {
    const k = (a) => settings.get('bindings')[a].some((c) => this.keys.has(c));
    let x = (k('right') ? 1 : 0) - (k('left') ? 1 : 0);
    let y = (k('back') ? 1 : 0) - (k('forward') ? 1 : 0);
    if (this.touch.joyId !== null) { x = this.touch.joyVec.x; y = this.touch.joyVec.y; }
    const gp = this.#pollGamepad();
    let run = k('run') || this.runToggle;
    if (gp) {
      if (gp.mx || gp.my) { x = gp.mx; y = gp.my; }
      this.look.x += gp.lx * 900 * dt; this.look.y += gp.ly * 700 * dt;
      run = run || gp.run;
    }
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    this.move.x = x; this.move.y = y; this.running = run;
  }

  consumeLook() {
    const s = settings.get('sensitivity') * 0.0022;
    const out = { x: this.look.x * s, y: this.look.y * s * (settings.get('invertY') ? -1 : 1) };
    this.look.x = 0; this.look.y = 0;
    out.x = clamp(out.x, -0.5, 0.5); out.y = clamp(out.y, -0.5, 0.5);
    return out;
  }
  wasPressed(a) { return this.pressed.has(a); }
  isHeld(a) { return this.held.has(a); }
  endFrame() { this.pressed.clear(); }
  captureNextKey(cb) { this.rebindTarget = cb; }
  releaseAll() {
    for (const a of [...this.held]) this.#release(a);
    this.keys.clear(); this.look.x = this.look.y = 0;
    // Touches that were down when a menu or puzzle opened must not stay "held" afterwards.
    Object.assign(this.touch, { joyId: null, joyVec: { x: 0, y: 0 }, lookId: null, lookLast: null });
    const knob = document.getElementById('joy-knob'); if (knob) knob.style.transform = '';
    for (const el of document.querySelectorAll('#touch-deck .is-down')) el.classList.remove('is-down');
  }
}
