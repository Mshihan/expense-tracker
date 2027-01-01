// Bill notifications. The sheet's script sends an empty push when a bill's time has come; sw.js writes the words.
import { dueBills, fmtRs, monthOver, norm, paceWarning, tightBudgets, todayStr } from './calc.js';
import { expected, lookOf } from './look.js';
import * as S from './store.js';

export const dayOf = (label) => lookOf(label).day;
/** When a bill is mentioned: at its own time, or the usual one from Settings. */
export const whenOf = ({ time, early }) => ({ time: time || `${String(S.state.remind?.hour ?? 8).padStart(2, '0')}:00`, early: early ?? 1 });
/** When something scheduled is mentioned: income has its own day and time, a bill's belong to its name. */
export const ringOf = (p) => (p.income ? { day: p.day, ...whenOf(p) } : { day: dayOf(p.label), ...whenOf(lookOf(p.label)) });
export const dueSoon = (today) => dueBills(S.months(), dayOf, today, expected);
/** On iPhone only the installed app can do this. */
export const canNotify = () => 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;

const text64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (text) => [...atob(text.replace(/-/g, '+').replace(/_/g, '/'))].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');

/** All three return '' or what went wrong. */
export async function turnOn(hour) {
  try {
    // First of all: iPhone only asks straight after a tap.
    if (await Notification.requestPermission() !== 'granted') return 'Notifications are not allowed for this app. Allow them in iPhone Settings, Notifications, Expenses.';
    const worker = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(no, 10000))]);
    await (await worker.pushManager.getSubscription())?.unsubscribe();
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const key = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
    const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const { endpoint } = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    return await setHour(hour, { endpoint, key: text64(key), secret: hex(d) });
  } catch { return 'This phone could not turn notifications on. Try again in a moment.'; }
}
/** Also sends one notification at once, so it doubles as the test. */
export async function setHour(hour, device = S.state.remind.device) {
  noteBills();
  const res = await S.ask('remind', { hour, device });
  if (res.ok) { S.setRemind({ hour, device, often: true }); return ''; }
  if (res.code === 'SETUP') return `${res.message} Open the script, run “setup” once and press Allow.`;
  return res.message === 'Unknown action.' ? 'Your sheet script is older than this app. Update it first.' : res.message;
}
export async function turnOff() {
  const res = await S.ask('remind', { off: true, device: S.state.remind.device });
  if (!res.ok) return res.message;
  S.setRemind(null);
  return '';
}

/** Reminders turned on before bills had their own time ran once a day: starts the frequent check instead. */
export async function renew() {
  const { remind } = S.state;
  if (remind && !remind.often) await setHour(remind.hour);
}

const seen = () => S.state.prefs.seen || [];
const tightId = ({ m, p, over }) => `${m.id}:${norm(p.label)}:${over ? 2 : 1}`;
/** A budget warning is shown until it was looked at; going over is a new one. */
const saw = (id) => S.setPrefs({ seen: [...seen(), id].slice(-40) });
export const sawBudget = (b) => saw(tightId(b));
export const sawMonth = (m) => saw(`over:${m.id}`);
export const sawPace = (m) => saw(`pace:${m.id}`);

/** What waits for the user: the bell's list. `n` is what each adds to the count. */
export function alerts() {
  const today = todayStr(), months = S.months(), out = [], add = (kind, n, more) => { if (n) out.push({ kind, n, ...more }); };
  add('auth', S.state.needsAuth ? 1 : 0);
  add('failed', S.failedOps().length);
  dueSoon(today).filter((b) => b.days <= 1 && b.days >= -7).forEach((b) => add('bill', 1, b));
  tightBudgets(months, today).filter((b) => !seen().includes(tightId(b))).forEach((b) => add('budget', 1, b));
  const fast = paceWarning(months, today);
  add('pace', fast && !seen().includes(`pace:${fast.m.id}`) ? 1 : 0, fast);
  const ended = monthOver(months, today);
  add('month', ended && !seen().includes(`over:${ended.id}`) ? 1 : 0, { m: ended });
  add('bank', S.bankWaiting().length);
  const month = months.at(-1), bare = month && !S.state.prefs.noDays ? month.plan.filter((p) => !p.tracks && !p.paid && !dayOf(p.label)) : [];
  add('days', bare.length ? 1 : 0, { bills: bare.length, m: month });
  return out;
}
export const countOf = (list) => list.reduce((sum, a) => sum + a.n, 0);

/** Leaves the bills with a due day where sw.js can read them, and shows the bell's count on the app's icon. */
let noted = '';
export async function noteBills() {
  const today = todayStr(), list = S.isDemo() ? [] : alerts();
  navigator.setAppBadge?.(countOf(list)).catch(() => {}); // refused until notifications are allowed
  const bills = S.isDemo() ? [] : dueSoon(today).filter((b) => b.days >= -7 && b.days < 60);
  const text = JSON.stringify({
    bills: bills.map((b) => ({ label: b.p.label, amount: fmtRs(b.p.remaining), date: b.date, income: b.p.income, ...whenOf(b.p.income ? b.p : lookOf(b.p.label)) })),
    others: countOf(list.filter((a) => a.kind !== 'bill' && a.kind !== 'budget')),
    budgets: list.filter((a) => a.kind === 'budget').map((a) => a.p.label),
    // An entry can come from elsewhere, so after a push sw.js asks the sheet which budget it is about.
    link: S.isDemo() || !S.state.bank.warn ? undefined : { url: S.state.conn.u, key: S.state.bank.warn },
  });
  if (text === noted || !('caches' in window)) return;
  noted = text;
  try { await (await caches.open('bills')).put(new URL('bills.json', document.baseURI).href, new Response(text)); } catch { noted = ''; }
}
