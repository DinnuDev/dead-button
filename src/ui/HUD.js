// In-game HUD: interaction prompt, objective, toasts, audio captions, subtitles, choices,
// hold ring, chapter cards, save indicator. Listens to the event bus only.
import { ICONS } from './Beacons.js';
import { bus } from '../core/EventBus.js';
import { settings } from '../settings/Settings.js';
import { esc, wait } from '../utils/math.js';

const $ = (s) => document.querySelector(s);

export class HUD {
  constructor(input) {
    this.input = input;
    this.hud = $('#hud'); this.prompt = $('#prompt'); this.obj = $('#objective'); this.objText = $('.obj-text');
    this.toasts = $('#toasts'); this.captions = $('#captions'); this.sub = $('#subtitle'); this.choices = $('#choices');
    this.ring = $('#hold-ring circle'); this.ringWrap = $('#hold-ring'); this.save = $('#savechip'); this.card = $('#chapter-card');
    this.fps = $('#fps'); this.tInteract = document.getElementById('t-interact');
    this.choiceActive = null;

    bus.on('focus', (f) => this.#focus(f));
    bus.on('hold', (h) => { this.ringWrap.classList.toggle('is-on', !!h); if (h) this.ring.style.strokeDashoffset = String(100.5 * (1 - h.progress)); });
    bus.on('objective', (o) => this.setObjective(o));
    bus.on('toast', (t) => this.toast(t));
    bus.on('caption', (c) => this.caption(c));
    bus.on('subtitle', (s) => this.subtitle(s));
    bus.on('choice:show', (c) => this.showChoice(c));
    bus.on('saved', (s) => { if (!s.ok) return; this.save.textContent = s.slot === 'auto' ? 'Autosaved' : `Saved · slot ${s.slot}`; this.save.classList.add('is-on'); clearTimeout(this.saveT); this.saveT = setTimeout(() => this.save.classList.remove('is-on'), 1800); });
    bus.on('device', () => { this.#focus(this.focus); this.#hintChip(); });
    this.chip = document.createElement('div'); this.chip.id = 'hint-chip'; this.chip.setAttribute('aria-hidden', 'true');
    this.hud.appendChild(this.chip); this.#hintChip();
    this.sub.addEventListener('click', () => bus.emit('dialogue:skip'));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && this.sub.classList.contains('is-on') && !this.choiceActive) { e.preventDefault(); bus.emit('dialogue:skip'); }
      if (this.choiceActive) this.#choiceKey(e);
    });
    bus.on('nav', (d) => { if (this.choiceActive) this.#moveSel(d); });
    bus.on('action', (a) => { if (this.choiceActive && a === 'interact' && this.input.lastDevice === 'gamepad') this.#pick(this.choiceActive.sel); });
  }

  keyLabel(action) {
    const dev = this.input.lastDevice;
    if (dev === 'touch') return null;
    if (dev === 'gamepad') return { interact: 'A', crouch: 'B', archive: 'Y', pause: 'START', hint: 'X' }[action];
    const code = settings.get('bindings')[action]?.[0] || '';
    return code.replace(/^Key/, '').replace(/^Digit/, '').replace('Left', '').replace('Right', '').replace('Arrow', '');
  }

  // Desktop/gamepad counterpart of the pulsing touch Hint button (shown by the stuck nudge).
  #hintChip() { const k = this.keyLabel('hint'); this.chip.innerHTML = `${ICONS.eye}<span>Hint</span>${k ? `<kbd>${esc(k)}</kbd>` : ''}`; }

  #focus(f) {
    this.focus = f;
    this.hud.classList.toggle('has-focus', !!f);
    this.tInteract?.classList.toggle('has-focus', !!f);
    if (!f) { this.prompt.classList.remove('is-on'); return; }
    const k = this.keyLabel('interact');
    const hold = f.kind === 'button' ? '<span class="p-sub">tap · hold · or wait</span>' : '';
    this.prompt.className = `is-on k-${f.kind}`;
    // An icon says what kind of thing it is at a glance (same icons as the hint markers).
    const icon = ICONS[{ door: 'door', document: 'read', recording: 'eye', terminal: 'eye', puzzle: 'hand', item: 'hand', button: 'hand', inspect: 'eye' }[f.kind] || 'hand'];
    this.prompt.innerHTML = `<span class="p-icon">${icon}</span>${k ? `<kbd>${esc(k)}</kbd>` : ''}${esc(f.prompt)}${hold}`;
  }

  setObjective(o) {
    if (!o) { this.obj.classList.remove('is-on'); return; }
    this.objText.textContent = o.text;
    this.obj.classList.add('is-on');
    if (o.flash !== false) { this.obj.classList.remove('flash'); void this.obj.offsetWidth; this.obj.classList.add('flash'); }
  }

  toast({ text, title, kind = 'info', ms = 3600 }) {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.innerHTML = `${title ? `<small>${esc(title)}</small>` : ''}${esc(text)}`;
    this.toasts.appendChild(el);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ms);
  }

  caption(text) {
    if (!settings.get('subtitles')) return;
    const el = document.createElement('div'); el.className = 'caption'; el.textContent = text;
    this.captions.appendChild(el);
    while (this.captions.children.length > 3) this.captions.firstChild.remove();
    setTimeout(() => el.remove(), 2600);
  }

  subtitle(s) {
    if (!s) { this.sub.classList.remove('is-on'); return; }
    // Subtitles can be turned off for dialogue *audio*; but since voices are abstract, essential
    // lines stay visible regardless — the setting only hides captions for ambient sounds.
    this.sub.className = `is-on ${s.speaker.cls}`;
    this.sub.querySelector('.sub-speaker').textContent = s.speaker.name;
    this.sub.querySelector('.sub-text').textContent = s.text;
  }

  showChoice({ prompt, options, timeout, resolve }) {
    this.choices.innerHTML = '';
    if (prompt) { const p = document.createElement('div'); p.className = 'ch-prompt'; p.textContent = prompt; this.choices.appendChild(p); }
    options.forEach((o, i) => {
      const b = document.createElement('button'); b.className = 'choice'; b.setAttribute('role', 'option');
      b.innerHTML = `<kbd>${i + 1}</kbd><span>${esc(o.label)}</span>`;
      b.addEventListener('click', () => this.#pick(i));
      b.addEventListener('pointerenter', () => this.#select(i));
      this.choices.appendChild(b);
    });
    if (timeout) { const bar = document.createElement('div'); bar.className = 'ch-timer'; this.choices.appendChild(bar); bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: timeout * 1000, fill: 'forwards' }); }
    this.choices.classList.add('is-on');
    this.choiceActive = { options, resolve, sel: 0, timer: timeout ? setTimeout(() => this.#pick(-1), timeout * 1000) : null };
    this.#select(0);
    this.input.unlockPointer();
    bus.emit('choice:open');
  }
  #select(i) { if (!this.choiceActive) return; this.choiceActive.sel = i; [...this.choices.querySelectorAll('.choice')].forEach((b, j) => b.classList.toggle('is-sel', j === i)); }
  #moveSel(d) { const n = this.choiceActive.options.length; this.#select((this.choiceActive.sel + d + n) % n); bus.emit('sfx', { name: 'tick' }); }
  #choiceKey(e) {
    const n = this.choiceActive.options.length;
    const num = parseInt(e.key, 10);
    if (num >= 1 && num <= n) { e.preventDefault(); this.#pick(num - 1); }
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); this.#moveSel(1); }
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); this.#moveSel(-1); }
    else if (e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); this.#pick(this.choiceActive.sel); }
  }
  #pick(i) {
    const c = this.choiceActive; if (!c) return;
    clearTimeout(c.timer); this.choiceActive = null;
    this.choices.classList.remove('is-on');
    bus.emit('sfx', { name: 'ui' });
    bus.emit('choice:close');
    c.resolve(i < 0 ? null : c.options[i].id);
  }

  async chapterCard(num, title, hold = 2600) {
    this.card.querySelector('.cc-num').textContent = num;
    this.card.querySelector('.cc-title').textContent = title;
    this.card.classList.add('is-on');
    await wait(hold);
    this.card.classList.remove('is-on');
    await wait(900);
  }
  setFps(v) { this.fps.textContent = settings.get('showFps') && v ? `${v} fps` : ''; }
}
