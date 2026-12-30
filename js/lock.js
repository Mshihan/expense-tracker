// The lock: a PIN, and Face ID or a fingerprint if the phone has it. It keeps people who hold the phone out of the app.
// It does not encrypt what the app keeps on the phone; the phone's own passcode does that.
import { h, icon, confirmDelete, openSheet, switchRow, toast } from './dom.js';
import { disconnect, waitingOps } from './store.js';

export const DIGITS = 4;
const AWAY = 60000; // this long in the background locks the app
const ROUNDS = 200000;

/* ---------- what is kept: never the PIN, only a slow, salted hash of it ---------- */
const isKept = (v) => Boolean(v) && typeof v.salt === 'string' && typeof v.hash === 'string' && (v.face == null || typeof v.face === 'string');
const load = () => { try { const v = JSON.parse(localStorage.getItem('et.lock')); return isKept(v) ? { ...v, wrong: Number(v.wrong) || 0, until: Number(v.until) || 0 } : null; } catch { return null; } };
let kept = load();
const keep = (next) => { kept = next; if (next) localStorage.setItem('et.lock', JSON.stringify(next)); else localStorage.removeItem('et.lock'); };

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytesOf = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
async function hashOf(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: bytesOf(salt), iterations: ROUNDS }, key, 256));
}
export async function setPin(pin) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  keep({ salt, hash: await hashOf(pin, salt), face: kept?.face || null, wrong: 0, until: 0 });
}
/** Five tries, then a wait that doubles with each further wrong one: 30 seconds up to an hour. */
export const waitFor = (wrong) => (wrong < 5 ? 0 : Math.min(3600000, 30000 * 2 ** (wrong - 5)));
/** Null when the PIN is right, else what to say. */
export async function tryPin(pin, now = Date.now()) {
  if (now < kept.until) return waiting(now);
  // Counted before it is checked, so closing the app in between gives no free try.
  const wrong = kept.wrong + 1;
  keep({ ...kept, wrong, until: now + waitFor(wrong) });
  if (await hashOf(pin, kept.salt) === kept.hash) { keep({ ...kept, wrong: 0, until: 0 }); return null; }
  return waiting(now) || (5 - wrong > 2 ? 'Wrong PIN' : `Wrong PIN. ${5 - wrong} ${5 - wrong === 1 ? 'try' : 'tries'} before a pause.`);
}
export function waiting(now = Date.now()) {
  const left = Math.ceil(((kept?.until || 0) - now) / 1000);
  return left <= 0 ? '' : `Too many tries. Wait ${left > 90 ? `${Math.ceil(left / 60)} minutes` : `${left} second${left === 1 ? '' : 's'}`}.`;
}

