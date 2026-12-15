// Level reachability check: catches props or walls that block the way through a level.
//
//   node tools/check-levels.mjs
//
// Builds each level in data/chapters/ with the game's own World code (so collision boxes are
// exactly what the player hits), opens every door, then flood-fills the floor from the spawn
// point using the player's body radius. Reports any room, door side, trigger or interactable the
// player cannot reach. Rooms marked `sealed: true` (seen through glass or a locked door only) are
// skipped. Exits with code 1 if anything is wrong, so it can run before a deploy.
import { register } from 'node:module';
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

// World.js pulls in browser-only texture and material code; swap those for headless stand-ins.
const stubs = {
  'Materials.js': "import * as T from '" + pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '../vendor/three.module.js')).href + "'; export const mat = () => new T.MeshBasicMaterial(); export const disposeMaterials = () => {}; export const setLowQuality = () => {};",
  'Textures.js': 'export const textTexture = () => null; export const disposeTextTextures = () => {}; export const getTexture = () => null; export const getMaps = () => ({}); export const glowTexture = () => null; export const aoTexture = () => null; export const shaftTexture = () => null; export const setTextureSize = () => {};',
  'EventBus.js': 'export const bus = { emit() {}, on() {}, off() {} }; export class EventBus {}',
};
register('data:text/javascript,' + encodeURIComponent(`
const stubs = ${JSON.stringify(stubs)};
export async function resolve(spec, ctx, next) {
  const name = spec.split('/').pop();
  if (stubs[name] && ctx.parentURL && ctx.parentURL.includes('/src/')) return { url: 'data:text/javascript,' + encodeURIComponent(stubs[name]), shortCircuit: true };
  return next(spec, ctx);
}`));

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const THREE = await import(pathToFileURL(join(root, 'vendor/three.module.js')).href);
const { World } = await import(pathToFileURL(join(root, 'src/engine/World.js')).href);

// Must match src/player/Player.js and src/interaction/Interaction.js.
const R = 0.28, STAND_TOP = 1.72, RANGE = 2.3, STEP = 0.05;

let total = 0;
for (const file of readdirSync(join(root, 'data/chapters')).filter((f) => f.endsWith('.js')).sort()) {
  const level = (await import(pathToFileURL(join(root, 'data/chapters', file)).href)).default;
  const world = new World({ scene: new THREE.Scene(), quality: 'low' });
  world.load(level);
  for (const d of world.doors.values()) d.collider.enabled = false;
  const cols = world.colliders.filter((c) => c.enabled && c.maxY >= 0.35 && c.minY <= STAND_TOP);
  const blocked = (x, z) => cols.some((c) => x + R > c.minX && x - R < c.maxX && z + R > c.minZ && z - R < c.maxZ);

  const xs = level.rooms.flatMap((r) => [r.x - r.w / 2, r.x + r.w / 2]);
  const zs = level.rooms.flatMap((r) => [r.z - r.d / 2, r.z + r.d / 2]);
  const X0 = Math.min(...xs), Z0 = Math.min(...zs);
  const NX = Math.ceil((Math.max(...xs) - X0) / STEP) + 1, NZ = Math.ceil((Math.max(...zs) - Z0) / STEP) + 1;
  const idx = (x, z) => { const i = Math.round((x - X0) / STEP), j = Math.round((z - Z0) / STEP); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : i + j * NX; };
  const seen = new Uint8Array(NX * NZ);
  const problems = [];

  if (blocked(level.spawn.x, level.spawn.z)) problems.push('spawn point is inside a collider');
  const start = idx(level.spawn.x, level.spawn.z), stack = [start]; seen[start] = 1;
  while (stack.length) {
    const k = stack.pop(), i = k % NX, j = (k - i) / NX;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + a, nj = j + b, nk = ni + nj * NX;
      if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ || seen[nk] || blocked(X0 + ni * STEP, Z0 + nj * STEP)) continue;
      seen[nk] = 1; stack.push(nk);
    }
  }
  const reach = (x, z) => { const k = idx(x, z); return k >= 0 && seen[k] === 1; };
  const anyIn = (cx, cz, w, d) => { for (let x = cx - w / 2; x <= cx + w / 2; x += STEP) for (let z = cz - d / 2; z <= cz + d / 2; z += STEP) if (reach(x, z)) return true; return false; };
  const nearest = (x, z) => { let best = Infinity; for (let k = 0; k < seen.length; k++) if (seen[k]) best = Math.min(best, Math.hypot(X0 + (k % NX) * STEP - x, Z0 + Math.floor(k / NX) * STEP - z)); return best; };
  const sealed = level.rooms.filter((r) => r.sealed);
  const inSealed = (x, z) => sealed.some((r) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2);

  for (const r of level.rooms) if (!r.sealed && !anyIn(r.x, r.z, r.w, r.d)) problems.push(`room "${r.id}" cannot be reached`);
  for (const d of level.doors || []) {
    const sides = d.dir === 'x' ? [[d.x, d.z - 0.5], [d.x, d.z + 0.5]] : [[d.x - 0.5, d.z], [d.x + 0.5, d.z]];
    for (const [x, z] of sides) if (!inSealed(x, z) && !reach(x, z)) problems.push(`door "${d.id}" is blocked on the side at (${x}, ${z})`);
  }
  // Doorways must be visibly clear, not just passable: no prop may stand in the opening
  // (full width plus the frame) or within 0.9 m in front of or behind it.
  for (const d of level.doors || []) {
    const half = (d.w ?? 1.3) / 2 + 0.15, depth = 0.9;
    const zone = d.dir === 'x' ? { minX: d.x - half, maxX: d.x + half, minZ: d.z - depth, maxZ: d.z + depth } : { minX: d.x - depth, maxX: d.x + depth, minZ: d.z - half, maxZ: d.z + half };
    for (const p of world.allProps || []) for (const c of p.colliders || []) {
      if (c.maxY < 0.1 || c.minY > 2.2) continue;
      if (c.maxX > zone.minX && c.minX < zone.maxX && c.maxZ > zone.minZ && c.minZ < zone.maxZ)
        problems.push(`door "${d.id}": ${p.data.type}${p.data.id ? ` "${p.data.id}"` : ''} at (${p.data.x}, ${p.data.z}) stands in or next to the doorway`);
    }
  }
  for (const t of level.triggers || []) if (!anyIn(t.x, t.z, t.w, t.d)) problems.push(`trigger "${t.id}" cannot be entered`);
  for (const it of world.interactables.values()) {
    if (it.kind === 'door' || inSealed(it.pos.x, it.pos.z)) continue;
    const dist = nearest(it.pos.x, it.pos.z);
    if (dist > RANGE - 0.6) problems.push(`"${it.id}" is out of reach (closest standing spot ${dist.toFixed(2)} m away)`);
  }

  console.log(`${level.id}: ${problems.length ? `${problems.length} problem(s)` : 'ok'}`);
  for (const p of problems) console.log(`  - ${p}`);
  total += problems.length;
}
process.exit(total ? 1 : 0);
