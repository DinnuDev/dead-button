// Renderer: owns the WebGL context, camera, quality presets and adaptive resolution.
import * as THREE from '../../vendor/three.module.js';
import { settings } from '../settings/Settings.js';
import { setLowQuality } from './Materials.js';

export class Renderer {
  constructor(container) {
    this.container = container;
    const canvas = document.createElement('canvas');
    canvas.id = 'gl';
    const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' }) || canvas.getContext('webgl', { antialias: false });
    if (!gl) throw new Error('WEBGL_UNAVAILABLE');
    this.quality = this.#resolveQuality();
    this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: this.quality === 'high' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = this.quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(canvas);
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.get('fov'), 16 / 9, 0.05, 80);
    this.scene.add(this.camera);
    this.scale = 1;
    this.frameTimes = [];
    setLowQuality(this.quality === 'low');
    this.applySettings();
  }

  #resolveQuality() {
    const q = settings.get('quality');
    if (q !== 'auto') return q;
    const mobile = matchMedia('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    if (mobile && (cores <= 4 || mem <= 3)) return 'low';
    if (mobile) return 'medium';
    return cores >= 8 ? 'high' : 'medium';
  }

  get reducedMotion() { return settings.get('reducedMotion'); }

  applySettings() {
    this.camera.fov = settings.get('fov');
    this.camera.updateProjectionMatrix();
    const b = settings.get('brightness');
    this.renderer.toneMappingExposure = 1.1 * b;
  }

  baseRatio() {
    const dpr = window.devicePixelRatio || 1;
    return this.quality === 'low' ? Math.min(dpr, 1) * 0.75 : this.quality === 'medium' ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
  }

  resize(w, h) {
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(this.baseRatio() * this.scale);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Adaptive resolution: lower internal resolution when frames are slow, recover when fast.
  adapt(dt) {
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    let next = this.scale;
    if (avg > 0.024 && this.scale > 0.55) next = this.scale - 0.1;
    else if (avg < 0.014 && this.scale < 1) next = Math.min(1, this.scale + 0.05);
    if (next !== this.scale) { this.scale = next; this.resize(this.w, this.h); }
    this.fps = Math.round(1 / avg);
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
