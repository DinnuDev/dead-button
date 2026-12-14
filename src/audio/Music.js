// Generative score: synthesised live with Web Audio (no files to download or license).
// Each area has a mood: a slow chord progression on soft pads, a sub bass, and a sparse,
// never-repeating melody on a piano-like pluck, with an occasional theme phrase.
// Scheduling looks ~1.5 s ahead so timing stays steady even when the game is busy.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Chords are MIDI note lists (pad voicing). `scale` feeds the melody. `bar` = seconds per chord.
const MOODS = {
  menu: { // D minor: i – VI – III – VII. The main theme lives here.
    bar: 8, pad: 0.08, cutoff: 900, bass: 0.032, pluck: 0.078, density: 0.45,
    chords: [[50, 57, 62, 65], [46, 53, 58, 62], [53, 57, 60, 65], [48, 55, 60, 64]],
    scale: [62, 64, 65, 67, 69, 70, 72, 74, 76, 77],
    theme: [[74, 1], [77, 1], [76, 2], [69, 2], [72, 1], [70, 1], [69, 4]],
  },
  control: { // A minor, cold and sparse: i – VI – iv – V(sus)
    bar: 10, pad: 0.064, cutoff: 700, bass: 0.027, pluck: 0.065, density: 0.3,
    chords: [[45, 52, 57, 60], [41, 48, 53, 57], [38, 50, 53, 57], [40, 52, 57, 59]],
    scale: [57, 59, 60, 62, 64, 65, 67, 69, 71, 72],
    theme: [[69, 2], [72, 1], [71, 1], [64, 4]],
  },
  observation: { // E phrygian, glassy and uneasy
    bar: 12, pad: 0.064, cutoff: 1100, bass: 0.023, pluck: 0.058, density: 0.28,
    chords: [[40, 47, 52, 55], [41, 48, 53, 57], [40, 47, 52, 59], [38, 50, 53, 57]],
    scale: [64, 65, 67, 69, 71, 72, 74, 76, 77, 79],
    theme: [[76, 2], [77, 1], [76, 1], [71, 4]],
  },
  residence: { // F major, warm and a little nostalgic: I – iii – IV – V
    bar: 8, pad: 0.08, cutoff: 1200, bass: 0.032, pluck: 0.085, density: 0.55,
    chords: [[41, 53, 57, 60], [45, 52, 57, 60], [46, 53, 58, 62], [48, 55, 60, 64]],
    scale: [65, 67, 69, 70, 72, 74, 76, 77, 79, 81],
    theme: [[72, 1], [74, 1], [77, 2], [76, 1], [72, 1], [74, 4]],
  },
  switchroom: { // G dorian, restless
    bar: 9, pad: 0.072, cutoff: 900, bass: 0.032, pluck: 0.065, density: 0.4,
    chords: [[43, 50, 55, 58], [48, 52, 55, 58], [43, 50, 55, 58], [41, 48, 53, 57]],
    scale: [55, 57, 58, 60, 62, 64, 65, 67, 69, 70],
    theme: [[67, 1], [70, 1], [69, 2], [62, 4]],
  },
  silent: { // dread: a pedal cluster that barely moves, rare low tolls
    bar: 16, pad: 0.096, cutoff: 500, bass: 0.041, pluck: 0.052, density: 0.12,
    chords: [[36, 43, 49, 55], [36, 42, 48, 55]],
    scale: [48, 49, 52, 55, 56, 60, 61],
    theme: null,
  },
};

export class Music {
  constructor(ctx, dest, verbSend) {
    this.c = ctx; this.verbSend = verbSend;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.level = ctx.createGain(); this.level.gain.value = 2; this.out.connect(this.level); this.level.connect(dest);
    // Gentle stereo delay gives the melody air without a second reverb.
    this.delay = ctx.createDelay(1.5); this.delay.delayTime.value = 0.42;
    const fb = ctx.createGain(); fb.gain.value = 0.28;
    this.delayIn = ctx.createGain(); this.delayIn.gain.value = 0.25;
    this.delayIn.connect(this.delay); this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(this.out);
    this.mood = null; this.timer = null;
  }

