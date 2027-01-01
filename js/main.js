import { h, icon, keepTurning, markFocus, pullToRefresh, toast } from './dom.js';
import * as screens from './screens.js';
import * as store from './store.js';
import { openEntry } from './entry.js';
import { noteBills, renew } from './remind.js';
import { guard, isLocked, staysOpen, whenOpen } from './lock.js';

const TABS = [['home', 'Home'], ['activity', 'Activity'], ['add', 'Add'], ['insights', 'Insights'], ['plan', 'Plan']];
const main = document.querySelector('main'), nav = document.querySelector('nav');
let screen = 'home';

nav.append(...TABS.map(([id, label]) => (id === 'add'
  ? h('button', { class: 'add', 'aria-label': 'Add entry', onclick: () => openEntry(null, screens.addTo()) }, icon('plus'))
  : h('button', { 'data-tab': id, onclick: () => go(id) }, icon(id), label))));

/** `forced === true`: the user tapped something that changes the screen, so no field may hold it back. */
function draw(forced) {
  // A sync must not wipe text being typed; the blur handler below catches up.
  if (forced !== true && main.contains(document.activeElement) && document.activeElement.matches('input[type=search], input[type=date], textarea')) { stale = true; return; }
  // Nor may it pull a swiped row from under the finger that is about to tap Delete.
  if (main.querySelector('.swipe.open, .swipe.dragging')) { stale = true; return; }
  stale = false;
  const refocus = markFocus(main);
  const top = main.scrollTop;
  const strips = [...main.querySelectorAll('.chips')].map((c) => c.scrollLeft);
  main.replaceChildren(...screens[screen]().flat(9).filter(Boolean));
  main.scrollTop = top;
  main.querySelectorAll('.chips').forEach((c, i) => { c.scrollLeft = strips[i] || 0; });
  refocus();
  keepTurning(main);
  for (const b of nav.querySelectorAll('[data-tab]')) { if (b.dataset.tab === screen) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); };
}
let stale = false;
const catchUp = () => setTimeout(() => { if (stale) draw(); });
main.addEventListener('focusout', catchUp);
main.addEventListener('swipeshut', catchUp);

function go(name) {
  document.activeElement?.blur?.();
  const [base, page] = name.split('/'); // 'settings/lock' is the sheet Lock over Settings
  screen = base;
  const budget = base === 'pace' && page; // 'pace/leisure' is the page of that budget
  Object.assign(screens.ui, { allMonths: false, when: null, limit: 250, budget, ...(base !== 'pace' && { paceDay: null }) }); // Activity always starts on one month
  history.replaceState(null, '', `#${budget ? name : base}`);
  draw();
  main.querySelector('.chips [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  main.scrollTop = 0;
  if (page && !budget) screens.openSetting(page);
}

function route() {
  const name = location.hash.slice(1);
  if (name === 'add') { go('home'); openEntry(null, screens.addTo()); } else if (['home', 'activity', 'insights', 'plan', 'pace', 'settings'].includes(name.split('/')[0])) go(name);
  else go('home');
}

// Buttons take no focus on an iPhone, so the search field would keep it, and its keyboard, after a tap on a filter.
screens.setup({ go, redraw: () => { if (document.activeElement?.matches('input[type=search]')) document.activeElement.blur(); draw(true); } });
// Several changes at once, like the answer to a sync, are one redraw: more would make the page stutter.
let queued = false;
store.subscribe(() => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; draw(); }); });
store.subscribe(noteBills);
noteBills();
guard();
const routeWhenOpen = () => { if (isLocked()) whenOpen().then(route); else route(); }; // the add sheet would lie on top of the lock
addEventListener('hashchange', routeWhenOpen);
routeWhenOpen();

store.sync().then(renew);
addEventListener('online', () => store.sync());
pullToRefresh(main, async () => {
  navigator.serviceWorker?.controller?.postMessage('check'); // a newer app too
  if (store.isDemo()) { toast('This is the demo. Connect your sheet to sync it.'); return; }
  const ok = await store.sync();
  toast(ok ? 'Up to date with your sheet' : store.state.netMessage || 'Your sheet cannot be reached right now.');
});
let hiddenAt = 0, dayShown = new Date().getDate();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (new Date().getDate() !== dayShown) { dayShown = new Date().getDate(); draw(); noteBills(); }
  if (Date.now() - hiddenAt > 10000) store.sync(); else store.sync({ refresh: false });
  navigator.serviceWorker?.controller?.postMessage('check');
});

/** Switches to the app version that was just downloaded, but not under someone's fingers. */
function applyUpdate() {
  const busy = document.querySelector('dialog, .bubble, .toast button, .swipe.open, .pull.busy') || document.activeElement?.matches('input, textarea');
  if (busy) { setTimeout(applyUpdate, 2000); return; }
  // Never twice in a minute, in case the server hands out two versions in turn.
  if (Date.now() - Number(sessionStorage.getItem('et.updated')) < 60000) return;
  sessionStorage.setItem('et.updated', String(Date.now()));
  staysOpen();
  location.reload();
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {}); // the app still works online without it
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data === 'bills') go('home');
    if (e.data === 'updated') applyUpdate();
  });
}
