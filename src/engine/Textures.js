// Procedural texture library. Every surface is drawn at runtime: no image downloads, works offline.
// Each painter draws a colour map and (optionally) a height map; from the height we derive a
// normal map (surface relief that reacts to light) and a roughness map (where it shines).
import * as THREE from '../../vendor/three.module.js';
import { seeded } from '../utils/math.js';

const cache = new Map();
let SIZE = 512;
/** 256 on low quality (memory/upload time), 512 otherwise. Call before the first level loads. */
export function setTextureSize(n) { SIZE = n; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function noise(ctx, w, h, amt, rnd) {
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(img, 0, 0);
}
// Soft blotches drawn with radial gradients: stains, damp patches, grime.
function blotches(ctx, w, h, r, n, rgb, maxA, maxR) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = (0.3 + r() * 0.7) * maxR;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${rgb},${maxA * (0.4 + r() * 0.6)})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}
// Vertical grime streaks running down from seams and the top edge.
function streaks(ctx, w, h, r, n, a = 0.12) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, len = h * (0.15 + r() * 0.6), y = r() < 0.6 ? 0 : r() * h * 0.7, wd = 1 + r() * 4 * (w / 256);
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, `rgba(10,8,6,${a * (0.5 + r())})`); g.addColorStop(1, 'rgba(10,8,6,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, wd, len);
  }
}
// Thin bright scratches (worn metal).
function scratches(ctx, w, h, r, n, a = 0.18) {
  ctx.lineWidth = Math.max(1, w / 512);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, ang = r() * Math.PI, len = (4 + r() * 30) * (w / 256);
    ctx.strokeStyle = `rgba(220,230,235,${a * r()})`;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
  }
}
function cracks(ctx, w, h, r, n) {
  ctx.lineWidth = Math.max(1, w / 400);
  for (let i = 0; i < n; i++) {
    let x = r() * w, y = r() * h; ctx.strokeStyle = `rgba(0,0,0,${0.25 + r() * 0.3})`; ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 6 + r() * 8; k++) { x += (r() - 0.5) * 22 * (w / 256); y += (r() - 0.5) * 22 * (w / 256); ctx.lineTo(x, y); }
    ctx.stroke();
  }
}