  setMood(name) {
    const m = MOODS[name] || null;
    if (m === this.mood) return;
    const t = this.c.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, 1.2);           // fade the old mood out
    clearInterval(this.timer); this.timer = null;
    this.mood = m;
    if (!m) return;
    const start = t + 2.5;
    this.out.gain.setTargetAtTime(1, start, 2.0);       // and the new one in
    this.bar = 0; this.nextChord = start; this.nextNote = start + 2; this.prevNote = m.scale[Math.floor(m.scale.length / 2)];
    this.themeAt = 2 + Math.floor(Math.random() * 2);   // play the theme every few bars
    this.timer = setInterval(() => this.#schedule(), 250);
  }

  #schedule() {
    const m = this.mood; if (!m) return;
    const horizon = this.c.currentTime + 1.5;
    while (this.nextChord < horizon) {
      const chord = m.chords[this.bar % m.chords.length];
      this.#pad(chord, this.nextChord, m.bar);
      this.#bass(chord[0] - 12, this.nextChord, m.bar);
      if (m.theme && this.bar === this.themeAt) { this.#theme(m, this.nextChord + 0.8); this.themeAt += 6 + Math.floor(Math.random() * 4); }
      this.bar++; this.nextChord += m.bar;
    }
    while (this.nextNote < horizon) {
      if (Math.random() < m.density) {
        const chord = m.chords[(this.bar - 1 + m.chords.length) % m.chords.length];
        const n = this.#nextMelodyNote(m, chord);
        this.#pluck(n, this.nextNote, m.pluck * (0.6 + Math.random() * 0.5));
        if (Math.random() < 0.15) this.#pluck(n - 12, this.nextNote, m.pluck * 0.4);
      }
      this.nextNote += [0.75, 1, 1.5, 2, 3][Math.floor(Math.random() * 5)] * (m.bar / 8);
    }
  }

  // Random walk over the scale that prefers chord tones and small steps.
  #nextMelodyNote(m, chord) {
    const pcs = chord.map((x) => x % 12);
    let best = this.prevNote, bestScore = -1;
    for (const n of m.scale) {
      const step = Math.abs(n - this.prevNote);
      const score = (pcs.includes(n % 12) ? 2 : 1) * (step === 0 ? 0.3 : step <= 4 ? 1.6 : step <= 7 ? 0.8 : 0.3) * Math.random();
      if (score > bestScore) { bestScore = score; best = n; }
    }
    this.prevNote = best; return best;
  }

  #theme(m, t) {
    let at = t; const beat = m.bar / 8;
    for (const [n, len] of m.theme) { this.#pluck(n, at, m.pluck * 1.15, Math.max(2.5, len * beat * 1.4)); at += len * beat; }
    this.nextNote = Math.max(this.nextNote, at + beat);   // let the phrase breathe
  }

  #pad(chord, t, dur) {
    const c = this.c, m = this.mood;
    const g = c.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(m.pad, t + dur * 0.35);
    g.gain.setValueAtTime(m.pad, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0, t + dur * 1.25);   // overlaps the next chord: no gaps
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(m.cutoff * 0.6, t); lp.frequency.linearRampToValueAtTime(m.cutoff, t + dur * 0.6); lp.frequency.linearRampToValueAtTime(m.cutoff * 0.7, t + dur * 1.25);
    lp.connect(g); g.connect(this.out);
    const v = c.createGain(); v.gain.value = 0.5; g.connect(v); v.connect(this.verbSend);
    for (const n of chord) for (const det of [-7, 6]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det;
      const og = c.createGain(); og.gain.value = 0.18; o.connect(og); og.connect(lp);
      o.start(t); o.stop(t + dur * 1.3);
    }
  }

  #bass(n, t, dur) {
    const c = this.c, m = this.mood;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = midi(n);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(m.bass, t + 0.6);   // overlaps the previous note's tail: no dip
    g.gain.setValueAtTime(m.bass, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur * 1.12);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur * 1.15);
  }

  // Soft piano-like pluck: triangle + quiet octave sine with a fast attack and long decay.
  #pluck(n, t, gain, len = 3.2) {
    const c = this.c, f = midi(n);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + len * 0.6);
    lp.connect(g); g.connect(this.out); g.connect(this.delayIn);
    const v = c.createGain(); v.gain.value = 0.6; g.connect(v); v.connect(this.verbSend);
    for (const [type, mul, amp] of [['triangle', 1, 1], ['sine', 2, 0.35], ['sine', 3.01, 0.08]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f * mul;
      const og = c.createGain(); og.gain.value = amp; o.connect(og); og.connect(lp);
      o.start(t); o.stop(t + len + 0.1);
    }
  }
}
