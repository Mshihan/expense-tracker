// App state, localStorage, and the only code that talks to the sheet.
import { todayStr } from './calc.js';
import { demoMonths } from './demo.js';
import * as Q from './queue.js';

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const lists = (o, ...keys) => isObj(o) && keys.every((k) => Array.isArray(o[k]) && o[k].every(isObj));
const isOp = (q) => isObj(q) && typeof q.opId === 'string' && typeof q.action === 'string'
  && (q.action === 'setPaid' || (q.action === 'add' ? typeof q.tmp : typeof q.id) === 'string') && (!['update', 'remove'].includes(q.action) || isObj(q.snap));
/** Saved values of the wrong shape become null here, so they fall back instead of breaking every screen. */
const SHAPE = {
  conn: (v) => (isObj(v) && typeof v.u === 'string' && typeof v.t === 'string' ? v : null),
  months: (v) => (Array.isArray(v) && v.every((m) => lists(m, 'entries', 'categories', 'plan')) ? v : null),
  queue: (v) => (Array.isArray(v) ? v.filter(isOp) : null), // one broken write must not cost the others
  lastSync: (v) => (Number.isFinite(v) ? v : null),
  prefs: (v) => (isObj(v) ? { theme: ['dark', 'light'].includes(v.theme) ? v.theme : 'system', palette: ['tea', 'araliya'].includes(v.palette) ? v.palette : 'monsoon', noTip: v.noTip === true, noDays: v.noDays === true, folded: Array.isArray(v.folded) ? v.folded.filter((k) => typeof k === 'string') : [], seen: Array.isArray(v.seen) ? v.seen.filter((k) => typeof k === 'string') : [] } : null),
  remind: (v) => (isObj(v) && isObj(v.device) && Number.isInteger(v.hour) ? v : null),
  partPaid: (v) => (isObj(v) ? v : null),
  bank: (v) => (lists(v, 'items') && v.items.every((i) => typeof i.text === 'string') ? v : null),
  looks: (v) => (isObj(v) && Object.values(v).every(isObj) ? v : null),
  looksNew: (v) => SHAPE.looks(v),
  bankDone: (v) => (Array.isArray(v) ? v.filter((id) => typeof id === 'string') : null),
};
const load = (k, fallback) => { try { return SHAPE[k](JSON.parse(localStorage.getItem(`et.${k}`))) ?? fallback; } catch { return fallback; } };
const save = (k, v) => localStorage.setItem(`et.${k}`, JSON.stringify(v));

const conn = load('conn', null);
export const state = {
  conn, // { u, t } or null for the demo
  months: conn ? load('months', []) : demoMonths(todayStr()),
  queue: conn ? load('queue', []) : [],
  lastSync: load('lastSync', null),
  bank: load('bank', { key: '', items: [] }), // bank texts waiting for the user, and the key that lets a shortcut add more
  bankDone: load('bankDone', []), // dealt with here, not yet deleted at the sheet
  prefs: load('prefs', { theme: 'system', palette: 'monsoon' }),
  looks: conn ? load('looks', {}) : {}, // icons and colours, as the script keeps them
  looksNew: conn ? load('looksNew', {}) : {}, // chosen here, not yet at the sheet
  remind: conn ? load('remind', null) : null, // { hour, device } while this phone gets bill notifications
  net: 'idle', // idle | busy | offline | error
  needsAuth: false,
  netMessage: '',
};

const listeners = new Set();
/** Returns how to stop it. */
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => fn());

export const months = () => Q.view(state);
/** Bank texts the user has not dealt with yet, newest first. */
export const bankWaiting = () => state.bank.items.filter((i) => !state.bankDone.includes(i.id));
/** The sheet is told with the next refresh, so Undo works until then. */
export function bankDone(id, done = true) {
  setBank(state.bank, done ? [...state.bankDone, id] : state.bankDone.filter((x) => x !== id));
}
function setBank(bank, bankDone) {
  Object.assign(state, { bank, bankDone });
  try { save('bank', bank); save('bankDone', bankDone); } catch { /* shown again after a restart */ }
  emit();
}
/** { 'a:tea': { icon }, 'c:petrol': { icon, color } } */
export const looks = () => ({ ...state.looks, ...state.looksNew });
export function setLook(id, look) {
  const next = { ...looks()[id], ...look };
  if (isDemo()) { state.looks = { ...state.looks, [id]: next }; emit(); return; }
  putLooks(state.looks, { ...state.looksNew, [id]: next });
  sync({ refresh: false });
}
function putLooks(all, unsent) {
  Object.assign(state, { looks: all, looksNew: unsent });
  try { save('looks', all); save('looksNew', unsent); } catch { /* still shown until a restart */ }
  emit();
}
export function setRemind(remind) {
  state.remind = remind;
  try { if (remind) save('remind', remind); else localStorage.removeItem('et.remind'); } catch { /* asked again after a restart */ }
  emit();
}
/** A request that is neither queued nor about a month. Never throws. */
export const ask = (action, payload) => call(state.conn, { action, ...payload });
const bankOf = (res) => ({ key: res.bankKey || '', quick: res.quickKey || '', warn: res.warnKey || '', items: res.bank || [] }); // an older script sends neither

