// Procedural texture library. Every surface is drawn at runtime: no image downloads, works offline.
import * as THREE from '../../vendor/three.module.js';
import { seeded } from '../utils/math.js';

const cache = new Map();
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function noise(ctx, w, h, amt, rnd, alpha = 0.08) {
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(img, 0, 0);
}
function finish(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const painters = {
  panel(ctx, w, h, r) { // wall panels: vertical seams, rivets, subtle grime gradient
    ctx.fillStyle = '#4a5258'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#262b2f'; ctx.lineWidth = 3;
    for (let x = 0; x <= w; x += w / 2) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, h * 0.72); ctx.lineTo(w, h * 0.72); ctx.stroke();
    ctx.fillStyle = '#30363a'; ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.fillStyle = '#20252a';
    for (let x = 12; x < w; x += w / 2) for (const y of [10, h * 0.7, h - 10]) { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.arc(x + w / 2 - 24, y, 2.5, 0, 7); ctx.fill(); }
    noise(ctx, w, h, 22, r);
  },
  concrete(ctx, w, h, r) {
    ctx.fillStyle = '#3d4246'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`; const s = r() * 40; ctx.fillRect(r() * w, r() * h, s, s * 0.6); }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(0, 0, w, h);
    noise(ctx, w, h, 30, r);
  },
  grate(ctx, w, h, r) {
    ctx.fillStyle = '#1b1f22'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3b4246';
    const s = w / 16;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { ctx.fillRect(x + 1, y + 1, s - 2, s * 0.32); ctx.fillRect(x + 1, y + s * 0.5, s - 2, s * 0.32); }
    ctx.strokeStyle = '#0d1012'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, w, h);
    noise(ctx, w, h, 26, r);
  },
  tile(ctx, w, h, r) {
    ctx.fillStyle = '#5a6166'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3a4044'; ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.moveTo(0, i * h / 4); ctx.lineTo(w, i * h / 4); ctx.stroke(); }
    noise(ctx, w, h, 18, r);
  },
  ceiling(ctx, w, h, r) {
    ctx.fillStyle = '#2b3034'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1a1e21'; ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#1e2225'; for (let i = 0; i < 40; i++) ctx.fillRect(r() * w, r() * h, 3, 3);
    noise(ctx, w, h, 16, r);
  },
  metal(ctx, w, h, r) {
    ctx.fillStyle = '#6a7278'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { ctx.fillStyle = `rgba(255,255,255,${r() * 0.06})`; ctx.fillRect(0, y, w, 1); }
    noise(ctx, w, h, 14, r);
  },
  darkmetal(ctx, w, h, r) {
    ctx.fillStyle = '#23282c'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { ctx.fillStyle = `rgba(255,255,255,${r() * 0.035})`; ctx.fillRect(0, y, w, 1); }
    noise(ctx, w, h, 10, r);
  },
  wood(ctx, w, h, r) {
    ctx.fillStyle = '#4a3726'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) { ctx.fillStyle = `rgba(${r() < 0.5 ? '20,10,0' : '120,90,60'},${0.08 + r() * 0.1})`; ctx.fillRect(0, y, w, 2); }
    noise(ctx, w, h, 12, r);
  },
  fabric(ctx, w, h, r) {
    ctx.fillStyle = '#3b4650'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 2) { ctx.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.05})`; ctx.fillRect(i, 0, 1, h); ctx.fillRect(0, i, w, 1); }
    noise(ctx, w, h, 14, r);
  },
  frost(ctx, w, h, r) {
    ctx.fillStyle = '#5d6f7a'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(220,235,245,${r() * 0.18})`; const s = r() * 10; ctx.fillRect(r() * w, r() * h, s, s); }
    noise(ctx, w, h, 20, r);
  },
  hazard(ctx, w, h) {
    ctx.fillStyle = '#1b1d1f'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#8a6a2a';
    for (let x = -h; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 16, h); ctx.lineTo(x + 16 + h, 0); ctx.lineTo(x + h, 0); ctx.fill(); }
  },
};

export function getTexture(name, repeat = [1, 1]) {
  const key = `${name}:${repeat.join('x')}`;
  if (cache.has(key)) return cache.get(key);
  const size = name === 'grate' ? 256 : 256;
  const c = canvas(size, size); const ctx = c.getContext('2d');
  (painters[name] || painters.concrete)(ctx, size, size, seeded(name.length * 977 + 13));
  const t = finish(c, repeat);
  cache.set(key, t);
  return t;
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
