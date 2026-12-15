// Game: owns every system, the main loop, the state machine (menu / playing / paused),
// chapter loading, and the `ctx` API that chapter scripts use.
import { bus } from './EventBus.js';
import { Layout } from './Layout.js';
import { Renderer } from '../engine/Renderer.js';
import { World } from '../engine/World.js';
import { Player } from '../player/Player.js';
import { Input } from '../controls/Input.js';
import { Interaction } from '../interaction/Interaction.js';
import { GameState, freshState } from '../narrative/GameState.js';
import { Dialogue } from '../narrative/Dialogue.js';
import { SaveSystem } from '../save/SaveSystem.js';
import { settings } from '../settings/Settings.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { HUD } from '../ui/HUD.js';
import { Beacons } from '../ui/Beacons.js';
import { ScreenStack } from '../ui/Screens.js';
import { Menus } from '../ui/Menus.js';
import { TerminalUI, ArchiveUI, openDocument, openPuzzle, chapterSummary } from '../ui/Overlays.js';
import { CHAPTERS, loadChapter } from '../chapters/index.js';
import { DOCUMENTS } from '../../data/documents/index.js';
import { ITEMS } from '../../data/items.js';

export const VERSION = '0.3.0';

export class Game {
  constructor() {
    this.version = VERSION;
    this.settings = settings;
    this.layout = new Layout();
    this.renderer = new Renderer(document.getElementById('gl-host'));
    this.layout.onResize = (w, h) => this.renderer.resize(w, h);
    this.layout.update();
    this.input = new Input(document.getElementById('stage'));
    this.world = new World(this.renderer);
    this.player = new Player(this.renderer.camera, this.input, this.world);
    this.interaction = new Interaction(this.renderer.camera, this.world, this.input);
    this.state = new GameState();
    this.timers = new Set();
    this.dialogue = new Dialogue(this.state, (sec, cb) => this.timer(sec, cb));
    this.saves = new SaveSystem();
    this.audio = new AudioEngine();
    this.hud = new HUD(this.input);
    this.beacons = new Beacons(this);
    this.screens = new ScreenStack(this.input);
    this.menus = new Menus(this);
    this.terminalUI = new TerminalUI(this);
    this.archive = new ArchiveUI(this);
    this.mode = 'boot';
    this.chapter = null;
    this.choiceOpen = false;
    this.clock = performance.now();
    this.#wire();
  }

  async init() {
    settings.apply();
    await this.saves.init();
    this.#menuScene();
    this.mode = 'menu';
    document.body.classList.add('is-menu');
    await this.menus.main();
    this.#loop();
  }

