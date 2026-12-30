// Small DOM helpers. Strings only ever become text nodes, so nothing from the sheet can turn into markup.
import { PATHS, soften } from './icons.js';

const SVG = new Set(['svg', 'path', 'circle', 'ellipse', 'g', 'defs', 'linearGradient', 'stop']);

export function h(tag, props, ...children) {
  const el = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) el.style.setProperty(`--${n}`, x);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(9).filter((c) => c != null && c !== false));
  return el;
}

const ICONS = {
  home: 'M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z',
  activity: 'M5 7h14M5 12h14M5 17h8',
  insights: 'M5 19v-6M10 19V6M15 19v-9M20 19V4',
  plan: 'M4 7l1.8 1.8L9 5.5M4 16l1.8 1.8L9 14.5M12.5 7.5H20M12.5 16.5H20',
  plus: 'M12 5v14M5 12h14',
  sync: 'M19 12a7 7 0 1 1-2.1-5M19 3.8v4h-4',
  repeat: 'M17 4l3 3-3 3M20 7H8a4 4 0 0 0-4 4v1M7 20l-3-3 3-3M4 17h12a4 4 0 0 0 4-4v-1',
  clock: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5V12l3 2',
  bell: 'M6.5 17v-6a5.5 5.5 0 0 1 11 0v6l1.5 1.5H5zM10.5 21h3',
  search: 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12M15 15l4.5 4.5',
  settings: 'M10.4 5.3L10.7 3.0L13.3 3.0L13.6 5.3L15.6 6.1L17.4 4.7L19.3 6.6L17.9 8.4L18.7 10.4L21.0 10.7L21.0 13.3L18.7 13.6L17.9 15.6L19.3 17.4L17.4 19.3L15.6 17.9L13.6 18.7L13.3 21.0L10.7 21.0L10.4 18.7L8.4 17.9L6.6 19.3L4.7 17.4L6.1 15.6L5.3 13.6L3.0 13.3L3.0 10.7L5.3 10.4L6.1 8.4L4.7 6.6L6.6 4.7L8.4 6.1zM12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6',
  back: 'M14.5 6 8.5 12l6 6',
  next: 'M9.5 6l6 6-6 6',
  down: 'M7 10l5 5 5-5',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'M5.5 12.5l4.3 4.3L18.5 8',
  erase: 'M10.2 6h7.3a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-7.3a3 3 0 0 1-2.2-1l-3.4-3.7a2 2 0 0 1 0-2.6L8 7a3 3 0 0 1 2.2-1zM12.2 10l4 4M16.2 10l-4 4',
  trash: 'M4.8 7h14.4M9 7v-.6A2.4 2.4 0 0 1 11.4 4h1.2A2.4 2.4 0 0 1 15 6.4V7M6.4 7l.75 10.1A3.2 3.2 0 0 0 10.34 20h3.32a3.2 3.2 0 0 0 3.19-2.9L17.6 7M10.3 11.2v4.6M13.7 11.2v4.6',
  lock: 'M8 10.5V8a4 4 0 0 1 8 0v2.5M7.5 10.5h9a2.5 2.5 0 0 1 2.5 2.5v4.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 17.5V13a2.5 2.5 0 0 1 2.5-2.5zM12 14.3v1.9',
  face: 'M4 8.5V7a3 3 0 0 1 3-3h1.5M15.5 4H17a3 3 0 0 1 3 3v1.5M20 15.5V17a3 3 0 0 1-3 3h-1.5M8.5 20H7a3 3 0 0 1-3-3v-1.5M8.8 9v1.2M15.2 9v1.2M12 9v3a1 1 0 0 1-1 1M9 15.8c1.8 1.4 4.2 1.4 6 0',
  table: 'M4 4.5h16v15H4zM4 10h16M10 10v9.5',
  message: 'M4 5h16v12h-8l-4 3v-3H4zM8.5 9.5h7M8.5 12.8h4',
  auto: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16M12 4v16M12 9.5h7M12 14.5h7',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4',
  moon: 'M19.5 14.2A8 8 0 1 1 9.8 4.5a6.5 6.5 0 0 0 9.7 9.7',
  copy: 'M9 9h10v11H9zM15 5H5v11',
  power: 'M12 4v8M7.5 6.8a7.5 7.5 0 1 0 9 0',
  digits: 'M4 7h16v10H4zM8.2 12h.01M12 12h.01M15.8 12h.01',
  calendar: 'M5 6h14v14H5zM5 10.5h14M9 4v3.5M15 4v3.5',
  out: 'M12 15V5M8 9l4-4 4 4M5 19h14',
  other: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14M12 9.5v5M9.5 12h5',
};
for (const name in ICONS) ICONS[name] = soften(ICONS[name]);
export const icon = (name) => h('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, h('path', { d: PATHS[name] || ICONS[name] || ICONS.other }));

/** An iPhone switch. It moves only once the setting really changed and the page is drawn anew. */
export const switchRow = (pic, label, small, checked, onclick) => h('label', { class: 'switch-row' }, icon(pic), h('span', { class: 'grow' }, label, small && h('small', null, small)),
  h('input', { type: 'checkbox', role: 'switch', 'aria-label': label, checked, onclick: (e) => { e.preventDefault(); onclick(e); } }));

/* ---------- focus ---------- */
const nameFor = (el) => el.getAttribute('aria-label') || el.textContent;

/** Remembers the focused control in `root`. The answer finds it again after `root` was redrawn and focuses it. */
export function markFocus(root) {
  const el = document.activeElement;
  if (!el || !root?.contains(el) || el === root) return () => {};
  const alike = () => [...root.querySelectorAll(el.tagName)];
  const at = alike().indexOf(el), name = nameFor(el), nth = alike().filter((x) => nameFor(x) === name).indexOf(el);
  return () => {
    const now = alike(), found = now.filter((x) => nameFor(x) === name)[nth] || now[at];
    // The control can come back switched off, like "Next month" on the last month: then its neighbour.
    (found?.disabled ? found.parentElement.querySelector('button:not(:disabled)') : found)?.focus({ preventScroll: true });
  };
}

/* ---------- bottom sheet, built on <dialog> for focus trapping and the inert page behind it ---------- */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function openSheet(title, build, { className = '', onClose } = {}) {
  const dialog = h('dialog', { class: `sheet ${className}`, 'aria-label': title });
  const refocus = markFocus(document.querySelector?.('main'));
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    dialog.classList.add('closing');
    dialog.style.transform = '';
    setTimeout(() => { stopKeyboard(); dialog.close(); dialog.remove(); refocus(); onClose?.(); }, calm() ? 0 : 200);
  };
  const head = h('header', { class: 'sheet-head' },
    h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, icon('close')),
    // Opening focus goes to the title, so no button shows a focus ring and VoiceOver reads what opened.
    h('h2', { tabindex: -1, autofocus: true }, title));
  dialog.append(head, ...[build(close)].flat());
  // What scrolls slides under the title, so the title gets an edge.
  dialog.addEventListener('scroll', (e) => { if (e.target.matches('.sheet-body, .entry-body')) head.classList.toggle('scrolled', e.target.scrollTop > 2); }, true);
  // A second tap while the sheet slides away must not save or delete twice.
  dialog.addEventListener('click', (e) => { if (closing) { e.stopPropagation(); e.preventDefault(); } }, true);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('pointerdown', (e) => { const box = dialog.getBoundingClientRect(); if (e.target === dialog && (e.clientY < box.top || e.clientY > box.bottom)) close(); });

  // Drag the head down to dismiss.
  let from = null;
  head.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) { from = e.clientY; head.setPointerCapture(e.pointerId); dialog.classList.add('dragging'); } });
  head.addEventListener('pointermove', (e) => { if (from != null) dialog.style.transform = `translateY(${Math.max(0, e.clientY - from)}px)`; });
  const drop = (e) => {
    if (from == null) return;
    const moved = e.clientY - from;
    from = null;
    dialog.classList.remove('dragging');
    if (moved > 90) close(); else dialog.style.transform = '';
  };
  head.addEventListener('pointerup', drop);
  head.addEventListener('pointercancel', () => { from = null; dialog.classList.remove('dragging'); dialog.style.transform = ''; });

  // iOS lays the keyboard over fixed content, so lift the sheet to just above it. Measured, not calculated: with the keyboard
  // open, an installed app puts "bottom: 0" higher than the screen's height says. And only while a field is being typed in:
  // iOS can go on reporting a keyboard that has closed.
  const vv = window.visualViewport;
  let lift = 0;
  const onKeyboard = () => {
    const typing = dialog.contains(document.activeElement) && document.activeElement.matches('input:not([type=date]), textarea');
    const { bottom } = dialog.getBoundingClientRect(), slide = new DOMMatrix(getComputedStyle(dialog).transform).m42;
    // Safari may scroll the page for the keyboard and still count that scroll in offsetTop, so pageTop - scrollY.
    lift = typing ? Math.max(0, lift + bottom - slide - (vv.pageTop - scrollY + vv.height)) : 0;
    dialog.style.setProperty('--kb', `${lift}px`);
    dialog.style.setProperty('--vh', typing ? `${vv.height}px` : '100dvh');
  };
  const stopKeyboard = () => { vv?.removeEventListener('resize', onKeyboard); vv?.removeEventListener('scroll', onKeyboard); };
  if (vv) {
    vv.addEventListener('resize', onKeyboard); vv.addEventListener('scroll', onKeyboard);
    dialog.addEventListener('focusin', onKeyboard); dialog.addEventListener('focusout', onKeyboard);
  }

  document.body.append(dialog);
  dialog.showModal();
  return { dialog, close };
}

