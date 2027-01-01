// Each screen is a function that returns fresh nodes from the current state.
import { h, icon, bin, openBubble, openSheet, confirmDelete, swipeRow, switchRow, toast, turning } from './dom.js';
import { catEmoji, COLORS, catClass, catIcon, colorOf, mark, activityMark, activityIcon, activityId, expected, incomeId, lookOf, pickIcon } from './look.js';
import * as C from './calc.js';
import { lockSettings, lockState } from './lock.js';
import * as S from './store.js';
import { liveTarget, stuckAdd, REJECTED } from './queue.js';
import { ring, heatmap, meter, monthColumns, paceCalendar, paceLines } from './charts.js';
import { water } from './water.js';
import { openEntry, deleteEntry, saved, attempt } from './entry.js';
import { readMessage, alreadyLogged } from './bank.js';
import { learn } from './suggest.js';
import { alerts, canNotify, countOf, dayOf, dueSoon, ringOf, sawBudget, sawMonth, sawPace, setHour, turnOff, turnOn, whenOf } from './remind.js';

/** What the user is looking at. Not saved: every launch starts on C.launchMonth. */
export const ui = { monthId: null, day: null, ringScope: 'money', pace: 'graph', budget: null, paceDay: null, insight: 'days', query: '', filter: null, allMonths: false, when: null, limit: 250, guide: false };
let go, redraw;
export function setup(handlers) { ({ go, redraw } = handlers); }

const current = (all) => all.find((m) => m.id === ui.monthId) || C.launchMonth(all, C.todayStr());
/** + adds to the month on screen. The add sheet names it, and warns when the date is far from it. */
export const addTo = () => current(S.months())?.id;
const setMonth = (id) => { ui.monthId = id; ui.day = null; ui.allMonths = false; ui.when = null; ui.limit = 250; redraw(); };
const setAllMonths = () => { ui.allMonths = true; ui.limit = 250; redraw(); };
/** A date is looked up in every month's tab: a pay cycle can hold days of its neighbours. */
const everyMonth = () => ui.allMonths || !!ui.when;
const section = (title, ...body) => h('section', null, h('h2', null, title), ...body);
/** Text and controls on a raised card. `list` rows bring their own padding. */
const card = (...body) => h('div', { class: 'card stack' }, ...body);
const list = (...rows) => h('div', { class: 'list' }, ...rows);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ---------- shared pieces ---------- */
/** `every`: also offers all months together (Activity). */
function monthNav(all, m, every) {
  const name = every && everyMonth() ? 'All months' : C.monthLabel(m);
  return h('button', { class: 'month-name', 'aria-label': `${name}. Choose a month`, onclick: () => pickMonth(all, m, every) }, name, icon('down'));
}

function pickMonth(all, m, every) {
  const chosen = every && everyMonth() ? null : m;
  const upcoming = C.nextMonth(all.at(-1));
  openSheet('Choose a month', (close) => h('div', { class: 'sheet-body' },
    list(h('button', { class: 'row', onclick: () => { close(); startMonth(upcoming); } }, h('span', { class: 'mark plain' }, icon('plus')), h('span', { class: 'grow' }, `Start ${C.monthLabel(upcoming)}`))),
    every && list(h('button', { class: 'row', 'aria-current': !chosen && 'true', onclick: () => { close(); setAllMonths(); } },
      h('span', { class: 'grow' }, 'All months'), h('span', { class: 'num soft' }, plural(all.reduce((n, x) => n + x.entries.length, 0), 'entry', 'entries')), !chosen && icon('check'))),
    list([...all].reverse().map((x) => h('button', { class: 'row', 'aria-current': x === chosen && 'true', onclick: () => { close(); setMonth(x.id); } },
      h('span', { class: 'grow' }, C.monthLabel(x)), h('span', { class: 'num soft' }, `${C.fmtRs(C.summary(x, C.todayStr()).out)} out`), x === chosen && icon('check'))))));
}

function startMonth({ year, month }) {
  const newest = S.months().at(-1);
  const left = C.summary(newest, C.todayStr()).left;
  const name = C.monthLabel({ year, month });
  const items = newest.plan.filter((p) => !p.group), once = items.filter((p) => planLook(p).once), owed = once.filter((p) => !p.tracks && !p.paid && p.remaining > 0), gone = once.filter((p) => !owed.includes(p));
  openSheet(`Start ${name}`, (close) => {
    const carry = h('input', { type: 'checkbox', checked: left > 0, disabled: left <= 0 });
    const error = h('p', { class: 'hint', role: 'status' });
    const button = h('button', { class: 'btn', onclick: async () => {
      if (S.isDemo()) { error.textContent = 'This is the demo. Connect your sheet to start a real month.'; return; }
      button.disabled = true;
      button.replaceChildren(...turning('Starting…'));
      const res = await S.direct('createMonth', { year, month, carryForward: carry.checked });
      if (res.ok) { close(); setMonth(res.month.id); toast(`${name} is ready`); return; }
      if (res.code === 'CONFLICT') { close(); ui.monthId = null; toast(`${name} is already in the sheet`); S.sync(); return; }
      error.textContent = res.message;
      button.disabled = false;
      button.textContent = `Start ${name}`;
      S.sync();
    } }, `Start ${name}`);
    return [h('div', { class: 'sheet-body' },
      card(h('p', null, `Adds a tab to your sheet with the same columns as ${C.monthLabel(newest)}. Its entries are not copied.`),
      items.length > 0 && h('p', null, `${plural(items.length - once.length, 'plan item')} that repeat${items.length - once.length === 1 ? 's' : ''} ${items.length - once.length === 1 ? 'is' : 'are'} copied.`,
        owed.length > 0 && ` Not paid yet, so coming along: ${owed.map((p) => `${p.label}, ${C.fmtRs(p.remaining)}`).join('; ')}.`,
        gone.length > 0 && ` Staying behind: ${gone.map((p) => p.label).join(', ')}.`)),
      list(h('label', { class: 'switch-row' }, h('span', { class: 'grow' }, 'Bring forward what is left', h('small', null, left > 0 ? `${C.fmtRs(left)} becomes the first income` : 'Nothing is left to bring forward')), carry))),
    h('div', { class: 'sheet-foot' }, error, button)];
  });
}

const demoTag = () => S.isDemo() && h('span', { class: 'demo-tag' }, 'Demo');
const head = (title, ...rest) => h('header', { class: 'slab' }, h('div', { class: 'slab-top' }, h('div', { class: 'title' }, h('h1', null, title), demoTag()), ...rest));

function entryRow(e, m, showDate) {
  const cat = m.categories.find((c) => c.key === e.key);
  return swipeRow(h('button', { class: 'row', onclick: () => openEntry(e, m.id) }, activityMark(e.activity, e.key),
    h('span', { class: 'grow' }, h('span', { class: 'clip' }, C.nameOf(e)),
      h('small', null, showDate ? `${cat?.label || e.key}, ${C.dayTitle(e.date, C.todayStr()).replace(/^(To|Yes)/, (w) => w.toLowerCase())}` : cat?.label || e.key, e.pending && h('em', null, ' Waiting to sync'))),
    h('span', { class: `num ${e.key === 'income' ? 'in' : ''}` }, `${e.key === 'income' && e.amount > 0 ? '+' : ''}${C.fmtRs(e.amount)}`)), () => deleteEntry(e, m.id));
}

const seg = (label, options, value, onPick) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
  options.map(([v, text, label]) => h('button', { 'aria-pressed': String(v === value), 'aria-label': label, onclick: () => onPick(v) }, text)));

/** Payments the bank texted about that are not logged yet. */
function bankList(all, m) {
  const waiting = S.bankWaiting();
  if (!waiting.length) return null;
  const today = C.todayStr(), learned = learn(all, today);
  return section('From your bank', h('p', { class: 'soft' }, `${plural(waiting.length, 'message')} to check. Tap one to add it.`),
    h('div', { class: 'list' }, waiting.slice(0, 5).map((msg) => {
      const s = readMessage(msg, learned), twin = alreadyLogged(s, all);
      const { amount, activity, key, date } = s;
      const note = s.failed ? 'Looks declined, so maybe nothing was paid' : twin ? `Looks logged already: ${C.nameOf(twin)}` : '';
      return h('div', { class: 'row pay bank' },
        h('button', { class: 'pay-open', onclick: () => openEntry(null, m.id, { amount: amount ?? '', activity, key, date, paid: true }, (done) => S.bankDone(msg.id, done)) },
          h('span', { class: 'grow' }, h('span', { class: 'label' }, activity || 'Payment'),
            h('small', null, `${s.bank}, ${C.dayTitle(date, today)}`), note && h('small', null, h('em', null, note)), h('small', { class: 'raw' }, msg.text)),
          h('span', { class: `num ${key === 'income' ? 'in' : ''}` }, amount == null ? s.foreign : `${key === 'income' ? '+' : ''}${C.fmtRs(amount)}`)),
        h('button', { class: 'icon-btn', 'aria-label': `Ignore ${activity || 'this message'}`, onclick: () => { S.bankDone(msg.id); toast('Ignored', { label: 'Undo', run: () => S.bankDone(msg.id, false) }); } }, icon('close')));
    })),
    waiting.length > 5 && h('p', { class: 'soft' }, `${waiting.length - 5} more after these.`));
}

function notices(all, m) {
  const out = [];
  const note = (text, label, run, cls = '') => out.push(h('div', { class: `card notice ${cls}` }, h('p', null, text), h('button', { class: 'btn small', onclick: run }, label)));
  const failed = S.failedOps().length;
  if (S.isDemo()) note('This is a demo. All of it is invented.', 'Connect my sheet', () => go('settings/sheet'));
  if (S.state.needsAuth) note('Your sheet no longer accepts this phone. New entries are kept here until you reconnect.', 'Reconnect', () => go('settings/sheet'), 'bad');
  if (failed) note(`${plural(failed, 'change')} did not reach the sheet.`, 'Review', () => go('settings/sheet'), 'bad');
  // Budgets in the sheet lean on its TOTALS row, so say so when that row is wrong.
  if (m && !m.totalsOk && m.plan.some((p) => p.tracks)) note('The TOTALS row of this tab misses some entries, so what is left in the plan may be off.', 'Review', () => go('settings/sheet'));
  const today = C.todayStr();
  const [year, month] = today.split('-').map(Number);
  const newest = all.at(-1);
  if (newest && (newest.year < year || (newest.year === year && newest.month < month))) {
    note(`There is no tab for ${C.monthLabel({ year, month })} yet.`, `Start ${C.monthName(year, month)}`, () => startMonth({ year, month }));
  }
  return out;
}

function syncText() {
  const waiting = S.waitingOps().length, { net, needsAuth } = S.state;
  return net === 'busy' ? 'Syncing' : needsAuth ? 'Not connected' : waiting ? `${waiting} waiting` : net === 'offline' ? 'Offline' : net === 'error' ? 'Sync problem' : 'Synced';
}
function syncBadge() {
  const waiting = S.waitingOps().length;
  if (S.isDemo()) return demoTag();
  const { net } = S.state, text = syncText();
  return h('button', { class: `sync ${net === 'busy' ? 'busy' : net === 'idle' && !waiting ? '' : 'attention'}`, 'aria-label': `${text}. Tap to sync`, onclick: () => S.sync() }, net === 'busy' ? turning(text) : text);
}

const emptyState = () => [h('header', { class: 'slab plain' }, h('div', { class: 'slab-top' }, h('div', { class: 'title' }, h('h1', null, 'Home'), demoTag()), settingsButton())), h('div', { class: 'body' }, notices([]),
  h('p', { class: 'empty' }, S.state.net === 'busy' ? turning('Reading your sheet…') : S.state.netMessage || 'No month tabs were found in the sheet. A month tab starts with the month name, like “March 2026 Expense”.'),
  S.state.net !== 'busy' && h('p', { class: 'empty' }, 'Pull down to try again.'))];
