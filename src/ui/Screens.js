// Screen stack + reusable UI building blocks (keyboard / gamepad navigable).
import { bus } from '../core/EventBus.js';
import { esc } from '../utils/math.js';

export class ScreenStack {
  constructor(input) {
    this.input = input;
    this.host = document.getElementById('screens');
    this.stack = [];
    window.addEventListener('keydown', (e) => {
      const top = this.top(); if (!top) return;
      if (this.input.rebindTarget) return;
      if (e.code === 'Escape' && top.opts.closable !== false) { e.preventDefault(); e.stopImmediatePropagation(); this.pop(); return; }
      if (['ArrowDown', 'ArrowUp'].includes(e.code) && !(e.target instanceof HTMLInputElement && e.target.type === 'search')) { if (this.#nav(e.code === 'ArrowDown' ? 1 : -1)) e.preventDefault(); }
    }, true);
    bus.on('nav', (d) => { if (this.top()) this.#nav(d); });
    bus.on('action', (a) => {
      const top = this.top(); if (!top) return;
      if (this.input.lastDevice !== 'gamepad') return;
      if (a === 'interact') document.activeElement?.click?.();
      if (a === 'crouch' && top.opts.closable !== false) this.pop(); // B = back
    });
  }
  top() { return this.stack.at(-1); }
  get open() { return this.stack.length > 0; }

  push(el, opts = {}) {
    const host = opts.host || this.host;
    el.classList.add('screen');
    if (opts.solid) el.classList.add('solid');
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-in'));
    const entry = { el, opts, prevFocus: document.activeElement };
    this.stack.push(entry);
    this.input.unlockPointer();
    bus.emit('screen:open', this.stack.length);
    setTimeout(() => (el.querySelector('[autofocus]') || el.querySelector('.menu-item:not([disabled]), button:not([disabled]), input'))?.focus({ preventScroll: true }), 30);
    return entry;
  }
  pop() {
    const e = this.stack.pop(); if (!e) return;
    e.el.classList.remove('is-in');
    setTimeout(() => e.el.remove(), 220);
    bus.emit('sfx', { name: 'uiBack' });
    e.opts.onClose?.();
    bus.emit('screen:close', this.stack.length);
    if (this.stack.length) (this.top().el.querySelector('.is-sel') || this.top().el.querySelector('button:not([disabled])'))?.focus({ preventScroll: true });
  }
  replaceTop(el, opts) { const e = this.stack.pop(); if (e) { e.el.remove(); } return this.push(el, opts); }
  clear() { while (this.stack.length) { const e = this.stack.pop(); e.el.remove(); } bus.emit('screen:close', 0); }

  #nav(d) {
    const top = this.top(); if (!top) return false;
    const items = [...top.el.querySelectorAll('button:not([disabled]), input, select, [tabindex="0"]')].filter((x) => x.offsetParent !== null);
    if (!items.length) return false;
    const i = items.indexOf(document.activeElement);
    const next = items[(i + d + items.length) % items.length];
    next.focus(); next.scrollIntoView?.({ block: 'nearest' });
    bus.emit('sfx', { name: 'tick' });
    return true;
  }
}

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

export function panel(title, body, { foot, onClose, wide } = {}) {
  const el = h('div', {}, h('div', { class: 'panel', style: wide ? 'width:min(1100px,100%);height:100%' : '' },
    h('div', { class: 'panel-head' }, h('h2', {}, title), h('div', { class: 'spacer' }), onClose ? h('button', { class: 'x-btn', 'aria-label': 'Close', onclick: onClose }, '×') : null),
    body, foot ? h('div', { class: 'panel-foot' }, foot) : null));
  return el;
}

export function confirmDialog(stack, text, { yes = 'Confirm', no = 'Cancel', danger } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; resolve(v); };
    const el = h('div', {}, h('div', { class: 'confirm', role: 'alertdialog' },
      h('p', {}, text),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', onclick: () => { stack.pop(); finish(false); } }, no),
        h('button', { class: `btn ${danger ? 'primary' : ''}`, autofocus: true, onclick: () => { stack.pop(); finish(true); } }, yes))));
    stack.push(el, { onClose: () => finish(false) });
  });
}

export const html = { esc };
