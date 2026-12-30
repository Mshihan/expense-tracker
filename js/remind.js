// Bill notifications. The sheet's script sends an empty push once a day when a bill is due; sw.js writes the words.
import { dueBills, fmtRs, todayStr } from './calc.js';
import { lookOf } from './look.js';
import * as S from './store.js';

export const dayOf = (label) => lookOf(label).day;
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
  if (res.ok) { S.setRemind({ hour, device }); return ''; }
  if (res.code === 'SETUP') return `${res.message} Open the script, run “setup” once and press Allow.`;
  return res.message === 'Unknown action.' ? 'Your sheet script is older than this app. Update it first.' : res.message;
}
export async function turnOff() {
  const res = await S.ask('remind', { off: true, device: S.state.remind.device });
  if (!res.ok) return res.message;
  S.setRemind(null);
  return '';
}

/** Leaves the bills with a due day where sw.js can read them. */
let noted = '';
export async function noteBills() {
  const today = todayStr();
  const list = JSON.stringify(S.isDemo() ? [] : dueBills(S.months(), dayOf, today).filter((b) => b.days >= -7 && b.days < 60).map((b) => ({ label: b.p.label, amount: fmtRs(b.p.remaining), date: b.date })));
  if (list === noted || !('caches' in window)) return;
  noted = list;
  try { await (await caches.open('bills')).put(new URL('bills.json', document.baseURI).href, new Response(list)); } catch { noted = ''; }
}