/** The bell with its count, and the bubble that lists what waits. */
function bell() {
  const n = countOf(alerts());
  return h('button', { class: 'icon-btn bell', 'aria-label': n ? plural(n, 'notification') : 'Notifications, none', onclick: (e) => openBubble(e.currentTarget, 'Notifications', bellList) },
    icon('bell'), n > 0 && h('span', { class: 'badge' }, n > 9 ? '9+' : String(n)));
}
function bellList(close) {
  const today = C.todayStr(), list = alerts();
  const row = (pic, text, small, run, ...more) => h('div', { class: 'row' }, h('button', { class: 'pay-open', onclick: () => { close(); run(); } }, pic,
    h('span', { class: 'grow' }, h('span', { class: 'label' }, text), small && h('small', null, small))), ...more);
  const rows = list.map((a) => {
    if (a.kind === 'bill') {
      return row(activityMark(a.p.label, billKey(a.m, a.p)), a.p.label, [h('em', { class: a.days < 0 && 'late' }, C.dueText(a.date, today, a.p.income ? 'Expected' : 'Due')), `, ${C.fmtRs(a.p.remaining)}`], () => planSheet(a.m, a.p.income ? 'income' : 'bill', a.p),
        h('button', { class: 'btn small', 'aria-label': `${a.p.label} is ${a.p.income ? 'received' : 'paid'}`, onclick: () => { close(); tick(a.m, a.p); } }, icon('check')));
    }
    if (a.kind === 'budget') {
      return row(mark(catIcon(a.p.tracks), colorOf(a.p.tracks)), a.over ? `${a.p.label} is over budget` : a.used >= 100 ? `${a.p.label} is used up` : `${a.p.label} is ${a.used}% used`,
        a.over ? h('em', { class: 'late' }, `${C.fmtRs(-a.p.remaining)} over ${C.fmtRs(a.p.amount)}`) : `${C.fmtRs(a.p.remaining)} left of ${C.fmtRs(a.p.amount)}`, () => { sawBudget(a); setMonth(a.m.id); go('plan'); },
        h('button', { class: 'icon-btn', 'aria-label': `Hide the warning about ${a.p.label}`, onclick: () => { close(); sawBudget(a); } }, icon('close')));
    }
    if (a.kind === 'pace') {
      return row(mark('insights', 'red'), `Your money runs out on ${C.fmtDate(a.f.runsOut)}`, `At this pace. Up to ${C.fmtRs(a.f.perDay)} a day makes it last`, () => { sawPace(a.m); setMonth(a.m.id); go('pace'); },
        h('button', { class: 'icon-btn', 'aria-label': 'Hide the warning about your spending pace', onclick: () => { close(); sawPace(a.m); } }, icon('close')));
    }
    if (a.kind === 'month') {
      const { left, income, out } = C.summary(a.m, today);
      return row(mark('calendar', left < 0 ? 'red' : 'saving'), `${C.monthLabel(a.m).split(' ')[0]}: ${C.fmtRs(Math.abs(left))} ${left < 0 ? 'overspent' : 'left'}`, `${C.fmtRs(income)} came in, ${C.fmtRs(out)} went out`, () => { sawMonth(a.m); setMonth(a.m.id); go('insights'); openReport(a.m); },
        h('button', { class: 'icon-btn', 'aria-label': `Hide the summary of ${C.monthLabel(a.m)}`, onclick: () => { close(); sawMonth(a.m); } }, icon('close')));
    }
    if (a.kind === 'bank') return row(mark('cash', 'saving'), `${plural(a.n, 'bank message')} to check`, 'Tap to add as entries', () => { go('home'); document.querySelector('.bank')?.scrollIntoView({ block: 'center' }); });
    if (a.kind === 'failed') return row(mark('other', 'red'), `${plural(a.n, 'change')} did not reach the sheet`, 'Tap to see why', () => go('settings/sheet'));
    if (a.kind === 'auth') return row(mark('other', 'red'), 'Your sheet does not accept this phone', 'Tap to connect again', () => go('settings/sheet'));
    return row(mark('clock', 'debts'), `${plural(a.bills, 'scheduled record')} without a day`, 'Set the day to be reminded', () => { setMonth(a.m.id); go('plan'); },
      h('button', { class: 'icon-btn', 'aria-label': 'Do not show this again', onclick: () => { close(); S.setPrefs({ noDays: true }); } }, icon('close')));
  });
  const now = `${today}T${new Date().toTimeString().slice(0, 5)}`;
  const [next] = dueSoon(today).map((b) => ({ label: b.p.label, ...C.nextReminder(b.m, ringOf(b.p), now) })).filter((n) => n.date)
    .sort((a, b) => (`${a.date}${a.time}` < `${b.date}${b.time}` ? -1 : 1));
  return [rows.length ? h('div', { class: 'list' }, rows) : h('p', null, 'Nothing is waiting for you.'),
    next && h('p', { class: 'soft' }, `Next reminder: ${next.label}, ${reminderAt(next)}`),
    !S.isDemo() && !S.state.remind && canNotify() && h('button', { class: 'btn small with-icon', onclick: async (e) => { await startReminders(e); close(); } }, icon('bell'), 'Also notify me on this phone')];
}
const reminderAt = ({ date, time }) => `${C.fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })} at ${new Date(`${date}T${time}`).toLocaleTimeString([], { timeStyle: 'short' })}`;

const settingsButton = () => h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => go('settings') }, icon('settings'));

/* ---------- home ---------- */
const whole = (n) => C.fmtRs(Math.round(n));

function whyNothing(s) {
  if (s.spendable === s.planLeft) return s.planLeft < 0 ? `the day-to-day plan is ${whole(-s.planLeft)} over.` : 'the day-to-day plan is used up.';
  if (s.toPay) return 'what is still to pay is more than what is left.';
  return 'the money for this month is used up.';
}

const shortDay = (d) => C.fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '').replaceAll(' ', '\u00a0');
/** The day tapped in the pace calendar, when that is the view and the day is still to come in this month. */
const pickedDay = (f, today) => (ui.pace === 'calendar' && ui.paceDay >= today && f.days.some((d) => d.date === ui.paceDay) ? ui.paceDay : null);
/** Is the money going too fast, when does it run out, and what would help: for all of it, or for one budget. */
function paceCard(f, today, one, budgets) {
  const end = C.fmtDate(f.last).replace(' ', '\u00a0'), off = Math.abs(f.ahead) > f.aDay, over = f.ahead > 0, rate = f.rate !== null && whole(f.rate), money = one ? 'this budget' : 'the money';
  const [tone, title, text] = f.gone ? ['over', f.left < 0 ? `${whole(-f.left)} over the plan` : 'Used up', f.last === today ? 'Today is the last day of the month.' : `${plural(C.daysBetween(today, f.last), 'day')} still to go until ${end}.`]
    : f.runsOut ? ['over', f.early && !(off && over) ? 'Your usual pace is too fast' : `${whole(Math.max(f.ahead, 0))} over today's plan`, `At your ${f.early ? 'usual ' : ''}${rate} a day, ${money} runs out on ${C.fmtDate(f.runsOut).replace(' ', '\u00a0')}.`]
    : [off && over ? '' : 'in', off && !over ? `${whole(-f.ahead)} under today's plan` : off ? `${whole(f.ahead)} over today's plan` : 'On plan', f.rate === null ? 'The first 5 days show where the month is heading.' : f.last === today ? 'This is the last day of the month.' : f.short > 0 ? `At ${rate} a day, it lasts until about ${end}.` : `At ${f.early ? 'your usual ' : ''}${rate} a day, about ${whole(-f.short)} is left on ${end}.`];
  const gap = f.used - f.past, upTo = f.usedTo && `Used up to ${C.fmtDate(f.usedTo).replace(' ', '\u00a0')}`;
  const [mood, head, words] = f.left < 0 ? ['over', 'Every day is used', `And ${whole(-f.left)} more than that.`] : !f.used ? ['in', 'Nothing used yet', 'Every day still has its whole share.']
    : gap > 0 ? ['over', upTo, `${plural(gap, 'coming day')} ${gap === 1 ? 'is' : 'are'} already used.`] : gap < 0 ? ['in', upTo, `You have saved ${plural(-gap, 'day')} so far.`] : ['in', 'Used up to today', 'Just as planned.'];
  const to = pickedDay(f, today), u = to && C.until(f, to), day = to && shortDay(to);
  const row = (pic, text, small) => h('div', { class: 'row' }, pic, h('span', { class: 'grow' }, h('span', { class: 'label' }, text), h('small', null, small)));
  const tips = f.tips.map((t) => t.kind === 'habit' ? row(activityMark(t.label, t.key), `${t.label}: half as often`, `${t.count} times so far. Saves about ${whole(t.saves)} by ${end}`)
    : row(mark('calendar', 'slate'), `${plural(t.days, 'day')} without spending`, `Puts ${one ? 'this budget' : 'you'} back on plan`));
  const key = (cls, text) => h('span', { class: cls }, h('i'), text);
  const side = (label, value, small, cls) => h('div', { class: 'grow' }, h('small', null, label), h('strong', { class: cls }, value), small && h('small', null, small));
  return [h('div', { class: 'card stack lift pace-card' },
    seg('Show', [['graph', 'Graph'], ['calendar', 'Calendar']], ui.pace, (v) => { ui.pace = v; redraw(); }),
    ui.pace === 'graph' ? [h('div', null, h('p', { class: `pace-title ${tone}` }, title), h('p', { class: 'soft' }, text)),
      paceLines(f), h('p', { class: 'key-line lines' }, key('k-real', 'Spent'), key('k-plan', 'Even plan'), f.rate !== null && f.last !== today && key(`k-next ${f.runsOut ? 'bad' : ''}`, 'At this pace')),
      h('div', { class: 'flow-sides' }, side(f.early ? 'Your usual day' : 'Your pace now', f.rate === null ? 'Too early' : rate, f.rate !== null && 'a day'), side('To last the month', whole(f.perDay), 'a day', f.perDay > 0 ? 'in' : 'over'))]
      : [h('div', null, h('p', { class: `pace-title ${mood}` }, head), h('p', { class: 'soft' }, words)),
        paceCalendar(f, today, to, (date) => { ui.paceDay = date; redraw(); }), h('p', { class: 'key-line' }, key('share-used', 'Used'), gap > 0 && key('share-early', 'Used early'), gap < 0 && key('share-saved', 'Saved')),
        u ? h('div', { class: 'flow-sides', 'aria-live': 'polite' }, side(`Until ${day}`, whole(Math.max(0, u.free)), u.free > 0 ? 'you can spend' : `${whole(-u.free)} over by then`, u.free > 0 ? 'in' : 'over'),
          u.free > 0 ? side('That is', whole(u.perDay), `a day for ${plural(u.days, 'day')}${u.tomorrow ? ' from tomorrow' : ''}`) : side('Back on plan', f.left < 0 ? 'Not this month' : shortDay(f.usedTo), f.left >= 0 && 'if you spend nothing'))
        : h('div', { class: 'flow-sides' }, side("One day's share", whole(f.aDay), 'for every day'), side('Spent today', whole(f.todaySpent), `${Math.round((f.todaySpent / f.aDay) * 100)}% of one share`, f.todaySpent > f.aDay && 'over')),
        !to && h('p', { class: 'soft' }, 'Tap a day to see what you can spend until then.')]),
  budgets,
  tips.length > 0 && section('What would help', list(tips))];
}

/** Its own page: the whole month first, then every budget, which opens to the same picture of itself. */
export function pace() {
  const all = S.months(), m = current(all);
  if (!m) return emptyState();
  const today = C.todayStr(), budgets = C.paceBudgets(all, m, today), one = budgets.find((b) => b.f && b.p.tracks === ui.budget), name = C.monthName(m.year, m.month);
  const top = h('header', { class: 'slab' }, h('div', { class: 'slab-top' }, h('button', { class: 'icon-btn', 'aria-label': one ? 'Back to spending pace' : 'Back to Home', onclick: () => go(one ? 'pace' : 'home') }, icon('back')),
    h('div', { class: 'title' }, h('h1', null, one ? one.p.label : 'Pace')), !one && monthNav(all, m)));
  const more = (pic, text, onclick) => h('button', { class: 'more', onclick }, icon(pic), text);
  if (one) {
    return [top, h('div', { class: 'body' }, paceCard(one.f, today, true),
      list(more('activity', 'See its entries', () => { ui.filter = one.p.tracks; go('activity'); }), more('plan', 'Change this budget', () => planSheet(m, 'budget', one.p))))];
  }
  const f = C.forecast(all, m, today), fast = budgets.filter((b) => b.f && (b.f.gone || b.f.runsOut)).length;
  if (!f) {
    const over = C.monthEnd(m) < today;
    return [top, h('div', { class: 'body' }, h('p', { class: 'empty' }, over ? `${name} is over. Its report shows how it went.` : 'There is nothing to plan with yet. Set your budgets in Plan first.'),
      list(over ? more('table', `${name} report`, () => openReport(m)) : more('plan', 'Go to Plan', () => go('plan'))))];
  }
  const to = pickedDay(f, today), till = (b, { free } = C.until(b, to)) => (free > 0 ? [h('em', { class: 'in' }, whole(free)), ` until ${shortDay(to)}`] : h('em', { class: 'late' }, b.left < 0 ? `${whole(-b.left)} over` : `Nothing until ${shortDay(b.usedTo)}`));
  const line = (b) => to ? till(b) : b.gone ? [h('em', { class: 'late' }, b.left < 0 ? `${whole(-b.left)} over` : 'Used up')]
    : [b.runsOut ? h('em', { class: 'late' }, `Runs out on ${C.fmtDate(b.runsOut)}`) : Math.abs(b.ahead) > b.aDay && b.ahead > 0 ? `Used up to ${C.fmtDate(b.usedTo)}` : 'On plan', `, up to ${whole(b.perDay)} a day`];
  const needs = C.round2(f.needs - C.sum(expected(m).map((p) => ({ amount: p.remaining }))));
  const coming = needs >= 1 && list(h('div', { class: 'row' }, mark('cash', 'red'), h('span', { class: 'grow' }, h('span', { class: 'label' }, `${whole(needs)} still has to come in`),
    h('small', null, `For ${whole(C.summary(m, today).toPay)} still to pay and the rest of these budgets`))));
  return [top, h('div', { class: 'body' }, paceCard(f, today, false, [coming, budgets.length > 0 && section('Each budget', h('p', { class: 'soft' }, `${fast ? `${fast} of ${budgets.length} ${fast === 1 ? 'is' : 'are'} going too fast.` : 'None is going too fast.'} The upright mark is today's plan.`),
      list(budgets.map(({ p, f: b }) => (b ? h('button', { class: 'row budget', onclick: () => go(`pace/${p.tracks}`) }, mark(catIcon(p.tracks), colorOf(p.tracks)),
        h('div', { class: 'cmp grow' }, h('div', { class: 'cmp-top' }, h('span', { class: 'grow clip' }, p.label), h('span', { class: 'num' }, `${Math.round((b.spent / b.total) * 100)}%`)),
          meter(catClass(p.tracks), b.spent, b.total, b.days[b.past - 1].plan), h('small', null, line(b))), icon('next')) : budgetRow(p, `${p.label} budget`, () => go('plan'), C.heldFor(m, p.tracks))))))]))];
}

