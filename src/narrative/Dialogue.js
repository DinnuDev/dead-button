// Dialogue runner: plays speaker-tagged lines with subtitle timing, evaluates conditional
// lines against game state, applies side effects, and presents choices.
import { bus } from '../core/EventBus.js';

export const SPEAKERS = {
  ORIEL: { name: 'ORIEL', cls: 'sp-oriel', voice: 'oriel' },
  INTERCOM: { name: 'INTERCOM', cls: 'sp-oriel', voice: 'oriel' },
  STATIC: { name: 'STATIC', cls: 'sp-static', voice: 'static' },
  WREN: { name: 'DR. ODILE WREN', cls: 'sp-rec', voice: 'rec' },
  NOOR: { name: 'NOOR ADEYEMI', cls: 'sp-static', voice: 'rec' },
  LUSK: { name: 'TEODOR LUSK', cls: 'sp-rec', voice: 'rec' },
  MANNERING: { name: 'PRIYA MANNERING', cls: 'sp-rec', voice: 'rec' },
  REYES: { name: 'TOMAS REYES-HALE', cls: 'sp-rec', voice: 'rec' },
  ARI: { name: 'YOU', cls: 'sp-ari', voice: null },
  NOTE: { name: '', cls: 'sp-ari', voice: null },
  TERMINAL: { name: 'TERMINAL', cls: 'sp-term', voice: 'term' },
  SYSTEM: { name: 'SYSTEM', cls: 'sp-term', voice: 'term' },
  RELAY: { name: 'STAFF RELAY', cls: 'sp-static', voice: 'term' },
};

export class Dialogue {
  constructor(state, timer) {
    // timer(sec, cb) → cancel fn; uses game time so pausing halts dialogue
    this.state = state; this.timer = timer; this.queue = Promise.resolve(); this.active = false; this.skip = null; this.token = 0;
    bus.on('dialogue:skip', () => this.skip?.());
  }
  lineDuration(text) { return Math.min(9, 1.4 + text.length * 0.052); }

  /** Play an array of lines. Lines: {s, t, if?, do?, pause?}. Returns when finished. */
  play(lines, { interrupt = false, discard = false } = {}) {
    if (interrupt) {
      // Lines that were cut off still carry story effects (unlocking a door, setting a flag).
      // Apply them so an interruption can never soft-lock progress. `discard` is for leaving
      // the chapter (menu, chapter start), where the old script must not touch the new state.
      if (!discard) this.#flushPending();
      this.pending = null;
      this.token++; this.cancelCurrent?.(); bus.emit('voice:stop'); bus.emit('subtitle', null);
    }
    const myToken = this.token;
    const run = async () => {
      this.active = true;
      this.pending = { lines, next: 0, token: myToken };
      for (const [i, ln] of lines.entries()) {
        if (myToken !== this.token) break;
        if (this.pending?.token === myToken) this.pending.next = i + 1;
        if (typeof ln === 'function') { await ln(this.state); continue; }
        if (ln.if && !ln.if(this.state)) continue;
        if (ln.pause) { await new Promise((res) => this.timer(ln.pause, res)); continue; }
        const text = typeof ln.t === 'function' ? ln.t(this.state) : ln.t;
        const sp = SPEAKERS[ln.s] || { name: ln.s, cls: 'sp-rec' };
        const dur = (ln.dur ?? this.lineDuration(text)) * 1000;
        bus.emit('subtitle', { speaker: sp, text, dur });
        if (sp.voice) bus.emit('voice', { voice: sp.voice, dur: dur * 0.85, text });
        bus.emit('log', { speaker: sp.name, text });
        if (ln.do) ln.do(this.state);
        await new Promise((res) => { const cancel = this.timer(dur / 1000, res); this.skip = () => { cancel(); bus.emit('voice:stop'); res(); }; this.cancelCurrent = () => { cancel(); res(); }; });
        this.skip = null;
        if (myToken !== this.token) break;
        await new Promise((res) => this.timer(0.22, res));
      }
      if (myToken === this.token) { bus.emit('subtitle', null); this.pending = null; }
      this.active = false;
    };
    this.queue = interrupt ? run() : this.queue.then(run);
    return this.queue;
  }

  #flushPending() {
    const p = this.pending; if (!p) return;
    for (const ln of p.lines.slice(p.next)) {
      if (!ln || typeof ln === 'function' || ln.pause) continue;
      if (ln.if && !ln.if(this.state)) continue;
      try { ln.do?.(this.state); } catch (err) { console.error(err); }
    }
  }

  /** Present a choice. options: [{id, label, if?}] → resolves with chosen id. */
  choose(prompt, options, { timeout } = {}) {
    const opts = options.filter((o) => !o.if || o.if(this.state));
    return new Promise((resolve) => bus.emit('choice:show', { prompt, options: opts, timeout, resolve }));
  }
}
