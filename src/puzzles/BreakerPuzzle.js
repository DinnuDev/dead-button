// Chapter 1 — Breaker routing. Power a door without overloading a shared feed that also
// carries ORIEL's cooling (which cannot be isolated). Labels and numbers, never colour alone.
import { h } from '../ui/Screens.js';

export function breakerPuzzle({ capacity = 8 } = {}) {
  const loads = [
    { id: 'cooling', name: 'L3 CORE COOLING', kw: 4, on: true, locked: true, note: 'DO NOT ISOLATE — ORIEL' },
    { id: 'lights', name: 'L1 LIGHTING', kw: 2, on: true },
    { id: 'cameras', name: 'L1 CAMERAS', kw: 2, on: true },
    { id: 'intercom', name: 'L1 INTERCOM', kw: 1, on: true },
    { id: 'door', name: 'DOOR — OBSERVATION WING', kw: 3, on: false },
  ];
  let api; let tripped = 0; let rows = {}; let meter, meterText, engage, meterBox;
  const total = () => loads.filter((l) => l.on).reduce((a, l) => a + l.kw, 0);
  const draw = () => {
    for (const l of loads) {
      const r = rows[l.id];
      r.sw.setAttribute('aria-checked', String(l.on));
      r.sw.querySelector('.bk-state').textContent = l.on ? 'ON' : 'OFF';
    }
    const t = total();
    meter.style.width = `${Math.min(100, (t / capacity) * 100)}%`;
    meter.classList.toggle('over', t > capacity);
    meterText.textContent = `FEED LOAD ${t.toFixed(1)} / ${capacity.toFixed(1)} kW${t > capacity ? '  — OVER LIMIT' : ''}`;
  };
  return {
    title: 'Breaker panel — Feed L1-B',
    hints: [
      'The cooling line cannot be switched off, so it always uses 4 of the 8 kW.',
      'The door needs 3 kW. With cooling, that already makes 7. What fits in the 1 kW left?',
      'Turn off lighting and cameras. The intercom (1 kW) can stay on — or not. Then engage.',
    ],
    result: null,
    mount(el, a) {
      api = a;
      const list = h('div', { class: 'bk-list' });
      for (const l of loads) {
        const sw = h('button', { class: 'bk-sw', role: 'switch', disabled: !!l.locked, 'aria-label': `${l.name} ${l.kw} kilowatts` },
          h('span', { class: 'bk-lever' }), h('span', { class: 'bk-state' }, ''));
        sw.addEventListener('click', () => { l.on = !l.on; a.sfx('tick'); draw(); });
        const row = h('div', { class: `bk-row ${l.locked ? 'is-locked' : ''}` }, sw,
          h('div', { class: 'bk-name' }, l.name, h('small', {}, l.note || '')), h('div', { class: 'bk-kw mono' }, `${l.kw} kW`));
        rows[l.id] = { sw, row }; list.appendChild(row);
      }
      meter = h('div', { class: 'bk-fill' }); meterText = h('div', { class: 'bk-meter-t mono' });
      engage = h('button', { class: 'btn primary', onclick: () => this.engage() }, 'Engage main');
      el.appendChild(h('div', { class: 'bk' }, h('div', { class: 'bk-doc' }, 'Feed L1-B is shared. Exceeding the limit trips the main and resets every breaker.'), list,
        meterBox = h('div', { class: 'bk-meter' }, meter), meterText, h('div', { style: 'display:flex;justify-content:flex-end;margin-top:12px' }, engage)));
      draw();
    },
    // Visual hints: light up the rows that matter and mark the meter, instead of explaining.
    visualHint(n, out) {
      for (const r of Object.values(rows)) r.row.classList.remove('hint-glow', 'hint-off');
      engage.classList.remove('hint-pulse');
      const mark = (ids, cls = 'hint-glow') => ids.forEach((id) => rows[id].row.classList.add(cls));
      const seg = (kw, label) => `<div class="bk-hseg" style="width:${(kw / capacity) * 100}%"><span>${label}</span></div>`;
      // Draw the capacity bar over the load meter itself, so the panel never grows and Engage stays on screen.
      const bar = meterBox.querySelector('.bk-hbar') || meterBox.appendChild(document.createElement('div'));
      out = { set innerHTML(v) { bar.outerHTML = v; } };
      if (n === 1) { mark(['cooling']); out.innerHTML = `<div class="bk-hbar">${seg(4, '4 kW · always on')}</div>`; }
      if (n === 2) { mark(['cooling', 'door']); out.innerHTML = `<div class="bk-hbar">${seg(4, '4')}${seg(3, '3 · door')}<div class="bk-hfree" style="width:${100 / capacity}%">1</div></div>`; }
      if (n >= 3) { mark(['door']); mark(['lights', 'cameras'], 'hint-off'); engage.classList.add('hint-pulse'); out.innerHTML = '<div class="bk-hbar">' + seg(4, '4') + seg(3, '3') + '<div class="bk-hfree" style="width:12.5%">1</div></div>'; }
    },
    engage() {
      const t = total();
      const door = loads.find((l) => l.id === 'door').on;
      if (t > capacity) {
        tripped++; api.sfx('powerDown');
        for (const l of loads) l.on = l.id !== 'door';
        draw();
        api.fail(`Main tripped (${t} kW on an ${capacity} kW feed). Breakers reset.`);
        return;
      }
      if (!door) { api.fail('Feed stable, but the door circuit is still off.'); return; }
      this.result = Object.fromEntries(loads.map((l) => [l.id, l.on]));
      this.result.tripped = tripped;
      api.solve();
    },
  };
}