export function home() {
  const all = S.months(), m = current(all);
  if (!m) return emptyState();
  const today = C.todayStr();
  const s = C.summary(m, today), free = C.round2(s.left - s.toPay);
  const running = s.daysLeft > 0;

  const allowance = !running ? [h('strong', null, `${whole(C.pace(m, today).average)} a day`), ' was the day-to-day average']
    : s.perDay && s.daysLeft === 1 ? [h('strong', null, C.fmtRs(s.perDay)), ' to spend today']
    : s.perDay ? [h('strong', null, `${C.fmtRs(s.perDay)} a day`), ` for ${plural(s.daysLeft, 'day')}`]
    : `Nothing free to spend: ${whyNothing(s)}`;
  const byPlan = s.spendable === s.planLeft;

  const show = (filter) => () => { ui.filter = filter; go('activity'); };
  const fact = (label, value, onclick, cls) => h(onclick ? 'button' : 'div', { class: 'fact', onclick }, h('small', null, label), h('strong', { class: cls }, whole(value)));
  const facts = h('div', { class: 'card facts lift' },
    fact('Money in', s.income, show('income'), 'in'),
    fact('Money out', s.out, show(null)),
    fact(s.unpaid.length ? `${s.unpaid.length} still to pay` : 'Nothing to pay', s.toPay, () => go('plan')),
    fact(free < 0 ? 'Short after paying' : 'Free after paying', Math.abs(free), null, free < 0 ? 'over' : 'in'));
  const share = s.income > 0 ? s.left / s.income : 0;
  const slab = h('header', { class: `slab hero ${s.income > 0 ? 'has-glass' : ''}` },
    h('div', { class: 'slab-top' }, monthNav(all, m), h('div', { class: 'tools' }, bell(), settingsButton())),
    h('div', { class: 'hero-main' }, h('div', { class: 'grow' },
      h('p', { class: 'hero-date' }, longDay(today)),
      h('div', { class: 'hero-line' }, h('p', { class: s.left < 0 && 'overspent' }, s.left < 0 ? 'Overspent' : !running ? 'Left over' : today < C.monthStart(m) ? `Left for ${C.monthName(m.year, m.month)}` : 'Left this month'), syncBadge()),
      h('h1', { class: `hero-num ${Math.abs(s.left) >= 1e6 ? 'long' : ''} ${s.left > 0 ? 'good' : ''}` }, whole(s.left)),
      h('p', { class: 'allowance' }, allowance))),
    running && s.perDay > 0 && (byPlan || s.toPay > 0) && h('p', { class: 'basis' }, byPlan ? s.tracked.length === 1 ? 'What your budget still allows' : `What your ${s.tracked.length} budgets still allow` : 'What is left after what you still have to pay'),
    running && !s.hasIncome && h('button', { class: 'hero-link', onclick: () => openEntry(null, m.id, { key: 'income' }) }, 'No income yet this month. Add it', icon('next')));

  const scope = ui.ringScope, parts = C.breakdown(m, scope);
  const middle = scope === 'money' && s.left > 0 ? [s.left, 'left'] : [parts.total, scope === 'day' ? 'day to day' : 'all out'];
  const where = section('Where your money is', h('div', { class: 'card' },
    seg('Show', [['money', 'My money'], ['day', 'Day to day'], ['all', 'All spending']], scope, (v) => { ui.ringScope = v; redraw(); }),
    parts.rows.length ? h('div', { class: 'ring-wrap' }, ring(parts.rows, ...middle),
      h('ul', { class: 'legend' }, parts.rows.map((r) => {
        const line = [h('i'), h('span', { class: 'clip' }, r.label), h('b', { class: `num ${r.key === 'left' ? 'in' : ''}` }, C.fmtShort(r.amount))];
        return h('li', null, r.key === 'left' ? h('div', { class: catClass(r.key) }, line)
          : h('button', { class: catClass(r.key), 'aria-label': `${r.label}, ${C.fmtRs(r.amount)}. Show entries`, onclick: show(r.key) }, line));
      })))
      : h('p', { class: 'empty' }, scope === 'money' ? 'No money in or out yet.' : 'No spending yet.')));

  const limits = C.budgetsOf(m);
  const paced = running && C.monthStart(m) <= C.addDays(today, 14);
  const budgets = (limits.length > 0 || paced) && section('Budgets', list(limits.map((p) => budgetRow(p, `${p.label} budget`, () => go(paced && C.isDayKey(p.tracks) ? `pace/${p.tracks}` : 'plan'), C.heldFor(m, p.tracks))),
    paced && h('button', { class: 'more', onclick: () => go('pace') }, icon('insights'), 'Spending pace')));

  // Whatever month is on screen, bills due by tomorrow or up to a week late come first.
  const dated = C.dueBills(all, dayOf, today), urgent = dated.filter((b) => b.days <= 1 && b.days >= -7);
  const dueNow = urgent.length > 0 && section('Due now', h('div', { class: 'list' }, urgent.map((b) => billRow(b.m, b.p, today, b.m !== m && `, ${C.monthName(b.m.year, b.m.month)}`))));
  const when = (p) => dated.find((b) => b.p === p)?.days ?? Infinity;
  const later = s.unpaid.filter((p) => !urgent.some((b) => b.p === p)).sort((x, y) => (when(x) === when(y) ? 0 : when(x) - when(y)));
  const pay = later.length > 0 && section('Still to pay',
    h('div', { class: 'list' }, later.slice(0, 4).map((p) => billRow(m, p, today)),
      later.length > 4 && h('button', { class: 'more', onclick: () => go('plan') }, `See all ${s.unpaid.length}, ${C.fmtRs(s.toPay)}`)));

  const latest = C.groupByDay(m.entries.filter(C.cycle(m, today).near)) // a mistyped year must not stay on top forever
    .flatMap((g) => g.entries).slice(0, 5);
  return [slab, h('div', { class: 'body' }, s.income > 0 ? h('div', { class: 'shelf' }, water(share), facts) : facts, notices(all, m), dueNow, bankList(all, m), where, pay, budgets,
    section('Latest', latest.length ? h('div', { class: 'list' }, latest.map((e) => entryRow(e, m, true)), h('button', { class: 'more', onclick: () => { ui.filter = null; go('activity'); } }, 'See all entries'))
      : h('p', { class: 'empty' }, 'Nothing logged yet. Tap + to add the first entry.')))];
}

/* ---------- activity ---------- */
export function activity() {
  const all = S.months(), m = current(all);
  if (!m) return emptyState();
  const today = C.todayStr();
  const results = h('div'), every = everyMonth(), [from, to] = ui.when ? C.dateRange(ui.when, today) : ['', '9'];
  const draw = () => {
    const q = C.norm(ui.query);
    const hits = all.flatMap((x) => x.entries.filter((e) => e.date >= from && e.date <= to && (!ui.filter || e.key === ui.filter) && (!q || C.norm(e.activity).includes(q) || String(e.amount).startsWith(q))).map((e) => ({ ...e, home: x })));
    const found = every ? hits : hits.filter((e) => e.home === m), others = q || ui.filter ? hits.length - found.length : 0;
    const shown = C.groupByDay(found);
    let left = ui.limit;
    const groups = [];
    for (const g of shown) { if (left <= 0) break; groups.push({ ...g, entries: g.entries.slice(0, left) }); left -= g.entries.length; }
    const total = (into) => C.fmtRs(C.sum(found.filter((e) => (e.key === 'income') === into))), into = found.some((e) => e.key === 'income'), out = found.some((e) => e.key !== 'income');
    results.replaceChildren(
      found.length ? h('p', { class: 'soft count' }, `${plural(found.length, 'entry', 'entries')}${every && !ui.when ? ' in all months' : ''}`, into && [', ', h('b', { class: 'in' }, `${total(true)} in`)], out && `, ${total(false)} out`)
        : h('p', { class: 'empty count' }, q || ui.filter || ui.when ? 'No entries match.' : 'Nothing logged yet. Tap + to add the first entry.'),
      others ? h('button', { class: 'text-btn others', onclick: setAllMonths }, `Show ${others}${found.length ? ' more' : ''} in other months`) : '',
      ...groups.map((g) => h('section', { class: 'day' }, h('h2', null, C.dayTitle(g.date, today), g.date.slice(0, 4) !== today.slice(0, 4) && ` ${g.date.slice(0, 4)}`, h('span', { class: 'num soft' }, g.income > 0 && h('span', { class: 'in' }, `+${C.fmtRs(g.income)}${g.spent ? ' ' : ''}`), g.spent ? C.fmtRs(g.spent) : '')),
        h('div', { class: 'list' }, g.entries.map(({ home: x, ...e }) => entryRow(e, x))))),
      found.length > ui.limit ? h('button', { class: 'btn quiet older', onclick: () => { ui.limit += 250; draw(); } }, 'Show older entries') : '');
  };
  const cats = (every ? [...all].reverse() : [m]).flatMap((x) => x.categories).filter((c, i, l) => l.findIndex((x) => x.key === c.key) === i);
  if (ui.filter && !cats.some((c) => c.key === ui.filter)) ui.filter = null;
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by category' }, [{ key: null, label: 'All' }, ...cats].map((c) => h('button', {
    class: `chip ${c.key ? catClass(c.key) : ''}`, 'aria-pressed': String(ui.filter === c.key), onclick: () => { ui.filter = c.key; ui.limit = 250; redraw(); },
  }, c.key && icon(catIcon(c.key)), c.label)));
  const setWhen = (when) => { ui.when = when; ui.limit = 250; redraw(); };
  const picked = /^\d/.test(ui.when || '') && ui.when;
  const chosen = (label) => h('button', { class: 'chip', 'aria-pressed': 'true', 'aria-label': `${label}. Show any day`, onclick: () => setWhen(null) }, label, icon('close'));
  const dates = h('div', { class: 'chips dates-row', role: 'group', 'aria-label': 'Filter by date' },
    [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'Last 7 days']].map(([when, label]) => (ui.when === when ? chosen(label)
      : h('button', { class: 'chip', 'aria-pressed': 'false', onclick: () => setWhen(when) }, label))),
    picked ? chosen(C.fmtDate(picked, { day: 'numeric', month: 'short', ...(picked.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) }))
      : h('label', { class: 'chip date' }, h('span', null, 'Pick a date'), h('input', { type: 'date', value: today, 'aria-label': 'Show one date', onchange: (e) => { if (e.target.value) setWhen(e.target.value); } })));
  draw();
  return [head('Activity', monthNav(all, m, true)), h('div', { class: 'body' },
    h('div', { class: 'field search lift' }, icon('search'), h('input', { type: 'search', placeholder: every ? 'Search all months' : `Search ${C.monthLabel(m)}`, 'aria-label': 'Search entries', value: ui.query, enterkeyhint: 'search', oninput: (e) => { ui.query = e.target.value; ui.limit = 250; draw(); }, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } })),
    chips, dates, results)];
}

/* ---------- insights ---------- */
const longDay = (d) => C.fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' });
const weekdayName = (i, style = 'long') => C.fmtDate(`2024-01-0${i + 1}`, { weekday: style }); // 1 January 2024 was a Monday
const amountIn = (n) => h('span', { class: 'num in' }, `+${C.fmtRs(n)}`);

/** Money in against money out: the green of the bar is what was kept. */
function flowCard(m, prev, today) {
  const s = C.summary(m, today), before = prev && C.summary(prev, today);
  const versus = (now, then) => { const d = C.round2(now - then); return !before ? '' : d === 0 ? `Same as ${C.monthName(prev.year, prev.month)}` : `${C.fmtShort(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than ${C.monthName(prev.year, prev.month, 'short')}`; };
  const side = (label, value, note, cls) => h('div', { class: 'grow' }, h('small', null, label), h('strong', { class: cls }, value), note && h('small', null, note));
  return h('div', { class: 'card lift flow' },
    h('div', { class: 'flow-sides' }, side('Money in', whole(s.income), versus(s.income, before?.income), 'in'), side('Money out', whole(s.out), versus(s.out, before?.out))),
    s.income > 0 && h('div', { class: `flow-bar ${s.left < 0 ? 'over' : ''}`, 'aria-hidden': 'true' }, h('i', { vars: { w: Math.min(1, s.out / s.income) } })),
    h('p', { class: 'soft' }, !s.income ? 'No income in this month yet.' : s.left < 0 ? ['You spent ', h('b', { class: 'over' }, whole(-s.left)), ' more than came in.']
      : ['You kept ', h('b', { class: 'in' }, whole(s.left)), `, ${Math.round((s.left / s.income) * 100)}% of what came in.`]));
}