export const isDemo = () => !state.conn;
export const failedOps = () => state.queue.filter((op) => op.failed);
export const waitingOps = () => state.queue.filter((op) => !op.failed);

/**
 * Back Tap opens a new Safari tab each time, and all of them share one saved queue. Call this right before
 * building on state.queue, with no await in between, so that a tab never writes over entries made in another.
 */
let savedQueue = conn && localStorage.getItem('et.queue');
function pull() {
  const now = localStorage.getItem('et.queue');
  if (now == null || now === savedQueue) return;
  savedQueue = now;
  Object.assign(state, { queue: load('queue', state.queue), months: load('months', state.months) });
}

function commit(next) {
  // Save the queue first and let a full disk throw: a write must never look saved when it is not.
  if (state.conn) {
    save('queue', next.queue);
    savedQueue = JSON.stringify(next.queue);
  }
  const monthsChanged = next.months !== state.months;
  Object.assign(state, next);
  if (state.conn && monthsChanged) {
    try { save('months', state.months); } catch { /* the cache can be fetched again */ }
  }
  emit();
}

export function setPrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  save('prefs', state.prefs);
  const d = document.documentElement;
  d.dataset.palette = state.prefs.palette;
  if (state.prefs.theme === 'system') delete d.dataset.theme; else d.dataset.theme = state.prefs.theme;
  emit();
}