/* ---------- Face ID ---------- */
export const FACE = /iPhone|iPad|Macintosh/.test(globalThis.navigator?.userAgent || '') ? 'Face ID' : 'fingerprint or face';
const hasFace = () => Boolean(globalThis.PublicKeyCredential); // whether a face is set up is better tried than asked: iPhone can say no and still do it
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
/** The phone itself checked the person's face, finger or passcode. There is no server to check the signature, and none is needed for this. */
const verified = (data) => Boolean(new Uint8Array(data)[32] & 4);
let asking = null;
async function askFace() {
  asking?.abort();
  const mine = asking = new AbortController();
  const res = await navigator.credentials.get({ signal: mine.signal, publicKey: { challenge: random(32), userVerification: 'required', timeout: 60000, allowCredentials: [{ type: 'public-key', id: bytesOf(kept.face), transports: ['internal'] }] } });
  return verified(res.response.authenticatorData);
}
/** Must run straight from a tap. Returns whether it worked. */
async function addFace() {
  try {
    const made = await navigator.credentials.create({ publicKey: {
      challenge: random(32), rp: { name: 'Expenses' }, user: { id: random(16), name: 'Expenses lock', displayName: 'Expenses lock' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000,
    } });
    if (!made) return false;
    keep({ ...kept, face: b64(made.rawId) });
    return true;
  } catch { return false; }
}

/* ---------- the screen with the keys ---------- */
/**
 * Asks for a PIN on a screen that covers everything. `check(pin)` returns null to close it, or the text to show and then starts anew.
 * `face`: offer Face ID as well. `onClose` puts a close button there. `forgot`: the way out for who forgot the PIN.
 */
function askPin(title, check, { face = false, onClose, forgot } = {}) {
  let typed = '', busy = false, over = false, clock = 0;
  const heading = h('h1', { tabindex: -1, autofocus: true }, title), dots = h('div', { class: 'dots', role: 'img' }), note = h('p', { class: 'lock-note', role: 'alert' });
  const draw = () => {
    dots.replaceChildren(...Array.from({ length: DIGITS }, (_, i) => h('i', { class: i < typed.length ? 'on' : '' })));
    dots.setAttribute('aria-label', `${typed.length} of ${DIGITS} digits`);
  };
  const say = (text, shake) => {
    note.textContent = text || '';
    if (shake) { dots.classList.remove('wrong'); void dots.offsetWidth; dots.classList.add('wrong'); }
  };
  const close = () => { if (over) return; over = true; clearInterval(clock); asking?.abort(); dialog.close(); dialog.remove(); };
  async function press(k) {
    if (busy || over) return;
    if (k === 'back') { typed = typed.slice(0, -1); draw(); return; }
    if (typed.length === DIGITS) return;
    if (!typed) say('');
    typed += k;
    draw();
    if (typed.length < DIGITS) return;
    busy = true;
    const pin = typed;
    const wrong = await check(pin, (next) => { heading.textContent = next; });
    busy = false;
    if (wrong === null) { close(); return; }
    typed = '';
    draw();
    say(wrong, Boolean(wrong));
    if (waiting()) tickDown();
  }
  function tickDown() {
    clearInterval(clock);
    const now = () => { const text = forgot || face ? waiting() : ''; keys.classList.toggle('off', Boolean(text)); for (const b of keys.querySelectorAll('[data-digit]')) b.disabled = Boolean(text); say(text); if (!text) clearInterval(clock); };
    now();
    clock = setInterval(now, 1000);
  }
  async function useFace(tapped) {
    if (over || busy) return;
    try { if (await askFace()) { keep({ ...kept, wrong: 0, until: 0 }); await check(null); close(); } }
    catch (e) { if (tapped && e?.name !== 'AbortError') say(`${FACE === 'Face ID' ? FACE : 'That'} did not work. Use your PIN.`); }
  }
  const erase = h('button', { class: 'side', 'aria-label': 'Erase last digit', onclick: () => press('back') }, icon('erase'));
  const digit = (n) => h('button', { 'data-digit': n, onclick: () => press(String(n)) }, String(n));
  const keys = h('div', { class: 'lock-keys' }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit),
    face && kept?.face ? h('button', { class: 'side', 'aria-label': `Use ${FACE}`, onclick: () => useFace(true) }, icon('face')) : h('span'),
    digit(0), erase);
  const dialog = h('dialog', { class: 'lock', 'aria-label': title },
    onClose && h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => { close(); onClose(); } }, icon('close')),
    h('div', { class: 'lock-in' }, h('div', { class: 'lock-top' }, h('span', { class: 'lock-badge' }, icon('lock')), heading, dots, note), keys, forgot && h('button', { class: 'lock-forgot', onclick: forgot }, 'Forgot your PIN?')));
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); if (onClose) { close(); onClose(); } });
  dialog.addEventListener('close', () => { if (!over) dialog.showModal(); }); // a browser may close it after a second Escape
  dialog.addEventListener('keydown', (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('back'); });
  draw();
  document.body.append(dialog);
  dialog.showModal();
  if (waiting()) tickDown();
  return { close, useFace: () => kept?.face && useFace(false) };
}

