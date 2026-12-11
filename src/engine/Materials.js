// Shared material cache. Materials are reused across meshes and disposed with the level.
import * as THREE from '../../vendor/three.module.js';
import { getTexture } from './Textures.js';

const cache = new Map();
let lowQuality = false;
export function setLowQuality(v) { lowQuality = v; }

export function mat(name) {
  if (cache.has(name)) return cache.get(name);
  const S = (o) => (lowQuality ? new THREE.MeshLambertMaterial(stripPBR(o)) : new THREE.MeshStandardMaterial(o));
  let m;
  switch (name) {
    case 'panel': m = S({ map: getTexture('panel'), roughness: 0.8, metalness: 0.2 }); break;
    case 'concrete': m = S({ map: getTexture('concrete'), roughness: 0.95 }); break;
    case 'grate': m = S({ map: getTexture('grate'), roughness: 0.7, metalness: 0.4 }); break;
    case 'tile': m = S({ map: getTexture('tile'), roughness: 0.6 }); break;
    case 'ceiling': m = S({ map: getTexture('ceiling'), roughness: 0.9 }); break;
    case 'metal': m = S({ map: getTexture('metal'), roughness: 0.45, metalness: 0.6 }); break;
    case 'darkmetal': m = S({ map: getTexture('darkmetal'), roughness: 0.55, metalness: 0.5 }); break;
    case 'wood': m = S({ map: getTexture('wood'), roughness: 0.8 }); break;
    case 'fabric': m = S({ map: getTexture('fabric'), roughness: 1 }); break;
    case 'frost': m = S({ map: getTexture('frost'), roughness: 0.4, metalness: 0.1 }); break;
    case 'hazard': m = S({ map: getTexture('hazard'), roughness: 0.8 }); break;
    case 'black': m = S({ color: 0x0c0e10, roughness: 0.6 }); break;
    case 'plastic': m = S({ color: 0x8a9096, roughness: 0.5 }); break;
    case 'paper': m = S({ color: 0xd8d2c4, roughness: 1 }); break;
    case 'amberPaper': m = S({ color: 0xe0c89a, roughness: 1, emissive: 0x3a2808, emissiveIntensity: 0.5 }); break;
    case 'button': m = S({ color: 0xc0281f, roughness: 0.35, emissive: 0xd23a2f, emissiveIntensity: 0.9 }); break;
    case 'buttonDead': m = S({ color: 0x4a1612, roughness: 0.5, emissive: 0x1a0504, emissiveIntensity: 0.3 }); break;
    case 'glowCold': m = new THREE.MeshBasicMaterial({ color: 0x8fc2dc }); break;
    case 'glowWhite': m = new THREE.MeshBasicMaterial({ color: 0xdfe8ee }); break;
    case 'glowRed': m = new THREE.MeshBasicMaterial({ color: 0xff3b2e }); break;
    case 'glowAmber': m = new THREE.MeshBasicMaterial({ color: 0xffb35c }); break;
    case 'glowGreen': m = new THREE.MeshBasicMaterial({ color: 0x8fdca0 }); break;
    case 'glass': m = new THREE.MeshStandardMaterial({ color: 0x1a2a33, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false }); break;
    case 'mirrorGlass': m = new THREE.MeshStandardMaterial({ color: 0x10161a, roughness: 0.08, metalness: 0.9 }); break;
    case 'plant': m = S({ color: 0x3e5a3a, roughness: 0.9 }); break;
    case 'skin': m = S({ color: 0x9a9fa4, roughness: 0.7 }); break; // mannequin shell
    default: m = S({ color: 0x555b60, roughness: 0.8 });
  }
  cache.set(name, m);
  return m;
}
function stripPBR(o) { const { roughness, metalness, ...rest } = o; return rest; }
export function disposeMaterials() { for (const m of cache.values()) m.dispose(); cache.clear(); }
