// In-world overlays: terminals, documents, the Archive (inventory/evidence), puzzles, endings.
import { h, panel } from './Screens.js';
import { bus } from '../core/EventBus.js';
import { wait, esc } from '../utils/math.js';
import { DOCUMENTS } from '../../data/documents/index.js';
import { CHAPTERS } from '../chapters/index.js';

// ---------------- TERMINAL ----------------
// A terminal is a small node graph: { start: 'id', nodes: { id: { out: [lines|fn], opts: [{label, go, do, if, danger}] } } }
export class TerminalUI {
  constructor(game) { this.g = game; }
  open(def, ctx) {
    return new Promise((resolve) => {
      const out = h('div', { class: 'term-out', 'aria-live': 'polite' });
      const opts = h('div', { class: 'term-opts' });
      const el = h('div', {}, h('div', { class: 'term', role: 'dialog', 'aria-label': def.title || 'Terminal' },
        h('div', { class: 'term-head' }, h('span', {}, def.title || 'ORIEL TERMINAL'), h('span', {}, def.sub || 'LANTERN DEEP · L1')), out, opts));
      let closed = false; let result = null;
      const entry = this.g.screens.push(el, { onClose: () => { closed = true; resolve(result); } });
      const print = async (line) => {
        const [cls, text] = typeof line === 'string' ? line.startsWith('!') ? ['warn', line.slice(1)] : line.startsWith('~') ? ['sys', line.slice(1)] : line.startsWith('+') ? ['ok', line.slice(1)] : line.startsWith('^') ? ['human', line.slice(1)] : ['', line] : [line.cls, line.t];
        const row = h('div', { class: cls }); out.appendChild(row);
        const reduce = document.documentElement.classList.contains('reduced-motion');
        if (reduce || text.length > 220) { row.textContent = text; }
        else { for (let i = 0; i < text.length; i += 3) { if (closed) return; row.textContent = text.slice(0, i + 3); if (i % 12 === 0) bus.emit('sfx', { name: 'key' }); await wait(8); } }
        out.scrollTop = out.scrollHeight;
      };
      const go = async (id) => {
        const node = def.nodes[id]; if (!node) return;
        opts.innerHTML = '';
        if (node.do) { const r = node.do(ctx); if (r !== undefined) result = r; }
        const lines = typeof node.out === 'function' ? node.out(ctx) : node.out || [];
        for (const ln of lines) { if (closed) return; await print(ln); await wait(40); }
        const list = (typeof node.opts === 'function' ? node.opts(ctx) : node.opts || []).filter((o) => !o.if || o.if(ctx));
        list.push({ label: node.exitLabel || 'Log off', exit: true });
        list.forEach((o, i) => opts.appendChild(h('button', { class: `term-opt ${o.danger ? 'danger' : ''}`, onclick: async () => {
          bus.emit('sfx', { name: 'key' });
          if (o.exit) { this.g.screens.pop(); return; }
          await print({ cls: 'sys', t: `> ${o.label}` });
          if (o.do) { const r = await o.do(ctx); if (r !== undefined) result = r; }
          if (o.close) { this.g.screens.pop(); return; }
          if (o.go) go(o.go);
        } }, `${i + 1}. ${o.label}`)));
        opts.querySelector('button')?.focus();
      };
      el.addEventListener('keydown', (e) => { const n = parseInt(e.key, 10); const b = opts.querySelectorAll('button')[n - 1]; if (b) { e.preventDefault(); b.click(); } });
      go(def.start || 'start');
    });
  }
}

// ---------------- DOCUMENTS ----------------
export function renderDoc(doc) {
  const cls = `doc ${doc.style || ''}`;
  if (doc.lines) { // transcript (recording)
    return h('div', { class: `${cls} transcript` }, h('div', { class: 'doc-meta' }, doc.meta || ''), h('h3', {}, doc.title),
      ...doc.lines.map((l) => h('div', { class: 'ln' }, h('span', { class: 'who' }, l.s), h('span', {}, l.t))));
  }
  return h('div', { class: cls }, h('div', { class: 'doc-meta' }, doc.meta || ''), h('h3', {}, doc.title), ...doc.body.map((p) => h('p', { html: p })));
}
export function openDocument(game, id) {
  const doc = DOCUMENTS[id]; if (!doc) { console.warn('missing doc', id); return Promise.resolve(); }
  return new Promise((resolve) => {
    bus.emit('sfx', { name: 'paper' });
    const body = h('div', { class: 'panel-body' }, renderDoc(doc));
    game.screens.push(panel(doc.kindLabel || (doc.lines ? 'Recording transcript' : 'Document'), body, { onClose: () => game.screens.pop(), foot: [h('button', { class: 'btn', autofocus: true, onclick: () => game.screens.pop() }, 'Close')] }), { onClose: resolve });
  });
}

