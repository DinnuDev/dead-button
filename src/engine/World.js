// World: builds a chapter level from data (rooms, doors, props, lights, triggers) and
// exposes a small API that chapter scripts use. All Three.js objects live here.
import * as THREE from '../../vendor/three.module.js';
import { mat, disposeMaterials } from './Materials.js';
import { textTexture, disposeTextTextures, glowTexture, aoTexture, shaftTexture } from './Textures.js';
import { bus } from '../core/EventBus.js';
import { damp } from '../utils/math.js';

const DEG = Math.PI / 180;

// Box geometry with UVs scaled to world size so tiling textures keep a constant density.
function boxGeo(w, h, d, tile = 1.6) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const idx = f * 4 + i;
    uv.setXY(idx, uv.getX(idx) * dims[f][0] / tile, uv.getY(idx) * dims[f][1] / tile);
  }
  return g;
}
function mesh(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); return o; }
function box(w, h, d, m, x, y, z, tile) { return mesh(boxGeo(w, h, d, tile), m, x, y, z); }
function cyl(rt, rb, h, m, x, y, z, seg = 20) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z); }

export class World {
  constructor(renderer) {
    this.r = renderer;
    this.scene = renderer.scene;
    this.root = null;
    this.colliders = [];
    this.interactables = new Map();
    this.props = new Map();
    this.doors = new Map();
    this.lights = new Map();
    this.triggers = [];
    this.animators = new Set();
    this.time = 0;
  }

  // ---------- lifecycle ----------
  load(level) {
    this.unload();
    this.level = level;
    this.root = new THREE.Group(); this.root.name = `level:${level.id}`;
    this.scene.add(this.root);
    const fog = level.fog || { color: 0x07090b, density: 0.06 };
    this.scene.fog = new THREE.FogExp2(fog.color, fog.density);
    this.scene.background = new THREE.Color(fog.color);
    const hemi = new THREE.HemisphereLight(level.ambient?.sky ?? 0x5d7383, level.ambient?.ground ?? 0x0b0c0d, (level.ambient?.intensity ?? 0.55) * LIGHT_BOOST.ambient);
    this.root.add(hemi); this.hemi = hemi;
    for (const room of level.rooms) this.#buildRoom(room, level);
    this.#buildWalls(level);
    for (const d of level.doors || []) this.#buildDoor(d);
    for (const p of level.props || []) this.addProp(p);
    for (const l of level.lights || []) this.addLight(l);
    this.#fillDarkRooms(level);
    this.triggers = (level.triggers || []).map((t) => ({ ...t, inside: false, fired: false }));
  }

  unload() {
    if (!this.root) return;
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.scene.remove(this.root);
    disposeMaterials(); disposeTextTextures();
    this.root = null; this.colliders = []; this.allProps = []; this.interactables.clear(); this.props.clear(); this.doors.clear(); this.lights.clear();
    this.triggers = []; this.animators.clear(); this.pulses = new Set();
  }