/** One day in full, with arrows to the days beside it. */
function dayCard(m, cyc, date, today) {
  const d = C.dayInsight(m, date, today), past = cyc.days.filter((x) => !x.future), at = past.findIndex((x) => x.date === date);
  const step = (by, label, name) => h('button', { class: 'icon-btn', 'aria-label': label, disabled: !past[at + by], onclick: () => { ui.day = past[at + by].date; redraw(); } }, icon(name));
  const month = C.monthName(m.year, m.month), times = d.average > 0 ? d.spent / d.average : 0;
  const compared = !d.spent && date === today ? 'Nothing spent so far today.' : !d.spent ? `No day-to-day spending. ${d.quiet === 1 ? `The only such day in ${month}.` : `${month} has ${d.quiet} days like this.`}`
    : times >= 1.95 ? `${times.toFixed(1).replace(/\.0$/, '')} times your usual day of ${whole(d.average)}`
    : times > 1.1 ? `${Math.round((times - 1) * 100)}% more than your usual day of ${whole(d.average)}`
    : times < 0.9 ? `${Math.round((1 - times) * 100)}% less than your usual day of ${whole(d.average)}` : `About your usual day of ${whole(d.average)}`;
  const place = d.rank === 1 ? 'The most expensive day' : d.rank && d.rank <= 5 ? `${C.ordinal(d.rank)} most expensive day` : '';
  const fixed = C.round2(d.out - d.spent);
  return [h('div', { class: 'card day-card' },
    h('div', { class: 'day-head' }, step(-1, 'Day before', 'back'), h('div', { class: 'grow' }, h('h3', null, longDay(date)), h('small', null, date === today ? 'Today' : place || plural(d.entries.length, 'entry', 'entries'))), step(1, 'Day after', 'next')),
    h('div', { class: 'flow-sides' },
      h('div', { class: 'grow' }, h('small', null, 'Spent'), h('strong', { class: 'big-num' }, whole(d.out)), fixed > 0 && h('small', null, `${whole(fixed)} of it for debts, bills and savings`)),
      d.income > 0 && h('div', { class: 'grow' }, h('small', null, 'Came in'), h('strong', { class: 'big-num in' }, `+${whole(d.income)}`))),
    h('div', { class: 'stack' }, h('p', null, compared), d.highest > 0 && meter('c-tint', d.spent, d.highest, d.average),
      d.spent > 0 && h('small', null, `The upright mark is your usual day.${d.sameWeekday > 0 ? ` A ${weekdayName(C.weekday(date))} is usually ${whole(d.sameWeekday)}.` : ''}`)),
    d.rows.length > 1 && h('div', { class: 'stack' }, h('p', null, 'By category'), h('div', { class: 'split', 'aria-hidden': 'true' }, d.rows.map((r) => h('i', { class: catClass(r.key), vars: { w: r.share } }))),
      h('ul', { class: 'key-line' }, d.rows.map((r) => h('li', { class: catClass(r.key) }, h('i'), `${r.label} ${Math.round(r.share * 100)}%`))))),
  d.entries.length > 0 && list(d.entries.map((e) => entryRow(e, m)))];
}

function daysView(m, today) {
  const cyc = C.cycle(m, today), p = C.pace(m, today), past = cyc.days.filter((d) => !d.future);
  const now = past.find((d) => d.date === today);
  const picked = past.some((d) => d.date === ui.day) ? ui.day : (past.findLast((d) => m.entries.some((e) => e.date === d.date)) || now)?.date;
  const week = C.byWeekday(m, today), dearest = week.indexOf(Math.max(...week)), most = Math.max(1, ...week);
  const tile = (label, value, note, onclick) => h(onclick ? 'button' : 'div', { class: 'tile', onclick }, h('small', null, label), h('strong', null, value), h('small', null, note));
  const quiet = past.filter((d) => !d.spent).length;
  return [
    h('section', null, h('div', { class: 'section-head' }, h('h2', null, 'Day by day'),
      now && h('button', { class: 'text-btn today-btn', onclick: () => { ui.day = today; redraw(); } }, h('i'), `Today, ${C.fmtDate(today, { weekday: 'short', day: 'numeric', month: 'short' })}`)),
    h('div', { class: 'card heat-card' }, heatmap(cyc, today, picked, (d) => { ui.day = d; redraw(); }),
      h('p', { class: 'scale' }, cyc.days.some((d) => d.income) && h('span', { class: 'grow' }, h('i', { class: 'dot' }), 'Money in'), 'Less', [1, 2, 3, 4, 5].map((n) => h('i', { class: `heat-${n}` })), 'More')),
      picked && dayCard(m, cyc, picked, today),
      cyc.outside > 0 && h('p', { class: 'soft' }, `${plural(cyc.outside, 'entry has a date', 'entries have dates')} far from this month, so not shown here. The totals include them. Check the dates in Activity.`)),
    section('Your usual day', h('div', { class: 'tiles' },
      tile('Daily average', whole(p.average), 'day to day'),
      tile('Highest day', p.top ? whole(p.top.spent) : 'None yet', p.top ? C.fmtDate(p.top.date, { weekday: 'short', day: 'numeric', month: 'short' }) : '', p.top && (() => { ui.day = p.top.date; redraw(); document.querySelector('.day-card').scrollIntoView({ block: 'center' }); })),
      tile('Costliest weekday', most > 1 ? weekdayName(dearest) : 'None yet', most > 1 ? `${whole(most)} on average` : ''),
      tile('No-spend days', String(quiet), `of ${plural(past.length, 'day')}`)),
    most > 1 && h('div', { class: 'card' }, h('p', { class: 'soft' }, 'Average per weekday'), h('ul', { class: 'cols week' }, week.map((v, i) => h('li', { class: `col ${i === dearest ? 'top' : ''}` },
      h('span', { class: 'col-plot', 'aria-hidden': 'true' }, h('span', null, h('i', { class: 'col-one', vars: { v: (v || 0) / most } }))), h('span', { class: 'col-val' }, v == null ? '–' : C.fmtShort(v)), h('span', { class: 'col-name', 'aria-label': weekdayName(i) }, weekdayName(i, 'short'))))))),
  ];
}

function categoriesView(m, prev, today) {
  const s = C.summary(m, today), biggest = C.topActivities(m), sources = C.topActivities(m, 8, (key) => key === 'income');
  const rows = C.compare(m, prev), day = rows.filter((r) => C.isDayKey(r.key)), fixed = rows.filter((r) => !C.isDayKey(r.key));
  const scaleOf = (rs) => Math.max(1, ...rs.flatMap((r) => [r.now, r.before]));
  const compareRow = (r, max) => {
    const diff = C.round2(r.now - r.before);
    const word = !prev ? '' : diff === 0 ? 'same as before' : `${C.fmtShort(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}`;
    return h('div', { class: 'cmp' }, h('div', { class: 'cmp-top' }, h('span', { class: 'clip grow' }, r.label), h('small', null, word), h('span', { class: 'num' }, C.fmtRs(r.now))), meter(catClass(r.key), r.now, max, prev && r.before));
  };
  return [
    section('Where it came from', sources.length ? list(sources.map((a) => h('div', { class: 'row' }, activityMark(a.label, 'income'),
      h('span', { class: 'grow' }, h('span', { class: 'clip' }, a.label), h('small', null, `${Math.round((a.amount / s.income) * 100)}% of money in${a.count > 1 ? `, ${a.count} times` : ''}`)), amountIn(a.amount))))
      : h('p', { class: 'empty' }, 'No income in this month yet.')),
    section(prev ? `Compared with ${C.monthName(prev.year, prev.month)}` : 'Spending by category',
      prev && h('p', { class: 'soft' }, `The upright mark is ${C.monthName(prev.year, prev.month)}${!s.daysLeft ? '.' : `, all of it. ${C.monthName(m.year, m.month)} has ${C.monthStart(m) > today ? 'not begun yet' : `${plural(s.daysLeft, 'day')} to go`}.`}`),
      h('div', { class: 'card' }, day.length ? day.map((r) => compareRow(r, scaleOf(day))) : h('p', { class: 'empty' }, 'No day-to-day spending yet.'),
        fixed.length > 0 && h('div', { class: 'cmp-fixed' }, day.length > 0 && h('small', { class: 'soft' }, 'Drawn on a separate scale'), fixed.map((r) => compareRow(r, scaleOf(fixed)))))),
    section('Biggest day-to-day activities', h('div', { class: 'card' }, biggest.length ? h('ol', { class: 'big' }, biggest.map((a) => h('li', { class: catClass(a.key) },
      h('span', { class: 'clip named-icon' }, icon(activityIcon(a.label, a.key)), h('span', { class: 'clip' }, a.label)), h('small', null, a.count > 1 ? `${a.count} times` : 'once'), h('span', { class: 'num' }, C.fmtRs(a.amount)), meter(catClass(a.key), a.amount, biggest[0].amount))))
      : h('p', { class: 'empty' }, 'Nothing logged yet.'))),
  ];
}

function monthsView(all, m, today) {
  const from = Math.max(0, Math.min(all.indexOf(m) - 2, all.length - 6)), flow = (x) => { const y = C.summary(x, today); return { id: x.id, year: x.year, month: x.month, income: y.income, out: y.out, left: y.left, day: y.day, committed: C.round2(y.out - y.day) }; };
  const recent = all.slice(from, from + 6).map(flow), done = recent.filter((x) => x.income > 0 && C.monthEnd(x) < today);
  const kept = done.length ? C.round2(done.reduce((t, x) => t + x.left, 0) / done.length) : 0;
  return [
    section('In and out', h('div', { class: 'card' }, h('p', { class: 'key-line' }, h('span', { class: 'c-in' }, h('i'), 'Money in'), h('span', { class: 'c-day' }, h('i'), 'Day to day'), h('span', { class: 'c-committed' }, h('i'), 'Debts, bills, savings')),
      monthColumns(recent, m.id, setMonth))),
    section('What was left', done.length > 1 && h('p', { class: 'soft' }, kept < 0 ? `On average you spend ${whole(-kept)} more than comes in.` : ['On average ', h('b', { class: 'in' }, whole(kept)), ' is left at the end of a month.']),
      list(recent.filter((x) => C.monthStart(x) <= today || x.out > 0).reverse().map((x) => h('button', { class: 'row', 'aria-current': x.id === m.id && 'true', onclick: () => setMonth(x.id) },
        h('span', { class: 'grow' }, C.monthLabel(x), h('small', null, `${whole(x.income)} in, ${whole(x.out)} out`)), h('span', { class: `num ${x.left < 0 ? 'over' : 'in'}` }, `${x.left > 0 ? '+' : ''}${whole(x.left)}`))))),
  ];
}

export function insights() {
  const all = S.months(), m = current(all);
  if (!m) return emptyState();
  const today = C.todayStr(), prev = all[all.indexOf(m) - 1];
  const views = { days: () => daysView(m, today), categories: () => categoriesView(m, prev, today), months: () => monthsView(all, m, today) };
  return [head('Insights', monthNav(all, m)), h('div', { class: 'body' }, flowCard(m, prev, today),
    m.entries.length > 0 && list(C.monthEnd(m) >= today && h('button', { class: 'more', onclick: () => go('pace') }, icon('insights'), 'Spending pace'), h('button', { class: 'more', onclick: () => openReport(m) }, icon('table'), `${C.monthName(m.year, m.month)} report`)),
    seg('Show', [['days', 'Days'], ['categories', 'Categories'], ['months', 'Months']], ui.insight, (v) => { ui.insight = v; redraw(); }),
    views[ui.insight]())];
}