// ---------------- ARCHIVE ----------------
export class ArchiveUI {
  constructor(game) { this.g = game; }
  async open({ meta = false } = {}) {
    const g = this.g;
    const m = await g.saves.getMeta();
    const inv = g.state.data.inventory;
    const ids = meta ? m.archive : [...inv.docs, ...inv.recs];
    const items = meta ? [] : inv.items;
    let tab = items.length && !ids.length ? 'items' : 'evidence';
    let q = ''; let sel = null;
    const listEl = h('div', { class: 'arch-list' }); const view = h('div', { class: 'arch-view' });
    const search = h('input', { class: 'arch-search', type: 'search', placeholder: 'Search evidence…', 'aria-label': 'Search evidence' });
    search.addEventListener('input', () => { q = search.value.toLowerCase(); draw(); });
    const tabs = h('div', { class: 'tabs' });
    const drawTabs = () => { tabs.innerHTML = ''; for (const [k, l] of [['evidence', `Evidence (${ids.length})`], ...(meta ? [] : [['items', `Items (${items.length})`], ['objectives', 'Objectives']])]) tabs.appendChild(h('button', { class: `tab ${tab === k ? 'is-on' : ''}`, onclick: () => { tab = k; sel = null; drawTabs(); draw(); } }, l)); };
    const draw = () => {
      listEl.innerHTML = ''; view.innerHTML = '';
      if (tab === 'evidence') {
        listEl.appendChild(search);
        const docs = ids.map((id) => ({ id, ...DOCUMENTS[id] })).filter((d) => d.title && (!q || (d.title + (d.body || []).join(' ') + (d.lines || []).map((l) => l.t).join(' ')).toLowerCase().includes(q)));
        const byCh = {};
        for (const d of docs) (byCh[d.chapter] ||= []).push(d);
        for (const c of CHAPTERS) if (byCh[c.id]) {
          listEl.appendChild(h('div', { class: 'obj-label', style: 'padding:10px 16px 4px' }, `Ch. ${c.num} — ${c.title}`));
          for (const d of byCh[c.id]) listEl.appendChild(h('button', { class: `arch-item ${sel === d.id ? 'is-on' : ''}`, onclick: () => { sel = d.id; draw(); } }, d.title, h('small', {}, d.lines ? 'Recording' : 'Document', d.optional ? h('span', { class: 'opt' }, ' · optional') : ' · story')));
        }
        if (!docs.length) listEl.appendChild(h('div', { class: 'arch-empty' }, q ? 'Nothing matches.' : 'Nothing collected yet.'));
        if (sel && DOCUMENTS[sel]) {
          view.appendChild(renderDoc(DOCUMENTS[sel]));
          if (DOCUMENTS[sel].lines && !meta) view.appendChild(h('div', { style: 'text-align:center;margin-top:16px' }, h('button', { class: 'btn', onclick: () => { g.screens.clear(); g.resume(); g.dialogue.play(DOCUMENTS[sel].lines, { interrupt: true }); } }, 'Replay recording')));
        } else view.appendChild(h('div', { class: 'arch-empty' }, 'Select an entry. Optional evidence is marked in amber.'));
      } else if (tab === 'items') {
        for (const it of items) listEl.appendChild(h('button', { class: `arch-item ${sel === it.id ? 'is-on' : ''}`, onclick: () => { sel = it.id; draw(); } }, it.name, h('small', {}, it.kind || 'item')));
        if (!items.length) listEl.appendChild(h('div', { class: 'arch-empty' }, 'You are carrying nothing.'));
        const it = items.find((x) => x.id === sel);
        view.appendChild(it ? h('div', { class: 'doc' }, h('div', { class: 'doc-meta' }, it.kind || 'item'), h('h3', {}, it.name), h('p', {}, it.desc)) : h('div', { class: 'arch-empty' }, 'Select an item.'));
      } else {
        const o = g.state.data.objectives;
        view.appendChild(h('div', { class: 'doc' }, h('div', { class: 'doc-meta' }, 'Current'), h('h3', {}, o.main || '—'),
          o.optional.length ? h('div', { class: 'doc-meta', style: 'margin-top:20px' }, 'Optional') : null,
          ...o.optional.map((x) => h('p', { class: x.done ? 'dim' : '' }, `${x.done ? '✓' : '○'} ${x.text}`))));
      }
    };
    drawTabs(); draw();
    const body = h('div', { style: 'display:flex;flex-direction:column;flex:1;min-height:0' }, tabs, h('div', { class: 'arch' }, listEl, view));
    g.screens.push(panel(meta ? 'Archive — all runs' : 'Archive', body, { wide: true, onClose: () => g.screens.pop() }), { onClose: () => { if (!meta) g.resume(); } });
  }
}

