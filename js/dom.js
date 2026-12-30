// Small DOM helpers. Strings only ever become text nodes, so nothing from the sheet can turn into markup.
const SVG = new Set(['svg', 'path', 'circle', 'g']);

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
  settings: 'M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5M8 13.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5',
  back: 'M14.5 6 8.5 12l6 6',
  next: 'M9.5 6l6 6-6 6',
  down: 'M7 10l5 5 5-5',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'M5.5 12.5l4.3 4.3L18.5 8',
  erase: 'M9 6h11v12H9l-5.5-6zM12 9.8l4.5 4.5M16.5 9.8 12 14.3',
  income: 'M12 4.5v11M7 11l5 5 5-5M5 20h14',
  expenses: 'M6 8.5h12l1 11.5H5zM9 8.5V7a3 3 0 0 1 6 0v1.5',
  debts: 'M7 4h10v16l-2.5-1.7L12 20l-2.5-1.7L7 20zM10 9h4M10 13h4',
  saving: 'M12 20v-8M12 12c0-4 2.5-6.5 7-6.5 0 4.5-2.5 6.5-7 6.5M12 14.5c0-3-2-5-6-5 0 3.5 2 5 6 5',
  needs: 'M12 19.5C6 15.5 4 12.5 4 9.5a4 4 0 0 1 8-1.2 4 4 0 0 1 8 1.2c0 3-2 6-8 10z',
  leisure: 'M4 7.5h16v3a1.7 1.7 0 0 0 0 3.3v3H4v-3a1.7 1.7 0 0 0 0-3.3zM14 8v8',
  vehicle: 'M4 16.5v-4l2-5.5h12l2 5.5v4zM4 12.5h16M7 16.5V19M17 16.5V19',
  sport: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16M12 8.5l3.3 2.4-1.3 3.9h-4l-1.3-3.9zM12 4v4.5M19.6 10.2l-4.3.7M8.7 10.9l-4.3-.7M10 14.8 7.5 18.5M14 14.8l2.5 3.7',
  petrol: 'M12 4c3.5 4.2 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2-5.8 5.5-10z',
  other: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14M12 9.5v5M9.5 12h5',
};
export const icon = (name) => h('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, h('path', { d: ICONS[name] || ICONS.other }));

const KNOWN = ['income', 'expenses', 'debts', 'saving', 'needs', 'leisure', 'vehicle', 'sport', 'petrol'];
/** CSS class that sets --c to the category's colour. */
export const catClass = (key) => `cat-${KNOWN.includes(key) ? key : 'other'}`;
export const catMark = (key) => h('span', { class: `mark ${catClass(key)}` }, icon(key));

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
  // A second tap while the sheet slides away must not save or delete twice.
  dialog.addEventListener('click', (e) => { if (closing) { e.stopPropagation(); e.preventDefault(); } }, true);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('pointerdown', (e) => { if (e.target === dialog && e.clientY < dialog.getBoundingClientRect().top) close(); });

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

  // iOS lays the keyboard over fixed content, so lift the sheet by the keyboard's height.
  const vv = window.visualViewport;
  const onKeyboard = () => {
    // Safari may scroll the page for the keyboard and still count that scroll in offsetTop, so take it off.
    dialog.style.setProperty('--kb', `${Math.max(0, innerHeight - vv.height - (vv.pageTop - scrollY))}px`);
    dialog.style.setProperty('--vh', `${vv.height}px`);
  };
  const stopKeyboard = () => { vv?.removeEventListener('resize', onKeyboard); vv?.removeEventListener('scroll', onKeyboard); };
  if (vv) { vv.addEventListener('resize', onKeyboard); vv.addEventListener('scroll', onKeyboard); onKeyboard(); }

  document.body.append(dialog);
  dialog.showModal();
  return { dialog, close };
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
