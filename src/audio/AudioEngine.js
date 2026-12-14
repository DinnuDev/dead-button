// Procedural audio: everything is synthesised with Web Audio at runtime (no files to load or license).
// Buses: music, sfx, dialogue → master → compressor. Important sounds also emit visual captions.
import { bus } from '../core/EventBus.js';
import { settings } from '../settings/Settings.js';
import { rand } from '../utils/math.js';
import { Music } from './Music.js';

const PROFILES = {
  // hum: mains hum freq; air: noise level; key: drone root (Hz); impacts: seconds between distant impacts; mood: 'cold'|'warm'|'dread'
  menu: { hum: 0, air: 0.05, key: 55, impacts: 0, mood: 'cold' },
  control: { hum: 50, air: 0.06, key: 55, impacts: 38, mood: 'cold' },
  observation: { hum: 60, air: 0.05, key: 61.7, impacts: 30, mood: 'cold' },
  residence: { hum: 50, air: 0.04, key: 49, impacts: 0, mood: 'warm' },
  silent: { hum: 0, air: 0.11, key: 41.2, impacts: 16, mood: 'dread' },
  switchroom: { hum: 60, air: 0.05, key: 46.2, impacts: 26, mood: 'warm' },
  silence: { hum: 0, air: 0.0, key: 0, impacts: 0, mood: 'cold' },
};