  // ---------- structure ----------
  #buildRoom(room, level) {
    const h = room.h ?? 3.2;
    const floor = mesh(new THREE.PlaneGeometry(room.w, room.d), room.floor || 'grate');
    floor.rotation.x = -Math.PI / 2; floor.position.set(room.x, 0, room.z);
    scaleUV(floor.geometry, room.w / 2, room.d / 2);
    floor.receiveShadow = true;
    const ceil = mesh(new THREE.PlaneGeometry(room.w, room.d), room.ceil || 'ceiling');
    ceil.rotation.x = Math.PI / 2; ceil.position.set(room.x, h, room.z);
    scaleUV(ceil.geometry, room.w / 2, room.d / 2);
    this.root.add(floor, ceil);
    this.#contactShadows(room, h);
    // Ceiling light strips (emissive, cheap) every ~3m unless disabled
    if (room.strips !== false) {
      const n = Math.max(1, Math.round(room.d / 3.5));
      for (let i = 0; i < n; i++) {
        const z = room.z - room.d / 2 + (i + 0.5) * (room.d / n);
        const strip = box(Math.min(1.6, room.w * 0.4), 0.05, 0.18, room.stripColor || 'glowWhite', room.x, h - 0.03, z);
        strip.userData.strip = room.id;
        this.root.add(strip);
      }
    }
  }

  // Hint pulse: a breathing ring on the floor under the target and a soft glow on it.
  pulse(pos, ms = 15000) {
    if (!this.root) return;
    const color = new THREE.Color(0xffb45a);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 40), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.03, pos.z); ring.raycast = noRaycast; ring.renderOrder = 3;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    glow.position.copy(pos).setY(pos.y - 0.25); glow.raycast = noRaycast; glow.renderOrder = 3;
    this.root.add(ring, glow);
    const start = this.time, end = this.time + ms / 1000;
    const anim = () => {
      const t = this.time - start, k = 0.5 + 0.5 * Math.sin(t * 4);
      const fade = Math.min(1, (end - this.time) / 1.5);
      ring.scale.setScalar(1 + 0.35 * k); ring.material.opacity = (0.35 + 0.45 * (1 - k)) * fade;
      glow.scale.setScalar(0.8 + 0.4 * k); glow.material.opacity = (0.25 + 0.3 * k) * fade;
      if (this.time >= end) this.#endPulse(rec);
    };
    const rec = { ring, glow, anim };
    (this.pulses ||= new Set()).add(rec); this.animators.add(anim);
  }
  #endPulse(rec) { this.animators.delete(rec.anim); rec.ring.removeFromParent(); rec.glow.removeFromParent(); rec.ring.geometry.dispose(); rec.ring.material.dispose(); rec.glow.material.dispose(); this.pulses.delete(rec); }
  clearPulses() { for (const rec of [...(this.pulses || [])]) this.#endPulse(rec); }

  // Rooms the level left without any light get a soft ceiling fill light, within a budget so phones
  // keep their frame rate (every real light adds cost to every pixel).
  #fillDarkRooms(level) {
    const budget = this.r.quality === 'low' ? 2 : (this.r.touch ? 3 : 6);
    let added = 0;
    for (const r of level.rooms) {
      if (added >= budget || r.sealed || r.dark) continue;
      const inside = (level.lights || []).filter((l) => Math.abs(l.x - r.x) <= r.w / 2 && Math.abs(l.z - r.z) <= r.d / 2);
      // Big rooms with a single light get a second one on desktops (phones: unlit rooms only).
      if (inside.length && (this.r.touch || this.r.quality === 'low' || inside.length > 1 || r.w * r.d < 30)) continue;
      if (inside.length) {   // place it on the far side of the room from the existing light
        const l0 = inside[0], h2 = r.h ?? 3;
        const fx = r.w >= r.d ? r.x + Math.sign(r.x - l0.x || 1) * r.w / 4 : r.x, fz = r.w >= r.d ? r.z : r.z + Math.sign(r.z - l0.z || 1) * r.d / 4;
        this.addLight({ x: fx, y: h2 - 0.15, z: fz, color: l0.color ?? 0xc9d4da, intensity: (l0.intensity ?? 6) * 0.45, distance: Math.max(r.w, r.d), shaft: false, on: l0.on });
        added++; continue;
      }
      const h = r.h ?? 3;
      this.addLight({ x: r.x, y: h - 0.15, z: r.z, color: r.fillColor ?? 0xc9d4da, intensity: 1.6 + r.w * r.d * 0.06, distance: Math.max(r.w, r.d) * 1.5, shaft: false });
      added++;
    }
  }

  // Dark gradients where walls meet the floor and ceiling: cheap ambient occlusion that grounds the
  // room. Thin transparent strips, a few per room, so they cost almost nothing on phones.
  #contactShadows(room, h) {
    const tex = aoTexture();
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, fog: true, color: 0x000000 });
    const m2 = m.clone(); m2.opacity = 0.45;
    const x0 = room.x - room.w / 2, x1 = room.x + room.w / 2, z0 = room.z - room.d / 2, z1 = room.z + room.d / 2;
    const W = 0.55;   // width of the shadow band
    const edges = [[room.x, z0, room.w, 0], [room.x, z1, room.w, Math.PI], [x0, room.z, room.d, -Math.PI / 2], [x1, room.z, room.d, Math.PI / 2]];
    for (const [cx, cz, len, rot] of edges) {
      for (const [y, mm, up] of [[0.004, m, true], [h - 0.004, m2, false]]) {
        const g = new THREE.PlaneGeometry(len, W);
        const q = new THREE.Mesh(g, mm);
        q.rotation.set(up ? -Math.PI / 2 : Math.PI / 2, 0, 0); q.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), rot);
        // the gradient's dark edge (v = 1) sits against the wall
        const inward = new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot));
        q.position.set(cx + inward.x * W / 2, y, cz + inward.z * W / 2);
        if (!up) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
        q.renderOrder = 1; q.raycast = noRaycast;
        this.root.add(q);
      }
    }
  }

  #buildWalls(level) {
    const segs = new Map(); // dedupe coincident edges
    const doors = level.doors || [];
    const openings = level.openings || [];
    for (const r of level.rooms) {
      const h = r.h ?? 3.2;
      const x0 = r.x - r.w / 2, x1 = r.x + r.w / 2, z0 = r.z - r.d / 2, z1 = r.z + r.d / 2;
      const edges = [
        { axis: 'x', fixed: z0, a: x0, b: x1 }, { axis: 'x', fixed: z1, a: x0, b: x1 },
        { axis: 'z', fixed: x0, a: z0, b: z1 }, { axis: 'z', fixed: x1, a: z0, b: z1 },
      ];
      for (const e of edges) {
        const gaps = [...doors, ...openings].filter((d) => d.dir === e.axis && Math.abs((e.axis === 'x' ? d.z : d.x) - e.fixed) < 0.06)
          .map((d) => { const c = e.axis === 'x' ? d.x : d.z; const w = d.w ?? 1.3; return { a: c - w / 2, b: c + w / 2, top: d.h ?? 2.4, sill: d.sill ?? 0 }; })
          .filter((g) => g.b > e.a && g.a < e.b).sort((p, q) => p.a - q.a);
        let cur = e.a;
        const pieces = [];
        for (const g of gaps) { if (g.a > cur) pieces.push([cur, g.a, 0, h]); pieces.push([g.a, g.b, g.top, h]); if (g.sill) pieces.push([g.a, g.b, 0, g.sill]); cur = Math.max(cur, g.b); }
        if (cur < e.b) pieces.push([cur, e.b, 0, h]);
        for (const [a, b, y0, y1] of pieces) {
          if (b - a < 0.01 || y1 - y0 < 0.01) continue;
          const key = `${e.axis}:${e.fixed.toFixed(2)}:${a.toFixed(2)}:${b.toFixed(2)}:${y0}`;
          if (segs.has(key)) continue;
          segs.set(key, true);
          const len = b - a, c = (a + b) / 2, hh = y1 - y0;
          const w = e.axis === 'x' ? len : 0.2, d = e.axis === 'x' ? 0.2 : len;
          const x = e.axis === 'x' ? c : e.fixed, z = e.axis === 'x' ? e.fixed : c;
          const wall = box(w, hh, d, r.wall || 'panel', x, y0 + hh / 2, z, 2.4);
          wall.receiveShadow = true; wall.castShadow = false;
          this.root.add(wall);
          if (y0 === 0) this.colliders.push(aabb(x, z, w, d, 0, hh));
        }
      }
    }
  }

  #buildDoor(d) {
    const w = d.w ?? 1.3, h = d.h ?? 2.4;
    const g = new THREE.Group(); g.position.set(d.x, 0, d.z); if (d.dir === 'z') g.rotation.y = Math.PI / 2;
    const frameM = 'darkmetal';
    g.add(box(0.12, h, 0.3, frameM, -w / 2 - 0.06, h / 2, 0), box(0.12, h, 0.3, frameM, w / 2 + 0.06, h / 2, 0), box(w + 0.24, 0.14, 0.3, frameM, 0, h + 0.07, 0));
    const left = box(w / 2, h, 0.08, 'metal', -w / 4, h / 2, 0, 1.2), right = box(w / 2, h, 0.08, 'metal', w / 4, h / 2, 0, 1.2);
    g.add(left, right);
    const lamp = box(0.5, 0.06, 0.32, d.locked ? 'glowRed' : 'glowCold', 0, h + 0.18, 0);
    g.add(lamp);
    let sign;
    if (d.label) {
      sign = mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshBasicMaterial({ map: textTexture(d.label, { w: 512, h: 128, size: 52, align: 'center', fg: '#c9d3da', bg: '#111518' }) }));
      sign.position.set(0, h + 0.42, 0.16); g.add(sign);
      const back = sign.clone(); back.rotation.y = Math.PI; back.position.z = -0.16; g.add(back);
    }
    this.root.add(g);
    const col = aabb(d.x, d.z, d.dir === 'x' ? w : 0.2, d.dir === 'x' ? 0.2 : w, 0, h);
    this.colliders.push(col);
    const rec = { data: d, group: g, left, right, lamp, w, open: 0, target: 0, locked: !!d.locked, collider: col };
    this.doors.set(d.id, rec);
    this.#registerInteract(d.id, g, { kind: 'door', prompt: d.prompt || (d.label ? `Open — ${d.label}` : 'Open door'), enabled: d.interactive !== false });
    this.animators.add((dt) => {
      rec.open = damp(rec.open, rec.target, 4.5, dt);
      left.position.x = -w / 4 - rec.open * (w / 2 - 0.04);
      right.position.x = w / 4 + rec.open * (w / 2 - 0.04);
      col.enabled = rec.open < 0.6;
    });
  }

  // ---------- doors ----------
  openDoor(id, silent = false) { const d = this.doors.get(id); if (!d || d.target === 1) return; d.locked = false; d.target = 1; d.lamp.material = mat('glowCold'); this.setInteractable(id, false); if (!silent) bus.emit('sfx', { name: 'door', pos: d.group.position }); }
  closeDoor(id) { const d = this.doors.get(id); if (!d || d.target === 0) return; d.target = 0; this.setInteractable(id, true); bus.emit('sfx', { name: 'door', pos: d.group.position }); }
  lockDoor(id) { const d = this.doors.get(id); if (!d) return; d.locked = true; d.lamp.material = mat('glowRed'); this.closeDoor(id); }
  unlockDoor(id) { const d = this.doors.get(id); if (!d) return; d.locked = false; d.lamp.material = mat('glowCold'); bus.emit('sfx', { name: 'unlock', pos: d.group.position }); }
  isDoorLocked(id) { return this.doors.get(id)?.locked; }
  isDoorOpen(id) { return (this.doors.get(id)?.target || 0) > 0.5; }

  // ---------- lights ----------
  addLight(l) {
    const light = new THREE.PointLight(l.color ?? 0xbfd6e6, (l.intensity ?? 6) * LIGHT_BOOST.intensity, (l.distance ?? 9) * LIGHT_BOOST.distance, l.decay ?? 1.6);
    light.position.set(l.x, l.y ?? 2.9, l.z);
    if (l.shadow && this.r.shadows) {
      light.castShadow = true;
      light.shadow.mapSize.set(this.r.quality === 'high' ? 1024 : 512, this.r.quality === 'high' ? 1024 : 512);
      light.shadow.bias = -0.0015; light.shadow.normalBias = 0.02; light.shadow.radius = 4;
    }
    this.root.add(light);
    const rec = { data: l, light, base: light.intensity, flicker: l.flicker || 0, on: l.on !== false };
    if (!rec.on) light.intensity = 0;
    if (l.id) this.lights.set(l.id, rec);
    // Visible light: a soft halo at the source (fake bloom) and, under ceiling lights on
    // medium/high quality, a faint shaft of light through the haze.
    const fx = [];
    if (l.halo !== false) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: light.color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
      const size = 0.7 + Math.min(1.6, (l.distance ?? 9) * 0.09);
      halo.scale.set(size, size, 1); halo.position.set(l.x, (l.y ?? 2.9) - 0.1, l.z); halo.renderOrder = 2; halo.raycast = noRaycast;
      this.root.add(halo); fx.push([halo.material, 0.55]);
    }
    // A ceiling fixture you can see: dark housing with a diffuser that glows with the light.
    const room = this.level?.rooms?.find((r) => Math.abs(l.x - r.x) <= r.w / 2 && Math.abs(l.z - r.z) <= r.d / 2);
    const ceilingY = room ? (room.h ?? 3) : null;
    if (l.fixture !== false && ceilingY && (l.y ?? 2.9) >= ceilingY - 0.5) {
      const y = ceilingY - 0.065;   // mounted on the ceiling, not floating at the light's height
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.06, 0.34), mat('darkmetal'));
      housing.position.set(l.x, y + 0.03, l.z); housing.raycast = noRaycast; this.root.add(housing);
      const diffuser = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.26), new THREE.MeshBasicMaterial({ color: light.color.clone(), toneMapped: false }));
      diffuser.rotation.x = Math.PI / 2; diffuser.position.set(l.x, y - 0.005, l.z); diffuser.raycast = noRaycast; this.root.add(diffuser);
      const lit = light.color.clone();
      fx.push([{ set opacity(v) { diffuser.material.color.copy(lit).multiplyScalar(0.25 + Math.min(1.6, v * 1.6)); }, color: new THREE.Color() }, 0.7]);
    }
    if (l.shaft !== false && this.r.quality !== 'low' && (l.y ?? 2.9) >= 2.6) {
      const hgt = (l.y ?? 2.9) - 0.05, rad = Math.min(1.6, 0.5 + (l.distance ?? 9) * 0.1);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, rad, hgt, 24, 1, true),
        new THREE.MeshBasicMaterial({ map: shaftTexture(), color: light.color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }));
      shaft.position.set(l.x, hgt / 2, l.z); shaft.renderOrder = 1; shaft.raycast = noRaycast;
      this.root.add(shaft); fx.push([shaft.material, 0.07]);
    }
    this.animators.add(() => {
      if (!rec.on) light.intensity = 0;
      else if (rec.flicker && !this.r.reducedMotion) {
        const n = Math.sin(this.time * 23.1 + l.x) * Math.sin(this.time * 7.3 + l.z);
        light.intensity = rec.base * (n > 0.92 - rec.flicker * 0.4 ? 0.25 : 1);
      } else light.intensity = rec.base;
      const k = Math.min(1.4, light.intensity / 6);   // halo/shaft brightness follows the light
      for (const [m, a] of fx) { m.opacity = a * k; m.color.copy(light.color); }
    });
    return rec;
  }
  setLight(id, { on, intensity, color, flicker } = {}) {
    const rec = this.lights.get(id); if (!rec) return;
    if (on !== undefined) rec.on = on;
    if (intensity !== undefined) rec.base = intensity;
    if (color !== undefined) rec.light.color.set(color);
    if (flicker !== undefined) rec.flicker = flicker;
  }
  setAmbient(intensity, sky) { if (this.hemi) { this.hemi.intensity = intensity * LIGHT_BOOST.ambient; if (sky !== undefined) this.hemi.color.set(sky); } }
  setStrips(on, roomId) { this.root.traverse((o) => { if (o.userData.strip && (!roomId || o.userData.strip === roomId)) o.visible = on; }); }

  // ---------- interactables ----------
  #registerInteract(id, object, { kind, prompt, enabled = true, hold = false }) {
    if (!id) return;
    object.traverse((o) => { o.userData.interactId = id; });
    const pos = new THREE.Vector3(); object.getWorldPosition(pos);
    this.interactables.set(id, { id, object, kind, prompt, enabled, hold, pos });
  }
  setInteractable(id, enabled, prompt) { const it = this.interactables.get(id); if (!it) return; it.enabled = enabled; if (prompt) it.prompt = prompt; }
  setPrompt(id, prompt) { const it = this.interactables.get(id); if (it) it.prompt = prompt; }

  // ---------- props ----------
  addProp(p) {
    const builder = PROPS[p.type];
    if (!builder) { console.warn('Unknown prop', p.type); return null; }
    const g = new THREE.Group();
    g.position.set(p.x, p.y ?? 0, p.z);
    g.rotation.y = (p.rot ?? 0) * DEG;
    const rec = { data: p, group: g, colliders: [], state: p.dead ? 'dead' : 'live', pressT: 0 };
    (this.allProps ||= []).push(rec);   // every prop, named or not (used by tools/check-levels.mjs)
    const out = builder(g, p, rec) || {};
    Object.assign(rec, out, { colliders: [] });
    this.root.add(g);
    if (this.r.shadows) g.traverse((o) => {   // props ground themselves with real shadows
      if (!o.isMesh) return;
      const m = o.material;
      if (m && !m.transparent && !m.isMeshBasicMaterial) { o.castShadow = true; o.receiveShadow = true; }
    });
    g.updateMatrixWorld(true);
    if (out.solid) {
      for (const s of out.solid) { // local [cx, cz, w, d, h]
        const [cx, cz, w, d, h] = s; const ang = g.rotation.y;
        const wx = p.x + cx * Math.cos(ang) + cz * Math.sin(ang), wz = p.z - cx * Math.sin(ang) + cz * Math.cos(ang);
        const c = Math.abs(Math.cos(ang)), sn = Math.abs(Math.sin(ang));
        const col = aabb(wx, wz, w * c + d * sn, w * sn + d * c, p.y ?? 0, (p.y ?? 0) + h);
        this.colliders.push(col); rec.colliders.push(col);
      }
    }
    if (p.id) {
      this.props.set(p.id, rec);
      if (p.interact !== false && (p.prompt || out.prompt)) this.#registerInteract(p.id, out.hit || g, { kind: p.kind || out.kind || p.type, prompt: p.prompt || out.prompt, enabled: p.enabled !== false, hold: !!p.hold });
    }
    if (out.update) this.animators.add((dt) => out.update(dt, this.time));
    return rec;
  }
  get(id) { return this.props.get(id); }
  setVisible(id, v) { const p = this.props.get(id); if (!p) return; p.group.visible = v; for (const c of p.colliders) c.enabled = v; const it = this.interactables.get(id); if (it && !v) it.enabled = false; }
  moveProp(id, x, z, rot) { const p = this.props.get(id); if (!p) return; p.group.position.x = x; p.group.position.z = z; if (rot !== undefined) p.group.rotation.y = rot * DEG; const it = this.interactables.get(id); if (it) p.group.getWorldPosition(it.pos); }
  setScreen(id, lines, opts) { const p = this.props.get(id); if (p?.screen) { p.screen.material.map = textTexture(lines, { w: 512, h: 320, size: 28, ...opts }); p.screen.material.needsUpdate = true; } }
  setButtonState(id, state) { // 'live' | 'dead' | 'pressed'
    const p = this.props.get(id); if (!p?.cap) return;
    p.cap.material = mat(state === 'dead' ? 'buttonDead' : 'button');
    p.state = state;
  }
  pressButtonAnim(id) { const p = this.props.get(id); if (p?.cap) { p.pressT = 0.25; } }

  // ---------- triggers ----------
  checkTriggers(pos) {
    for (const t of this.triggers) {
      const inside = Math.abs(pos.x - t.x) < t.w / 2 && Math.abs(pos.z - t.z) < t.d / 2;
      if (inside && !t.inside && !(t.once && t.fired)) { t.fired = true; bus.emit('trigger', t.id); }
      if (!inside && t.inside) bus.emit('trigger:exit', t.id);
      t.inside = inside;
    }
  }
  resetTrigger(id) { const t = this.triggers.find((x) => x.id === id); if (t) { t.fired = false; t.inside = false; } }

  update(dt) {
    this.time += dt;
    for (const a of this.animators) a(dt);
  }
}

