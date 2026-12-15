// Visual hints. Instead of a paragraph of text, a hint marks the thing itself: a marker floats
// over it (icon, short name, distance), an arrow at the screen edge points the way when it is
// off-screen or behind you, and the object pulses in the world. Logic hints show a small picture.
import * as THREE from '../../vendor/three.module.js';

const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const ICONS = {
  hand: svg('<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10"/><path d="M12 10V4.5a1.5 1.5 0 0 1 3 0V10"/><path d="M15 10V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 14.5a1.6 1.6 0 0 1 2.6-1.8L9 15V11"/>'),
  eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  door: svg('<path d="M5 21V4a1 1 0 0 1 1-1h9v18"/><path d="M15 3l4 2v16"/><circle cx="12" cy="12" r="0.6" fill="currentColor"/><path d="M3 21h18"/>'),
  walk: svg('<path d="M12 2l3 7h-6z" fill="currentColor"/><circle cx="12" cy="16" r="5"/><circle cx="12" cy="16" r="1.4" fill="currentColor"/>'),
  read: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 15h7M9 18h4"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="16" r="1.3" fill="currentColor"/>'),
  card: svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>'),
  lift: svg('<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M12 3v18"/><path d="M8 9l-1.5 2h3zM16 11l1.5-2h-3z" fill="currentColor"/>'),
};