// Painters: (colour ctx, height ctx, w, h, rnd, k = scale factor vs. 256 px). Height: 128 = flat,
// darker = recessed, lighter = raised. A painter that leaves height untouched gets one derived
// from the colour's brightness.
const painters = {
  panel(c, H, w, h, r, k) { // wall panels: seams, rivets, kick plate, grime
    c.fillStyle = '#4c555b'; c.fillRect(0, 0, w, h);
    blotches(c, w, h, r, 14, '255,255,255', 0.05, w * 0.3); blotches(c, w, h, r, 10, '0,0,0', 0.12, w * 0.25);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(0.7, 'rgba(0,0,0,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#323a3f'; c.fillRect(0, h * 0.72, w, h * 0.28);                     // kick plate
    streaks(c, w, h, r, 26, 0.14); scratches(c, w, h * 0.72, r, 40, 0.12);
    // seams (colour + recessed height)
    c.strokeStyle = '#1d2226'; H.strokeStyle = '#303030'; c.lineWidth = H.lineWidth = 3 * k;
    for (const ctx of [c, H]) {
      for (let x = 0; x <= w; x += w / 2) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(0, h * 0.72); ctx.lineTo(w, h * 0.72); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(w, 1); ctx.stroke();
    }
    // panel faces slightly raised with a bevel
    H.fillStyle = '#909090'; for (let x = 0; x < w; x += w / 2) { H.fillRect(x + 4 * k, 4 * k, w / 2 - 8 * k, h * 0.72 - 8 * k); }
    // rivets: dark ring in colour, raised dome in height
    for (let x = 12 * k; x < w; x += w / 2) for (const y of [10 * k, h * 0.7, h - 10 * k]) for (const xx of [x, x + w / 2 - 24 * k]) {
      c.fillStyle = '#1f2428'; c.beginPath(); c.arc(xx, y, 3 * k, 0, 7); c.fill();
      c.fillStyle = 'rgba(200,210,215,0.35)'; c.beginPath(); c.arc(xx - k, y - k, 1.2 * k, 0, 7); c.fill();
      const rg = H.createRadialGradient(xx, y, 0, xx, y, 3.5 * k); rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, '#909090'); H.fillStyle = rg; H.beginPath(); H.arc(xx, y, 3.5 * k, 0, 7); H.fill();
    }
    noise(c, w, h, 16, r);
  },
  concrete(c, H, w, h, r, k) {
    c.fillStyle = '#41464a'; c.fillRect(0, 0, w, h);
    blotches(c, w, h, r, 40, '0,0,0', 0.1, w * 0.18); blotches(c, w, h, r, 30, '255,255,255', 0.05, w * 0.15);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.12})`; const s = (0.5 + r() * 1.5) * k; c.fillRect(r() * w, r() * h, s, s); }  // aggregate
    cracks(c, w, h, r, 3); streaks(c, w, h, r, 10, 0.1);
    c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 2 * k; c.strokeRect(0, 0, w, h);   // form-work joint
    H.strokeStyle = '#404040'; H.lineWidth = 3 * k; H.strokeRect(0, 0, w, h);
    noise(c, w, h, 26, r);
  },
  grate(c, H, w, h, r, k) { // diamond-plate style floor grating with deep slots
    c.fillStyle = '#15191b'; c.fillRect(0, 0, w, h); H.fillStyle = '#202020'; H.fillRect(0, 0, w, h);
    const s = w / 16;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
      const v = 52 + Math.floor(r() * 14);
      c.fillStyle = `rgb(${v},${v + 6},${v + 9})`;
      c.fillRect(x + 1, y + 1, s - 2, s * 0.32); c.fillRect(x + 1, y + s * 0.5, s - 2, s * 0.32);
      c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(x + 1, y + 1, s - 2, 1.2 * k); c.fillRect(x + 1, y + s * 0.5, s - 2, 1.2 * k);
      H.fillStyle = '#c8c8c8'; H.fillRect(x + 1, y + 1, s - 2, s * 0.32); H.fillRect(x + 1, y + s * 0.5, s - 2, s * 0.32);
    }
    blotches(c, w, h, r, 12, '40,28,14', 0.18, w * 0.2);   // rust / oil
    c.strokeStyle = '#0a0c0d'; c.lineWidth = 4 * k; c.strokeRect(0, 0, w, h); H.strokeStyle = '#000'; H.lineWidth = 4 * k; H.strokeRect(0, 0, w, h);
    noise(c, w, h, 20, r);
  },
  tile(c, H, w, h, r, k) { // floor tiles: per-tile tone, grout, wear in the middle
    const n = 4, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 86 + Math.floor((r() - 0.5) * 14); c.fillStyle = `rgb(${v},${v + 6},${v + 10})`; c.fillRect(x * s, y * s, s, s); }
    blotches(c, w, h, r, 16, '0,0,0', 0.1, w * 0.2); scratches(c, w, h, r, 60, 0.1);
    H.fillStyle = '#a0a0a0'; H.fillRect(0, 0, w, h);
    c.strokeStyle = '#33393d'; c.lineWidth = 3 * k; H.strokeStyle = '#303030'; H.lineWidth = 4 * k;
    for (const ctx of [c, H]) for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, h); ctx.moveTo(0, i * s); ctx.lineTo(w, i * s); ctx.stroke(); }
    noise(c, w, h, 14, r);
  },
  ceiling(c, H, w, h, r, k) { // acoustic ceiling tiles with perforations and water stains
    c.fillStyle = '#2e3337'; c.fillRect(0, 0, w, h); H.fillStyle = '#a0a0a0'; H.fillRect(0, 0, w, h);
    blotches(c, w, h, r, 6, '60,45,25', 0.18, w * 0.25);
    c.fillStyle = '#1c2023'; for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h; c.fillRect(x, y, 1.5 * k, 1.5 * k); }
    c.strokeStyle = '#15181a'; c.lineWidth = 4 * k; c.strokeRect(2 * k, 2 * k, w - 4 * k, h - 4 * k);
    H.strokeStyle = '#303030'; H.lineWidth = 6 * k; H.strokeRect(2 * k, 2 * k, w - 4 * k, h - 4 * k);
    noise(c, w, h, 14, r);
  },
  metal(c, H, w, h, r, k) { // brushed steel with scratches
    c.fillStyle = '#6c757b'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { c.fillStyle = `rgba(255,255,255,${r() * 0.07})`; c.fillRect(0, y, w, 1); if (r() < 0.3) { c.fillStyle = `rgba(0,0,0,${r() * 0.06})`; c.fillRect(0, y, w, 1); } }
    blotches(c, w, h, r, 8, '0,0,0', 0.12, w * 0.2); scratches(c, w, h, r, 90, 0.25);
    noise(c, w, h, 10, r);
  },
  darkmetal(c, H, w, h, r, k) {
    c.fillStyle = '#252a2e'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { c.fillStyle = `rgba(255,255,255,${r() * 0.04})`; c.fillRect(0, y, w, 1); }
    blotches(c, w, h, r, 10, '0,0,0', 0.2, w * 0.2); scratches(c, w, h, r, 70, 0.2);
    noise(c, w, h, 8, r);
  },
  wood(c, H, w, h, r, k) { // wood veneer: wavy grain, planks
    c.fillStyle = '#4d3927'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      const tone = r() < 0.5 ? '25,14,4' : '130,95,62', a = 0.06 + r() * 0.1;
      c.strokeStyle = `rgba(${tone},${a})`; c.lineWidth = 1 + r() * 2;
      c.beginPath(); for (let x = 0; x <= w; x += 8) c.lineTo(x, y + Math.sin(x * 0.02 + y * 0.05) * 3 * k); c.stroke();
    }
    for (let i = 0; i < 3; i++) { const x = r() * w, y = r() * h; const g = c.createRadialGradient(x, y, 0, x, y, 9 * k); g.addColorStop(0, 'rgba(30,15,5,0.5)'); g.addColorStop(1, 'rgba(30,15,5,0)'); c.fillStyle = g; c.fillRect(x - 12 * k, y - 12 * k, 24 * k, 24 * k); } // knots
    c.fillStyle = 'rgba(0,0,0,0.5)'; H.fillStyle = '#404040'; for (const x of [0, w / 2]) { c.fillRect(x, 0, 2 * k, h); H.fillRect(x, 0, 2 * k, h); }
    noise(c, w, h, 10, r);
  },
  fabric(c, H, w, h, r, k) { // woven upholstery
    c.fillStyle = '#3c4852'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 2) { c.fillStyle = `rgba(0,0,0,${0.06 + r() * 0.06})`; c.fillRect(i, 0, 1, h); c.fillRect(0, i, w, 1); }
    blotches(c, w, h, r, 8, '0,0,0', 0.15, w * 0.2);
    noise(c, w, h, 12, r);
  },
  frost(c, H, w, h, r, k) {
    c.fillStyle = '#5d6f7a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(220,235,245,${r() * 0.18})`; const s = r() * 10 * k; c.fillRect(r() * w, r() * h, s, s); }
    noise(c, w, h, 18, r);
  },
  hazard(c, H, w, h, r, k) {
    c.fillStyle = '#1b1d1f'; c.fillRect(0, 0, w, h); c.fillStyle = '#9a7428';
    for (let x = -h; x < w; x += 32 * k) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 16 * k, h); c.lineTo(x + 16 * k + h, 0); c.lineTo(x + h, 0); c.fill(); }
    blotches(c, w, h, r, 14, '0,0,0', 0.3, w * 0.15); scratches(c, w, h, r, 60, 0.3);
    noise(c, w, h, 14, r);
  },
  cardboard(c, H, w, h, r, k) { // archive boxes: corrugated card, tape, a stencilled label
    c.fillStyle = '#7a6448'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 3 * k) { c.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`; c.fillRect(x, 0, 1.2 * k, h); }
    blotches(c, w, h, r, 10, '40,25,10', 0.2, w * 0.2); blotches(c, w, h, r, 6, '255,240,210', 0.08, w * 0.2);
    c.fillStyle = 'rgba(200,185,150,0.55)'; c.fillRect(w * 0.44, 0, w * 0.12, h);              // packing tape
    H.fillStyle = '#909090'; H.fillRect(w * 0.44, 0, w * 0.12, h);
    c.fillStyle = 'rgba(225,218,200,0.9)'; c.fillRect(w * 0.12, h * 0.55, w * 0.26, h * 0.2);   // label
    c.fillStyle = 'rgba(30,25,20,0.8)'; for (let i = 0; i < 3; i++) c.fillRect(w * 0.15, h * (0.59 + i * 0.05), w * (0.12 + r() * 0.08), 2 * k);
    c.strokeStyle = 'rgba(30,20,10,0.6)'; c.lineWidth = 3 * k; c.strokeRect(0, 0, w, h); H.strokeStyle = '#505050'; H.lineWidth = 4 * k; H.strokeRect(0, 0, w, h);
    noise(c, w, h, 12, r);
  },
};
// How strongly each surface's relief shows, and its base gloss variation.
const RELIEF = { panel: 2.2, concrete: 1.4, grate: 3.5, tile: 2.0, ceiling: 1.6, metal: 0.8, darkmetal: 0.8, wood: 1.0, fabric: 1.4, frost: 1.0, hazard: 1.0, cardboard: 1.2 };

function finish(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function paint(name) {
  const key = `paint:${name}:${SIZE}`;
  if (cache.has(key)) return cache.get(key);
  const w = SIZE, h = SIZE, k = SIZE / 256;
  const col = canvas(w, h), hgt = canvas(w, h);
  const c = col.getContext('2d', { willReadFrequently: true }), H = hgt.getContext('2d', { willReadFrequently: true });
  H.fillStyle = '#808080'; H.fillRect(0, 0, w, h);
  (painters[name] || painters.concrete)(c, H, w, h, seeded(name.length * 977 + 13), k);
  const out = { col, hgt, c, H };
  cache.set(key, out);
  return out;
}

// Height → normal map (Sobel, wrapping at the edges so it tiles) and roughness map.
function deriveMaps(name) {
  const { c, H } = paint(name);
  const w = SIZE, h = SIZE;
  const hd = H.getImageData(0, 0, w, h).data, cd = c.getImageData(0, 0, w, h).data;
  // Mix painted height with a little colour-derived detail (grain, scratches, aggregate).
  const height = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const lum = (cd[i * 4] * 0.3 + cd[i * 4 + 1] * 0.59 + cd[i * 4 + 2] * 0.11) / 255;
    height[i] = hd[i * 4] / 255 * 0.85 + lum * 0.15;
  }
  const strength = (RELIEF[name] ?? 1.2) * (SIZE / 256);
  const nc = canvas(w, h), nx = nc.getContext('2d'), nimg = nx.createImageData(w, h), nd = nimg.data;
  const rc = canvas(w, h), rx = rc.getContext('2d'), rimg = rx.createImageData(w, h), rd = rimg.data;
  const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let X = -dx * strength, Y = dy * strength, Z = 1; const l = Math.hypot(X, Y, Z); X /= l; Y /= l; Z /= l;
    const i = (y * w + x) * 4;
    nd[i] = (X * 0.5 + 0.5) * 255; nd[i + 1] = (Y * 0.5 + 0.5) * 255; nd[i + 2] = (Z * 0.5 + 0.5) * 255; nd[i + 3] = 255;
    // Roughness: recesses and dark grime are rougher; bright worn spots are smoother.
    const lum = (cd[i] * 0.3 + cd[i + 1] * 0.59 + cd[i + 2] * 0.11) / 255;
    const rough = Math.min(1, Math.max(0.35, 0.95 - (height[y * w + x] - 0.5) * 0.5 - (lum - 0.3) * 0.6));
    rd[i] = rd[i + 1] = rd[i + 2] = rough * 255; rd[i + 3] = 255;
  }
  nx.putImageData(nimg, 0, 0); rx.putImageData(rimg, 0, 0);
  return { nc, rc };
}

export function getTexture(name, repeat = [1, 1]) {
  const key = `${name}:${repeat.join('x')}:${SIZE}`;
  if (cache.has(key)) return cache.get(key);
  const t = finish(paint(name).col, repeat);
  cache.set(key, t);
  return t;
}

/** Colour + normal + roughness maps for a surface (the last two only on medium/high quality). */
export function getMaps(name, { relief = true } = {}) {
  const map = getTexture(name);
  if (!relief) return { map };
  const key = `maps:${name}:${SIZE}`;
  if (!cache.has(key)) {
    const { nc, rc } = deriveMaps(name);
    cache.set(key, { normalMap: finish(nc, [1, 1], false), roughnessMap: finish(rc, [1, 1], false) });
  }
  return { map, ...cache.get(key) };
}

// Radial glow used for light halos and fake bloom (white; tinted by the material colour).
export function glowTexture() {
  if (cache.has('glow')) return cache.get('glow');
  const s = 128, c = canvas(s, s), x = c.getContext('2d');
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,255,0.55)'); g.addColorStop(0.45, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  cache.set('glow', t); return t;
}

// Gradient used for soft contact shadows where walls meet floors and ceilings (fake ambient occlusion).
export function aoTexture() {
  if (cache.has('ao')) return cache.get('ao');
  const c = canvas(4, 64), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.35, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  cache.set('ao', t); return t;
}

// Light shaft gradient: bright at the source (top), fading to nothing at the floor.
export function shaftTexture() {
  if (cache.has('shaft')) return cache.get('shaft');
  const c = canvas(4, 128), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  cache.set('shaft', t); return t;
}

// Text signage / labels / screens — drawn once per unique string.
export function textTexture(lines, { w = 512, h = 256, bg = '#0c1114', fg = '#8fc2dc', font = 'ui-monospace, Menlo, Consolas, monospace', size = 34, align = 'left', border = true, glow = false } = {}) {
  const key = `txt:${JSON.stringify([lines, w, h, bg, fg, size, align, border])}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(w, h); const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  if (border) { ctx.strokeStyle = fg; ctx.globalAlpha = 0.35; ctx.lineWidth = 3; ctx.strokeRect(6, 6, w - 12, h - 12); ctx.globalAlpha = 1; }
  ctx.fillStyle = fg; ctx.font = `${size}px ${font}`; ctx.textBaseline = 'top'; ctx.textAlign = align;
  if (glow) { ctx.shadowColor = fg; ctx.shadowBlur = 8; }
  const arr = Array.isArray(lines) ? lines : [lines];
  const lh = size * 1.25; const top = (h - arr.length * lh) / 2;
  arr.forEach((ln, i) => ctx.fillText(ln, align === 'center' ? w / 2 : 24, top + i * lh));
  // scanlines
  ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  const t = finish(c, [1, 1]); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, t);
  return t;
}

export function disposeTextTextures() {
  for (const [k, t] of cache) if (k.startsWith('txt:')) { t.dispose(); cache.delete(k); }
}