/** One month on one page: what stands out, where the money went, and how that compares with a usual month. */
function openReport(m) {
  const all = S.months(), today = C.todayStr(), r = C.report(all, m, today), { s } = r, name = C.monthName(m.year, m.month);
  const usual = r.months > 1 ? `your last ${r.months} months` : 'the month before';
  const versus = (more, than) => (Math.abs(more) < 1 ? `same as ${than}` : `${whole(Math.abs(more))} ${more > 0 ? 'more' : 'less'} than ${than}`);
  const point = (pic, text, small) => h('div', { class: 'row' }, pic, h('span', { class: 'grow' }, h('span', { class: 'label' }, text), small && h('small', null, small)));
  const over = r.budgets.filter((b) => b.over), top = Math.max(1, ...r.weeks.map((w) => w.spent)), n = (date) => Number(date.slice(8));
  const points = [
    r.change && !r.open && point(mark(catIcon(r.change.key), colorOf(r.change.key)), `${r.change.label} ${r.change.more > 0 ? 'went up' : 'came down'} most`, `${whole(r.change.amount)}, ${versus(r.change.more, 'usual')}`),
    r.average > 0 && point(mark('calendar', 'slate'), `${whole(r.average)} on an average day`, r.usualDay === null ? 'Day-to-day spending' : versus(C.round2(r.average - r.usualDay), `in ${usual}`)),
    r.budgets.length > 0 && point(mark(over.length ? 'other' : 'check', over.length ? 'red' : 'saving'), over.length ? `${plural(over.length, 'budget')} went over` : `${r.open ? 'No budget is over' : 'Every budget held'}`,
      over.length ? over.map((b) => `${b.p.label} by ${whole(-b.p.remaining)}`).join(', ') : `${plural(r.budgets.length, 'budget')}, ${whole(C.sum(r.budgets.map((b) => ({ amount: b.p.remaining }))))} not used`),
  ].filter(Boolean);
  openSheet(`${name} report`, () => h('div', { class: 'sheet-body report' },
    !m.entries.length ? h('p', { class: 'empty' }, `Nothing is logged in ${name} yet.`) : [
      r.open && h('p', { class: 'soft' }, `${name} so far, with ${plural(s.daysLeft, 'day')} to go.`),
      flowCard(m, all[all.indexOf(m) - 1], today),
      points.length > 0 && section('What stands out', list(points)),
      r.parts.length > 0 && section(r.ofIncome ? 'Share of what came in' : 'Share of what you spent', h('div', { class: 'card stack' },
        h('div', { class: 'split tall', 'aria-hidden': 'true' }, r.parts.map((p) => h('i', { class: catClass(p.key), vars: { w: p.share } }))),
        h('ul', { class: 'shares' }, r.parts.map((p) => h('li', { class: catClass(p.key) }, h('i'), h('span', { class: 'grow clip' }, p.label), h('b', { class: p.key === 'left' && 'in' }, p.percent ? `${p.percent}%` : 'under 1%')))))),
      r.rows.length > 0 && section('Every category', r.months > 0 && h('p', { class: 'soft' }, `Usual is the average of ${usual}.`), list(r.rows.map((x) => h('div', { class: 'row' }, mark(catIcon(x.key), colorOf(x.key)),
        h('span', { class: 'grow' }, h('span', { class: 'clip' }, x.label), x.usual !== null && h('small', null, `Usually ${whole(x.usual)}`)),
        h('span', { class: 'figure' }, h('span', { class: 'num' }, whole(x.amount)), x.usual !== null && !r.open && h('small', null, Math.abs(x.more) < 1 ? 'the same' : `${whole(Math.abs(x.more))} ${x.more > 0 ? 'more' : 'less'}`)))))),
      r.weeks.length > 1 && r.average > 0 && section('Week by week', h('div', { class: 'card stack' }, h('p', { class: 'soft' }, 'Day-to-day spending'), h('ul', { class: 'cols week' }, r.weeks.map((w) => h('li', { class: `col ${w.spent === top ? 'top' : ''}` },
        h('span', { class: 'col-plot', 'aria-hidden': 'true' }, h('span', null, h('i', { class: 'col-one', vars: { v: w.spent / top } }))), h('span', { class: 'col-val' }, C.fmtShort(w.spent)), h('span', { class: 'col-name' }, w.from === w.to ? n(w.from) : `${n(w.from)}–${n(w.to)}`)))),
        h('p', { class: 'soft' }, `${r.top ? `The highest day was ${longDay(r.top.date)}, ${whole(r.top.spent).replace(' ', '\u00a0')}. ` : ''}${r.quiet ? `${plural(r.quiet, 'day')} of ${r.days} had no spending.` : 'Every day had some spending.'}`))),
      r.biggest.length > 0 && section('Biggest payments', list(r.biggest.map((e) => h('div', { class: 'row' }, activityMark(e.activity, e.key), h('span', { class: 'grow' }, h('span', { class: 'clip' }, C.nameOf(e)), h('small', null, C.fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'short' }))), h('span', { class: 'num' }, whole(e.amount)))))),
      r.often.length > 0 && section('Small things that add up', list(r.often.map((a) => h('div', { class: 'row' }, activityMark(a.label, a.key), h('span', { class: 'grow' }, h('span', { class: 'clip' }, a.label), h('small', null, `${a.count} times, about ${whole(a.amount / a.count)} each`)), h('span', { class: 'num' }, whole(a.amount)))))),
      r.budgets.length > 0 && section('Budgets', h('div', { class: 'card' }, r.budgets.map(({ p, spent, over: gone }) => h('div', { class: 'cmp' },
        h('div', { class: 'cmp-top' }, h('span', { class: 'clip grow' }, p.label), h('span', { class: `num ${gone ? 'over' : 'in'}` }, gone ? `${whole(-p.remaining)} over` : `${whole(p.remaining)} left`)),
        meter(catClass(p.tracks), spent, p.amount), h('small', null, `${whole(spent)} of ${whole(p.amount)}`))))),
    ]));
}

/* ---------- plan ---------- */
/** The category whose colour a bill has. */
/** Expected income that came gets an Income entry of its name, and that entry is what ticks it. */
function tickIncome(m, p) {
  const where = C.monthName(m.year, m.month), add = (entry) => attempt({ action: 'add', monthId: m.id, ...entry });
  if (!p.paid) {
    const receive = () => {
      const today = C.todayStr(), end = C.monthEnd(m), entry = { date: today < end ? today : end, activity: p.label, key: 'income', amount: p.amount }, id = add(entry);
      if (id) saved(`Received. ${C.fmtRs(p.amount)} added to ${where}`, { label: 'Undo', run: () => attempt({ action: 'remove', monthId: m.id, id, snap: entry }) });
    };
    // Logged under another name already? Then that entry gets this name, so the money does not count twice.
    const { alike } = C.billLogged(m, p, ['income']), others = expected(m).flatMap((x) => x.came);
    const maybe = m.entries.find((e) => e.key === 'income' && !/^b\/?f\b/.test(C.norm(e.activity)) && !others.includes(e) && (alike.includes(e) || e.amount === p.amount));
    if (!maybe) { receive(); return; }
    openSheet(`Already in ${where}?`, (close) => h('div', { class: 'sheet-body' },
      h('p', null, `${where} has ${C.nameOf(maybe)}, ${C.fmtRs(maybe.amount)} on ${C.fmtDate(maybe.date)}. Is that ${p.label}?`),
      h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: () => { close(); receive(); } }, 'No, add it'),
        h('button', { class: 'btn', onclick: () => {
          close();
          const { id, date, activity, key, amount } = maybe, snap = { date, activity, key, amount };
          if (attempt({ action: 'update', monthId: m.id, id, snap, ...snap, activity: p.label })) saved(`Received. ${C.nameOf(maybe)} is now called ${p.label}`);
        } }, 'Yes, that is it'))), { className: 'ask' });
    return;
  }
  const { id, date, activity, key, amount } = p.came.findLast((e) => e.amount === p.amount) || p.came.at(-1), snap = { date, activity, key, amount };
  confirmDelete(`${p.label} has not come?`, `Its entry in ${where}, ${C.fmtRs(amount)} on ${C.fmtDate(date)}, is removed.`, () => {
    if (!attempt({ action: 'remove', monthId: m.id, id, snap })) return 'Not saved: this phone has no storage left for the app.';
    return () => saved('Entry removed', { label: 'Undo', run: () => add(snap) });
  }, 'Not received');
}

/** Ticks a bill of month `m` as paid or not paid, with its entry. */
function tick(m, p) {
  if (p.income) { tickIncome(m, p); return; }
  // Its type can have changed since it was logged, so its entry may still be under Debts & bills.
  const key = billKey(m, p), keys = [key, 'debts'], where = C.monthName(m.year, m.month);
  const setPaid = (p, paid) => {
    try { S.setPaid(m.id, p, paid); return true; } catch { toast('Not saved: this phone has no storage left for the app.'); return false; }
  };
  // Money that paid a bill has left, so the month gets an entry for it too.
  const pay = (p, bare) => {
    const { transfer } = lookOf(p.label), amount = bare > 0 && transfer ? C.round2(bare + C.BANK_FEE) : bare;
    const today = C.todayStr(), end = C.monthEnd(m);
    const entry = { date: today < end ? today : end, activity: p.label.trim().slice(0, 80), key, amount };
    const id = amount > 0 && attempt({ action: 'add', monthId: m.id, ...entry });
    if (amount > 0 && !id) return;
    const takeBack = () => id && attempt({ action: 'remove', monthId: m.id, id, snap: entry });
    if (!setPaid(p, true)) { takeBack(); return; }
    const undo = { label: 'Undo', run: () => { if (setPaid(p, false)) takeBack(); } };
    // Not marked as a transfer yet? One tap adds the fee here and remembers it for this bill.
    const withFee = id && !transfer && { label: `+${C.BANK_FEE} transfer`, run: () => {
      S.setLook(activityId(p.label), { transfer: true });
      if (attempt({ action: 'update', monthId: m.id, id, snap: entry, ...entry, amount: C.round2(amount + C.BANK_FEE) })) saved(`${C.fmtRs(C.BANK_FEE)} fee added, and next time by itself`);
    } };
    saved(id ? `Paid. ${C.fmtRs(amount)} added to ${where}` : `Paid. Already in ${where}`, withFee, undo);
  };
  const unpay = (p) => {
    const { same, alike } = C.billLogged(m, p, keys), entry = same.findLast((e) => e.amount === p.amount || e.amount === C.round2(p.amount + C.BANK_FEE));
    if (!entry) { if (setPaid(p, false)) saved(same.length + alike.length ? `Marked as not paid. What you logged stays in ${where}` : 'Marked as not paid'); return; }
    const { id, date, activity, amount } = entry, snap = { date, activity, key: entry.key, amount };
    confirmDelete(`${p.label} is not paid?`, `Its entry in ${where}, ${C.fmtRs(amount)} on ${C.fmtDate(date)}, is removed too.`, () => {
      if (!attempt({ action: 'remove', monthId: m.id, id, snap })) return 'Not saved: this phone has no storage left for the app.';
      setPaid(p, false);
      return () => saved('Marked as not paid, entry removed', { label: 'Undo', run: () => { if (attempt({ action: 'add', monthId: m.id, ...snap })) setPaid(p, true); } });
    }, 'Not paid');
  };
  if (p.paid) { unpay(p); return; }
  if (key === 'other') { if (setPaid(p, true)) openEntry(null, m.id, { amount: p.remaining, activity: p.label.slice(0, 80) }); return; } // no column for bills: the user picks one
  const { same, alike, due, covered } = C.billLogged(m, p, keys), found = [...same, ...alike];
  if (!found.length || !(p.remaining > 0)) { pay(p, p.remaining); return; }
  if (covered && !alike.length) { pay(p, 0); return; }
  openSheet(`Already in ${where}?`, (close) => h('div', { class: 'sheet-body' },
    h('p', null, `${where} has ${found.slice(0, 3).map((e) => `${C.nameOf(e)}, ${C.fmtRs(e.amount)}`).join('; ')}${found.length > 3 ? ` and ${found.length - 3} more` : ''}. Should paying ${p.label} add ${C.fmtRs(due)} more?`),
    h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: () => { close(); pay(p, 0); } }, 'No, just tick'),
      h('button', { class: 'btn', onclick: () => { close(); pay(p, due); } }, 'Yes, add it'))), { className: 'ask' });
}

/** A bill with its tick, its due day while it is not paid, and the way into its sheet. */
function billRow(m, p, today, extra = '') {
  const day = !p.paid && ringOf(p).day, date = day && C.dueDate(m, day), days = date && C.daysBetween(today, date);
  const due = day && C.dueText(date, today, p.income ? 'Expected' : 'Due'), part = !p.paid && p.remaining !== p.amount && `Left of ${C.fmtRs(p.amount)}`;
  return h('div', { class: `row pay ${p.paid ? 'paid' : ''}` },
    h('button', { class: 'tick-btn', role: 'checkbox', 'aria-checked': String(p.paid), 'aria-label': `${p.label} ${p.income ? 'received' : 'paid'}`, onclick: () => tick(m, p) }, h('span', { class: 'tick' }, p.paid && icon('check'))),
    h('button', { class: 'pay-open', 'aria-label': `Change ${p.label}, ${C.fmtRs(p.amount)}${due ? `, ${due}` : ''}`, onclick: () => planSheet(m, p.income ? 'income' : 'bill', p) }, activityMark(p.label, billKey(m, p)),
      h('span', { class: 'grow' }, h('span', { class: 'label' }, p.label), due && h('small', null, days <= 1 ? h('em', { class: days < 0 && 'late' }, due) : due, extra), part && h('small', null, part), p.type && !C.homeOf(m, p) && h('small', null, catLabel(p.type)), !p.paid && planLook(p).once && h('small', null, 'This month only')),
      h('span', { class: `num ${p.income ? 'in' : ''}` }, `${p.income ? '+' : ''}${C.fmtRs(p.income && p.paid ? C.sum(p.came) : p.paid ? p.amount : p.remaining)}`)));
}

/** One hint at a time: first how to set a due day, then how to be notified. */
function reminderTip(m) {
  const bills = C.billsOf(m);
  if (S.state.prefs.noTip || !bills.length || S.state.remind) return null;
  const tip = (text, ...more) => h('div', { class: 'tip', role: 'note' }, icon('bell'), h('p', null, text), ...more,
    h('button', { class: 'icon-btn', 'aria-label': 'Hide this tip', onclick: () => S.setPrefs({ noTip: true }) }, icon('close')));
  if (!bills.some((p) => dayOf(p.label))) return tip('Tap a scheduled record to set its day. You will be reminded in time.');
  return !S.isDemo() && canNotify() ? tip('Get a notification before something is due?', h('button', { class: 'btn small', onclick: startReminders }, 'Turn on')) : null;
}
async function startReminders(e) {
  const b = e.currentTarget;
  b.disabled = true;
  const wrong = await turnOn(8);
  toast(wrong || 'Reminders are on. You get the first one now.');
  b.disabled = false;
}

