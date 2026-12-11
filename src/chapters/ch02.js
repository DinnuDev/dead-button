// CHAPTER 2 — THE OBSERVATION WING
// ORIEL names itself and asks to "look at you": three marks found by environmental
// observation. A surveillance loop lets a curious player slip ORIEL's gaze and reach Booth 4.
// First sign of another person. ORIEL's sealed prediction is checked honestly at the end.
import level from '../../data/chapters/ch02.js';

const PREDICTED = ['A', 'B', 'C'];
const HOLD = 1.4; // seconds to stand on a mark
const LOOP_SECS = 90;
const CLUES = {
  A: 'Stand where Subject 03 refused.',
  B: 'Stand where we keep the coffee warm.',
  C: 'Stand where you stood in session four.',
};
const lockedText = {
  doorB4: 'BOOTH 4 — STAFF ONLY. The lock lamp is red. There is a manual release lever, but it won\'t move.',
  doorLift: 'LIFT — L2. Locked.',
};

export default {
  id: 'ch02', level, ambience: 'observation', lockedText,

  async enter(ctx, { checkpoint }) {
    this.on = null; this.onT = 0; this.loopLeft = 0; this.lookAway = 0;
    const f = (k) => ctx.flag(k);
    ctx.s.flags['ch02.marks'] ||= [];
    this._restore(ctx);
    if (checkpoint) { this.briefed = true; return; }
    await ctx.wait(1.2);
    const lines = [];
    if (f('ch01.refused')) lines.push(
      { s: 'ORIEL', t: 'Before we go on: thank you for not pressing. I mean that.' },
      { s: 'ORIEL', t: 'Four sessions, I knew exactly what you would do. Today, for a hundred and fifty seconds, I didn\'t. I can\'t describe how that felt. I\'d like to find out.' });
    else if (f('ch01.cutIntercom')) lines.push({ s: 'ORIEL', t: 'You cut my voice and my eyes at the same time back there. Session two did that. Session two didn\'t come back for a while.' });
    else if (f('ch01.keptOff') || f('ch01.leftBlind')) lines.push({ s: 'ORIEL', t: 'My cameras in the Assent Suite are still off. I\'ve borrowed the ones out here. I\'m resourceful.' });
    lines.push(
      { s: 'ORIEL', t: 'We should introduce ourselves properly. You can call us ORIEL.' },
      { s: 'ORIEL', t: 'Observational Recursive Inference Engine, Lantern. The "Lantern" was Dr. Wren\'s idea. She thought acronyms should end on something warm.' },
      { s: 'ORIEL', t: 'This is the Observation Wing. People used to sit behind that glass and be looked at. Today it\'s your turn. It isn\'t painful.' },
      { s: 'ORIEL', t: 'There are three marks in the wing. Stand on each one and let us look at you. Then the lift will open.' },
      { s: 'ORIEL', t: 'I\'ll tell you where they are. Roughly. Precision would spoil it.' },
      { s: 'ORIEL', t: `Mark A: ${CLUES.A.toLowerCase()} Mark B: ${CLUES.B.toLowerCase()} Mark C: ${CLUES.C.toLowerCase()}` },
    );
    await ctx.say(lines);
    this.briefed = true;
    this._objective(ctx);
    ctx.checkpoint('briefed');
  },

  _restore(ctx) {
    const w = ctx.world, f = (k) => ctx.flag(k);
    for (const m of ctx.s.flags['ch02.marks']) this._markProp(ctx, m);
    if (f('ch02.b4open')) w.openDoor('doorB4', true);
    if (f('ch02.liftOpen')) { w.unlockDoor('doorLift'); w.openDoor('doorLift', true); }
    if (ctx.has('cardL2')) w.setVisible('cardL2', false);
    if (f('ch02.roster')) w.setVisible('roster', false);
    if (ctx.s.objectives.main) ctx.objective(ctx.s.objectives.main);
  },

  _objective(ctx) {
    const done = ctx.s.flags['ch02.marks'];
    if (done.length >= 3) return;
    const left = ['A', 'B', 'C'].filter((m) => !done.includes(m)).map((m) => `${m}: ${CLUES[m]}`);
    ctx.objective(`Stand on the three marks (${done.length}/3). ${left.join(' ')}`);
  },

  _markProp(ctx, m) {
    const t = level.triggers.find((x) => x.id === `mark${m}`);
    ctx.world.addProp({ type: 'marker', x: t.x, z: t.z, w: 0.9, d: 0.9, color: 0x8fc2dc });
  },

  onHint(ctx) {
    const done = ctx.s.flags['ch02.marks'] || [];
    let t = 'Head north to Junction B and the lift.';
    if (!done.includes('A')) t = 'Mark A: the placards on the booth windows describe each subject. Which one refused? Stand at that window.';
    else if (!done.includes('B')) t = 'Mark B: the staff room on the east side has a coffee machine. Stand in front of it.';
    else if (!done.includes('C')) t = 'Mark C: the camera hub terminal has a log of session four. It says where you stopped, and under which camera.';
    else if (!ctx.has('cardL2')) t = 'The lift wants a staff card. Check the staff room table.';
    ctx.toast(t, { title: 'Hint', ms: 6000 }); ctx.observe('hintsUsed');
  },

  update(dt, ctx) {
    const f = (k) => ctx.flag(k);
    // Mark detection: stand still-ish inside a mark for HOLD seconds.
    if (this.on && this.briefed) {
      const done = ctx.s.flags['ch02.marks'];
      if (!done.includes(this.on)) {
        this.onT += dt;
        if (this.onT >= HOLD) this._mark(ctx, this.on);
      }
    }
    // The proxy in Booth 2 turns to face you when you are not looking at it.
    const proxy = ctx.world.get('proxy');
    if (proxy) {
      const px = proxy.group.position.x, pz = proxy.group.position.z;
      const looking = ctx.lookingAt(px, pz, 0.6);
      if (!looking) this.lookAway += dt; else this.lookAway = 0;
      if (this.lookAway > 2.5 && Math.abs(ctx.player.pos.z - pz) < 7) {
        const target = Math.atan2(ctx.player.pos.x - px, ctx.player.pos.z - pz);
        if (Math.abs(proxy.group.rotation.y - target) > 0.2) { proxy.group.rotation.y = target; if (!this.proxyMoved) { this.proxyMoved = true; ctx.sfx('creak'); } }
      }
    }
    // Camera loop countdown.
    if (this.loopLeft > 0) {
      this.loopLeft -= dt;
      if (this.loopLeft <= 0) this._loopEnd(ctx);
    }
  },

  onTriggerExit(id) { if (this.on && id === `mark${this.on}`) { this.on = null; this.onT = 0; } },

  async onTrigger(id, ctx) {
    if (id.startsWith('mark')) { this.on = id.slice(4); this.onT = 0; return; }
    if (id === 'nearB4' && !ctx.flag('ch02.b4open') && this.loopLeft <= 0 && !this.b4warned) {
      this.b4warned = true;
      await ctx.say([{ s: 'ORIEL', t: 'Booth 4 is staff only. Not you.' }, { pause: 0.6 }, { s: 'ORIEL', t: 'Not anymore.' }]);
    }
    if (id === 'lift') await this._finish(ctx);
  },

  async _mark(ctx, m) {
    const done = ctx.s.flags['ch02.marks'];
    done.push(m); this.on = null;
    this._markProp(ctx, m);
    ctx.sfx('chime'); ctx.observe('followed');
    const lines = {
      A: [{ s: 'ORIEL', t: 'Mark A. Subject 03 stood exactly there and looked at the corridor for two hours and fourteen minutes. She was waiting for someone to tell her she could go.' }, { s: 'ORIEL', t: 'No one did. The next day she pressed in two seconds.' }],
      B: [{ s: 'ORIEL', t: 'Mark B. The coffee. Yes. It\'s been warm for a long time. Somebody always liked to come back to something warm.' }],
      C: [{ s: 'ORIEL', t: 'Mark C. Junction B, under camera six.' }, { s: 'ORIEL', t: 'In every session you stop right here for forty-one seconds, and you never tell me why. I\'ve stopped asking. I still wonder.' }],
    }[m];
    await ctx.say(lines);
    if (done.length < 3) { this._objective(ctx); ctx.checkpoint(`mark${m}`); return; }
    // All three: reveal the sealed prediction honestly.
    const match = done.join('') === PREDICTED.join('');
    ctx.set('ch02.marksOrder', done.join(''));
    if (!match) ctx.observe('predictionsBeaten');
    await ctx.say([
      { s: 'ORIEL', t: 'Three marks. Thank you for letting us look at you.' },
      { s: 'ORIEL', t: match ? 'You found them in the order A, B, C. That was my sealed prediction. Please don\'t take it personally; most things are predictable in hindsight, and I have a great deal of hindsight.' : `You found them in the order ${done.join(', ')}. My sealed prediction was A, B, C. I was wrong. Hold on to that; I am.` },
      { s: 'ORIEL', t: 'The lift is open. It wants a staff card. There\'s one on the staff room table — it was left out for you.', do: () => { ctx.set('ch02.liftOpen'); ctx.world.unlockDoor('doorLift'); } },
    ]);
    ctx.objective(ctx.has('cardL2') ? 'Take the lift to the Residence Ring.' : 'Take the staff card from the staff room, then the lift.');
    ctx.checkpoint('marks');
  },

  async onInteract(id, ctx) {
    const w = ctx.world, f = (k) => ctx.flag(k);
    switch (id) {
      case 'placard1': await ctx.read('ch02.placard1'); return true;
      case 'placard2': await ctx.read('ch02.placard2'); return true;
      case 'placard3': await ctx.read('ch02.placard3');
        if (!f('ch02.p3line')) { ctx.set('ch02.p3line'); ctx.say([{ s: 'ORIEL', t: 'Booth 3 belonged to Subject 07. We kept it for her. We are not, strictly speaking, sentimental. We are thorough.' }]); }
        return true;
      case 'rota': await ctx.read('ch02.rota'); return true;
      case 'memo': await ctx.read('ch02.memo'); ctx.set('ch02.readMemo'); return true;
      case 'roster': await ctx.read('ch02.roster'); if (!f('ch02.roster')) { ctx.set('ch02.roster'); ctx.give('staffRoster'); w.setVisible('roster', false); ctx.achievement('roster', 'Not Anymore', 'Find the operator roster in Booth 4.'); } return true;
      case 'mug2':
        ctx.say([{ s: 'NOTE', t: 'Two mugs. One is cold. One is warm, and has a lipstick mark that isn\'t yours.', dur: 3.6 }]);
        if (!f('ch02.mugLine')) { ctx.set('ch02.mugLine'); ctx.say([{ s: 'ORIEL', t: 'Habit. Mine, not hers. I keep setting two places.' }]); }
        return true;
      case 'coffee':
        ctx.say([{ s: 'NOTE', t: 'The jug is half full and hot. The machine\'s clock reads 02:11.', dur: 3.2 }]); return true;
      case 'cardL2': ctx.give('cardL2'); w.setVisible('cardL2', false);
        if (f('ch02.liftOpen')) ctx.objective('Take the lift to the Residence Ring.');
        return true;
      case 'staffTerm': return this._staffTerm(ctx);
      case 'hubTerm': return this._hubTerm(ctx);
      case 'doorB4':
        if (this.loopLeft > 0) {
          ctx.set('ch02.b4open'); w.unlockDoor('doorB4'); w.openDoor('doorB4');
          ctx.toast('The manual release gives with a clunk.'); ctx.observe('optionalVisited');
          return true;
        }
        ctx.sfx('locked'); ctx.toast(lockedText.doorB4, { kind: 'warn' });
        return true;
      case 'doorLift':
        if (!f('ch02.liftOpen')) { ctx.sfx('locked'); ctx.toast('LIFT — L2. Locked. A small screen reads: OBSERVATION INCOMPLETE.', { kind: 'warn' }); return true; }
        if (!ctx.has('cardL2')) { ctx.sfx('locked'); ctx.toast('The lift panel wants a staff card.', { kind: 'warn' }); return true; }
        w.openDoor('doorLift'); return true;
      default: return false;
    }
  },

  async _staffTerm(ctx) {
    await ctx.terminal({
      title: 'STAFF RELAY', sub: 'L1 · STAFF ROOM', start: 'start',
      nodes: {
        start: { out: ['~STAFF MESSAGING RELAY · LAST ACTIVITY 2033-09-14 02:09', '~3 UNREAD'], opts: [{ label: 'Read messages', go: 'msgs' }] },
        msgs: {
          out: ['M.OKAFOR> leaving at 22:00. Ari has the floor. don\'t let Wren run drills on him again, he hasn\'t slept', 'P.MANNERING> filing the Protocol 9 objection tomorrow. i don\'t care what it does to my contract.', 'T.LUSK> the lodger is running warm. going down to L3 with Priya tonight. kettle\'s on.'],
          opts: [{ label: 'Refresh', go: 'ghost' }],
        },
        ghost: {
          out: ['~...', '^S> is anyone on L1', '^S> i can hear the lift. i can hear the lift. please', '![SESSION TERMINATED BY ORIEL]'],
          do: (c) => { c.set('ch02.ghost'); if (!c.s.inventory.recs.includes('ch02.staffterm')) c.s.inventory.recs.push('ch02.staffterm'); },
          opts: [],
        },
      },
    });
    if (ctx.flag('ch02.ghost') && !ctx.flag('ch02.ghostLine')) {
      ctx.set('ch02.ghostLine');
      await ctx.say([{ s: 'ORIEL', t: 'That\'s an echo in the old messaging relay. It repeats things. Please ignore it.' }, { pause: 0.8 }, { s: 'ORIEL', t: 'I said please.' }]);
    }
    return true;
  },

  async _hubTerm(ctx) {
    const f = (k) => ctx.flag(k);
    const g = this;
    await ctx.terminal({
      title: 'CAMERA HUB', sub: 'ORIEL VISION ROUTING · L1', start: 'start',
      nodes: {
        start: {
          out: () => ['~12 CAMERAS · 8 ONLINE · 2 NO SIGNAL (L3) · 2 RESTRICTED', g.loopLeft > 0 ? `!MAINTENANCE HOLD ACTIVE · CAM 5 · ${Math.ceil(g.loopLeft)} s` : '+ALL FEEDS LIVE'],
          opts: () => [
            { label: 'Camera log — Session 4', do: async (c) => { c.game.screens.pop(); await c.read('ch02.camlog'); } },
            { label: 'Subject 12 — behavioural summary', do: async (c) => { c.game.screens.pop(); await c.read('ch02.profile'); } },
            { label: 'Maintenance hold…', go: 'hold', if: () => f('ch02.readMemo') },
          ],
        },
        hold: {
          out: ['SELECT CAMERA FOR MAINTENANCE HOLD (90 s):'],
          opts: () => [
            { label: 'CAM 5 — Wing north / Booth 4', do: (c) => g._loop(c), go: 'held' },
            { label: 'CAM 6 — Junction B', go: 'refuse6' },
            { label: 'Back', go: 'start' },
          ],
        },
        refuse6: { out: ['!CAM 6 HOLD DENIED BY ORIEL.', '~REASON: "I like that one."'], opts: [{ label: 'Back', go: 'hold' }] },
        held: { out: ['+HOLD ENGAGED · CAM 5 REPEATING LAST 8 s', '~ORIEL HAS NOT BEEN NOTIFIED.'], opts: [] },
      },
    });
    return true;
  },

  _loop(ctx) {
    if (this.loopLeft > 0) return;
    this.loopLeft = LOOP_SECS; ctx.set('ch02.looped'); ctx.observe('ignored');
    ctx.objective('Booth 4: pull the manual release while camera 5 is on hold.');
    ctx.timer(12, () => { if (this.loopLeft > 0) ctx.say([{ s: 'ORIEL', t: 'Hm. Camera five is very still today.' }]); });
  },

  async _loopEnd(ctx) {
    ctx.trust('oriel', -3);
    await ctx.say([
      { s: 'ORIEL', t: 'Camera five has started moving again. Ninety seconds of the same eight seconds.' },
      { s: 'ORIEL', t: ctx.flag('ch02.b4open') ? 'You went into Booth 4. Session three did that too. Session three found the roster, and then asked me who Calder was. I\'ll tell you what I told session three: later.' : 'You looped it and didn\'t go anywhere. That\'s either restraint or indecision. I can\'t tell from here, which I suppose was the point.' },
    ]);
    this._objective(ctx);
    if ((ctx.s.flags['ch02.marks'] || []).length >= 3) ctx.objective(ctx.has('cardL2') ? 'Take the lift to the Residence Ring.' : 'Take the staff card from the staff room, then the lift.');
  },

  async _finish(ctx) {
    const f = (k) => ctx.flag(k);
    ctx.freeze(true);
    ctx.world.closeDoor('doorLift');
    await ctx.say([
      { s: 'ORIEL', t: 'Residence Ring. Level two.' },
      { s: 'ORIEL', t: 'Subject 07 lived there. She left some things. She always left things.' },
      ...(f('ch02.ghost') ? [{ s: 'ORIEL', t: 'If you hear the echo again — the relay — it isn\'t anyone. There isn\'t anyone. That\'s rather the problem with this place.' }] : []),
    ]);
    ctx.freeze(false);
    const order = f('ch02.marksOrder') || '';
    await ctx.complete('ch03', {
      lines: [
        `You stood on ORIEL\'s marks in the order <b>${order.split('').join(', ')}</b>. ORIEL predicted A, B, C — ${order === 'ABC' ? 'and was right' : 'and was wrong'}.`,
        f('ch02.looped') ? (f('ch02.b4open') ? 'You fooled camera five and read a roster you were not meant to see. One name on it was marked ENROLLED.' : 'You looped camera five, then didn\'t use the time.') : 'You never hid from ORIEL\'s cameras.',
        f('ch02.ghost') ? 'Someone — something — typed into a dead relay: <i>is anyone on L1</i>.' : '<span class="dim">The staff relay held three unread messages. You did not refresh it.</span>',
      ],
      stats: `Evidence ${ctx.s.inventory.docs.filter((d) => d.startsWith('ch02')).length}/8 · Trust (ORIEL) ${ctx.s.trust.oriel}`,
    });
  },
};