function aabb(x, z, w, d, y0 = 0, y1 = 3) { return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY: y0, maxY: y1, enabled: true }; }
// Indoor lighting levels relative to the level data: brighter base fill, stronger and wider lights.
const LIGHT_BOOST = { ambient: 3.6, intensity: 1.45, distance: 1.4 };
function noRaycast() { /* visual effect only: never blocks the interaction ray */ }
function scaleUV(geo, su, sv) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); }

// ======================================================================
// Prop library. Each builder adds meshes to `g` (local space) and returns
// { solid: [[cx,cz,w,d,h]...], hit, prompt, screen, update }.
// ======================================================================
const PROPS = {
  button(g, p, self) {
    // The red button: steel pedestal, recessed collar, domed cap, soft red light. The game's identity.
    g.add(cyl(0.22, 0.28, 1.0, 'darkmetal', 0, 0.5, 0, 24));
    g.add(cyl(0.3, 0.3, 0.06, 'metal', 0, 1.03, 0, 32));
    g.add(cyl(0.2, 0.22, 0.05, 'black', 0, 1.075, 0, 32));
    const cap = mesh(new THREE.SphereGeometry(0.15, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), p.dead ? 'buttonDead' : 'button', 0, 1.09, 0);
    cap.scale.y = 0.55; g.add(cap);
    const ring = mesh(new THREE.TorusGeometry(0.205, 0.012, 8, 40), 'glowRed', 0, 1.1, 0); ring.rotation.x = Math.PI / 2; g.add(ring);
    const glow = new THREE.PointLight(0xff3b2e, p.dead ? 0 : 2.2, 3.2, 1.8); glow.position.set(0, 1.35, 0); g.add(glow);
    const rec = { solid: [[0, 0, 0.6, 0.6, 1.1]], hit: g, prompt: p.prompt || 'Press', cap, glow, glowBase: 2.2, ring, kind: 'button' };
    rec.update = (dt, t) => {
      const pressed = self.pressT > 0; if (pressed) self.pressT -= dt;
      cap.position.y = 1.09 - (pressed ? 0.035 : 0);
      const live = self.state !== 'dead';
      glow.intensity = live ? self.glowBase * (0.82 + 0.18 * Math.sin(t * 2.2)) * (self.dim ?? 1) : 0;
      ring.visible = live;
    };
    return rec;
  },
  console(g, p) {
    const w = p.w ?? 1.8;
    g.add(box(w, 0.9, 0.7, 'darkmetal', 0, 0.45, 0));
    const top = box(w, 0.06, 0.8, 'metal', 0, 0.93, 0.02); top.rotation.x = -0.12; g.add(top);
    for (let i = 0; i < Math.floor(w * 5); i++) g.add(box(0.05, 0.02, 0.05, i % 3 ? 'glowCold' : 'glowAmber', -w / 2 + 0.15 + i * 0.18, 0.97, 0.22));
    const scr = mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshBasicMaterial({ map: textTexture(p.screen || ['ORIEL // STANDBY'], { w: 512, h: 320, size: 28 }) }));
    scr.position.set(0, 1.32, -0.2); scr.rotation.x = -0.18;
    g.add(box(0.86, 0.56, 0.05, 'black', 0, 1.32, -0.23), scr);
    g.children.at(-2).rotation.x = -0.18;
    return { solid: [[0, 0, w, 0.8, 1]], screen: scr, prompt: p.prompt || 'Use terminal', kind: 'terminal' };
  },
  terminal(g, p) { // wall-mounted terminal
    g.add(box(0.7, 0.55, 0.12, 'darkmetal', 0, 1.45, 0));
    const scr = mesh(new THREE.PlaneGeometry(0.58, 0.4), new THREE.MeshBasicMaterial({ map: textTexture(p.screen || ['> _'], { w: 512, h: 320, size: 30 }) }));
    scr.position.set(0, 1.46, 0.065); g.add(scr);
    g.add(box(0.5, 0.04, 0.2, 'metal', 0, 1.12, 0.06));
    return { solid: [[0, 0, 0.7, 0.3, 2]], screen: scr, prompt: p.prompt || 'Use terminal', kind: 'terminal' };
  },
  desk(g, p) {
    const w = p.w ?? 1.6, d = p.d ?? 0.8;
    g.add(box(w, 0.05, d, p.mat || 'wood', 0, 0.75, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.05, 0.75, 0.05, 'darkmetal', sx * (w / 2 - 0.05), 0.375, sz * (d / 2 - 0.05)));
    return { solid: [[0, 0, w, d, 0.8]] };
  },
  table(g, p) { return PROPS.desk(g, { ...p, mat: p.mat || 'metal' }); },
  chair(g, p) {
    g.add(box(0.48, 0.06, 0.48, 'fabric', 0, 0.48, 0), box(0.48, 0.55, 0.06, 'fabric', 0, 0.78, -0.22));
    g.add(cyl(0.03, 0.03, 0.45, 'darkmetal', 0, 0.23, 0, 8), cyl(0.25, 0.25, 0.03, 'darkmetal', 0, 0.03, 0, 12));
    return { solid: [[0, 0, 0.5, 0.5, 0.9]] };
  },
  bed(g, p) {
    g.add(box(1.0, 0.35, 2.0, 'darkmetal', 0, 0.18, 0), box(0.94, 0.16, 1.94, 'fabric', 0, 0.43, 0), box(0.6, 0.1, 0.35, 'paper', 0, 0.55, -0.75));
    if (p.made === false) { const s = box(0.9, 0.05, 1.1, 'fabric', 0.08, 0.54, 0.35); s.rotation.y = 0.2; g.add(s); }
    return { solid: [[0, 0, 1.0, 2.0, 0.6]] };
  },
  cabinet(g, p) {
    const h = p.h ?? 1.9, w = p.w ?? 0.9;
    g.add(box(w, h, 0.5, p.mat || 'metal', 0, h / 2, 0));
    for (let i = 1; i < 4; i++) g.add(box(w - 0.04, 0.012, 0.01, 'black', 0, (h / 4) * i, 0.255));
    return { solid: [[0, 0, w, 0.5, h]], prompt: p.prompt, kind: 'inspect' };
  },
  locker(g, p) {
    g.add(box(0.5, 1.95, 0.5, p.mat || 'metal', 0, 0.975, 0));
    g.add(box(0.44, 1.85, 0.01, 'darkmetal', 0, 0.975, 0.255));
    for (let i = 0; i < 4; i++) g.add(box(0.3, 0.015, 0.01, 'black', 0, 1.6 + i * 0.05, 0.262));
    if (p.name) { const lab = mesh(new THREE.PlaneGeometry(0.3, 0.08), new THREE.MeshBasicMaterial({ map: textTexture(p.name, { w: 256, h: 64, size: 30, align: 'center', bg: '#d9d2c0', fg: '#2a2622', border: false }) })); lab.position.set(0, 1.45, 0.262); g.add(lab); }
    return { solid: [[0, 0, 0.5, 0.5, 2]], prompt: p.prompt, kind: 'inspect' };
  },
  shelf(g, p) {
    const w = p.w ?? 1.6, h = p.h ?? 2;
    for (const sx of [-1, 1]) g.add(box(0.04, h, 0.4, 'darkmetal', sx * w / 2, h / 2, 0));
    for (let i = 0; i < 5; i++) {
      g.add(box(w, 0.03, 0.4, 'darkmetal', 0, 0.1 + i * (h - 0.2) / 4, 0));
      if (i < 4) for (let j = 0; j < 5; j++) if ((i * 7 + j * 3) % 4) g.add(box(0.22, 0.28, 0.3, j % 2 ? 'cardboard' : 'darkmetal', -w / 2 + 0.2 + j * (w - 0.3) / 5, 0.26 + i * (h - 0.2) / 4, 0));
    }
    return { solid: [[0, 0, w, 0.4, h]] };
  },
  crate(g, p) { const s = p.s ?? 0.8; g.add(box(s, s, s, p.mat || 'darkmetal', 0, s / 2, 0)); return { solid: [[0, 0, s, s, s]] }; },
  column(g, p) { g.add(box(0.5, p.h ?? 3.2, 0.5, 'concrete', 0, (p.h ?? 3.2) / 2, 0)); return { solid: [[0, 0, 0.5, 0.5, 3.2]] }; },
  pipe(g, p) { // horizontal pipe run along local x
    const len = p.len ?? 4; const r = p.r ?? 0.12;
    const m = cyl(r, r, len, p.mat || 'metal', 0, p.h ?? 2.8, 0, 12); m.rotation.z = Math.PI / 2; g.add(m);
    return {};
  },
  vpipe(g, p) { g.add(cyl(p.r ?? 0.1, p.r ?? 0.1, 3.2, p.mat || 'metal', 0, 1.6, 0, 12)); return { solid: [[0, 0, 0.3, 0.3, 3]] }; },
  sign(g, p) {
    const w = p.w ?? 1.4, h = p.h ?? 0.35;
    const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(p.text, { w: 1024, h: Math.round(1024 * h / w), size: p.size ?? 64, align: 'center', fg: p.color || '#c9d3da', bg: p.bg || '#121619', border: p.border ?? false }), transparent: false }));
    m.position.y = p.y0 ?? 2.4; g.add(m);
    return { hit: m };
  },
  screen(g, p) { // wall screen / monitor
    const w = p.w ?? 1.2, h = p.h ?? 0.7;
    g.add(box(w + 0.08, h + 0.08, 0.06, 'black', 0, p.y0 ?? 1.7, 0));
    const scr = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(p.screen || [''], { w: 512, h: Math.round(512 * h / w), size: p.size ?? 26, align: p.align || 'left' }) }));
    scr.position.set(0, p.y0 ?? 1.7, 0.035); g.add(scr);
    return { screen: scr, hit: scr, prompt: p.prompt, kind: p.kind || 'inspect' };
  },
  monitorWall(g, p) {
    const cols = p.cols ?? 4, rows = p.rows ?? 3; const screens = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * 0.66, y = 1.1 + r * 0.45;
      g.add(box(0.62, 0.41, 0.08, 'black', x, y, 0));
      const s = mesh(new THREE.PlaneGeometry(0.56, 0.36), new THREE.MeshBasicMaterial({ map: textTexture(p.feeds?.[r * cols + c] || ['NO SIGNAL'], { w: 256, h: 160, size: 18, align: 'center', fg: '#6f8c9c' }) }));
      s.position.set(x, y, 0.045); g.add(s); screens.push(s);
    }
    return { solid: [[0, 0, cols * 0.66, 0.3, 2.4]], screens, prompt: p.prompt, kind: 'inspect' };
  },
  breaker(g, p) {
    g.add(box(0.9, 1.1, 0.16, 'darkmetal', 0, 1.4, 0));
    for (let i = 0; i < 6; i++) g.add(box(0.08, 0.14, 0.05, i % 2 ? 'glowAmber' : 'black', -0.3 + i * 0.12, 1.5, 0.1));
    g.add(box(0.7, 0.04, 0.02, 'hazard', 0, 1.0, 0.09));
    return { solid: [[0, 0, 0.9, 0.3, 2]], prompt: p.prompt || 'Open breaker panel', kind: 'puzzle' };
  },
  glass(g, p) { // window pane along local x
    const w = p.w ?? 3, h = p.h ?? 1.6;
    const pane = mesh(new THREE.PlaneGeometry(w, h), p.mirror ? 'mirrorGlass' : 'glass'); pane.position.y = (p.y0 ?? 0.9) + h / 2; g.add(pane);
    const back = pane.clone(); back.rotation.y = Math.PI; g.add(back);
    g.add(box(w, 0.08, 0.14, 'darkmetal', 0, p.y0 ?? 0.9, 0), box(w, 0.08, 0.14, 'darkmetal', 0, (p.y0 ?? 0.9) + h, 0));
    return { solid: [[0, 0, w, 0.2, 3]] };
  },
  plant(g, p) {
    g.add(cyl(0.16, 0.12, 0.3, 'plastic', 0, 0.15, 0, 12));
    for (let i = 0; i < 7; i++) { const l = mesh(new THREE.ConeGeometry(0.06, 0.5, 5), 'plant', Math.sin(i * 2.4) * 0.08, 0.5, Math.cos(i * 2.4) * 0.08); l.rotation.z = Math.sin(i) * 0.4; l.rotation.x = Math.cos(i) * 0.4; g.add(l); }
    return { solid: [[0, 0, 0.35, 0.35, 0.8]], prompt: p.prompt, kind: 'inspect' };
  },
  mug(g, p) { g.add(cyl(0.045, 0.04, 0.1, p.mat || 'paper', 0, (p.h ?? 0.78) + 0.05, 0, 14)); return { prompt: p.prompt, kind: 'inspect' }; },
  paper(g, p) { // document lying on a surface (amber = human trace)
    const m = box(0.22, 0.006, 0.3, p.amber === false ? 'paper' : 'amberPaper', 0, (p.h ?? 0.78) + 0.004, 0); m.rotation.y = 0.2; g.add(m);
    const hit = box(0.4, 0.2, 0.45, new THREE.MeshBasicMaterial({ visible: false }), 0, (p.h ?? 0.78) + 0.05, 0); g.add(hit);
    return { hit, prompt: p.prompt || 'Read', kind: 'document' };
  },
  recorder(g, p) {
    const y = p.h ?? 0.78;
    g.add(box(0.28, 0.08, 0.18, 'darkmetal', 0, y + 0.04, 0));
    g.add(cyl(0.04, 0.04, 0.012, 'metal', -0.06, y + 0.085, 0, 12), cyl(0.04, 0.04, 0.012, 'metal', 0.06, y + 0.085, 0, 12));
    const led = box(0.02, 0.012, 0.02, 'glowAmber', 0.11, y + 0.086, 0.06); g.add(led);
    const hit = box(0.45, 0.25, 0.35, new THREE.MeshBasicMaterial({ visible: false }), 0, y + 0.08, 0); g.add(hit);
    return { hit, prompt: p.prompt || 'Play recording', kind: 'recording', update: (dt, t) => { led.visible = Math.sin(t * 4) > 0; } };
  },
  keycard(g, p) {
    const y = p.h ?? 0.78;
    const c = box(0.09, 0.004, 0.055, 'plastic', 0, y + 0.003, 0); c.rotation.y = 0.5; g.add(c);
    g.add(box(0.02, 0.005, 0.05, p.color === 'amber' ? 'glowAmber' : 'glowCold', -0.02, y + 0.005, 0));
    const hit = box(0.3, 0.15, 0.3, new THREE.MeshBasicMaterial({ visible: false }), 0, y + 0.05, 0); g.add(hit);
    return { hit, prompt: p.prompt || 'Take keycard', kind: 'item' };
  },
  item(g, p) { // generic small object
    const y = p.h ?? 0.78;
    g.add(box(p.sx ?? 0.08, p.sy ?? 0.08, p.sz ?? 0.08, p.mat || 'plastic', 0, y + (p.sy ?? 0.08) / 2, 0));
    const hit = box(0.3, 0.2, 0.3, new THREE.MeshBasicMaterial({ visible: false }), 0, y + 0.08, 0); g.add(hit);
    return { hit, prompt: p.prompt || 'Take', kind: 'item' };
  },
  speaker(g, p) {
    g.add(box(0.4, 0.4, 0.06, 'darkmetal', 0, p.y0 ?? 2.6, 0));
    for (let i = 0; i < 5; i++) g.add(box(0.3, 0.02, 0.01, 'black', 0, (p.y0 ?? 2.6) - 0.12 + i * 0.06, 0.035));
    return {};
  },
  camera(g, p) {
    const y = p.y0 ?? 2.85;
    g.add(box(0.08, 0.2, 0.08, 'darkmetal', 0, y, 0));
    const head = box(0.14, 0.12, 0.28, 'plastic', 0, y - 0.12, 0.1); g.add(head);
    const led = box(0.03, 0.03, 0.01, 'glowRed', 0, y - 0.1, 0.25); g.add(led);
    return { update: (dt, t) => { if (p.sweep) head.rotation.y = Math.sin(t * 0.4 + p.x) * 0.6; led.visible = p.off ? false : Math.sin(t * 2) > -0.6; } };
  },
  lamp(g, p) { g.add(cyl(0.02, 0.08, 0.04, 'darkmetal', 0, (p.h ?? 0.78) + 0.02, 0, 10), cyl(0.012, 0.012, 0.35, 'darkmetal', 0, (p.h ?? 0.78) + 0.2, 0, 6), mesh(new THREE.ConeGeometry(0.09, 0.12, 12, 1, true), 'glowAmber', 0, (p.h ?? 0.78) + 0.38, 0)); return {}; },
  cage(g, p) {
    const y = p.h ?? 0.78;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(cyl(0.004, 0.004, 0.36, 'metal', Math.cos(a) * 0.14, y + 0.18, Math.sin(a) * 0.14, 4)); }
    g.add(cyl(0.15, 0.15, 0.02, 'metal', 0, y + 0.01, 0, 16), mesh(new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'metal', 0, y + 0.36, 0));
    const hit = box(0.4, 0.5, 0.4, new THREE.MeshBasicMaterial({ visible: false }), 0, y + 0.2, 0); g.add(hit);
    return { hit, prompt: p.prompt, kind: 'inspect' };
  },
  tank(g, p) { g.add(cyl(0.6, 0.6, 2.4, p.mat || 'metal', 0, 1.2, 0, 20), cyl(0.62, 0.62, 0.1, 'hazard', 0, 1.6, 0, 20)); return { solid: [[0, 0, 1.2, 1.2, 2.4]], prompt: p.prompt, kind: 'inspect' }; },
  valve(g, p) {
    g.add(cyl(0.08, 0.08, 0.6, 'metal', 0, 1.2, 0, 10));
    const wheel = mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 20), p.color === 'amber' ? 'glowAmber' : 'metal', 0, 1.25, 0.12); g.add(wheel);
    return { hit: g, prompt: p.prompt || 'Turn valve', kind: 'puzzle', wheel, solid: [[0, 0, 0.4, 0.4, 1.6]] };
  },
  mannequin(g, p) { // ORIEL's maintenance proxy shell: faceless, jointed, grey
    g.add(box(0.36, 0.55, 0.2, 'skin', 0, 1.2, 0), mesh(new THREE.SphereGeometry(0.12, 12, 10), 'skin', 0, 1.62, 0));
    g.add(box(0.12, 0.8, 0.12, 'skin', -0.1, 0.45, 0), box(0.12, 0.8, 0.12, 'skin', 0.1, 0.45, 0));
    g.add(box(0.09, 0.6, 0.09, 'skin', -0.25, 1.15, 0), box(0.09, 0.6, 0.09, 'skin', 0.25, 1.15, 0));
    g.add(box(0.14, 0.02, 0.01, 'black', 0, 1.64, 0.115));
    return { solid: [[0, 0, 0.5, 0.35, 1.8]], prompt: p.prompt, kind: 'inspect' };
  },
  fan(g, p) {
    const blades = new THREE.Group(); blades.position.set(0, p.y0 ?? 2.6, 0.05);
    for (let i = 0; i < 4; i++) { const b = box(0.5, 0.1, 0.01, 'darkmetal', 0, 0, 0); b.rotation.z = (i * Math.PI) / 2; b.position.set(Math.cos(i * Math.PI / 2) * 0.25, Math.sin(i * Math.PI / 2) * 0.25, 0); b.rotation.z = i * Math.PI / 2; blades.add(b); }
    g.add(box(1.2, 1.2, 0.05, 'darkmetal', 0, p.y0 ?? 2.6, 0), blades);
    return { update: (dt) => { blades.rotation.z += dt * (p.speed ?? 3); } };
  },
  rail(g, p) { const len = p.len ?? 3; g.add(box(len, 0.05, 0.05, 'metal', 0, 1.0, 0)); for (let i = 0; i <= len; i += 1) g.add(box(0.04, 1, 0.04, 'metal', -len / 2 + i, 0.5, 0)); return { solid: [[0, 0, len, 0.15, 1.1]] }; },
  hatch(g, p) { g.add(box(1.0, 0.04, 1.0, 'hazard', 0, 0.02, 0), box(0.8, 0.05, 0.8, 'darkmetal', 0, 0.03, 0)); return { prompt: p.prompt, kind: p.kind || 'inspect' }; },
  marker(g, p) { // tape outline on floor
    const m = mesh(new THREE.PlaneGeometry(p.w ?? 0.6, p.d ?? 1.7), new THREE.MeshBasicMaterial({ color: p.color ?? 0xb8b0a0, transparent: true, opacity: 0.35 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.01; g.add(m); return {};
  },
  frame(g, p) { // photo frame on wall
    g.add(box(0.5, 0.38, 0.03, 'darkmetal', 0, p.y0 ?? 1.6, 0));
    const img = mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshBasicMaterial({ map: textTexture(p.text || [''], { w: 256, h: 192, size: 20, align: 'center', bg: '#2a2620', fg: '#d9a35b', border: false }) }));
    img.position.set(0, p.y0 ?? 1.6, 0.02); g.add(img);
    return { hit: g, prompt: p.prompt, kind: 'inspect' };
  },
  invisible(g, p) { const hit = box(p.w ?? 0.5, p.h ?? 0.5, p.d ?? 0.5, new THREE.MeshBasicMaterial({ visible: false }), 0, p.y0 ?? 1, 0); g.add(hit); return { hit, prompt: p.prompt, kind: p.kind || 'inspect' }; },
};