/* ---------- locking ---------- */
let screen = null, opened = [];
export const isLocked = () => Boolean(screen);
/** Resolves at once when the app is open, else when it is unlocked. */
export const whenOpen = () => (screen ? new Promise((done) => opened.push(done)) : Promise.resolve());
function unlock() {
  screen?.close();
  screen = null;
  opened.splice(0).forEach((f) => f());
}
function lock() {
  if (!kept || screen) return;
  screen = askPin('Enter your PIN', async (pin) => {
    const wrong = pin === null ? null : await tryPin(pin);
    if (wrong === null) unlock();
    return wrong;
  }, { face: true, forgot });
}
function forgot() {
  const n = waitingOps().length;
  confirmDelete('Forgot your PIN?', `The app on this phone is emptied and the lock is taken off. Your sheet is not changed: connect to it again with your connection code.${n ? ` ${n} ${n === 1 ? 'change' : 'changes'} not yet in the sheet will be lost.` : ''}`, () => { keep(null); disconnect(); unlock(); }, 'Empty the app');
}

/** Before the app loads its new version by itself: whoever just unlocked it is not asked again. */
export const staysOpen = () => { if (kept && !screen) sessionStorage.setItem('et.open', String(Date.now())); };

/** Locks at the start and after a while in the background. Called once. */
export function guard() {
  const left = Date.now() - Number(sessionStorage.getItem('et.open') || 0);
  sessionStorage.removeItem('et.open');
  if (!(left >= 0 && left < 10000)) lock();
  if (!document.hidden) screen?.useFace();
  let hiddenAt = 0, cover = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      cover = !screen; // the lock also hides the amounts in the app switcher
      lock();
    } else if (screen && cover && Date.now() - hiddenAt < AWAY) unlock();
    else screen?.useFace();
  });
}

/* ---------- settings ---------- */
/** Asks for the PIN or Face ID, then runs `then`. */
const confirmed = (then) => {
  askPin('Enter your PIN', async (pin) => {
    const wrong = pin === null ? null : await tryPin(pin);
    if (wrong === null) setTimeout(then);
    return wrong;
  }, { face: true, onClose: () => {} }).useFace();
};
function choose(title, then) {
  let first = '';
  askPin(title, async (pin, heading) => {
    if (!first) { first = pin; heading('Enter it again'); return ''; }
    if (first !== pin) { first = ''; heading(title); return 'The two were not the same. Start again.'; }
    await setPin(pin);
    setTimeout(then);
    return null;
  }, { onClose: () => {} });
}
const offerFace = (redraw) => openSheet(`Use ${FACE} too?`, (close) => h('div', { class: 'sheet-body' },
  h('p', null, `Your phone asks to save a passkey named Expenses lock. That is what lets ${FACE} open this app. Your PIN keeps working.`),
  h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: close }, 'Not now'),
    h('button', { class: 'btn', onclick: async () => { const ok = await addFace(); close(); redraw(); toast(ok ? `${FACE} is on` : `${FACE} was not turned on. Your PIN works.`); } }, 'Turn on'))), { className: 'ask' });

export const lockState = () => (!kept ? 'Off' : kept.face && FACE === 'Face ID' ? FACE : 'On');
/** The page in Settings. `redraw` shows it anew. */
export function lockSettings(redraw) {
  const face = FACE === 'Face ID' ? FACE : 'Fingerprint or face', list = (...rows) => h('div', { class: 'list' }, ...rows), note = (text) => h('p', { class: 'soft' }, text);
  const when = 'The app asks when it opens, and after a minute in the background.';
  if (!kept) {
    return [list(switchRow('lock', 'Lock with a PIN', null, false, () => choose('Choose a PIN', () => { redraw(); if (hasFace()) offerFace(redraw); else toast('The lock is on'); }))),
      note(`${when} You can add ${FACE} after you choose a PIN.`)];
  }
  return [list(switchRow('lock', 'Lock with a PIN', null, true, () => confirmed(() => { keep(null); redraw(); toast('The lock is off'); })),
    switchRow('face', face, null, Boolean(kept.face), () => (kept.face ? confirmed(() => { keep({ ...kept, face: null }); redraw(); toast(`${face} is off. You can also remove the passkey in your phone's Passwords.`); }) : offerFace(redraw))),
    h('button', { class: 'row', onclick: () => confirmed(() => choose('Choose a new PIN', () => { redraw(); toast('Your new PIN is set'); })) }, icon('digits'), h('span', { class: 'grow' }, 'Change PIN'), icon('next'))),
  note(`${when} Your PIN always works, also when ${FACE} does not.`)];
}