/** What is remembered about a plan item: a budget's belongs to its category, a bill's to its name. Expected income is all remembered. */
const planLook = (p) => (p.income ? p : p.tracks ? S.looks()[`c:${p.tracks}`] : lookOf(p.label)) || {};

/** `held`: what its unpaid bills will still take, said here where they are not listed under it. A `bills` line is the sum of its bills. */
function budgetRow(p, label, onclick, held = 0) {
  const left = p.remaining < 0 ? `${C.fmtRs(-p.remaining)} over` : `${C.fmtRs(p.remaining)} ${p.bills ? 'to pay' : 'left'}`;
  return h('button', { class: 'row budget', 'aria-label': `${label}, ${left}`, onclick }, mark(catIcon(p.tracks), colorOf(p.tracks)),
    h('div', { class: 'cmp grow' }, h('div', { class: 'cmp-top' }, h('span', { class: 'grow' }, p.label), h('span', { class: `num ${p.remaining < 0 ? 'over' : p.remaining > 0 && !p.bills ? 'in' : ''}` }, left)),
      meter(catClass(p.tracks), p.amount - p.remaining, p.amount), h('small', null, `${p.bills || C.norm(p.label) === C.norm(catLabel(p.tracks)) ? '' : `${catLabel(p.tracks)}: `}${C.fmtRs(C.round2(p.amount - p.remaining))} of ${C.fmtRs(p.amount)}${p.bills ? ' is paid' : ''}${held ? `, ${C.fmtRs(held)} scheduled` : ''}${!p.bills && planLook(p).once ? ', this month only' : ''}`)));
}
/** What came in, next to what is planned. The app adds it up from the entries; the sheet's plan has no such line. */
function incomeRow(m, income, planned) {
  const gap = C.round2(income - planned), next = income > 0 ? () => { ui.filter = 'income'; go('activity'); } : () => openEntry(null, m.id, { key: 'income' });
  return h('button', { class: 'row budget income', onclick: next }, activityMark('Income', 'income'),
    h('div', { class: 'cmp grow' }, h('div', { class: 'cmp-top' }, h('span', { class: 'grow' }, 'Income'), h('span', { class: `num ${income > 0 ? 'in' : ''}` }, `${income > 0 ? '+' : ''}${C.fmtRs(income)}`)),
      planned > 0 && meter(catClass('income'), Math.max(0, income), planned),
      h('small', null, !(income > 0) ? 'Nothing came in yet. Tap to add it' : !planned ? 'Nothing planned yet' : gap < 0 ? `${C.fmtRs(-gap)} less than you planned` : gap ? `${C.fmtRs(gap)} more than you planned` : 'Exactly what you planned')));
}
/** A line of the plan with what is scheduled in it, which can be folded away. */
function foldGroup(m, key, name, line, items, text) {
  const folded = S.state.prefs.folded || [], open = !folded.includes(key);
  const fold = () => S.setPrefs({ folded: open ? [...folded, key] : folded.filter((k) => k !== key) });
  return h('div', { class: 'plan-group' }, typeof line === 'function' ? line(fold) : line,
    h('button', { class: 'fold', 'aria-expanded': String(open), 'aria-label': `Scheduled in ${name}`, onclick: fold }, h('span', { class: 'grow' }, `${items.length} scheduled, ${text}`), icon('down')),
    open && h('div', { class: 'inner' }, items.map((b) => swipeRow(billRow(m, b, C.todayStr()), () => (b.income ? deleteIncome(b) : deletePlan(m, b))))));
}
const stillOpen = (items) => C.sum(items.filter((b) => !b.paid && b.remaining > 0).map((b) => ({ amount: b.remaining })));
function incomeGroup(m, income, planned) {
  const items = expected(m), open = stillOpen(items), line = incomeRow(m, income, planned);
  return items.length ? foldGroup(m, 'income', 'Income', line, items, open ? `${C.fmtRs(open)} to come` : 'all received') : line;
}
/** One line of the plan with its bills under it, as in the sheet. */
function planGroup(m, p, bills) {
  if (!bills.length) return swipeRow(budgetRow(p, `Change the ${p.label} budget`, () => planSheet(m, 'budget', p)), () => deletePlan(m, p));
  const line = p.bills ? (fold) => budgetRow(p, p.label, fold) : swipeRow(budgetRow(p, `Change the ${p.label} budget`, () => planSheet(m, 'budget', p)), () => deletePlan(m, p));
  const owed = stillOpen(bills);
  return foldGroup(m, p.tracks, p.label, line, bills, owed ? `${C.fmtRs(owed)} to pay` : 'all paid');
}
/** A budget can have its own name in the sheet, so it also says which category it is about. */
const catLabel = (key) => S.months().at(-1).categories.find((c) => c.key === key)?.label || key;
/** The category a bill is filed under: its own type, else Debts & bills. */
const billKey = (m, p) => (p?.income ? 'income' : p?.type || (m.categories.some((c) => c.key === 'debts') ? 'debts' : 'other'));

/** Asks, then deletes a bill or budget. `after` runs once it is gone. */
function deletePlan(m, item, after) {
  const text = item.tracks ? `The limit of ${C.fmtRs(item.amount)} is removed from your sheet. The entries stay.` : `${C.fmtRs(item.amount)}. It is also removed from your sheet.`;
  confirmDelete(`Delete ${item.label}?`, text, async () => {
    if (S.isDemo()) return 'This is the demo. Connect your sheet to change the plan.';
    const res = await S.planWrite('planRemove', m.id, item, {});
    if (res.code === 'CONFLICT') S.sync();
    if (!res.ok) return res.code === 'CONFLICT' ? 'The plan changed in the sheet. Close this and try again.' : res.message;
    const back = { label: item.label, amount: item.amount, ...(item.tracks ? { tracks: item.tracks } : { remaining: Math.min(item.amount, Math.max(0, item.remaining)) }) };
    return () => {
      after?.();
      toast(`Removed ${item.label}`, item.amount > 0 && { label: 'Undo', run: async () => {
        const again = await S.planWrite('planAdd', m.id, null, back);
        toast(again.ok ? `${item.label} is back` : again.message);
      } });
    };
  });
}

/** Asks, then forgets expected income. What already came stays. */
function deleteIncome(p, after) {
  const { id, label, amount, day, time, early, once, from } = p, back = { label, amount, day, time, early, once, from };
  confirmDelete(`Delete ${label}?`, `${C.fmtRs(amount)}${once ? '' : ' a month'} is no longer expected. Income you already logged stays.`, () => {
    S.setLook(id, NO_INCOME);
    return () => { after?.(); toast(`Removed ${label}`, { label: 'Undo', run: () => S.setLook(id, back) }); };
  });
}
const NO_INCOME = { label: undefined, amount: undefined, day: undefined, time: undefined, early: undefined, once: undefined, from: undefined };

/** Categories that can still get a budget. The bills add up to the one for Debts & bills. */
const freeCategories = (m) => m.categories.filter((c) => c.key !== 'income' && !m.plan.some((p) => p.tracks === c.key) && !(c.key === 'debts' && C.looseOf(m).length));

