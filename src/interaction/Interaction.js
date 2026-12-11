// Centre-screen interaction: finds the focused interactable, shows prompts,
// and turns raw input into interaction events — including the button grammar
// (press / long press / double press) used by the observation system.
import * as THREE from '../../vendor/three.module.js';
import { bus } from '../core/EventBus.js';

const RANGE = 2.3, LONG = 1.2, DOUBLE = 0.45;

export class Interaction {
  constructor(camera, world, input) {
    this.camera = camera; this.world = world; this.input = input;
    this.ray = new THREE.Raycaster(); this.ray.far = RANGE;
    this.focus = null; this.frame = 0;
    this.holdT = 0; this.holding = null; this.lastPress = {}; this.longFired = false;
    this.enabled = true;
  }

  #pick() {
    if (!this.world.root) return null;
    this.ray.setFromCamera({ x: 0, y: 0 }, this.camera);
    const hits = this.ray.intersectObject(this.world.root, true);
    for (const h of hits) {
      const id = h.object.userData.interactId;
      if (!h.object.visible && !id) continue;
      if (h.object.material && h.object.material.transparent && h.object.material.opacity < 0.5 && !id) continue; // look through glass
      if (!id) return null; // something solid is in the way
      const it = this.world.interactables.get(id);
      if (it && it.enabled) return it;
      return null;
    }
    return null;
  }

  update(dt) {
    if (!this.enabled) { if (this.focus) { this.focus = null; bus.emit('focus', null); } return; }
    if (++this.frame % 2 === 0) {
      const f = this.#pick();
      if (f !== this.focus) { this.focus = f; bus.emit('focus', f); if (this.holding && this.holding !== f) this.#cancelHold(); }
    }
    const inp = this.input;
    if (inp.wasPressed('interact') && this.focus) {
      if (this.focus.kind === 'button') { this.holding = this.focus; this.holdT = 0; this.longFired = false; bus.emit('sfx', { name: 'buttonDown' }); }
      else bus.emit('interact', { id: this.focus.id, kind: this.focus.kind });
    }
    if (this.holding) {
      if (inp.isHeld('interact')) {
        this.holdT += dt;
        bus.emit('hold', { progress: Math.min(1, this.holdT / LONG) });
        if (this.holdT >= LONG && !this.longFired) { this.longFired = true; this.#fireButton('long'); }
      } else {
        if (!this.longFired) {
          const now = performance.now() / 1000; const id = this.holding.id;
          const type = this.lastPress[id] && now - this.lastPress[id] < DOUBLE ? 'double' : 'press';
          this.lastPress[id] = now;
          this.#fireButton(type);
        }
        this.#cancelHold();
      }
    }
  }
  #fireButton(type) { const id = this.holding.id; if (this.world.get(id)?.state !== 'dead') bus.emit('sfx', { name: type === 'long' ? 'buttonLong' : 'button' }); bus.emit('button', { id, type, held: this.holdT }); this.world.pressButtonAnim(id); }
  #cancelHold() { this.holding = null; this.holdT = 0; bus.emit('hold', null); }
  setEnabled(v) { this.enabled = v; if (!v) this.#cancelHold(); }
}