/**
 * Asks before anything is deleted. `run` returns the reason when it failed (the popup stays open and shows it),
 * else a function to call once the popup is gone, such as a toast.
 */
export function confirmDelete(title, text, run, verb = 'Delete') {
  openSheet(title, (close) => {
    const error = h('p', { class: 'hint', role: 'status' });
    const no = h('button', { class: 'btn quiet', onclick: close }, 'Cancel');
    const yes = h('button', { class: 'btn danger', onclick: async () => {
      yes.disabled = no.disabled = true;
      yes.replaceChildren(...turning('One moment…'));
      const res = await run();
      if (typeof res !== 'string') { close(); res?.(); return; }
      error.textContent = res;
      yes.disabled = no.disabled = false;
      yes.textContent = verb;
    } }, verb);
    return h('div', { class: 'sheet-body' }, h('p', null, text), error, h('div', { class: 'pair' }, no, yes));
  }, { className: 'ask' });
}

/* ---------- a bubble under the button that opened it ---------- */
let bubbleShut = 0;
export function openBubble(anchor, title, build) {
  if (Date.now() - bubbleShut < 300) return; // this tap on the same button has just closed it
  const box = anchor.getBoundingClientRect(), page = (anchor.closest('.app') || document.body).getBoundingClientRect();
  const el = h('div', { class: 'bubble', popover: 'auto', role: 'dialog', 'aria-label': title, vars: {
    top: `${box.bottom + 8}px`, right: `${innerWidth - page.right + 12}px`, tip: `${page.right - 12 - (box.left + box.width / 2)}px`, wide: `${page.width - 24}px`,
  } });
  const close = () => el.hidePopover();
  el.append(h('h2', { tabindex: -1, autofocus: true }, title), ...[build(close)].flat(9).filter(Boolean));
  el.addEventListener('toggle', (e) => { if (e.newState === 'closed') { bubbleShut = Date.now(); el.remove(); } });
  document.body.append(el);
  el.showPopover();
}

