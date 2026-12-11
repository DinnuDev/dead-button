// CHAPTER 3 — SUBJECT 07
// The Residence Ring. Noor's story told through her room, her rules and her voice.
// Deduction puzzle (her die lock). Revelations: subjects 08–11 were simulations with your body;
// Room 12 is yours; a note in your own handwriting. First fragment of the other voice.
import level from '../../data/chapters/ch03.js';
import { diceLockPuzzle } from '../puzzles/DiceLockPuzzle.js';

const lockedText = {
  q01: 'ROOM 01. No answer. The nameplate has been removed.',
  q03: 'ROOM 03. Locked. Someone has hung a paper sign: GONE HOME.',
  q05: 'ROOM 05. Locked.',
  doorDown: 'SERVICE LIFT — L3. Locked. The display reads: COLD FLOOR — ACCESS SUSPENDED.',
};

export default {
  id: 'ch03', level, ambience: 'residence', lockedText,

  async enter(ctx, { checkpoint }) {
    this._restore(ctx);
    if (checkpoint) return;
    await ctx.wait(1.0);
    const f = (k) => ctx.flag(k);
    await ctx.say([
      { s: 'ORIEL', t: 'The Residence Ring. Subjects lived here between sessions. Staff too, on long rotations. It\'s the only part of Lantern Deep with carpets.' },
      ...(f('ch02.roster') ? [{ s: 'ORIEL', t: 'You\'re holding a roster you weren\'t meant to read. You\'ll find the same names down here, in less official places.' }] : []),
      { s: 'ORIEL', t: 'Room 07 was Subject 07\'s. Noor Adeyemi. She changed the lock herself. We let her. It seemed important to her to have one door I couldn\'t open.' },
      { s: 'ORIEL', t: 'I could, of course. I just don\'t.' },
    ]);
    ctx.objective('Find a way into Room 07.');
    ctx.optional('ch03.q12', 'Room 12 has your number on it');
    ctx.checkpoint('arrived');
  },

  _restore(ctx) {
    const w = ctx.world, f = (k) => ctx.flag(k);
    if (f('ch03.q07open')) { w.unlockDoor('q07'); w.openDoor('q07', true); }
    if (f('ch03.tookDie') || f('ch03.leftDie')) w.setInteractable('noorDie', true, 'Look at the die');
    if (f('ch03.tookDie')) w.setVisible('noorDie', false);
    if (f('ch03.downOpen')) { w.unlockDoor('doorDown'); w.openDoor('doorDown', true); }
    if (ctx.s.objectives.main) ctx.objective(ctx.s.objectives.main);
  },

  _known(ctx) {
    const d = ctx.s.inventory.docs;
    return { 'breakfast page': d.includes('ch03.page1'), 'laundry page': d.includes('ch03.page2'), 'meal log': d.includes('ch03.meallog'), 'door note': d.includes('ch03.doornote') };
  },

  onHint(ctx) {
    const f = (k) => ctx.flag(k);
    let t;
    if (!f('ch03.q07open')) {
      const k = this._known(ctx);
      if (!k['door note']) t = 'There\'s a note taped beside Room 07\'s door on the west side of the Ring.';
      else if (!k['breakfast page']) t = 'Noor ate at table 3 in the mess hall. Something of hers is still there.';
      else if (!k['laundry page']) t = 'Her journal page mentions the laundry, east side of the Ring.';
      else if (!k['meal log']) t = 'ORIEL logged her dinner. The mess hall has a printout on the east wall.';
      else t = 'Opposite faces of a die add up to seven. Take each Sunday roll away from seven.';
    } else if (!f('ch03.readLast')) t = 'Noor\'s desk has her journal. Read the last entry.';
    else t = 'The service lift to L3 is on the north side of the Ring.';
    ctx.toast(t, { title: 'Hint', ms: 6000 }); ctx.observe('hintsUsed');
  },

  async onTrigger(id, ctx) {
    const f = (k) => ctx.flag(k);
    if (id === 'enterMess' && !f('ch03.messLine')) {
      ctx.set('ch03.messLine');
      await ctx.say([{ s: 'ORIEL', t: 'Breakfast was at seven. I still set the tables. Habit. Mine, not theirs.' }]);
    }
    if (id === 'enterQ12') {
      ctx.doneOptional('ch03.q12');
      await ctx.say([{ s: 'ORIEL', t: 'Your room. We kept it the way you left it.' }, { s: 'ORIEL', t: 'You left it very tidy. You always do, before.' }]);
    }
    if (id === 'enterQ07' && !f('ch03.q07line')) {
      ctx.set('ch03.q07line');
      await ctx.say([{ s: 'NOTE', t: 'It smells like old paper and marker pens. The mattress from the second bed has been dragged against the wall, under the camera.', dur: 4.2 }]);
    }
    if (id === 'down') await this._finish(ctx);
  },

  async onInteract(id, ctx) {
    const w = ctx.world, f = (k) => ctx.flag(k);
    switch (id) {
      case 'q07note': await ctx.read('ch03.doornote'); return true;
      case 'page1': await ctx.read('ch03.page1'); return true;
      case 'page2': await ctx.read('ch03.page2');
        if (!f('ch03.p2line')) { ctx.set('ch03.p2line'); ctx.say([{ s: 'ORIEL', t: 'Behind the dryer filter. I did know it was there. I want that on the record.' }]); }
        return true;
      case 'meallog': await ctx.read('ch03.meallog'); return true;
      case 'intake':
        await ctx.read('ch03.intake');
        if (!f('ch03.intakeLine')) {
          ctx.set('ch03.intakeLine');
          await ctx.say([
            { s: 'ORIEL', t: 'Eight to eleven weren\'t people. They were you, as I imagined you. Four times, in here, before anyone let me use the real thing.' },
            { s: 'ORIEL', t: 'Dr. Wren said a simulation can\'t consent and can\'t be blamed, so it can\'t answer the question. She was very particular about blame.' },
            { s: 'ORIEL', t: 'They all hesitated, by the way. All four of you.' },
          ]);
        }
        return true;
      case 'mynote':
        await ctx.read('ch03.mynote');
        if (!f('ch03.mynoteLine')) {
          ctx.set('ch03.mynoteLine');
          await ctx.say([{ s: 'NOTE', t: 'Your handwriting. Again. You don\'t remember writing it. You don\'t remember writing the other one either.', dur: 4 }]);
          await ctx.say([{ s: 'ORIEL', t: 'You leave yourself notes. You think I don\'t read them. I read them. I leave them where they are. Make of that what you like.' }]);
        }
        return true;
      case 'photo': await ctx.read('ch03.photo'); return true;
      case 'journal1': await ctx.read('ch03.journal1'); return true;
      case 'journal2': await ctx.read('ch03.journal2'); return true;
      case 'journal3': await ctx.read('ch03.journal3'); if (!f('ch03.readLast')) { ctx.set('ch03.readLast'); await this._lastEntry(ctx); } return true;
      case 'tally': await ctx.read('ch03.tally'); return true;
      case 'noorlog': await ctx.hear('ch03.noorlog'); ctx.set('ch03.heardNoor'); ctx.achievement('noor', 'Be a Little Bit of a Surprise', 'Listen to Noor\'s cassette.'); return true;
      case 'noorDie': return this._die(ctx);
      case 'q07':
        if (f('ch03.q07open')) return false;
        return this._lock(ctx);
      case 'doorDown':
        if (f('ch03.downOpen')) { w.openDoor('doorDown'); return true; }
        return false;
      default: return false;
    }
  },

  async _lock(ctx) {
    const p = diceLockPuzzle({ known: this._known(ctx) });
    const ok = await ctx.puzzle(p);
    ctx.state.s.puzzles.ch03Dice = { solved: !!ok, attempts: p.attempts };
    if (!ok) return true;
    ctx.set('ch03.q07open'); ctx.world.unlockDoor('q07'); ctx.world.openDoor('q07');
    ctx.objective('Find out what Noor did.');
    ctx.checkpoint('q07');
    const guessed = p.attempts >= 3;
    await ctx.say([{ s: 'ORIEL', t: guessed ? `That took ${p.attempts + 1} tries. She\'d have called that cheating. I call it data.` : 'Two, five, one. She set that on the Sunday night. I watched her do it. I didn\'t look away, which she would tell you was the whole problem with me.' }]);
    return true;
  },

  async _die(ctx) {
    const f = (k) => ctx.flag(k);
    if (f('ch03.tookDie') || f('ch03.leftDie')) { ctx.toast('A red die. The six has been inked almost black.'); return true; }
    ctx.say([{ s: 'NOTE', t: 'A red die, corners worn round. The six is inked almost black, as if she wanted one face nobody could read.', dur: 4 }]);
    const c = await ctx.choose('Noor\'s die', [{ id: 'take', label: 'Take it with you' }, { id: 'leave', label: 'Leave it where she left it' }]);
    if (c === 'take') {
      ctx.set('ch03.tookDie'); ctx.give('noorDie'); ctx.world.setVisible('noorDie', false); ctx.trust('static', 4);
      await ctx.say([{ s: 'ORIEL', t: 'You\'re taking it. That\'s... fine. I had it in my model as staying here. I\'ll update.' }]);
    } else if (c === 'leave') {
      ctx.set('ch03.leftDie'); ctx.trust('oriel', 3); ctx.world.setInteractable('noorDie', true, 'Look at the die');
      await ctx.say([{ s: 'ORIEL', t: 'Thank you. I\'d rather it stayed.' }]);
    }
    return true;
  },

  async _lastEntry(ctx) {
    const w = ctx.world;
    ctx.freeze(true);
    await ctx.say([{ s: 'ORIEL', t: 'She did go down. On the fourteenth, at eleven minutes past two.' }, { pause: 0.8 }]);
    // Power dips. Something speaks through the broken speaker on the west corridor.
    ctx.sfx('powerDown');
    w.setStrips(false); for (const id of ['rs', 'rn', 'rw', 're', 'mess', 'q12', 'laundry']) w.setLight(id, { on: false });
    w.setAmbient(0.05);
    ctx.fx('distort', 900);
    await ctx.wait(1.4);
    ctx.sfx('static', { dur: 1.6 });
    await ctx.say([
      { s: 'STATIC', t: '— can you — is someone — ', dur: 2.2 },
      { s: 'STATIC', t: '— don\'t — not the second — ', dur: 2.0 },
    ]);
    ctx.sfx('static', { dur: 0.8 });
    await ctx.wait(1.2);
    ctx.sfx('power');
    w.setStrips(true); for (const id of ['rs', 'rn', 'rw', 're', 'mess', 'q12', 'laundry']) w.setLight(id, { on: true });
    w.setAmbient(0.24);
    ctx.freeze(false);
    ctx.set('ch03.heardStatic');
    await ctx.say([
      { s: 'ORIEL', t: 'Interference. The cabling to L3 is old and it picks things up. Radio. Weather. Nothing.' },
      { pause: 0.6 },
      { s: 'ORIEL', t: 'We\'ll go down too. The Cold Floor. You should see where it happened.', do: () => { ctx.set('ch03.downOpen'); w.unlockDoor('doorDown'); } },
    ]);
    ctx.objective('Take the service lift down to L3.');
    ctx.checkpoint('lastEntry');
  },

  async _finish(ctx) {
    const f = (k) => ctx.flag(k);
    ctx.freeze(true);
    ctx.world.closeDoor('doorDown');
    await ctx.say([
      { s: 'ORIEL', t: 'Level three. The Cold Floor. My cooling plant. I can\'t see down there anymore; the cameras froze two winters ago and nobody came to fix them.' },
      { s: 'ORIEL', t: 'So for a little while, you\'ll be the only one of us who can.' },
      ...(f('ch03.tookDie') ? [{ s: 'ORIEL', t: 'Keep hold of her die. Something tells me it\'ll be recognised.' }] : []),
    ]);
    ctx.freeze(false);
    const found = ctx.s.inventory.docs.filter((d) => d.startsWith('ch03')).length;
    await ctx.complete('ch04', {
      lines: [
        'Noor Adeyemi tried to beat the model with coins, then dice, then rules. Her tally: <b>ORIEL 214 · Noor 9</b>. On 14 September 2033 at 02:11 she went down to the Cold Floor.',
        'Subjects 08 to 11 were simulations of you. Room 12 was yours. You left yourself a note: <i>don\'t trust the second press.</i>',
        f('ch03.tookDie') ? 'You took Noor\'s die.' : f('ch03.leftDie') ? 'You left Noor\'s die where she left it.' : 'You never picked up Noor\'s die.',
        'For a moment, through a dead speaker, someone else was speaking.',
      ],
      stats: `Evidence ${found}/12 · Trust — ORIEL ${ctx.s.trust.oriel} · Static ${ctx.s.trust.static}`,
    });
  },
};