// ---------------- PUZZLE HOST ----------------
// A puzzle module exports { title, mount(container, api) } where api = { solve(), fail(msg), status(text), hint() }.
export function openPuzzle(game, puzzle, ctx) {
  return new Promise((resolve) => {
    const area = h('div', { class: 'puz-body' });
    const hintEl = h('div', { class: 'puz-hint', 'aria-live': 'polite' }, '');
    const status = h('span', { class: 'puz-status' }, '');
    let hintLevel = 0; let solved = false;
    const hintBtn = h('button', { class: 'btn ghost', onclick: () => showHint() }, 'Hint');
    const showHint = () => {
      if (!puzzle.hints?.length) return;
      const n = Math.min(hintLevel + 1, puzzle.hints.length);
      // Visual hints: the puzzle highlights what matters itself; the text stays as a screen-reader label.
      if (puzzle.visualHint) { hintEl.textContent = ''; hintEl.setAttribute('aria-label', puzzle.hints[n - 1]); puzzle.visualHint(n, hintEl); }
      else hintEl.textContent = `Hint ${n}/${puzzle.hints.length}: ${puzzle.hints[n - 1]}`;
      if (hintLevel >= puzzle.hints.length) return;
      hintLevel++; game.state.observe('hintsUsed'); ctx?.onHint?.(hintLevel);
    };
    const el = h('div', {}, h('div', { class: 'puz', role: 'dialog', 'aria-label': puzzle.title },
      h('div', { class: 'panel-head' }, h('h2', {}, puzzle.title), h('div', { class: 'spacer' }), status, game.settings.get('hints') ? hintBtn : null, h('button', { class: 'x-btn', 'aria-label': 'Close', onclick: () => game.screens.pop() }, '×')),
      area, hintEl));
    const onHintKey = (a) => { if (a === 'hint') showHint(); };
    const off = bus.on('action', onHintKey);
    game.screens.push(el, { onClose: () => { off(); puzzle.unmount?.(); resolve(solved); } });
    puzzle.mount(area, {
      solve: async () => { if (solved) return; solved = true; status.textContent = 'RESOLVED'; bus.emit('sfx', { name: 'success' }); await wait(900); if (game.screens.top()?.el === el) game.screens.pop(); },
      fail: (msg) => { bus.emit('sfx', { name: 'fail' }); if (msg) hintEl.textContent = msg; },
      status: (t) => { status.textContent = t; },
      sfx: (n) => bus.emit('sfx', { name: n }),
      state: game.state, ctx,
    });
  });
}

// ---------------- ENDING / CHAPTER SUMMARY ----------------
export function chapterSummary(game, { num, title, lines, stats }) {
  return new Promise((resolve) => {
    const el = h('div', {}, h('div', { class: 'ending' },
      h('div', { class: 'cc-num' }, `CHAPTER ${String(num).padStart(2, '0')} COMPLETE`),
      h('h2', {}, title),
      ...lines.map((l) => h('p', { html: l })),
      stats ? h('div', { class: 'doc-meta', style: 'margin:24px 0', html: stats }) : null,
      h('button', { class: 'btn primary', autofocus: true, onclick: () => { if (performance.now() - shownAt > 1500) game.screens.pop(); } }, 'Continue')));
    const shownAt = performance.now();
    game.screens.push(el, { solid: true, closable: false, onClose: resolve });
  });
}
export { esc };