// Die face (pips) for picture hints.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = (n, x, y, s = 30) => {
  const p = PIPS[n].map((i) => `<circle cx="${x + (i % 3 + 0.5) * s / 3}" cy="${y + (Math.floor(i / 3) + 0.5) * s / 3}" r="${s * 0.07}" fill="currentColor"/>`).join('');
  return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.18}" fill="none" stroke="currentColor" stroke-width="1.5"/>${p}`;
};
const text = (x, y, t, size = 14, anchor = 'middle') => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="currentColor" font-family="ui-monospace, Menlo, monospace">${t}</text>`;
export const PICTURES = {
  // Opposite faces of a die always add up to seven.
  'dice-opposite': () => `<svg viewBox="0 0 300 78" role="img" aria-label="Opposite faces of a die add up to seven: 1 and 6, 2 and 5, 3 and 4">
    ${[[1, 6], [2, 5], [3, 4]].map(([a, b], i) => { const x = 8 + i * 98; return die(a, x, 10) + text(x + 41, 31, '+', 16) + die(b, x + 52, 10) + text(x + 41, 68, '= 7', 13); }).join('')}</svg>`,
  // Where the three Sunday rolls are written: mess hall page, laundry page, ORIEL's meal log.
  'dice-places': () => `<svg viewBox="0 0 300 92" role="img" aria-label="The three rolls are written on a page in the mess hall, a page in the laundry, and the meal log screen">
    <g transform="translate(22 8) scale(1.6)">${ICONS.read.replace(/<\/?svg[^>]*>/g, '')}</g>${text(41, 70, 'BREAKFAST', 11)}${text(41, 85, 'mess hall', 10)}
    <g transform="translate(131 8) scale(1.6)"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M7 6h2"/></g>${text(150, 70, 'LUNCH', 11)}${text(150, 85, 'laundry', 10)}
    <g transform="translate(240 8) scale(1.6)"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4M6 8h8M6 11h6"/></g>${text(259, 70, 'DINNER', 11)}${text(259, 85, 'meal log', 10)}
  </svg>`.replace(/<g transform/g, '<g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" transform'),
  // Each roll becomes its opposite face.
  'dice-answer': () => `<svg viewBox="0 0 300 70" role="img" aria-label="Breakfast 5 becomes 2, lunch 2 becomes 5, dinner 6 becomes 1">
    ${[[5, 2], [2, 5], [6, 1]].map(([a, b], i) => { const x = 10 + i * 98; return die(a, x, 8, 26) + text(x + 41, 27, '→', 15) + die(b, x + 54, 8, 26) + text(x + 41, 60, ['BREAKFAST', 'LUNCH', 'DINNER'][i], 9); }).join('')}</svg>`,
  // Seven minus each Sunday roll.
  'dice-subtract': () => `<svg viewBox="0 0 300 78" role="img" aria-label="Seven minus each roll gives the combination">
    ${text(36, 31, '7 −', 18)}${die(5, 62, 10)}${text(110, 31, '→', 18)}${die(2, 128, 10)}${text(150, 68, 'one per meal', 11)}${text(214, 31, '× 3', 16)}</svg>`,
};

export class Beacons {
  constructor(game) {
    this.g = game;
    this.layer = document.createElement('div'); this.layer.id = 'beacons'; this.layer.setAttribute('aria-hidden', 'true');
    this.pic = document.createElement('div'); this.pic.id = 'hint-pic'; this.pic.setAttribute('role', 'img');
    const hud = document.getElementById('hud'); hud.appendChild(this.layer); hud.appendChild(this.pic);
    this.items = []; this.until = 0; this.v = new THREE.Vector3();
  }

  /** Show a visual hint. targets: prop/door/trigger/room ids or {x, y, z} points. */
  show({ targets = [], label = '', icon = 'walk', picture = null, ms = 16000 }) {
    this.clear();
    for (const t of targets) {
      const pos = this.#resolve(t); if (!pos) continue;
      const el = document.createElement('div'); el.className = 'beacon';
      el.innerHTML = `<div class="b-arrow"></div><div class="b-icon">${ICONS[icon] || ICONS.walk}</div><div class="b-label">${label}</div><div class="b-dist"></div>`;
      this.layer.appendChild(el);
      this.items.push({ pos, el });
      this.g.world.pulse?.(pos, ms);
    }
    if (picture && PICTURES[picture]) {
      this.pic.innerHTML = PICTURES[picture](); this.pic.classList.add('is-on');
      clearTimeout(this.picT); this.picT = setTimeout(() => this.pic.classList.remove('is-on'), ms);
    }
    this.until = performance.now() + ms;
    // Spoken/aria fallback for screen readers: the short label only.
    if (label) this.g.hud?.announce?.(`Hint: ${label}`);
  }

  clear() { for (const it of this.items) it.el.remove(); this.items = []; this.pic.classList.remove('is-on'); this.g.world?.clearPulses?.(); }

  update() {
    if (!this.items.length) return;
    const g = this.g, cam = g.renderer.camera;
    const hidden = g.mode !== 'playing' || g.screens?.open;
    this.layer.classList.toggle('is-hidden', !!hidden);
    if (performance.now() > this.until) { this.clear(); return; }
    if (hidden) return;
    const W = this.layer.clientWidth, H = this.layer.clientHeight, m = 46;
    for (const it of this.items) {
      const d = cam.position.distanceTo(it.pos);
      if (d < 1.4) { it.el.classList.add('is-near'); } else it.el.classList.remove('is-near');
      it.el.querySelector('.b-dist').textContent = `${Math.max(1, Math.round(d))} m`;
      const v = this.v.copy(it.pos).project(cam);
      const behind = v.z > 1;
      let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
      const on = !behind && x > m && x < W - m && y > m && y < H - m;
      it.el.classList.toggle('is-edge', !on);
      if (!on) {
        // Point from the screen centre towards the target and pin the marker to the edge.
        let dx = x - W / 2, dy = y - H / 2;
        if (behind) { dx = -dx; dy = -dy; if (Math.abs(dx) < 1 && Math.abs(dy) < 1) dy = 1; }
        const s = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
        x = W / 2 + dx * s; y = H / 2 + dy * s;
        // On touch screens keep edge markers above the joystick and buttons.
        if (this.g.renderer.touch) y = Math.min(y, H * 0.55);
        it.el.querySelector('.b-arrow').style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      }
      it.el.style.transform = `translate(${x}px, ${y}px)`;
    }
  }

  #resolve(t) {
    if (t && typeof t === 'object') return new THREE.Vector3(t.x, t.y ?? 1.2, t.z);
    const w = this.g.world;
    const prop = w.props?.get(t);
    if (prop?.group) {
      const box = new THREE.Box3().setFromObject(prop.group);
      if (!box.isEmpty()) { const c = box.getCenter(new THREE.Vector3()); c.y = Math.min(box.max.y + 0.25, 2.6); return c; }
    }
    const door = w.doors?.get(t);
    if (door) return door.group.position.clone().setY(1.9);
    const tr = w.level?.triggers?.find((x) => x.id === t);
    if (tr) return new THREE.Vector3(tr.x, 1.0, tr.z);
    const room = w.level?.rooms?.find((x) => x.id === t);
    if (room) return new THREE.Vector3(room.x, 1.4, room.z);
    return null;
  }
}
