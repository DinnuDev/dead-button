// Single source of truth for campaign state. Plain data only: serialisable, renderer-agnostic.
// Includes the transparent narrative flag system and the in-game behavioural observer.
import { bus } from '../core/EventBus.js';
import { clamp } from '../utils/math.js';

export function freshState(run = 12) {
  return {
    chapter: 'ch01', checkpoint: 'start', run,
    flags: {},                                  // narrative flags: decisions & discoveries
    trust: { oriel: 50, static: 50 },
    obs: {                                      // behavioural observation (in-game only)
      firstPressDelay: null, pressCount: 0, longPresses: 0, doublePresses: 0, refusals: 0,
      followed: 0, ignored: 0, optionalVisited: 0, docsRead: 0, inspected: 0,
      distance: 0, idleLongest: 0, hintsUsed: 0, predictionsBeaten: 0,
    },
    inventory: { items: [], docs: [], recs: [] },
    objectives: { main: null, optional: [] },
    puzzles: {},
    endingsThisRun: [],
    playTime: 0,
    choices: [],                                // log of [chapter, choiceId, value]
  };
}

export class GameState {
  constructor() { this.s = freshState(); }
  load(data) { this.s = { ...freshState(), ...structuredClone(data) }; }
  get data() { return this.s; }

  flag(k) { return this.s.flags[k]; }
  setFlag(k, v = true) { this.s.flags[k] = v; bus.emit('flag', { k, v }); }
  trust(who, delta) { this.s.trust[who] = clamp(this.s.trust[who] + delta, 0, 100); bus.emit('trust', { who, value: this.s.trust[who] }); }
  observe(k, delta = 1) { this.s.obs[k] = (this.s.obs[k] ?? 0) + delta; }
  record(k, v) { this.s.obs[k] = v; }
  choose(id, value) { this.s.flags[`choice.${id}`] = value; this.s.choices.push([this.s.chapter, id, value]); bus.emit('choice', { id, value }); }

  /** Compliance in [0,1]: how often the player did what ORIEL asked. Null if no data yet. */
  compliance() { const { followed, ignored } = this.s.obs; const n = followed + ignored; return n ? followed / n : null; }
  /** Curiosity: optional discoveries normalised. */
  curiosity() { const o = this.s.obs; return o.optionalVisited * 2 + o.docsRead + o.inspected; }
}