  #wire() {
    bus.on('settings', (e) => { if (['fov', 'brightness', '*'].includes(e.key)) this.renderer.applySettings(); });
    // While a choice is on screen the touch look zone must not sit on top of the choice
    // buttons (in landscape it covers most of them), so let taps through to the choices.
    bus.on('choice:open', () => { this.choiceOpen = true; document.documentElement.classList.add('choice-open'); });
    bus.on('choice:close', () => { this.choiceOpen = false; document.documentElement.classList.remove('choice-open'); });
    bus.on('screen:close', (n) => { if (n === 0 && this.mode === 'paused') this.resume(); });
    bus.on('action', (a) => this.#onAction(a));
    bus.on('interact', (e) => this.#onInteract(e));
    bus.on('button', (e) => { this.state.observe('pressCount'); if (e.type === 'long') this.state.observe('longPresses'); if (e.type === 'double') this.state.observe('doublePresses'); this.chapter?.onButton?.(e, this.ctx); });
    bus.on('trigger', (id) => this.chapter?.onTrigger?.(id, this.ctx));
    bus.on('trigger:exit', (id) => this.chapter?.onTriggerExit?.(id, this.ctx));
    bus.on('pointerlock', (locked) => { if (locked) { this.wantsLock = true; return; } if (!locked && this.mode === 'playing' && !this.screens.open && !this.choiceOpen && !this.input.noPointerLock && !this.layout.isTouch && this.wantsLock) this.pause(); });
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installPrompt = e; });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause(); });
  }

  #onAction(a) {
    if (this.mode !== 'playing' || this.screens.open) return;
    if (a === 'pause') this.pause();
    else if (a === 'archive') { this.mode = 'paused'; this.input.enabled = false; this.archive.open(); }
    else if (a === 'objective') { const o = this.state.data.objectives.main; if (o) bus.emit('objective', { text: o }); }
    else if (a === 'hint') this.chapter?.onHint?.(this.ctx);
  }

  async #onInteract({ id, kind }) {
    if (this.mode !== 'playing') return;
    const ch = this.chapter; if (!ch) return;
    if (kind === 'inspect') this.state.observe('inspected');
    const handled = await ch.onInteract?.(id, this.ctx, kind);
    if (handled) return;
    if (kind === 'door') {
      if (this.world.isDoorLocked(id)) { bus.emit('sfx', { name: 'locked' }); bus.emit('toast', { text: ch.lockedText?.[id] || 'Locked.', kind: 'warn', ms: 2200 }); }
      else this.world.openDoor(id);
    }
  }

  // ---------------- timers (game-time; halt when paused) ----------------
  timer(sec, cb) { const t = { left: sec, cb }; this.timers.add(t); return () => this.timers.delete(t); }
  wait(sec) { return new Promise((r) => this.timer(sec, r)); }

  // ---------------- flow ----------------
  #menuScene() {
    // Main menu background: the button alone in the dark, slowly orbited.
    this.world.load({ id: 'menu', fog: { color: 0x050607, density: 0.11 }, ambient: { intensity: 0.5 },
      rooms: [{ id: 'm', x: 0, z: 0, w: 12, d: 12, h: 4, strips: false }],
      props: [{ type: 'button', id: 'menuButton', x: 0, z: 0, interact: false }, { type: 'speaker', x: 0, z: -5.9 }, { type: 'console', x: -2.6, z: -1.2, rot: 30, screen: ['PRESS TO BEGIN.'] }],
      lights: [{ x: 1.2, y: 2.6, z: 1.4, color: 0x9fc3db, intensity: 9, distance: 9 }, { x: -2, y: 2.2, z: -1, color: 0xd9a35b, intensity: 2, distance: 6 }] });
    this.menuOrbit = 0;
    this.audio.setAmbience('menu');
  }

  startAudio() { this.audio.start(); if (this.audio.pendingAmb) { this.audio.setAmbience(this.audio.pendingAmb); this.audio.pendingAmb = null; } }

  async newGame() {
    this.startAudio(); await this.layout.enterLandscape();
    const meta = await this.saves.getMeta();
    const st = freshState(12 + meta.runs);
    if (meta.endings.length) st.flags.ngplus = true;
    st.flags.priorEndings = [...meta.endings];
    this.state.load(st);
    await this.startChapter('ch01', { fresh: true });
  }

  async continueGame() { this.startAudio(); await this.layout.enterLandscape(); return this.loadSlot('auto'); }

  async loadSlot(slot) {
    this.startAudio();
    const res = await this.saves.load(slot);
    if (!res) { bus.emit('toast', { text: 'That save could not be read.', kind: 'warn' }); this.menus.main(); return; }
    if (res.recovered) bus.emit('toast', { text: 'The latest autosave was damaged. Restored the previous one.', kind: 'warn', ms: 5000 });
    this.state.load(res.state);
    await this.startChapter(res.state.chapter, { checkpoint: res.state.checkpoint });
  }

  async restartCheckpoint() {
    if (this.state.data.replay) return this.startChapter(this.state.data.chapter, { replay: true });
    const res = await this.saves.load('auto');
    if (res) { this.state.load(res.state); return this.startChapter(res.state.chapter, { checkpoint: res.state.checkpoint }); }
    return this.startChapter(this.state.data.chapter, {});
  }

  async startChapter(id, { checkpoint = null, fresh = false, replay = false } = {}) {
    this.screens.clear(); this.beacons.clear();
    document.body.classList.remove('is-menu');
    this.mode = 'loading';
    this.input.enabled = false; this.interaction.setEnabled(false);
    this.dialogue.play([], { interrupt: true, discard: true });
    this.timers.clear();
    if (replay) { const st = freshState(this.state.data.run); st.replay = true; st.flags = { ...this.state.data.flags }; this.state.load({ ...st, chapter: id }); }
    const def = CHAPTERS.find((c) => c.id === id);
    if (!def?.playable) { bus.emit('toast', { text: 'This chapter is not built yet.', kind: 'warn' }); return this.toMenu(); }
    let mod;
    try { mod = await loadChapter(id); } catch (err) {
      console.error(err);
      bus.emit('toast', { title: 'Chapter unavailable', text: navigator.onLine ? 'This chapter failed to load. Please reload the game.' : 'This chapter has not been downloaded for offline play yet. Connect to the internet once and it will be cached.', kind: 'warn', ms: 8000 });
      return this.toMenu();
    }
    this.chapter = mod;
    const s = this.state.data;
    s.chapter = id;
    if (!checkpoint) { s.checkpoint = 'start'; s.spawn = null; s.objectives = { main: null, optional: [] }; }
    this.world.load(mod.level);
    this.world.trackGroups?.();
    const sp = (checkpoint && s.spawn) || mod.level.spawn;
    this.player.spawn(sp);
    this.audio.setAmbience(mod.ambience || 'control');
    this.ctx = this.#makeCtx();
    bus.emit('objective', s.objectives.main ? { text: s.objectives.main, flash: false } : null);
    if (!checkpoint) await this.hud.chapterCard(`CHAPTER ${String(def.num).padStart(2, '0')}`, def.title, fresh && id === 'ch01' ? 1800 : 2400);
    this.mode = 'playing';
    this.input.enabled = true; this.interaction.setEnabled(true);
    this.wantsLock = false;
    await mod.enter?.(this.ctx, { checkpoint });
    if (!checkpoint) this.checkpoint('start');
  }

  async completeChapter(nextId, summary) {
    const meta = await this.saves.getMeta();
    const s = this.state.data;
    if (nextId && !meta.chapters.includes(nextId)) meta.chapters.push(nextId);
    meta.archive = [...new Set([...meta.archive, ...s.inventory.docs, ...s.inventory.recs])];
    await this.saves.setMeta(meta);
    this.mode = 'cutscene'; this.input.enabled = false; this.interaction.setEnabled(false);
    this.input.unlockPointer();
    const def = CHAPTERS.find((c) => c.id === s.chapter);
    await chapterSummary(this, { num: def.num, title: def.title, ...summary });
    const next = CHAPTERS.find((c) => c.id === nextId);
    if (next?.playable) {
      s.chapter = nextId; s.checkpoint = 'start'; s.spawn = null;
      if (!s.replay) await this.saves.save('auto', this.snapshot());
      // A new version was downloaded during this chapter: progress is saved, so switch now.
      if (this.updateReady && !s.replay) return this.applyUpdate({ resume: true });
      await this.startChapter(nextId, {});
    } else {
      await this.toMenu();
      bus.emit('toast', { title: 'End of current build', text: 'Your progress is saved. The story continues in the next build.', ms: 7000 });
    }
  }

  async checkpoint(name) {
    const s = this.state.data;
    s.checkpoint = name;
    s.spawn = { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw * 180 / Math.PI };
    if (s.replay) return;
    await this.saves.save('auto', this.snapshot());
  }

  snapshot() { return structuredClone(this.state.data); }

  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused'; this.input.enabled = false; this.input.releaseAll(); this.input.unlockPointer();
    bus.emit('voice:stop');
    this.menus.pause();
  }
  resume() {
    if (this.mode !== 'paused' && this.mode !== 'playing') return;
    if (this.screens.open) return;
    this.mode = 'playing'; this.input.enabled = true;
  }
  /** Reload into the newly downloaded version. Saves and settings live outside the cache and are kept. */
  applyUpdate({ resume = false } = {}) {
    try { if (resume) sessionStorage.setItem('deadbutton.resumeAfterUpdate', '1'); } catch { /* private mode */ }
    location.reload();
    return new Promise(() => {});
  }

  async toMenu() {
    if (this.updateReady) return this.applyUpdate();
    this.beacons.clear();
    this.dialogue.play([], { interrupt: true, discard: true }); this.timers.clear();
    this.chapter = null; this.mode = 'menu'; this.input.enabled = false; this.input.unlockPointer(); this.interaction.setEnabled(false);
    document.body.classList.add('is-menu');
    bus.emit('objective', null);
    this.#menuScene();
    await this.menus.main();
  }

  async install() { if (!this.installPrompt) return; this.installPrompt.prompt(); await this.installPrompt.userChoice.catch(() => {}); this.installPrompt = null; this.menus.main(); }

  async achievement(id, title, desc) {
    const meta = await this.saves.getMeta();
    if (meta.achievements.includes(id)) return;
    meta.achievements.push(id); await this.saves.setMeta(meta);
    bus.emit('toast', { title: 'Achievement', text: `${title}${desc ? ` — ${desc}` : ''}`, ms: 4500 });
  }

  // ---------------- chapter script API ----------------
  #makeCtx() {
    const g = this, st = this.state;
    const ctx = {
      game: g, world: g.world, state: st, player: g.player, audio: g.audio, s: st.data,
      flag: (k) => st.flag(k), set: (k, v = true) => st.setFlag(k, v), trust: (w, d) => st.trust(w, d), observe: (k, d) => st.observe(k, d),
      say: (lines, opts) => g.dialogue.play(lines, opts),
      choose: (prompt, opts, o) => g.dialogue.choose(prompt, opts, o),
      wait: (sec) => g.wait(sec), timer: (sec, cb) => g.timer(sec, cb),
      objective: (text) => { this.sinceProgress = 0; st.data.objectives.main = text; bus.emit('objective', text ? { text } : null); },
      optional: (id, text) => { if (!st.data.objectives.optional.find((o) => o.id === id)) { st.data.objectives.optional.push({ id, text, done: false }); bus.emit('toast', { title: 'Optional', text }); } },
      doneOptional: (id) => { const o = st.data.objectives.optional.find((x) => x.id === id); if (o && !o.done) { o.done = true; st.observe('optionalVisited'); bus.emit('toast', { title: 'Optional complete', text: o.text }); } },
      give: (id) => { const it = ITEMS[id]; if (!it || ctx.has(id)) return; st.data.inventory.items.push({ id, ...it }); bus.emit('sfx', { name: 'pickup' }); bus.emit('toast', { title: 'Taken', text: it.name, kind: 'item' }); },
      has: (id) => st.data.inventory.items.some((i) => i.id === id),
      take: (id) => { st.data.inventory.items = st.data.inventory.items.filter((i) => i.id !== id); },
      read: async (docId) => {
        g.#modal(true);
        const inv = st.data.inventory; const first = !inv.docs.includes(docId);
        if (first) { inv.docs.push(docId); st.observe('docsRead'); }
        await openDocument(g, docId);
        g.#modal(false);
        if (first) bus.emit('toast', { title: DOCUMENTS[docId]?.optional ? 'Optional evidence' : 'Evidence', text: `${DOCUMENTS[docId]?.title} added to Archive`, kind: 'doc', ms: 2600 });
        return first;
      },
      hear: async (recId) => {
        const d = DOCUMENTS[recId]; if (!d) return;
        const inv = st.data.inventory; const first = !inv.recs.includes(recId);
        if (first) { inv.recs.push(recId); st.observe('docsRead'); bus.emit('toast', { title: d.optional ? 'Optional recording' : 'Recording', text: `${d.title} — transcript in Archive`, kind: 'doc', ms: 2600 }); }
        await g.dialogue.play(d.lines, { interrupt: true });
        return first;
      },
      terminal: async (def) => { g.#modal(true); const r = await g.terminalUI.open(def, ctx); g.#modal(false); return r; },
      puzzle: async (p, o) => { g.#modal(true); const r = await openPuzzle(g, p, o); g.#modal(false); return r; },
      checkpoint: (name) => g.checkpoint(name),
      complete: (next, summary) => g.completeChapter(next, summary),
      achievement: (id, t, d) => g.achievement(id, t, d),
      sfx: (name, extra) => bus.emit('sfx', { name, ...extra }),
      ambience: (n) => g.audio.setAmbience(n),
      toast: (text, o = {}) => bus.emit('toast', { text, ...o }),
      /** Visual hint: mark targets in the world (see ui/Beacons.js). */
      hint: (spec) => { this.beacons.show(spec); st.observe('hintsUsed'); this.sinceProgress = 0; },
      fx: (name, ms = 700) => { if (settings.get('reducedMotion') && name === 'distort') return; const st2 = document.getElementById('stage'); st2.classList.add(name); if (ms) setTimeout(() => st2.classList.remove(name), ms); },
      fxOff: (name) => document.getElementById('stage').classList.remove(name),
      freeze: (v) => { g.player.frozen = v; },
      lookAt: async (x, y, z, sec = 0.8) => { const steps = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < steps; i++) { g.player.lookAt(x, y, z, settings.get('reducedMotion') ? 1 : 0.12); await g.wait(1 / 30); } },
      inRoom: (x, z, w, d) => Math.abs(g.player.pos.x - x) < w / 2 && Math.abs(g.player.pos.z - z) < d / 2,
      lookingAt: (x, z, cos = 0.8) => { const f = g.player.forward(); const dx = x - g.player.pos.x, dz = z - g.player.pos.z; const l = Math.hypot(dx, dz) || 1; return (f.x * dx + f.z * dz) / l > cos; },
    };
    return ctx;
  }
  #modal(on) { if (on) { this.mode = 'paused'; this.input.enabled = false; this.input.releaseAll(); } else if (!this.screens.open) { this.mode = 'playing'; this.input.enabled = true; } }

  // ---------------- main loop ----------------
  #loop() {
    const tick = () => {
      requestAnimationFrame(tick);
      if (document.hidden) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.clock) / 1000); this.clock = now;
      this.input.update(dt);
      if (this.mode === 'menu') {
        this.menuOrbit += dt * 0.12;
        const r = 3.2; const cam = this.renderer.camera;
        cam.position.set(Math.sin(this.menuOrbit) * r, 1.7, Math.cos(this.menuOrbit) * r); cam.lookAt(0, 1.05, 0);
        this.world.update(dt);
      } else if (this.mode === 'playing') {
        this.player.choiceLock = this.choiceOpen;
        this.player.update(dt);
        this.interaction.update(dt);
        this.world.update(dt);
        this.world.checkTriggers(this.player.pos);
        for (const t of [...this.timers]) { t.left -= dt; if (t.left <= 0) { this.timers.delete(t); t.cb(); } }
        this.chapter?.update?.(dt, this.ctx);
        this.state.data.playTime += dt;
        // Stuck nudge: after 90 s with no new objective, the Hint control pulses (if hints are on).
        this.sinceProgress = (this.sinceProgress || 0) + dt;
        const nudge = this.sinceProgress > 90 && this.settings.get('hints') && !this.choiceOpen;
        if (nudge !== this.nudging) { this.nudging = nudge; document.documentElement.classList.toggle('hint-nudge', nudge); }
        const o = this.state.data.obs; o.distance = Math.round(this.player.distance); o.idleLongest = Math.max(o.idleLongest, Math.round(this.player.idle));
      } else if (this.mode === 'cutscene' || this.mode === 'loading') {
        this.world.update(dt);
        for (const t of [...this.timers]) { t.left -= dt; if (t.left <= 0) { this.timers.delete(t); t.cb(); } }
      }
      this.renderer.render();
      this.beacons.update();
      this.renderer.adapt(dt);
      this.hud.setFps(this.renderer.fps);
      this.input.endFrame();
    };
    requestAnimationFrame(tick);
  }
}