/* ---------- network ---------- */
const ALLOWED = /^(https:\/\/script\.google\.com\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/;

export function parseCode(text) {
  let c;
  try { c = JSON.parse(atob(text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'))); } catch { /* reported below */ }
  if (!c || typeof c.u !== 'string' || typeof c.t !== 'string' || !c.t) throw new Error('That is not a connection code. Copy the whole code from the sheet menu.');
  if (!ALLOWED.test(c.u)) throw new Error('This code points somewhere other than Google Apps Script, so it was not used.');
  return { u: c.u, t: c.t };
}

/** Never throws: network trouble comes back as { ok: false, code: 'OFFLINE' }. */
async function call({ u, t }, body) {
  try {
    const res = await fetch(u, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      credentials: 'omit',
      body: JSON.stringify({ token: t, ...body }),
      signal: AbortSignal.timeout(60000),
    });
    const text = await res.text();
    try { return JSON.parse(text); } catch { return { ok: false, code: 'SERVER', message: 'The sheet script sent an answer the app cannot read.' }; }
  } catch {
    return { ok: false, code: 'OFFLINE', message: navigator.onLine ? 'Your sheet cannot be reached right now.' : 'You are offline.' };
  }
}

function setNet(net, message = '') {
  state.net = net;
  state.netMessage = message;
  emit();
}

function failNet(res) {
  if (res.code === 'AUTH') state.needsAuth = true;
  setNet(res.code === 'OFFLINE' ? 'offline' : 'error', res.message || 'Sync failed.');
}

let looksRefused = false;
let running = null, retryTimer = 0, refreshWanted = false;

/** Sends waiting writes in order, then refreshes. Only one run at a time. */
export function sync({ refresh = true } = {}) {
  refreshWanted ||= refresh;
  if (!state.conn || state.needsAuth) return Promise.resolve(false);
  clearTimeout(retryTimer);
  running ||= run().finally(() => {
    running = null;
    if (state.net !== 'idle' && !state.needsAuth) retryTimer = setTimeout(sync, 30000, { refresh: false });
  });
  return running;
}

async function run() {
  const me = state.conn;
  setNet('busy');
  for (;;) {
    pull();
    const op = Q.nextOp(state.queue);
    if (op) {
      commit({ ...state, ...Q.markSent(state, op.opId) });
      const res = await call(me, Q.toRequest(op));
      if (state.conn !== me) return false;
      pull();
      const { state: next, go } = Q.settle(state, op, res);
      commit({ ...state, ...next });
      if (!res.ok && go) refreshWanted = true;
      if (!go) { failNet(res); return false; }
      continue;
    }
    const fresh = state.looksNew;
    if (Object.keys(fresh).length && !looksRefused) {
      const res = await call(me, { action: 'sync', ids: [], looks: fresh });
      if (state.conn !== me) return false;
      if (!res.ok && !Q.REJECTED.includes(res.code)) { failNet(res); return false; }
      looksRefused = !res.looks; // a script from before icons: keep them on this phone and ask again next launch
      if (res.looks) putLooks(res.looks, Object.fromEntries(Object.entries(state.looksNew).filter(([id, look]) => look !== fresh[id])));
      continue;
    }
    if (!refreshWanted) break;
    refreshWanted = false;
    const told = state.bankDone;
    const res = await call(me, { action: 'sync', ...(told.length && { bankDone: told }) });
    if (state.conn !== me) return false;
    if (!res.ok) { refreshWanted = true; failNet(res); return false; }
    setBank(bankOf(res), state.bankDone.filter((id) => !told.includes(id)));
    if (res.looks) putLooks(res.looks, state.looksNew);
    state.lastSync = Date.now();
    save('lastSync', state.lastSync);
    pull();
    commit({ ...state, ...Q.relink({ months: res.months, queue: state.queue }) });
  }
  setNet('idle');
  return true;
}

/* ---------- actions ---------- */
/** Returns the id a new entry has until the sheet gives it a real one. */
export function write(op) {
  const opId = crypto.randomUUID();
  if (!isDemo()) pull();
  const next = Q.enqueue(state, op, opId);
  if (isDemo()) {
    // Nothing to send in the demo: fold it straight into the invented months.
    const done = Q.view(next).map((m) => ({ ...m, entries: m.entries.map(({ pending, ...e }) => e) }));
    commit({ ...state, months: done, queue: [] });
  } else {
    commit({ ...state, ...next });
    sync({ refresh: false });
  }
  return `tmp:${opId}`;
}

/** Ticks or un-ticks a bill. The sheet keeps only 0 for a paid one, so a part-paid amount is remembered here. */
// shortcut: remembered by label, so two part-paid bills with the same name in one month share one amount.
const demoPartPaid = {};
export function setPaid(monthId, item, paid) {
  const partPaid = isDemo() ? demoPartPaid : load('partPaid', {}), slot = `${monthId}/${item.label}`;
  const op = { action: 'setPaid', monthId, row: item.row, label: item.label, paid };
  if (paid) {
    partPaid[slot] = item.remaining > 0 && item.remaining < item.amount ? item.remaining : undefined;
    if (!isDemo()) save('partPaid', partPaid);
  } else if (partPaid[slot] > 0 && partPaid[slot] < item.amount) op.remaining = partPaid[slot];
  write(op);
}

export function retryOp(op) {
  pull();
  commit({ ...state, ...Q.retry(state, op, crypto.randomUUID()) });
  sync({ refresh: false });
}
export function discardOp(op) {
  pull();
  commit({ ...state, ...Q.discard(state, op) });
}

/** createMonth, fixTotals and plan changes need the sheet's answer, so they are not queued. */
const directIds = {};
export async function direct(action, payload) {
  if (!(await sync({ refresh: false })) || state.queue.length) {
    return { ok: false, message: state.queue.length ? 'Some changes are not in the sheet yet. Try again once they are.' : state.netMessage || 'Your sheet cannot be reached right now.' };
  }
  const slot = action + JSON.stringify(payload);
  directIds[slot] ||= crypto.randomUUID(); // a second try after a lost answer must not write twice
  const res = await call(state.conn, { action, ...payload, opId: directIds[slot] });
  if (res.ok) {
    delete directIds[slot];
    pull();
    const rest = state.months.filter((m) => m.id !== res.month.id);
    commit({ ...state, months: [...rest, res.month].sort((a, b) => a.year - b.year || a.month - b.month) });
  } else if (res.code === 'AUTH') failNet(res);
  return res;
}

/** Adds, changes or deletes a plan item. `item` is the one on screen; waiting writes can move its row, so look it up again first. */
export async function planWrite(action, monthId, item, payload) {
  if (!item) return direct(action, { monthId, ...payload });
  await sync({ refresh: false });
  const alike = (state.months.find((m) => m.id === monthId)?.plan || []).filter((p) => p.label === item.label && p.amount === item.amount);
  const { row, label, amount } = alike.sort((a, b) => Math.abs(a.row - item.row) - Math.abs(b.row - item.row))[0] || item;
  return direct(action, { monthId, row, expect: { label, amount }, ...payload });
}

export async function connect(code) {
  const next = parseCode(code);
  // Asks for no months, so the answer comes in seconds; the months follow while the app is already open.
  const res = await call(next, { action: 'sync', ids: [] });
  if (!res.ok) {
    throw new Error(res.code === 'AUTH' ? 'The sheet did not accept this code. It may have been reset, so copy a new one from the sheet menu.' : res.message || 'Could not connect.');
  }
  const known = isDemo() ? [] : state.months;
  save('conn', next);
  pull();
  Object.assign(state, { conn: next, needsAuth: false, net: 'idle', netMessage: '' });
  setBank(bankOf(res), []);
  looksRefused = false;
  putLooks(res.looks || {}, {});
  commit({ ...state, months: known });
  sync();
}

export function disconnect() {
  if (state.remind) ask('remind', { off: true, device: state.remind.device }); // or the phone would go on being told
  for (const k of ['conn', 'months', 'queue', 'lastSync', 'partPaid', 'bank', 'bankDone', 'looks', 'looksNew', 'remind']) localStorage.removeItem(`et.${k}`);
  Object.assign(state, { bank: { key: '', items: [] }, bankDone: [], looks: {}, looksNew: {}, remind: null, conn: null, needsAuth: false, net: 'idle', netMessage: '', lastSync: null });
  commit({ ...state, months: demoMonths(todayStr()), queue: [] });
}
