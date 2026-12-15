// Chapter 3 — Noor's die lock. A deduction puzzle: the combination is the opposite faces (7 − roll)
// of three rolls recorded in three different places. Shown with pips and numbers, never colour.
import { h } from '../ui/Screens.js';
import { PICTURES } from '../ui/Beacons.js';

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

export function diceLockPuzzle({ answer = [2, 5, 1], known = {} } = {}) {
  const vals = [1, 1, 1]; let attempts = 0; let api;
  return {
    title: 'Room 07 — Noor\'s lock',
    hints: [
      'Noor\'s note says: the opposite of Sunday — breakfast, lunch, dinner. Opposite faces of a die add up to seven.',
      'Her three Sunday rolls are written in three places: a page in the mess hall, a page in the laundry, and ORIEL\'s own meal log.',
      'Breakfast 5, lunch 2, dinner 6. Seven minus each: 2, 5, 1.',
    ],
    get attempts() { return attempts; },
    // Visual hints: pictures instead of explanations.
    visualHint(n, out) { out.innerHTML = `<div class="puz-pic">${PICTURES[['dice-opposite', 'dice-places', 'dice-answer'][Math.min(n, 3) - 1]]()}</div>`; },
    mount(el, a) {
      api = a;
      const faces = vals.map((v, i) => {
        const face = h('div', { class: 'dl-face', role: 'img' }, ...Array.from({ length: 9 }, () => h('i')));
        const num = h('div', { class: 'dl-num' });
        const draw = () => { [...face.children].forEach((p, j) => p.classList.toggle('on', PIPS[vals[i]].includes(j))); num.textContent = String(vals[i]); face.setAttribute('aria-label', `Die ${i + 1} shows ${vals[i]}`); };
        const adj = (d) => { vals[i] = ((vals[i] - 1 + d + 6) % 6) + 1; a.sfx('tick'); draw(); };
        draw();
        return h('div', { class: 'dl-die' }, h('div', { class: 'dl-label' }, ['BREAKFAST', 'LUNCH', 'DINNER'][i]),
          h('button', { class: 'adj', 'aria-label': `Increase die ${i + 1}`, onclick: () => adj(1) }, '▲'), face, num,
          h('button', { class: 'adj', 'aria-label': `Decrease die ${i + 1}`, onclick: () => adj(-1) }, '▼'));
      });
      const known_ = Object.entries(known).filter(([, v]) => v).map(([k]) => k);
      el.appendChild(h('div', { class: 'dl' },
        h('div', { class: 'dl-note' }, 'Three dice are set into a brass plate screwed over the original lock. Scratched beside them: “OPPOSITE OF SUNDAY.”'),
        h('div', { class: 'dl-faces' }, ...faces),
        known_.length ? h('div', { class: 'dl-note' }, `You have read: ${known_.join(' · ')}`) : h('div', { class: 'dl-note' }, 'You haven\'t found any of her Sunday rolls yet.'),
        h('button', { class: 'btn primary', onclick: () => this.tryOpen() }, 'Try the handle')));
    },
    tryOpen() {
      if (vals.every((v, i) => v === answer[i])) { api.solve(); return; }
      attempts++;
      api.fail(attempts >= 3 ? 'The bolt doesn\'t move. You\'re guessing — and the lock was built by someone who hated guessing.' : 'The bolt doesn\'t move.');
    },
  };
}