export class AudioEngine {
  constructor() {
    this.ctx = null; this.started = false; this.amb = null; this.voices = new Set();
    bus.on('sfx', (e) => this.sfx(e.name, e));
    bus.on('voice', (e) => this.voice(e));
    bus.on('voice:stop', () => this.stopVoices());
    bus.on('settings', () => this.applyVolumes());
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else if (this.started) this.ctx.resume(); });
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  start() {
    if (this.started) { this.ctx?.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -18; this.comp.ratio.value = 4;
    this.master = c.createGain(); this.master.connect(this.comp); this.comp.connect(c.destination);
    this.musicBus = c.createGain(); this.sfxBus = c.createGain(); this.dlgBus = c.createGain(); this.scoreBus = c.createGain();
    for (const b of [this.musicBus, this.sfxBus, this.dlgBus, this.scoreBus]) b.connect(this.master);
    // Shared noise buffer
    const len = c.sampleRate * 2; this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // Short convolution reverb (procedural impulse) for the "concrete underground" feel
    this.verb = c.createConvolver(); this.verb.buffer = this.#impulse(2.4, 2.8);
    this.verbSend = c.createGain(); this.verbSend.gain.value = 0.35; this.verbSend.connect(this.verb); this.verb.connect(this.master);
    this.music = new Music(c, this.scoreBus, this.verbSend);
    this.started = true;
    this.applyVolumes();
  }

  #impulse(sec, decay) {
    const c = this.ctx, len = c.sampleRate * sec, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = (k) => settings.get(k);
    this.master.gain.setTargetAtTime(s('master'), t, 0.05);
    this.musicBus.gain.setTargetAtTime(s('music'), t, 0.05);
    this.sfxBus.gain.setTargetAtTime(s('sfx'), t, 0.05);
    this.dlgBus.gain.setTargetAtTime(s('dialogue'), t, 0.05);
    this.scoreBus.gain.setTargetAtTime(s('score') ?? 0.7, t, 0.05);
  }

  #noise(dur, { type = 'lowpass', freq = 800, q = 1, gain = 0.3, dest = this.sfxBus, attack = 0.005, verb = 0.2, sweep } = {}) {
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest); if (verb) { const v = c.createGain(); v.gain.value = verb; g.connect(v); v.connect(this.verbSend); }
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  #tone(freq, dur, { type = 'sine', gain = 0.2, dest = this.sfxBus, attack = 0.005, at = 0, glide, verb = 0.3 } = {}) {
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); if (verb) { const v = c.createGain(); v.gain.value = verb; g.connect(v); v.connect(this.verbSend); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  sfx(name, e = {}) {
    if (!this.ctx) return;
    switch (name) {
      case 'buttonDown': this.#noise(0.05, { type: 'bandpass', freq: 3200, q: 2, gain: 0.25, verb: 0 }); break;
      case 'button': // signature: mechanical click, sub thump, falling fifth bell
        this.#noise(0.04, { type: 'highpass', freq: 2500, gain: 0.3, verb: 0 });
        this.#tone(70, 0.35, { gain: 0.5, glide: 38, verb: 0.1 });
        this.#tone(440, 1.6, { type: 'sine', gain: 0.09, at: 0.04, verb: 0.6 });
        this.#tone(293.7, 2.2, { type: 'sine', gain: 0.08, at: 0.22, verb: 0.7 });
        caption('[button: low click and a falling chime]'); break;
      case 'buttonLong': this.#tone(110, 1.0, { type: 'triangle', gain: 0.12, glide: 220 }); this.#tone(70, 0.4, { gain: 0.4, glide: 38, at: 0.9 }); break;
      case 'buttonDead': this.#noise(0.05, { type: 'highpass', freq: 2500, gain: 0.3, verb: 0 }); this.#tone(60, 0.12, { gain: 0.2, verb: 0 }); caption('[button: a dead click. nothing.]'); break;
      case 'door': this.#noise(1.1, { type: 'lowpass', freq: 300, sweep: 1200, gain: 0.25 }); this.#tone(55, 0.3, { gain: 0.3, at: 0.95 }); caption('[door slides]'); break;
      case 'unlock': this.#noise(0.03, { type: 'highpass', freq: 3000, gain: 0.3, verb: 0 }); this.#tone(880, 0.12, { gain: 0.06, at: 0.08 }); this.#tone(1320, 0.18, { gain: 0.05, at: 0.16 }); caption('[lock releases]'); break;
      case 'locked': this.#tone(160, 0.12, { type: 'square', gain: 0.05, verb: 0.1 }); this.#tone(120, 0.18, { type: 'square', gain: 0.05, at: 0.13, verb: 0.1 }); break;
      case 'step': this.#noise(0.09, { type: 'bandpass', freq: e.run ? 520 : 380 + rand(-60, 60), q: 0.9, gain: e.crouch ? 0.05 : e.run ? 0.16 : 0.1, verb: 0.15 }); break;
      case 'key': this.#tone(1800 + rand(-200, 200), 0.03, { type: 'square', gain: 0.025, verb: 0 }); break;
      case 'ui': this.#tone(1200, 0.05, { type: 'sine', gain: 0.05, verb: 0 }); break;
      case 'uiBack': this.#tone(800, 0.06, { type: 'sine', gain: 0.05, verb: 0 }); break;
      case 'pickup': this.#tone(660, 0.15, { gain: 0.07 }); this.#tone(990, 0.25, { gain: 0.06, at: 0.08 }); caption('[item taken]'); break;
      case 'paper': this.#noise(0.25, { type: 'highpass', freq: 2000, gain: 0.08, verb: 0.05 }); break;
      case 'chime': [523.3, 392, 659.3].forEach((f, i) => this.#tone(f, 0.7, { gain: 0.06, at: i * 0.16, dest: this.dlgBus, verb: 0.6 })); caption('[intercom chime]'); break;
      case 'impact': this.#tone(rand(38, 60), 1.8, { gain: 0.25, verb: 0.9 }); this.#noise(1.2, { type: 'lowpass', freq: 220, gain: 0.12, verb: 0.9 }); caption('[distant metallic impact]'); break;
      case 'alarm': for (let i = 0; i < (e.count || 4); i++) { this.#tone(740, 0.35, { type: 'square', gain: 0.05, at: i * 0.8 }); this.#tone(587, 0.35, { type: 'square', gain: 0.05, at: i * 0.8 + 0.4 }); } caption('[alarm]'); break;
      case 'power': this.#tone(40, 2.0, { type: 'sawtooth', gain: 0.08, glide: 100 }); this.#noise(1.5, { type: 'bandpass', freq: 200, sweep: 2400, gain: 0.08 }); caption('[power surges on]'); break;
      case 'powerDown': this.#tone(100, 2.0, { type: 'sawtooth', gain: 0.08, glide: 30 }); caption('[power fails]'); break;
      case 'static': this.#noise(e.dur || 0.6, { type: 'bandpass', freq: 1800, q: 0.6, gain: 0.12, dest: this.dlgBus }); caption('[radio static]'); break;
      case 'tick': this.#tone(2400, 0.02, { type: 'square', gain: 0.02, verb: 0 }); break;
      case 'success': [392, 523.3, 659.3].forEach((f, i) => this.#tone(f, 0.5, { gain: 0.05, at: i * 0.09 })); break;
      case 'fail': this.#tone(220, 0.3, { type: 'triangle', gain: 0.07 }); this.#tone(207, 0.4, { type: 'triangle', gain: 0.07, at: 0.1 }); break;
      case 'heartbeat': this.#tone(50, 0.15, { gain: 0.35, verb: 0 }); this.#tone(46, 0.15, { gain: 0.25, at: 0.22, verb: 0 }); break;
      case 'creak': this.#tone(rand(90, 140), 0.9, { type: 'sawtooth', gain: 0.02, glide: rand(70, 100) }); caption('[something shifts nearby]'); break;
      default: break;
    }
  }

  // Abstract voice texture (no recorded speech): syllabic murmurs shaped per speaker.
  // Subtitles always carry the words; this only gives each voice a sonic identity.
  voice({ voice, dur }) {
    if (!this.ctx || !settings.get('voiceTexture')) return;
    const c = this.ctx; const t0 = c.currentTime; const end = t0 + dur / 1000;
    const cfg = { oriel: { base: 132, type: 'triangle', bp: 1400, q: 3, gain: 0.05, noise: 0 },
      static: { base: 196, type: 'sawtooth', bp: 1700, q: 1.5, gain: 0.035, noise: 0.03 },
      rec: { base: 160, type: 'sawtooth', bp: 1100, q: 1.2, gain: 0.03, noise: 0.02 },
      term: { base: 0 } }[voice];
    if (!cfg || !cfg.base) { this.#tone(1500, 0.05, { type: 'square', gain: 0.02, dest: this.dlgBus, verb: 0 }); return; }
    const o = c.createOscillator(); o.type = cfg.type;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = cfg.bp; f.Q.value = cfg.q;
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = cfg.bp * 2.1; f2.Q.value = cfg.q;
    const g = c.createGain(); g.gain.value = 0;
    o.connect(f); o.connect(f2); f.connect(g); f2.connect(g); g.connect(this.dlgBus);
    const v = c.createGain(); v.gain.value = 0.25; g.connect(v); v.connect(this.verbSend);
    let t = t0;
    while (t < end) { // syllables
      const syl = rand(0.08, 0.2);
      o.frequency.setValueAtTime(cfg.base * rand(0.9, 1.25), t);
      f.frequency.setValueAtTime(cfg.bp * rand(0.7, 1.4), t);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(cfg.gain, t + 0.02); g.gain.linearRampToValueAtTime(0.0001, t + syl);
      t += syl + (Math.random() < 0.15 ? rand(0.15, 0.3) : 0.02);
    }
    o.start(t0); o.stop(end + 0.1);
    const rec = { o, g }; this.voices.add(rec); o.onended = () => this.voices.delete(rec);
    if (cfg.noise) this.#noise(dur / 1000, { type: 'bandpass', freq: 2500, q: 0.5, gain: cfg.noise, dest: this.dlgBus, attack: 0.05, verb: 0 });
  }
  stopVoices() { for (const v of this.voices) { try { v.g.gain.cancelScheduledValues(0); v.g.gain.value = 0; v.o.stop(); } catch { /* already stopped */ } } this.voices.clear(); }

  // ---- ambience / music ----
  setAmbience(name) {
    if (!this.ctx) { this.pendingAmb = name; return; }
    const p = PROFILES[name] || PROFILES.control;
    const c = this.ctx, t = c.currentTime;
    this.music?.setMood(name);
    if (this.amb) { const old = this.amb; old.out.gain.setTargetAtTime(0, t, 0.8); setTimeout(() => old.nodes.forEach((n) => { try { n.stop(); } catch { /* */ } }), 4000); clearInterval(old.timer); }
    const out = c.createGain(); out.gain.value = 0; out.connect(this.musicBus); out.gain.setTargetAtTime(1, t, 1.5);
    const nodes = [];
    if (p.hum) {
      const h = c.createOscillator(); h.type = 'sawtooth'; h.frequency.value = p.hum;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
      const g = c.createGain(); g.gain.value = 0.035; h.connect(lp); lp.connect(g); g.connect(out); h.start(); nodes.push(h);
    }
    if (p.air) {
      const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      const g = c.createGain(); g.gain.value = p.air; n.connect(lp); lp.connect(g); g.connect(out); n.start(); nodes.push(n);
    }
    if (p.key && !this.music) { // slow drone pad (only without the score, which now carries the harmony)
      const pad = c.createGain(); pad.gain.value = p.mood === 'dread' ? 0.05 : 0.035; pad.connect(out);
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 0.02; lfo.connect(lg); lg.connect(pad.gain); lfo.start(); nodes.push(lfo);
      const ratios = p.mood === 'warm' ? [1, 1.5, 2.52] : p.mood === 'dread' ? [1, 1.06, 1.5] : [1, 1.5, 2];
      for (const r of ratios) for (const det of [-4, 4]) {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = p.key * r; o.detune.value = det;
        const g = c.createGain(); g.gain.value = 0.33 / r; o.connect(g); g.connect(pad); o.start(); nodes.push(o);
      }
    }
    let timer = null;
    if (p.impacts) timer = setInterval(() => { if (!document.hidden && Math.random() < 0.5) this.sfx('impact'); }, p.impacts * 1000);
    this.amb = { out, nodes, timer, name };
  }
}

function caption(text) { bus.emit('caption', text); }