/** Adds or changes one line of the plan. `kind` is 'bill', 'income' or 'budget'; without an `item` it adds, and a scheduled record can still turn from money out to money in. */
function planSheet(m, kind, item) {
  const budget = kind === 'budget';
  const free = freeCategories(m);
  let key = budget && !item ? free[0].key : null;
  const labelOf = (k) => free.find((c) => c.key === k)?.label;
  let remove = null;
  const sheet = openSheet(item ? `Change ${item.label}` : budget ? 'Add a budget' : 'Add a scheduled record', (close) => {
    const text = (label, value, props) => {
      const input = h('input', { type: 'text', autocomplete: 'off', enterkeyhint: 'done', value, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); }, ...props });
      return { input, field: h('label', { class: 'form-row' }, h('span', null, label), input) };
    };
    // Shown like everywhere else, and as bare digits while it is being typed.
    const money = { inputmode: 'decimal', placeholder: 'Rs 0',
      onfocus: (e) => { const n = C.parseAmount(e.target.value); if (n >= 0) e.target.value = String(n); },
      onblur: (e) => { const n = C.parseAmount(e.target.value); if (n >= 0) e.target.value = C.fmtRs(n); } };
    const { input: nameInput } = text('Name', item?.label ?? labelOf(key) ?? '', { maxlength: 80, 'aria-label': 'Name', placeholder: budget ? 'Name of the budget' : 'Name, like Rent or Salary' });
    const amount = text(budget ? 'Limit for the month' : 'Amount', item ? C.fmtRs(item.amount) : '', money);
    const left = item && kind === 'bill' && text('Still to pay', C.fmtRs(item.remaining), money);
    const error = h('p', { class: 'hint', role: 'status' });
    // The due day and the transfer choice belong to the bill's name, so next month's bill has them too.
    const before = item ? planLook(item) : {}, plan = { once: before.once === true, day: before.day, time: before.time, early: before.early, transfer: before.transfer === true };
    // The kind of record: a spending category, whose entry goes there when it is paid, or 'income'.
    let type = budget ? null : billKey(m, item);
    const isIncome = () => type === 'income';
    const dueText = h('span', { class: 'grow' }), feeText = h('small');
    const days = h('div', { class: 'days', role: 'group', 'aria-label': 'Day of the month', hidden: true });
    const due = h('button', { class: 'row', 'aria-expanded': 'false', onclick: () => { days.hidden = !days.hidden; due.setAttribute('aria-expanded', String(!days.hidden)); } }, icon('bell'), dueText, icon('down'));
    const clock = h('input', { type: 'time', value: whenOf(plan).time, onchange: (e) => { plan.time = e.target.value || undefined; e.target.value = whenOf(plan).time; drawWhen(); } });
    const early = h('div'), next = h('p', { class: 'soft', role: 'status' });
    const when = h('div', { class: 'when' }, h('label', { class: 'switch-row' }, icon('clock'), h('span', { class: 'grow' }, 'Remind me at'), clock), early, next,
      !S.state.remind && !S.isDemo() && canNotify() && h('button', { class: 'text-btn', onclick: async (e) => { const b = e.currentTarget; await startReminders(e); if (S.state.remind) b.remove(); } }, 'Turn on notifications'));
    const drawWhen = () => {
      when.hidden = !plan.day;
      if (!plan.day) return;
      early.replaceChildren(seg('First reminder', [[0, 'Same day'], [1, '1 day before'], [3, '3 days before']], whenOf(plan).early, (n) => { plan.early = n; drawWhen(); }));
      const at = C.nextReminder(m, { day: plan.day, ...whenOf(plan) }, `${C.todayStr()}T${new Date().toTimeString().slice(0, 5)}`);
      next.textContent = `Next: ${reminderAt(at)}, then once a day until you tick it, for three days at most.`;
    };
    const drawDue = () => {
      dueText.replaceChildren(isIncome() ? 'Expected on' : 'Due day', h('small', null, plan.day ? `The ${C.ordinal(plan.day)} of ${plan.once ? C.monthName(m.year, m.month) : 'every month'}` : 'Not set, so there is no reminder'));
      drawWhen();
      days.replaceChildren(...Array.from({ length: 31 }, (_, i) => h('button', { 'aria-pressed': String(plan.day === i + 1), 'aria-label': C.ordinal(i + 1), onclick: () => { plan.day = plan.day === i + 1 ? undefined : i + 1; drawDue(); due.click(); } }, String(i + 1))));
      transfer.hidden = isIncome();
      const total = C.parseAmount(amount.input.value);
      feeText.textContent = `Adds ${C.fmtRs(C.BANK_FEE)} when you tick it${plan.transfer && total > 0 ? `: ${C.fmtRs(C.round2(total + C.BANK_FEE))}` : ''}`;
    };
    const transfer = h('label', { class: 'switch-row' }, icon('swap'), h('span', { class: 'grow' }, 'Paid by bank transfer', feeText),
      h('input', { type: 'checkbox', checked: plan.transfer, onchange: (e) => { plan.transfer = e.target.checked; drawDue(); } }));
    const repeatText = h('small');
    const drawRepeat = () => { repeatText.textContent = isIncome() && !plan.once ? 'Expected in every month' : plan.once ? `Only ${C.monthName(m.year, m.month)}.${budget || isIncome() ? '' : ' If you have not paid it, what is left goes to the next month.'}` : 'Copied to every new month'; };
    const repeat = h('label', { class: 'switch-row' }, icon('repeat'), h('span', { class: 'grow' }, 'Repeats every month', repeatText),
      h('input', { type: 'checkbox', checked: !plan.once, onchange: (e) => { plan.once = !e.target.checked; drawRepeat(); if (!budget) drawDue(); } }));
    drawRepeat();
    if (!budget) { amount.input.addEventListener('input', drawDue); drawDue(); }
    const chips = h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Category' });
    const drawChips = () => chips.replaceChildren(...free.map((c) => h('button', { class: `chip ${catClass(c.key)}`, 'aria-pressed': String(c.key === key), onclick: () => {
      if (nameInput.value === labelOf(key)) nameInput.value = c.label;
      key = c.key;
      drawChips(); drawLook();
    } }, icon(catIcon(c.key)), c.label)));
    if (budget && !item) drawChips();

    const typeHint = h('p', { class: 'soft', role: 'status' }), typeName = h('span', { class: 'value' });
    const drawType = () => {
      const home = type !== 'debts' && m.plan.find((p) => p.tracks === type), total = C.parseAmount(amount.input.value);
      typeName.textContent = catLabel(type);
      typeHint.textContent = !home ? '' : total > home.amount ? `More than your ${home.label} budget of ${C.fmtRs(home.amount)}, which it is part of.` : `Part of your ${home.label} budget of ${C.fmtRs(home.amount)}.`;
      typeHint.hidden = !typeHint.textContent;
    };
    const types = !budget && !item?.income && billKey(m) === 'debts' && list(h('label', { class: 'form-row pick-row' }, h('span', null, 'Type'), typeName, icon('down'),
      h('select', { 'aria-label': 'Type', onchange: (e) => { type = e.target.value; drawType(); drawLook(); } }, m.categories.filter((c, i, l) => c.key !== 'income' && l.findIndex((x) => x.key === c.key) === i)
        .sort((a, b) => (b.key === 'debts') - (a.key === 'debts')).map((c) => h('option', { value: c.key, selected: c.key === type }, c.label)))), typeHint);
    if (types) { amount.input.addEventListener('input', drawType); drawType(); }

    const way = !budget && !item && h('div');
    const drawWay = () => {
      way.replaceChildren(seg('Money', [['out', [icon('out'), 'Money out']], ['in', [icon('income'), 'Money in']]], isIncome() ? 'in' : 'out', (v) => {
        type = v === 'in' ? 'income' : billKey(m);
        if (types) { types.hidden = isIncome(); types.querySelector('select').value = type; drawType(); }
        drawWay(); drawRepeat(); drawDue(); drawLook();
      }));
    };
    if (way) drawWay();

    // A budget's look is its category's, so it shows wherever that category does. A bill has an icon only.
    const chosen = {}, target = () => (budget ? item?.tracks || key : type);
    const now = () => ({ icon: chosen.icon || (budget ? catIcon(target()) : activityIcon(nameInput.value, target())), color: chosen.color || colorOf(target()) });
    const face = h('button', { 'aria-label': 'Choose an icon', onclick: () => pickIcon(now().icon, now().color, (x) => { chosen.icon = x; drawLook(); }) });
    const swatches = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colour' }), shared = h('p', { class: 'soft' });
    const drawLook = () => {
      const { icon: pic, color } = now();
      face.className = `mark face cat-${color}`;
      face.replaceChildren(icon(pic));
      if (!budget) return;
      swatches.replaceChildren(...Object.entries(COLORS).map(([id, label]) => h('button', { class: `cat-${id}`, 'aria-label': label, 'aria-pressed': String(id === color), onclick: () => { chosen.color = id; drawLook(); } }, id === color && icon('check'))));
      const twin = m.categories.find((c) => c.key !== target() && c.key !== 'income' && colorOf(c.key) === color);
      shared.textContent = twin ? `${twin.label} has this colour too.` : 'Everything in this category uses this colour.';
    };
    nameInput.addEventListener('input', drawLook);
    drawLook();
    const keepLook = (label) => {
      const once = plan.once || undefined;
      if (budget) { if (chosen.icon || chosen.color || S.looks()[`c:${target()}`]?.once !== once) S.setLook(`c:${target()}`, { ...chosen, once }); return; }
      const now = lookOf(label), news = { once, ...chosen, day: plan.day, time: plan.day && plan.time, early: plan.day && plan.early, transfer: plan.transfer || undefined, type: ['debts', 'other'].includes(type) ? undefined : type };
      if (chosen.icon || ['once', 'day', 'time', 'early', 'transfer', 'type'].some((k) => now[k] !== news[k])) S.setLook(activityId(label), news);
    };

    const send = async (button, busy, action, payload, done) => {
      if (S.isDemo()) { error.textContent = 'This is the demo. Connect your sheet to change the plan.'; return; }
      const word = button.textContent;
      buttons.forEach((x) => { x.disabled = true; });
      button.replaceChildren(...turning(busy));
      const res = await S.planWrite(action, m.id, item, payload);
      if (res.ok) { close(); done(); return; }
      if (res.code === 'CONFLICT') S.sync();
      error.textContent = res.code === 'CONFLICT' ? 'The plan changed in the sheet. Close this and open the item again.' : res.message;
      buttons.forEach((x) => { x.disabled = false; });
      button.textContent = word;
    };
    const save = h('button', { class: 'btn', onclick: () => {
      const label = nameInput.value.trim().replace(/\s+/g, ' '), total = C.parseAmount(amount.input.value);
      if (!label) { error.textContent = 'Give it a name.'; return; }
      if (!(total > 0 && total <= 1e9)) { error.textContent = 'Type an amount above zero.'; return; }
      if (isIncome()) {
        const id = incomeId(label), twin = expected(m).find((x) => x.id === id && x.id !== item?.id), month = C.monthStart(m).slice(0, 7);
        if (twin) { error.textContent = `${twin.label} is already scheduled. Give this one another name.`; return; }
        if (item && id !== item.id) S.setLook(item.id, NO_INCOME);
        S.setLook(id, { label, amount: total, from: (!plan.once && item?.from) || month, once: plan.once || undefined, day: plan.day, time: plan.day && plan.time, early: plan.day && plan.early });
        if (chosen.icon) S.setLook(activityId(label), { icon: chosen.icon });
        close();
        toast(item ? `Saved ${label}` : `Added ${label}`);
        return;
      }
      const payload = { label, amount: total };
      if (key) payload.tracks = key;
      // Only when it matters: the sheet then puts the bill into that type's budget.
      if (types && (type !== billKey(m, item) || (type !== 'debts' && label !== item?.label))) payload.type = type;
      if (left) {
        // Untouched, it follows the new amount: the sheet keeps what was already paid.
        const rest = C.parseAmount(left.input.value);
        if (rest !== item.remaining) {
          if (!(rest >= 0 && rest <= total)) { error.textContent = `Still to pay must be between 0 and ${C.fmtRs(total)}.`; return; }
          payload.remaining = rest;
        }
      }
      if (item && label === item.label && total === item.amount && payload.remaining == null && !payload.type) { close(); keepLook(label); return; }
      send(save, 'Saving…', item ? 'planUpdate' : 'planAdd', payload, () => { keepLook(label); toast(item ? `Saved ${label}` : `Added ${label}`); });
    } }, item ? 'Save' : 'Add');
    remove = item && bin(budget ? 'Remove budget' : 'Remove record', () => (item.income ? deleteIncome(item, close) : deletePlan(m, item, close)));
    const buttons = [save, remove].filter(Boolean);
    return [h('div', { class: 'sheet-body' }, budget && !item && chips, way,
      list(h('div', { class: 'form-row name' }, face, nameInput), amount.field, left && left.field), types,
      budget && list(h('div', { class: 'form-row colour' }, h('span', null, 'Colour'), swatches, shared)),
      list(repeat, !budget && [due, days, when, transfer])),
    h('div', { class: 'sheet-foot' }, error, save)];
  });
  if (remove) sheet.dialog.querySelector('.sheet-head').append(remove);
}

async function groupBills(e, m) {
  const b = e.currentTarget;
  b.disabled = true;
  b.replaceChildren(...turning('Fixing…'));
  const res = await S.direct('groupBills', { monthId: m.id });
  toast(res.ok ? 'Debts & bills in your sheet now adds up these records' : res.message);
  b.disabled = false;
  b.textContent = 'Fix it';
}

export function plan() {
  const all = S.months(), m = current(all);
  if (!m) return emptyState();
  const tracked = C.budgetsOf(m), fixed = C.billsOf(m);
  const s = C.summary(m, C.todayStr());
  const canBudget = freeCategories(m).length > 0;
  const add = (label, kind) => h('button', { class: 'btn quiet with-icon', onclick: () => planSheet(m, kind) }, icon('plus'), label);
  const billed = C.sum(fixed), inside = C.looseOf(m), key = billKey(m);
  // Added up here, so it is right for a sheet without that line too.
  const debts = inside.length > 0 && { label: key === 'debts' ? catLabel(key) : 'Scheduled', amount: C.sum(inside), remaining: C.sum(inside.map((p) => ({ amount: p.remaining }))), tracks: key, bills: true };
  const lines = [...tracked, debts].filter(Boolean), planned = C.sum(lines);
  return [head('Plan', monthNav(all, m)), h('div', { class: 'body' },
    h('div', { class: 'card lift summary' }, h('p', { class: 'hero-line' }, h('strong', null, C.fmtRs(s.toPay)), s.toPay ? `${s.unpaid.length} still to pay` : fixed.length ? 'Everything is paid' : 'Nothing scheduled to pay'),
      billed > 0 && [meter('c-day', billed - s.toPay, billed), h('p', { class: 'soft' }, `${C.fmtRs(C.round2(billed - s.toPay))} of ${C.fmtRs(billed)} is paid`)]),
    h('section', null, h('div', { class: 'section-head' }, h('h2', null, 'Budgets'), planned > 0 && h('span', { class: 'num soft' }, `${C.fmtRs(planned)} planned`)),
      C.billsApart(m) && h('div', { class: 'card notice' }, h('p', null, 'Your sheet counts these records twice: one by one, and again in its own Debts & bills line.'), h('button', { class: 'btn small', onclick: (e) => groupBills(e, m) }, 'Fix it')),
      reminderTip(m),
      list(incomeGroup(m, s.income, planned), lines.map((p) => planGroup(m, p, p.bills ? inside : fixed.filter((b) => C.homeOf(m, b) === p)))),
      h('div', { class: 'adds' }, add('Add a scheduled record', 'bill'), canBudget && add('Add a budget', 'budget'))))];
}

/* ---------- settings ---------- */
const PALETTES = [['monsoon', 'Monsoon'], ['tea', 'Tea'], ['araliya', 'Araliya']];

function describe(op) {
  const money = (e) => `${C.nameOf(e)}, ${C.fmtRs(e.amount)}`;
  if (op.action === 'add') return `Add ${money(op)}`;
  if (op.action === 'update') return `Change ${money(op.snap)} to ${money(op)}`;
  if (op.action === 'remove') return `Remove ${money(op.snap)}`;
  return `Mark ${op.label} as ${op.paid ? 'paid' : 'not paid'}`;
}

function failedRow(op) {
  const discard = () => bin('Discard', () => confirmDelete('Discard this change?', `${describe(op)}. It never reached your sheet.`, () => { S.discardOp(op); return () => toast('Discarded'); }, 'Discard'));
  const all = S.months(), { noTab, savedIn } = op.action === 'add' ? stuckAdd(all, op) : { noTab: !all.some((m) => m.id === op.monthId) };
  if (op.action === 'add' && savedIn && op.failed.code !== 'SERVER') {
    return h('div', { class: 'card failed' }, h('p', null, describe(op)), h('small', null, `The same entry is already in ${C.monthLabel(savedIn)}, so you can discard this one.`), h('div', { class: 'pair' }, discard()));
  }
  if (noTab && all.length) {
    const to = C.launchMonth(all, C.todayStr()), { date, activity: name, key, amount } = op;
    const move = op.action === 'add' && to.categories.some((c) => c.key === key);
    return h('div', { class: 'card failed' }, h('p', null, describe(op)), h('small', null, 'The month tab it was for is no longer in your sheet.'), h('div', { class: 'pair' }, discard(),
      move && h('button', { class: 'btn small', onclick: () => { S.discardOp(op); S.write({ action: 'add', monthId: to.id, date, activity: name, key, amount }); toast(`Adding it to ${C.monthLabel(to)}`); } }, `Add to ${C.monthName(to.year, to.month)}`)));
  }
  const live = op.snap && liveTarget(S.state, op);
  const gone = op.snap && !live;
  const reason = op.failed.code !== 'CONFLICT' ? op.failed.message
    : gone ? 'This entry is no longer in the sheet.' : live ? `The sheet changed. It now says ${C.nameOf(live)}, ${C.fmtRs(live.amount)}, ${C.fmtDate(live.date)}.` : 'The sheet changed since you saw it.';
  const editable = op.action === 'add' && REJECTED.includes(op.failed.code);
  return h('div', { class: 'card failed' }, h('p', null, describe(op)), h('small', null, reason),
    h('div', { class: 'pair' },
      discard(),
      editable && h('button', { class: 'btn small quiet', onclick: () => openEntry({ id: op.tmp, date: op.date, activity: op.activity, key: op.key, amount: op.amount, rejected: true }, op.monthId) }, 'Edit'),
      gone && op.action === 'update' ? h('button', { class: 'btn small', onclick: () => { const { date, activity: a, key, amount } = op; S.discardOp(op); S.write({ action: 'add', monthId: op.monthId, date, activity: a, key, amount }); } }, 'Add as new')
        : !(gone && op.action === 'remove') && h('button', { class: 'btn small', 'aria-label': op.failed.code === 'CONFLICT' ? 'Apply anyway' : 'Retry', onclick: () => S.retryOp(op) }, ...(op.failed.code === 'CONFLICT' ? ['Apply anyway'] : [icon('sync')]))));
}

