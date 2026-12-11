// First-person controller: movement, run, crouch, look, AABB collision with wall sliding, head bob, footsteps.
import { clamp, damp } from '../utils/math.js';
import { bus } from '../core/EventBus.js';

const R = 0.28;           // body radius
const STAND = 1.62, CROUCH = 1.05;

export class Player {
  constructor(camera, input, world) {
    this.camera = camera; this.input = input; this.world = world;
    this.pos = { x: 0, z: 0 };
    this.yaw = 0; this.pitch = 0;
    this.eye = STAND; this.crouching = false;
    this.bob = 0; this.stepAcc = 0;
    this.frozen = false;
    this.speed = 0;
    this.distance = 0; this.idle = 0;
    camera.rotation.order = 'YXZ';
  }

  spawn({ x, z, yaw = 0, pitch = 0 }) {
    this.pos.x = x; this.pos.z = z; this.yaw = yaw * Math.PI / 180; this.pitch = pitch; this.crouching = false; this.eye = STAND;
    this.apply(0);
  }

  lookAt(x, y, z, t = 1) {
    // Smoothly orient toward a world point (used by scripted moments; respects reduced motion by snapping).
    const dx = x - this.pos.x, dz = z - this.pos.z, dy = y - this.eye;
    const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
    let dyaw = ((yaw - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.yaw += dyaw * t; this.pitch += (pitch - this.pitch) * t;
  }

  blocked(x, z, eyeTop) {
    for (const c of this.world.colliders) {
      if (!c.enabled) continue;
      if (c.maxY < 0.35) continue; // low things are stepped over
      if (c.minY > eyeTop) continue; // overhead things are ducked under
      if (x + R > c.minX && x - R < c.maxX && z + R > c.minZ && z - R < c.maxZ) return true;
    }
    return false;
  }

  update(dt) {
    const inp = this.input;
    const frozen = this.frozen || this.choiceLock;
    if (!frozen) {
      const look = inp.consumeLook();
      this.yaw -= look.x; this.pitch = clamp(this.pitch - look.y, -1.35, 1.35);
    } else inp.consumeLook();

    if (inp.wasPressed('crouch') && !frozen) {
      if (this.crouching && this.blocked(this.pos.x, this.pos.z, STAND + 0.1)) { /* cannot stand here */ }
      else this.crouching = !this.crouching;
    }
    const targetEye = this.crouching ? CROUCH : STAND;
    this.eye = damp(this.eye, targetEye, 10, dt);

    let mx = frozen ? 0 : inp.move.x, my = frozen ? 0 : inp.move.y;
    const running = inp.running && !this.crouching && my < 0;
    const max = this.crouching ? 1.3 : running ? 4.3 : 2.4;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const vx = (mx * cos + my * sin) * max, vz = (-mx * sin + my * cos) * max;
    const top = this.eye + 0.1;
    const nx = this.pos.x + vx * dt, nz = this.pos.z + vz * dt;
    // Axis-separated resolution gives natural sliding along walls.
    if (!this.blocked(nx, this.pos.z, top)) this.pos.x = nx;
    if (!this.blocked(this.pos.x, nz, top)) this.pos.z = nz;
    const moved = Math.hypot(vx, vz) * dt;
    this.speed = moved / Math.max(dt, 1e-4);
    this.distance += moved;
    this.idle = moved > 0.001 ? 0 : this.idle + dt;
    if (moved > 0.001) {
      this.stepAcc += moved;
      const stride = running ? 0.85 : this.crouching ? 0.55 : 0.7;
      if (this.stepAcc > stride) { this.stepAcc = 0; bus.emit('sfx', { name: 'step', run: running, crouch: this.crouching }); }
      this.bob += moved * (running ? 3.2 : 3.8);
    }
    this.apply(dt);
  }

  apply() {
    const reduce = document.documentElement.classList.contains('reduced-motion');
    const bobY = reduce ? 0 : Math.sin(this.bob * 2) * 0.03 * Math.min(1, this.speed / 2);
    const bobX = reduce ? 0 : Math.cos(this.bob) * 0.015 * Math.min(1, this.speed / 2);
    this.camera.position.set(this.pos.x + bobX * Math.cos(this.yaw), this.eye + bobY, this.pos.z - bobX * Math.sin(this.yaw));
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  forward() { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; }
}
