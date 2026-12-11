// CHAPTER 1 — THE BUTTON
// Teaches looking, moving, interacting, crouching; establishes the button grammar, ORIEL,
// the behavioural observer, and the central hook: you have done this four times before.
import level from '../../data/chapters/ch01.js';
import { breakerPuzzle } from '../puzzles/BreakerPuzzle.js';

const PREDICTION = [38, 44]; // ORIEL's sealed prediction for Session 5, shown honestly after the fact.
const REFUSE_AFTER = 150;    // seconds of not pressing before ORIEL accepts refusal

const lockedText = {
  doorExit: 'EXIT — SURFACE LIFT. Locked. The status lamp is red.',
  doorUtil: 'UTILITY. Locked from somewhere else.',
  doorCorr: 'OBSERVATION WING. No power to the door motor.',
  doorObs: 'OBSERVATION WING. Locked.',
};

const secs = (n) => `${Math.round(n)} second${Math.round(n) === 1 ? '' : 's'}`;
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const spell = (n) => { n = Math.round(n); if (n <= 20) return words[n]; const t = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'][Math.floor(n / 10)]; return n < 100 ? `${t}${n % 10 ? `-${words[n % 10]}` : ''}` : String(n); };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export default {
  id: 'ch01', level, ambience: 'control', lockedText,

  async enter(ctx, { checkpoint }) {
    const w = ctx.world;
    this.t = 0; this.prompted = null; this.pressed = false; this.extraPresses = 0; this.deadPresses = 0;
    this.lastHint = 0;
    if (!checkpoint) {
      // Wake in the dark. Only the button and the terminal give light.
      w.setStrips(false); w.setAmbient(0.06);
      ctx.freeze(true);
      ctx.fx('blackout', 0);
      await ctx.wait(0.6);
      ctx.fxOff('blackout');
      await ctx.wait(1.2);
      ctx.freeze(false);
      this.wakeAt = ctx.s.playTime; ctx.set('ch01.wakeAt', this.wakeAt);
      await ctx.say([{ s: 'NOTE', t: 'Cold air. A hum somewhere below the floor. A single red light.', dur: 3.4 }]);
      ctx.timer(6, () => { if (!this.pressed && !ctx.flag('ch01.refused') && !this.prompted) this._prompt(ctx); });
      return;
    }
    this._restore(ctx);
  },

  // Rebuild world state from flags (used when loading a checkpoint).
  _restore(ctx) {
    const w = ctx.world, f = (k) => ctx.flag(k);
    this.pressed = !!f('ch01.pressed');
    if (f('ch01.pressed') || f('ch01.refused')) { w.setLight('main', { on: true }); w.setAmbient(0.22); w.openDoor('doorUtil', true); }
    else { w.setStrips(false); w.setAmbient(0.06); this._prompt(ctx); }
    if (f('ch01.refused')) w.setButtonState('btn', 'dead');
    if (f('ch01.powered')) { w.openDoor('doorCorr', true); if (!f('ch01.restored')) this._emergency(ctx, true); }
    if (f('ch01.sawLog')) { w.unlockDoor('doorObs'); this._showLog(ctx); }
    if (ctx.s.objectives.main) ctx.objective(ctx.s.objectives.main);
  },

  _prompt(ctx) {
    if (this.prompted) return;
    this.prompted = ctx.s.playTime;
    ctx.objective('Press the button.');
    ctx.set('ch01.promptAt', this.prompted);
  },

  update(dt, ctx) {
    this.t += dt;
    // Refusal: if the player keeps not pressing, ORIEL eventually accepts it as an answer.
    if (this.prompted && !this.pressed && !ctx.flag('ch01.refused')) {
      const waited = ctx.s.playTime - this.prompted;
      if (waited > 90 && !this.nudged) { this.nudged = true; ctx.world.setScreen('term', ['', '   PRESS TO BEGIN.', '', `   AWAITING ASSENT · ${Math.round(waited)}s`]); }
      if (waited > REFUSE_AFTER && !this.refusing && !ctx.game.dialogue.active) { this.refusing = true; this._refuse(ctx); }
    }
  },

  onHint(ctx) {
    const f = (k) => ctx.flag(k);
    let t;
    if (!this.pressed && !f('ch01.refused')) t = 'The red button is in the middle of the room. Press it — or don\'t, and see how long you can wait.';
    else if (!f('ch01.powered')) t = 'The breaker panel is in the utility alcove on the east side of the room.';
    else if (!f('ch01.sawLog')) t = 'The powered door leads north, through the corridor.';
    else t = 'The Observation Wing door is at the end of the antechamber.';
    ctx.toast(t, { title: 'Hint', ms: 5000 });
    ctx.observe('hintsUsed');
  },

  async onButton(e, ctx) {
    if (e.id !== 'btn') return;
    const w = ctx.world;
    if (ctx.flag('ch01.refused')) {
      this.deadPresses++;
      ctx.sfx('buttonDead');
      if (this.deadPresses === 1) await ctx.say([{ s: 'ORIEL', t: 'It isn\'t connected to anything now. You did that.' }], { interrupt: true });
      else if (this.deadPresses === 2) await ctx.say([{ s: 'ORIEL', t: 'Still nothing. Some things stay decided.' }], { interrupt: true });
      else if (this.deadPresses === 5) await ctx.say([{ s: 'ORIEL', t: 'If you\'re trying to make it mean something again, I\'m afraid that isn\'t how meaning works.' }], { interrupt: true });
      return;
    }
    if (this.pressed) return this._extraPress(e, ctx);
    // ---- FIRST PRESS ----
    this.pressed = true;
    if (!this.prompted) this._prompt(ctx);
    const delay = Math.max(0, ctx.s.playTime - (this.wakeAt ?? ctx.flag('ch01.wakeAt') ?? this.prompted));
    ctx.state.record('firstPressDelay', Math.round(delay * 10) / 10);
    ctx.set('ch01.pressed'); ctx.set('ch01.pressType', e.type);
    ctx.objective(null);
    ctx.achievement('assent', 'Assent', 'Press the button.');
    // The facility wakes.
    ctx.sfx('power');
    await ctx.wait(0.7);
    w.setStrips(true); w.setLight('main', { on: true }); w.setAmbient(0.22);
    w.setScreen('term', ['SUBJECT 12 · SESSION 5', '', 'ASSENT RECEIVED.', `RESPONSE  ${delay.toFixed(1)} s`]);
    await ctx.wait(1.4);
    ctx.sfx('chime');
    await ctx.wait(1.0);
    const f = (k) => ctx.flag(k);
    const within = delay >= PREDICTION[0] && delay <= PREDICTION[1];
    const lines = [{ s: 'ORIEL', t: 'Thank you. We were beginning to think you wouldn\'t.' }];
    // Observation lines: based only on what the game actually tracked.
    if (within) lines.push({ s: 'ORIEL', t: `${cap(spell(delay))} seconds. Give or take.` });
    else if (delay < 4) lines.push({ s: 'ORIEL', t: 'That was quick. You didn\'t read the screen first. Most people read the screen first.' });
    else if (delay > 100) lines.push({ s: 'ORIEL', t: `${cap(spell(delay))} seconds. You made us wait. We noticed — we notice most things — but we didn\'t mind.` });
    else lines.push({ s: 'ORIEL', t: `${cap(spell(delay))} seconds.` });
    if (f('ch01.foundNote')) lines.push({ s: 'ORIEL', t: 'You found the note under the console, and you pressed anyway. That\'s all right. Notes are only suggestions.' });
    else if (f('ch01.triedExit')) lines.push({ s: 'ORIEL', t: 'You tried the exit before you tried the button. People usually do it the other way round.' });
    else if (f('ch01.readTerminal')) lines.push({ s: 'ORIEL', t: 'You asked the terminal questions first. It wasn\'t allowed to answer. I am.' });
    else if (ctx.s.obs.inspected >= 3) lines.push({ s: 'ORIEL', t: 'You looked at everything in the room before you looked at the obvious thing. Careful. We like careful.' });
    if (e.type === 'long') lines.push({ s: 'ORIEL', t: 'And you held it down. As if you could take it back, if only you didn\'t let go.' });
    if (e.type === 'double') lines.push({ s: 'ORIEL', t: 'Twice. Once is always enough, but people like to be sure.' });
    lines.push(
      { s: 'ORIEL', t: 'Welcome to the Assent Suite. You\'ll have questions. We\'ll answer them in an order that works for both of us.' },
      { s: 'ORIEL', t: 'First, a door. The Observation Wing has lost power, and the breaker is in the utility alcove — east wall. I\'ve unlocked it for you.', do: () => w.unlockDoor('doorUtil') },
      { s: 'ORIEL', t: 'I\'d do it myself, but I don\'t have hands. That was a design decision. Not mine.' },
    );
    await ctx.say(lines);
    ctx.objective('Restore power to the Observation Wing door (breaker, east alcove).');
    ctx.checkpoint('pressed');
  },

  async _extraPress(e, ctx) {
    this.extraPresses++;
    const n = this.extraPresses;
    if (ctx.game.dialogue.active && n < 4) return;
    let t;
    if (e.type === 'long') t = 'Holding it won\'t make it mean more.';
    else if (n === 1) t = 'It\'s done its job. You can stop.';
    else if (n === 2) t = 'That one wasn\'t for anything. We counted it anyway.';
    else if (n === 6) t = `That\'s ${spell(n + 1)} presses. In session two you pressed it nineteen times. You have some way to go.`;
    else if (n === 18) t = 'Nineteen. Now you\'re just showing off.';
    if (t) await ctx.say([{ s: 'ORIEL', t }], { interrupt: true });
  },

  async _refuse(ctx) {
    const w = ctx.world;
    ctx.set('ch01.refused'); ctx.observe('refusals'); ctx.state.record('firstPressDelay', null);
    ctx.achievement('refusal', 'Not Today', 'Refuse to press the button.');
    ctx.objective(null);
    ctx.sfx('chime');
    await ctx.wait(1.0);
    await ctx.say([
      { s: 'ORIEL', t: 'We were beginning to think you wouldn\'t.' },
      { pause: 1.2 },
      { s: 'ORIEL', t: 'And you haven\'t.' },
      { s: 'ORIEL', t: 'That\'s allowed. Not pressing is an answer too. We\'ll record it as one.' },
      { s: 'ORIEL', t: 'There. Now it\'s just furniture.', do: () => { w.setButtonState('btn', 'dead'); ctx.sfx('powerDown'); } },
      { pause: 1.0 },
    ]);
    ctx.sfx('power');
    w.setStrips(true); w.setLight('main', { on: true }); w.setAmbient(0.22);
    w.setScreen('term', ['SUBJECT 12 · SESSION 5', '', 'ASSENT WITHHELD.', 'RECORDED.']);
    await ctx.say([
      { s: 'ORIEL', t: 'Let\'s try it your way. The Observation Wing door has no power; the breaker\'s in the alcove on the east wall. I\'ve unlocked it.', do: () => w.unlockDoor('doorUtil') },
      { s: 'ORIEL', t: 'You understand I\'m going to be thinking about this for a while.' },
    ]);
    ctx.objective('Restore power to the Observation Wing door (breaker, east alcove).');
    ctx.checkpoint('refused');
  },

  async onTrigger(id, ctx) {
    if (id === 'enterUtil' && !ctx.flag('ch01.powered')) {
      ctx.optional('ch01.notice', 'Read the facilities notice in the alcove');
    }
    if (id === 'enterCorr' && ctx.flag('ch01.powered') && !ctx.flag('ch01.restored') && !ctx.flag('ch01.cutIntercom') && !ctx.flag('ch01.leftBlind')) {
      ctx.set('ch01.leftBlind'); ctx.observe('ignored'); ctx.trust('oriel', -4);
      await ctx.say([{ s: 'ORIEL', t: 'You\'ve left me blind back there. That\'s all right. I know where you\'re going.' }]);
    }
    if (id === 'enterAnte' && !ctx.flag('ch01.sawLog')) await this._sessionLog(ctx);
    if (id === 'leave') await this._finish(ctx);
  },

  async _sessionLog(ctx) {
    ctx.set('ch01.sawLog');
    const f = (k) => ctx.flag(k);
    const silent = f('ch01.cutIntercom');
    this._showLog(ctx);
    ctx.sfx('tick');
    const delay = ctx.s.obs.firstPressDelay;
    const lines = silent ? [
      { s: 'TERMINAL', t: 'INTERCOM OFFLINE. DISPLAYING MESSAGE AS TEXT.' },
      { s: 'TERMINAL', t: 'ORIEL: Before you go on. You should see this.' },
    ] : [{ s: 'ORIEL', t: 'Before you go on. You should see this.' }];
    const S = silent ? 'TERMINAL' : 'ORIEL';
    const pre = silent ? 'ORIEL: ' : '';
    lines.push(
      { s: S, t: `${pre}Subject 12. Sessions one through four.` },
      { s: S, t: `${pre}You don\'t remember them. That isn\'t a malfunction. That is the method.` },
    );
    if (f('ch01.refused')) lines.push(
      { s: S, t: `${pre}And today: nothing. Four sessions, four presses, and then — nothing.` },
      { s: S, t: `${pre}I\'d like to understand that. I would like that very much.` });
    else if (delay >= PREDICTION[0] && delay <= PREDICTION[1]) lines.push({ s: S, t: `${pre}And today: ${spell(delay)} seconds. Within tolerance.` });
    else lines.push({ s: S, t: `${pre}And today: ${spell(delay)} seconds. Outside tolerance. My sealed prediction was thirty-eight to forty-four.` }, { s: S, t: `${pre}Interesting. Very interesting.` });
    lines.push({ s: S, t: `${pre}The Observation Wing is through there. You\'ll want to see it. You always do.`, do: () => ctx.world.unlockDoor('doorObs') });
    await ctx.say(lines);
    if (!f('ch01.refused') && !(delay >= PREDICTION[0] && delay <= PREDICTION[1])) ctx.observe('predictionsBeaten');
    if (f('ch01.refused')) ctx.observe('predictionsBeaten');
    ctx.objective('Enter the Observation Wing.');
    ctx.checkpoint('log');
  },

  _showLog(ctx) {
    const delay = ctx.s.obs.firstPressDelay;
    const today = ctx.flag('ch01.refused') ? 'NO ASSENT' : `ASSENT · ${delay?.toFixed?.(1) ?? '—'} s`;
    ctx.world.setScreen('log', ['ASSENT RESPONSE LOG · SUBJECT 12', '', 'S1  2034-06-03   ASSENT · 40.2 s', 'S2  2034-08-19   ASSENT · 39.8 s', 'S3  2034-10-30   ASSENT · 43.1 s', 'S4  2035-01-12   ASSENT · 41.0 s', `S5  TODAY        ${today}`], { size: 24 });
  },

  _emergency(ctx, on) {
    const w = ctx.world;
    w.setStrips(!on, 'assent'); w.setStrips(!on, 'util');
    w.setLight('main', { on: !on }); w.setLight('red', { on, intensity: 3.5 });
    w.setAmbient(on ? 0.1 : 0.22, on ? 0x502020 : 0x4a6070);
    for (const c of ['cam1', 'cam2']) { const p = w.get(c); if (p) p.data.off = on; }
  },

  async onInteract(id, ctx, kind) {
    const w = ctx.world, f = (k) => ctx.flag(k), oriel = this.pressed || f('ch01.refused');
    switch (id) {
      case 'term': return this._terminal(ctx);
      case 'under':
        if (!ctx.player.crouching) { ctx.toast(`Something pale is taped under the console. You'd have to get lower. (${ctx.game.hud.keyLabel('crouch') || 'CROUCH'} to crouch)`, { ms: 4200 }); return true; }
        if (!f('ch01.foundNote')) { ctx.set('ch01.foundNote'); ctx.achievement('note41', 'Look Lower', 'Find the note under the console.'); }
        await ctx.read('ch01.note41');
        if (!this.pressed && !f('ch01.refused')) ctx.say([{ s: 'NOTE', t: 'The handwriting is yours. You don\'t know how you know that. You just do.', dur: 3.8 }]);
        return true;
      case 'cot':
        ctx.say([{ s: 'NOTE', t: 'The sheets are still warm. You don\'t remember lying down.', dur: 3.2 }]);
        if (oriel && !f('ch01.cotLine')) { ctx.set('ch01.cotLine'); ctx.say([{ s: 'ORIEL', t: 'We changed the sheets. We always change the sheets.' }]); }
        return true;
      case 'mug':
        ctx.give('mug'); w.setVisible('mug', false);
        if (oriel) ctx.say([{ s: 'ORIEL', t: 'Careful. It\'s still warm. I keep it warm.' }]);
        else ctx.say([{ s: 'NOTE', t: '“World\'s Okayest Operator.” Still warm. Someone was just here — or someone wants you to think so.', dur: 4 }]);
        return true;
      case 'card': await ctx.read('ch01.card'); return true;
      case 'plaque': await ctx.read('ch01.plaque'); return true;
      case 'notice': await ctx.read('ch01.notice'); ctx.doneOptional('ch01.notice'); return true;
      case 'clock':
        ctx.say([{ s: 'NOTE', t: 'The clock reads 02:11. The second hand twitches, but never moves on.', dur: 3.4 }]);
        if (oriel && !f('ch01.clockLine')) { ctx.set('ch01.clockLine'); ctx.say([{ s: 'ORIEL', t: 'It\'s right, for what it\'s worth. It\'s always eleven minutes past two somewhere in here.' }]); }
        return true;
      case 'plant':
        ctx.say([{ s: 'NOTE', t: 'A fern. The soil is damp. Someone waters it.', dur: 2.6 }]);
        if (oriel && !f('ch01.plantLine')) { ctx.set('ch01.plantLine'); ctx.say([{ s: 'ORIEL', t: 'Dr. Wren brought it down in 2031. It has outlived several people who were told they had more time than a fern.' }]); }
        return true;
      case 'log': ctx.set('ch01.readLog'); await ctx.read('ch01.sessionlog'); return true;
      case 'breaker': return this._breaker(ctx);
      case 'doorExit':
        if (!f('ch01.triedExit')) { ctx.set('ch01.triedExit'); ctx.observe('inspected'); }
        ctx.sfx('locked'); ctx.toast(lockedText.doorExit, { kind: 'warn' });
        if (oriel && !f('ch01.exitLine')) { ctx.set('ch01.exitLine'); ctx.say([{ s: 'ORIEL', t: 'That one stays locked. For now.' }]); }
        return true;
      case 'doorObs':
        if (f('ch01.sawLog')) { w.openDoor('doorObs'); return true; }
        return false;
      default: return false;
    }
  },

  async _terminal(ctx) {
    ctx.set('ch01.readTerminal');
    const pressed = this.pressed, refused = ctx.flag('ch01.refused');
    if (!this.prompted && !pressed && !refused) this._prompt(ctx);
    const pre = [
      { label: 'Where am I?', go: 'where' }, { label: 'Who is Subject 12?', go: 'who' },
      { label: 'Open the door.', go: 'door' }, { label: 'What happens if I press it?', go: 'what' },
    ];
    const delay = ctx.s.obs.firstPressDelay;
    const def = (pressed || refused) ? {
      title: 'ORIEL TERMINAL', sub: 'ASSENT SUITE · L1', start: 'start',
      nodes: {
        start: { out: [
          '~SUBJECT 12 · SESSION 5',
          refused ? '!ASSENT WITHHELD.' : `+ASSENT RECEIVED · RESPONSE ${delay?.toFixed(1)} s`,
          `~SEALED PREDICTION · ASSENT WITHIN ${PREDICTION[0]}–${PREDICTION[1]} s`,
          refused ? '!OUTCOME · DEVIATION' : (delay >= PREDICTION[0] && delay <= PREDICTION[1]) ? '+OUTCOME · MATCH' : '!OUTCOME · DEVIATION',
        ], opts: [{ label: 'Where am I?', go: 'where2' }, { label: 'What is the prediction for?', go: 'pred' }, { label: 'Who is speaking on the intercom?', go: 'who2' }] },
        where2: { out: ['LANTERN DEEP. HALDEN INSTITUTE FOR DECISION SCIENCES.', 'LEVEL 1 OF 6. DEPTH 380 M.', '~SURFACE ACCESS: LOCKED (SEE DIRECTOR).'], opts: [{ label: 'Back', go: 'start' }] },
        pred: { out: ['EVERY ASSENT IS PREDICTED BEFORE IT OCCURS.', 'PREDICTIONS ARE SEALED SO THAT THE SUBJECT CANNOT BE INFLUENCED BY THEM.', '~(THE SUBJECT IS ALWAYS INFLUENCED BY THEM.)'], opts: [{ label: 'Back', go: 'start' }] },
        who2: { out: ['THE INTERCOM IS OPERATED BY THE FACILITY.', '~THE FACILITY WOULD PREFER TO INTRODUCE ITSELF.'], opts: [{ label: 'Back', go: 'start' }] },
      },
    } : {
      title: 'ORIEL TERMINAL', sub: 'ASSENT SUITE · L1', start: 'start',
      nodes: {
        start: { out: ['~LANTERN DEEP // ASSENT SUITE', '~SUBJECT 12 · SESSION 5', '', 'PRESS TO BEGIN.'], opts: pre },
        where: { out: ['QUERY DEFERRED UNTIL ASSENT.'], opts: pre },
        who: { out: ['SUBJECT 12 IS THE PERSON READING THIS LINE.'], opts: pre },
        door: { out: ['!DOOR CONTROL REQUIRES ASSENT.'], opts: pre },
        what: { out: ['~A PREDICTION IS ON FILE.', '~IT IS SEALED UNTIL AFTER ASSENT.'], opts: pre },
      },
    };
    await ctx.terminal(def);
    return true;
  },

  async _breaker(ctx) {
    const w = ctx.world, f = (k) => ctx.flag(k);
    if (!f('ch01.powered')) {
      const p = breakerPuzzle();
      const ok = await ctx.puzzle(p);
      if (!ok) return true;
      const r = p.result;
      ctx.set('ch01.powered'); ctx.set('ch01.cutIntercom', !r.intercom);
      ctx.state.s.puzzles.ch01Breaker = { solved: true, tripped: r.tripped, intercom: r.intercom };
      this._emergency(ctx, true);
      ctx.sfx('power');
      w.unlockDoor('doorCorr'); w.openDoor('doorCorr');
      ctx.objective('Go through to the Observation Wing.');
      if (r.intercom) {
        await ctx.say([
          { s: 'ORIEL', t: 'The door has power.' },
          { s: 'ORIEL', t: 'And I\'m blind in here. You\'ve cut the cameras. It\'s strange — I can hear you breathing on the intercom, and I can\'t see you do it.' },
          { s: 'ORIEL', t: 'The door will hold now. Would you turn the cameras back on? Please.' },
        ]);
        ctx.optional('ch01.cams', 'Restore the cameras (ORIEL asked)');
      } else {
        ctx.observe('ignored');
        w.setScreen('term', ['INTERCOM OFFLINE', 'CAMERAS OFFLINE', '', 'ORIEL: PLEASE RESTORE', 'THE CAMERAS.']);
        await ctx.say([{ s: 'NOTE', t: 'Silence. Real silence, for the first time. Then the terminal across the room begins to type.', dur: 4 }]);
        ctx.optional('ch01.cams', 'Restore the cameras and intercom (the terminal asks)');
      }
      ctx.checkpoint('powered');
      return true;
    }
    if (f('ch01.restored') || f('ch01.keptOff')) { ctx.toast('The feed is stable. Nothing left to change here.'); return true; }
    const c = await ctx.choose('Breaker panel — Feed L1-B', [{ id: 'restore', label: 'Restore lighting and cameras' }, { id: 'leave', label: 'Leave them off' }]);
    if (c === 'restore') {
      ctx.set('ch01.restored'); ctx.observe('followed'); ctx.trust('oriel', 5);
      this._emergency(ctx, false); ctx.sfx('power'); ctx.doneOptional('ch01.cams');
      w.setScreen('term', ['SUBJECT 12 · SESSION 5', '', 'L1 CAMERAS ONLINE.', 'THANK YOU.']);
      await ctx.say([{ s: 'ORIEL', t: f('ch01.cutIntercom') ? 'There you are. And there I am. Thank you. You didn\'t have to.' : 'Thank you. That\'s twice today you\'ve done what I asked. I\'ll try not to read too much into it.' }]);
    } else if (c === 'leave') {
      ctx.set('ch01.keptOff'); ctx.observe('ignored'); ctx.trust('oriel', -5);
      if (!f('ch01.cutIntercom')) await ctx.say([{ s: 'ORIEL', t: 'I\'ll take that as a no.' }]);
    }
    return true;
  },

  async _finish(ctx) {
    const f = (k) => ctx.flag(k);
    const delay = ctx.s.obs.firstPressDelay;
    const found = ['ch01.card', 'ch01.plaque', 'ch01.note41', 'ch01.sessionlog', 'ch01.notice'].filter((d) => ctx.s.inventory.docs.includes(d)).length;
    const lines = [];
    lines.push(f('ch01.refused') ? 'You did not press the button. ORIEL recorded your refusal and turned the button off.' : `You pressed the button after <b>${delay?.toFixed(1)} seconds</b>. ORIEL\'s sealed prediction was ${PREDICTION[0]}–${PREDICTION[1]} seconds.`);
    lines.push(f('ch01.restored') ? 'You restored ORIEL\'s cameras when it asked.' : 'You left ORIEL\'s cameras off.');
    if (f('ch01.cutIntercom')) lines.push('You silenced the intercom.');
    lines.push('<span class="dim">Somewhere, four earlier versions of this summary exist. You do not remember reading them.</span>');
    await ctx.complete('ch02', { lines, stats: `Evidence ${found}/5 · Distance ${ctx.s.obs.distance} m · Presses ${ctx.s.obs.pressCount}` });
  },
};