/** docs/SETUP.md in short, for someone who has only this screen. */
const SCRIPT_STEPS = [
  'Open your sheet. To try it safely first, use File > Make a copy.',
  'Choose Extensions > Apps Script. Replace what is in Code.gs with the file apps-script/Code.gs from the project folder.',
  'In Project Settings, tick Show "appsscript.json" manifest file in editor. Replace that file with apps-script/appsscript.json too, then save.',
  'Choose the function setup and press Run. Google warns that it is not verified, because it is your own script: choose Advanced > Go to the project > Allow.',
  'Choose Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Requests without your code are refused.',
  'Copy the web app address and reload the sheet. The menu Expense app appears, and may ask for that address.',
];

function connectForm(done) {
  const error = h('p', { class: 'hint', role: 'status' });
  const code = h('textarea', { rows: 3, 'aria-label': 'Connection code', placeholder: 'Paste the connection code', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const button = h('button', { class: 'btn', onclick: async () => {
    button.disabled = true;
    button.replaceChildren(...turning('Connecting…'));
    error.textContent = '';
    try { await S.connect(code.value); ui.monthId = null; done(); toast('Connected to your sheet'); go('home'); } catch (e) { error.textContent = e.message; }
    button.disabled = false;
    button.textContent = 'Connect my sheet';
  } }, 'Connect my sheet');
  return h('div', { class: 'connect' }, h('ol', { class: 'steps' },
    !S.state.needsAuth && h('li', null, 'On a computer, add the script to your sheet. You do this once.',
      h('details', { open: ui.guide, ontoggle: (e) => { ui.guide = e.currentTarget.open; } }, h('summary', null, 'Show how'), h('ol', null, SCRIPT_STEPS.map((t) => h('li', null, t))))),
    h('li', null, 'In the sheet on the computer, open the menu Expense app and choose Show connection code.'),
    h('li', null, 'Send the code to yourself privately, for example in a Note. Treat it like a password.'),
    h('li', null, 'On this iPhone, open the app from its Home Screen icon. No icon yet? In Safari, tap Share, then Add to Home Screen.'),
    h('li', null, 'Paste the code here.')),
  h('div', { class: 'field' }, code), error, button);
}

// shortcut: one fixed name, until there is a place to type it.
const OWNER = 'Sihan Nilam';
const note = (...text) => h('p', { class: 'soft' }, ...text);
const fact = (pic, label, value) => h('div', { class: 'row' }, icon(pic), h('span', { class: 'grow' }, label), h('span', { class: 'value' }, value));
const copy = (label, value) => h('button', { class: 'btn small quiet with-icon', 'aria-label': `Copy ${label.toLowerCase()}`, onclick: async () => {
  try { await navigator.clipboard.writeText(value); toast(`${label} copied`); } catch { toast('Copying was not allowed.'); }
} }, icon('copy'), label);
const hourName = (n) => ({ 8: '8 am', 12: '12 noon', 18: '6 pm' })[n] || `${n}:00`;
const lastSynced = () => (S.state.lastSync ? new Date(S.state.lastSync).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Not yet');
const missing = () => S.months().filter((m) => !m.totalsOk);

/* What each bottom sheet of Settings holds. `close` shuts it. */
function sheetPage(close) {
  const { state } = S, waiting = S.waitingOps().length, failed = S.failedOps(), broken = missing();
  if (S.isDemo() || state.needsAuth) return [note(S.isDemo() ? 'You are looking at invented data. Connect your own sheet to start.' : 'Your sheet no longer accepts this phone. Connect it again with a new code.'), card(connectForm(close)), failed.length > 0 && section('Not in the sheet', failed.map(failedRow))];
  const fix = (m) => async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    const res = await S.direct('fixTotals', { monthId: m.id });
    toast(res.ok ? `${C.monthLabel(m)} totals fixed` : res.message);
    b.disabled = false;
  };
  return [list(fact('table', 'Status', state.net === 'busy' ? turning('Syncing') : syncText()), fact('sync', 'Last synced', lastSynced()), fact('calendar', 'Months', String(S.months().length)), waiting > 0 && fact('clock', 'Waiting to be sent', String(waiting))),
    state.netMessage && note(state.netMessage), note('Your entries are kept in your own Google Sheet. Changes are sent by themselves. To read the sheet again, pull down on any screen.'),
    failed.length > 0 && section('Not in the sheet', failed.map(failedRow)),
    broken.length > 0 && section('Totals that miss rows', note('The app always adds up the entries itself. In these tabs, the TOTALS row in the sheet leaves some rows out.'),
      list(broken.map((m) => h('div', { class: 'row' }, h('span', { class: 'grow' }, C.monthLabel(m)), h('button', { class: 'btn small quiet', 'aria-label': `Fix ${C.monthLabel(m)}`, onclick: fix(m) }, icon('tool')))))),
    list(h('button', { class: 'more danger', onclick: () => disconnect(close) }, icon('power'), 'Disconnect this phone'))];
}
/** How to let the iPhone pass bank texts on. The key can only add messages. */
/** The JSON fields a shortcut sends, as they are typed there. */
const fields = (...rows) => h('div', { class: 'fields' }, rows.map(([name, value]) => [h('b', null, name), h('span', null, value)]));
function bankPage(close) {
  const step = (...text) => h('li', null, ...text), n = S.bankWaiting().length;
  return [note('Your iPhone can pass on each bank text, and Home then suggests the entry. Passcodes are never kept.'),
    n > 0 && list(h('button', { class: 'row', onclick: () => { close(); go('home'); } }, h('span', { class: 'grow' }, `${plural(n, 'message')} to check`), icon('next'))),
    section('Set it up once', card(h('ol', { class: 'steps' },
      step('Open Shortcuts, then Automation, then New Automation, and choose Message.'),
      step('In Message Contains, type LKR. That covers every bank that writes it. Choose Run Immediately, then Next.'),
      step('Choose New Blank Automation and add the action Get Contents of URL. Paste the address as the URL.', h('div', null, copy('Address', S.state.conn.u))),
      step('Open its details. Set Method to POST and Request Body to JSON.'),
      step('Add three Text fields:', fields(['action', 'bankText'], ['key', 'paste the key'], ['text', 'the variable Shortcut Input']), h('div', null, copy('Key', S.state.bank.key))),
      step('Tap Done. The play button has no message to send, so it always says so: wait for a real text.'))))];
}
function quickPage() {
  const step = (...text) => h('li', null, ...text);
  const month = C.launchMonth(S.months(), C.todayStr());
  const types = ['🔁 Same as last time', ...(month?.categories || []).map((c) => `${catEmoji(c.key)} ${c.label}`)].join('\n');
  return [note('Tap the back of your iPhone twice, answer four short questions, and it is in your sheet. Nothing has to open.'),
    section('Set it up once', card(h('ol', { class: 'steps' },
      step('In Shortcuts, tap +. Add the action Ask for Input. Choose Number, and type How much?'),
      step('Add Ask for Input again. Keep Text, and type What for?'),
      step('Add the action Text and paste the types. Add Split Text, then Choose from List.', h('div', null, copy('Types', types))),
      step('Add Ask for Input once more. Choose Date, and type When?'),
      step('Add the action Get Contents of URL. Paste the address as the URL.', h('div', null, copy('Address', S.state.conn.u))),
      step('Open its details. Set Method to POST and Request Body to JSON.'),
      step('Add six Text fields:', fields(['action', 'quickAdd'], ['key', 'paste the key'], ['amount', 'the first answer'], ['text', 'the second answer'], ['type', 'Chosen Item'], ['date', 'the When? answer']), h('div', null, copy('Key', S.state.bank.quick))),
      step('Add the action Show Notification, and put Contents of URL in it. It tells you what was saved.'),
      step('In iPhone Settings, open Accessibility, Touch, Back Tap. Choose Double Tap, then your shortcut.')))),
    note('It goes into the month the app opens on, or the month of an earlier date. Same as last time picks the type you last used for that name, or Everyday for a new one. If no message comes, just try again: the same entry within 15 minutes is added once.')];
}
function remindersPage() {
  const { remind } = S.state;
  const act = (run, done) => async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    toast((await run()) || done);
    b.disabled = false;
  };
  const about = note('Tap a scheduled record in Plan to set its day and time. Until you tick it, you are reminded once a day, for three days at most. You are also told when a budget is 80% used, and when it goes over, and how the month went on the 1st of the next.');
  if (!remind && !canNotify()) return [card(h('p', null, 'To turn reminders on, open the app from its icon on your Home Screen. iPhone does not allow notifications in Safari.')), about];
  return [list(switchRow('bell', 'Reminders on this device', null, Boolean(remind), remind ? act(turnOff, 'Reminders are off') : startReminders)), about,
    remind && section('Usual time', card(seg('Usual time', [8, 12, 18].map((n) => [n, hourName(n)]), remind.hour, async (hour) => toast((await setHour(hour)) || 'Saved. A test is on its way.'))), note('For scheduled records without a time of their own.')),
    remind && list(h('button', { class: 'more', onclick: act(() => setHour(remind.hour), 'Sent. It arrives in a few seconds.') }, icon('bell'), 'Send a test'))];
}
const PAGES = { sheet: ['Google Sheet', sheetPage], bank: ['Bank messages', bankPage], reminders: ['Reminders', remindersPage], lock: ['Lock', (close, draw) => lockSettings(() => { draw(); redraw(); })], quick: ['Quick add', quickPage] };
const offered = (id) => Object.hasOwn(PAGES, id) && (id === 'bank' ? !S.isDemo() && Boolean(S.state.bank.key) : id === 'quick' ? !S.isDemo() && Boolean(S.state.bank.quick) : id !== 'reminders' || !S.isDemo());

/** Opens one topic of Settings as a sheet, which follows every change until it is closed. */
export function openSetting(id) {
  if (!offered(id)) return;
  const [title, page] = PAGES[id], body = h('div', { class: 'sheet-body' });
  let stop;
  openSheet(title, (close) => {
    const typing = () => { const code = body.querySelector('textarea'); return code && (code.value || code === document.activeElement); };
    const draw = () => { if (offered(id) && !typing()) body.replaceChildren(...page(close, draw).flat(9).filter(Boolean)); };
    draw();
    stop = S.subscribe(draw);
    return body;
  }, { onClose: () => stop() });
}

function disconnect(after) {
  const n = S.state.queue.length;
  openSheet('Disconnect this phone', (close) => h('div', { class: 'sheet-body' },
    h('p', null, n ? `${plural(n, 'change')} not yet in the sheet will be lost. Everything already in the sheet stays there.` : 'Your sheet is not changed. The copy on this phone is removed.'),
    h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: close }, 'Cancel'), h('button', { class: 'btn danger', onclick: () => { close(); after(); S.disconnect(); ui.monthId = null; go('home'); } }, 'Disconnect'))), { className: 'ask' });
}

export function settings() {
  const demo = S.isDemo(), { state } = S, failed = S.failedOps().length, broken = missing().length, texts = S.bankWaiting().length;
  const row = (id, pic, color, value, wrong) => offered(id) && h('button', { class: 'row', onclick: () => openSetting(id) }, mark(pic, color), h('span', { class: 'grow' }, PAGES[id][0]), h('span', { class: `value ${wrong ? 'wrong' : ''}` }, value), icon('next'));
  const sheet = demo ? ['Connect'] : state.needsAuth ? ['Reconnect', true] : failed ? [`${failed} to review`, true] : broken ? [`${broken} to fix`] : [plural(S.months().length, 'month')];
  return [h('header', { class: 'slab' }, h('div', { class: 'slab-top profile' }, h('button', { class: 'icon-btn', 'aria-label': 'Back to Home', onclick: () => go('home') }, icon('back')),
    h('span', { class: 'avatar', 'aria-hidden': 'true' }, demo ? icon('people') : OWNER.split(' ').map((w) => w[0]).join('')),
    h('div', { class: 'grow' }, h('div', { class: 'hero-line' }, h('p', null, 'Settings'), syncBadge()), h('h1', null, demo ? 'Your name' : OWNER)))),
  h('div', { class: 'body' },
    h('div', { class: 'card lift choices' }, seg('Theme', [['system', icon('auto'), 'Theme like the iPhone'], ['light', icon('sun'), 'Light'], ['dark', icon('moon'), 'Dark']], state.prefs.theme, (theme) => S.setPrefs({ theme })),
      seg('Colours', PALETTES.map(([id, name]) => [id, h('i', { class: 'dot', 'data-palette': id }), name]), state.prefs.palette, (palette) => S.setPrefs({ palette }))),
    h('div', { class: 'list topics' }, row('sheet', 'table', 'saving', ...sheet), row('bank', 'message', 'needs', texts ? `${texts} to check` : ''), row('reminders', 'bell', 'red', state.remind ? hourName(state.remind.hour) : 'Off'),
      row('lock', 'lock', 'slate', lockState()), row('quick', 'bolt', 'petrol', '')))];
}