/* ---------- waiting ---------- */
/** A small turning ring and what it is waiting for, for a button or a line of text. */
export const turning = (text) => [h('span', { class: 'spin', 'aria-hidden': 'true' }), text];
/** Every ring turns by the same clock, so one that is drawn again goes on where it was. */
export const keepTurning = (root) => root.getAnimations?.({ subtree: true }).forEach((a) => { if (a.animationName === 'turn') a.startTime = 0; });

/* ---------- pull down to refresh ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PULL = 64; // how far the circle must come down
/** Pulling `scroller` down from its very top runs `run`; the circle turns until it is done. */
export function pullToRefresh(scroller, run) {
  const mark = h('div', { class: 'pull', 'aria-hidden': 'true' }, h('span', { class: 'turner' }, icon('sync')));
  scroller.after(mark);
  let start = null, active = false, y = 0, busy = false;
  const place = (to) => { y = to; mark.style.setProperty('--y', `${to}px`); mark.classList.toggle('ready', to >= PULL); };
  scroller.addEventListener('touchstart', (e) => { start = !busy && e.touches.length === 1 && scroller.scrollTop <= 0 ? [e.touches[0].clientX, e.touches[0].clientY] : null; active = false; }, { passive: true });
  scroller.addEventListener('touchmove', (e) => {
    if (!start) return;
    const dx = e.touches[0].clientX - start[0], dy = e.touches[0].clientY - start[1];
    if (!active) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dy < Math.abs(dx) * 1.5) { start = null; return; } // a swipe on a row, or an ordinary scroll
      active = true;
      mark.classList.add('dragging');
    }
    if (e.cancelable) e.preventDefault();
    place(100 * (1 - Math.exp(-Math.max(0, dy) / 130))); // gives way less and less, without a hard stop
    mark.style.setProperty('--turn', `${y * 4}deg`);
  }, { passive: false });
  const end = async (e) => {
    if (!active) return;
    start = null;
    active = false;
    mark.classList.remove('dragging');
    if (e.type !== 'touchend' || y < PULL) { place(0); return; }
    busy = true;
    place(PULL);
    mark.classList.add('busy');
    // A quick answer still gets one full turn, and it goes on turning while it slides away.
    try { await Promise.all([run(), sleep(800)]); } finally { place(0); await sleep(300); mark.classList.remove('busy'); busy = false; }
  };
  scroller.addEventListener('touchend', end);
  scroller.addEventListener('touchcancel', end);
}

/* ---------- swipe a row left to delete it ---------- */
const OPEN = 88; // width of the bin
let shutOpen = null;
document.addEventListener?.('pointerdown', (e) => { if (shutOpen && !e.target.closest('.swipe.open')) shutOpen(); }, true);

/** The red button with a bin, at the right of a sheet's head. */
export const bin = (label, onclick) => h('button', { class: 'icon-btn bin', 'aria-label': label, onclick }, icon('trash'));

/** A short swipe shows the bin, a long one asks at once. The same bin is in the row's edit sheet, so VoiceOver skips this one. */
export function swipeRow(row, onDelete) {
  const button = h('button', { class: 'swipe-delete', tabindex: -1, 'aria-hidden': 'true', onclick: () => { shut(); onDelete(); } }, icon('trash'));
  const wrap = h('div', { class: 'swipe' }, button, row);
  let start = null, base = 0, dx = 0, moved = false;
  const place = (x) => { dx = x; wrap.style.setProperty('--dx', `${x}px`); };
  function shut() {
    place(0);
    wrap.classList.remove('open');
    if (shutOpen === shut) shutOpen = null;
    wrap.dispatchEvent(new Event('swipeshut', { bubbles: true }));
  }
  row.addEventListener('pointerdown', (e) => { if (e.isPrimary && e.button === 0) { start = [e.clientX, e.clientY]; base = dx; moved = false; } });
  row.addEventListener('pointermove', (e) => {
    if (!start) return;
    const x = e.clientX - start[0], y = e.clientY - start[1];
    if (!moved) {
      if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y)) return;
      moved = true;
      row.setPointerCapture(e.pointerId);
      wrap.classList.add('dragging');
    }
    place(Math.min(0, base + x));
  });
  const end = (e) => {
    if (!start) return;
    start = null;
    wrap.classList.remove('dragging');
    if (!moved) return;
    if (e.type === 'pointerup' && -dx > wrap.clientWidth * 0.55) { shut(); onDelete(); return; }
    if (-dx < OPEN / 2) { shut(); return; }
    place(-OPEN);
    wrap.classList.add('open');
    shutOpen = shut;
  };
  row.addEventListener('pointerup', end);
  row.addEventListener('pointercancel', end);
  // The tap that ends a swipe, or closes an open row, must not open the row.
  row.addEventListener('click', (e) => {
    if (!moved && !dx) return;
    if (!moved) shut();
    moved = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);
  return wrap;
}

/* ---------- toast ---------- */
let toastTimer;
export function toast(text, ...buttons) {
  const actions = buttons.filter(Boolean);
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, h('span', null, text),
    actions.map((a) => h('button', { onclick: () => { el.remove(); a.run(); } }, a.label)));
  // Inside an open sheet it must live in the dialog, or it would sit behind it.
  (document.querySelector('dialog[open]:not(.closing)') || document.body).append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), actions.length ? 6000 : 3500);
}
