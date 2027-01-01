// Pure calculations. No DOM, no storage, no network.

/** Debts, bills and savings are commitments; everything else is day-to-day spending. */
export const isDayKey = (key) => !['income', 'debts', 'saving'].includes(key);

/* ---------- dates: always "YYYY-MM-DD", in local time ---------- */
const pad = (n) => String(n).padStart(2, '0');
const dayNumber = (d) => Date.parse(`${d}T00:00:00Z`) / 864e5;

export const todayStr = (now = new Date()) =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
// UTC on both sides here, so toISOString cannot shift the day.
export const addDays = (d, n) => new Date((dayNumber(d) + n) * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);
/** 0 = Monday. */
export const weekday = (d) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
export const fmtDate = (d, opts = { day: 'numeric', month: 'short' }) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
export const monthName = (year, month, style = 'long') => fmtDate(`${year}-${pad(month)}-01`, { month: style });
export const monthLabel = (m) => `${monthName(m.year, m.month)} ${m.year}`;
export const monthStart = (m) => `${m.year}-${pad(m.month)}-01`;
export const monthEnd = (m) => addDays(monthStart(nextMonth(m)), -1);
export const nextMonth = ({ year, month }) =>
  month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
export function dayTitle(d, today) {
  const n = daysBetween(d, today);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  return fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** First and last day of a quick date filter: 'today', 'yesterday', 'week' (the last 7 days) or one date. */
export function dateRange(when, today) {
  if (when === 'week') return [addDays(today, -6), today];
  const day = when === 'today' ? today : when === 'yesterday' ? addDays(today, -1) : when;
  return [day, day];
}

/* ---------- money ---------- */
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export function fmtRs(n) {
  const v = round2(Math.abs(n));
  const s = v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return `${n < 0 && v ? '−' : ''}Rs ${s}`;
}
export function fmtShort(n) {
  const a = Math.abs(n), sign = n < 0 ? '−' : '';
  if (a >= 999500) return `${sign}${+(a / 1e6).toFixed(a < 1e7 ? 2 : 1)}M`;
  if (a >= 1000) return `${sign}${+(a / 1e3).toFixed(a < 1e4 ? 1 : 0)}k`;
  return `${sign}${Math.round(a)}`;
}

/* ---------- keypad: "920+690" ---------- */
/** A typed amount: "12,500", "Rs 12500" or "920+690". NaN when it is anything else. */
export function parseAmount(text) {
  const plain = text.replace(/^\s*rs\.?/i, '').replace(/[\s,]/g, '');
  return /^\d+(\.\d+)?(\+\d+(\.\d+)?)*$/.test(plain) ? sumExpr(plain) : NaN;
}

export const sumExpr = (expr) => round2(expr.split('+').reduce((t, p) => t + (Number(p) || 0), 0));

/** `fresh` = the amount was prefilled, so the first digit replaces it. */
export function pressKey(expr, key, fresh = false) {
  if (key === 'back') return expr.slice(0, -1);
  if (key === '+') return !expr || expr.endsWith('+') ? expr : `${expr}+`;
  const terms = (fresh ? '' : expr).split('+');
  let term = terms.pop();
  if (key === '.') term = term.includes('.') ? term : `${term || '0'}.`;
  else {
    term = (term === '0' ? '' : term) + key;
    if (/^0+$/.test(term)) term = '0';
  }
  const [whole, dec = ''] = term.split('.');
  if (whole.length > 9 || dec.length > 2) return expr;
  return [...terms, term].join('+');
}

/* ---------- a month ---------- */
export const sum = (list) => round2(list.reduce((t, e) => t + e.amount, 0));
export function totals(month) {
  const t = {};
  for (const e of month.entries) t[e.key] = round2((t[e.key] || 0) + e.amount);
  return t;
}

/** Some sheet rows have no activity text. */
export const nameOf = (e) => e.activity.trim() || 'No name';

/** The plan's bills, and its budgets. Next to bills, Debts & bills is their sum and not one more budget. */
export const billsOf = (month) => month.plan.filter((p) => !p.tracks);
export const budgetsOf = (month) => month.plan.filter((p) => p.tracks && !(p.tracks === 'debts' && (p.group || looseOf(month).length)));
/** The budget a bill counts inside: that of its own type. Without one it counts in Debts & bills. */
export const homeOf = (month, bill) => bill.type && month.plan.find((p) => p.tracks === bill.type);
/** The bills that count in Debts & bills itself. */
export const looseOf = (month) => billsOf(month).filter((p) => !homeOf(month, p));
/** What the unpaid bills of a type will still take from its budget. */
export const heldFor = (month, key) => sum(billsOf(month).filter((p) => p.type === key && !p.paid && p.remaining > 0).map((p) => ({ amount: p.remaining })));
/** Does the sheet's plan hold Debts & bills as an amount of its own, so that the bills count twice there? */
export function billsApart(month) {
  const line = month.plan.find((p) => p.tracks === 'debts'), bills = looseOf(month);
  return !!line && bills.length > 0 && (!line.group || line.amount !== sum(bills));
}

export function summary(month, today) {
  const t = totals(month);
  const income = t.income || 0;
  let day = 0, out = 0;
  for (const [k, v] of Object.entries(t)) {
    if (k === 'income') continue;
    out += v;
    if (isDayKey(k)) day += v;
  }
  const left = round2(income - out);
  const daysLeft = Math.max(0, daysBetween(today, monthEnd(month)) + 1);

  // The sheet's own `remaining` is used: its formula may cover more than the one category in `tracks`.
  // When two plan rows follow one category, both have its spending taken off, so count that spending once.
  const budgets = {};
  for (const p of month.plan) {
    if (!p.tracks || !isDayKey(p.tracks)) continue;
    const b = budgets[p.tracks] ||= { amount: 0, spent: -Infinity };
    b.amount += p.amount;
    b.spent = Math.max(b.spent, p.amount - p.remaining);
  }
  const tracked = Object.keys(budgets);
  const planLeft = tracked.length ? round2(Object.entries(budgets).reduce((s, [key, b]) => s + b.amount - b.spent - heldFor(month, key), 0)) : Infinity;

  const unpaid = month.plan.filter((p) => !p.tracks && !p.paid && p.remaining > 0);
  const toPay = round2(unpaid.reduce((s, p) => s + p.remaining, 0));
  // A plan can promise more than the bills leave over, so the smaller of the two counts.
  const spendable = Math.min(planLeft, round2(left - toPay));
  return {
    income, hasIncome: month.entries.some((e) => e.key === 'income' && e.amount > 0 && !/^b\/?f\b/.test(norm(e.activity))),
    out: round2(out), day: round2(day), debts: t.debts || 0, saving: t.saving || 0,
    left, daysLeft, tracked, spendable, planLeft,
    perDay: daysLeft ? Math.max(0, Math.floor(spendable / daysLeft)) : 0,
    unpaid, toPay,
  };
}

/** More empty days than this between a date and the rest of the tab, and the date is taken for a mistake. */
const MAX_GAP = 14;

/**
 * The tab's real pay cycle: the calendar month, plus the days that run into it from the month before or on after it.
 * A month opened before it begins starts today, or at its first entry. A finished cycle ends at its last entry. Dates further off are mistakes: counted in `outside`, not drawn.
 */
export function cycle(month, today) {
  const first = monthStart(month), last = monthEnd(month);
  const dates = month.entries.map((e) => e.date).sort();
  let start = first, end = today <= last || !dates.length ? last : first;
  for (const d of [...dates].reverse()) if (d < start && daysBetween(d, start) <= MAX_GAP) start = d;
  if (today < start && daysBetween(today, start) <= MAX_GAP) start = today;
  for (const d of dates) if (d > end && daysBetween(end > last ? end : last, d) <= MAX_GAP) end = d;
  const near = (e) => e.date >= start && e.date <= end;
  const spent = {}, income = {};
  for (const e of month.entries) {
    const into = isDayKey(e.key) ? spent : e.key === 'income' ? income : null;
    if (into) into[e.date] = round2((into[e.date] || 0) + e.amount);
  }
  const days = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push({ date: d, spent: spent[d] || 0, income: income[d] || 0, future: d > today });
  return { start, end, days, outside: month.entries.filter((e) => !near(e)).length, near };
}

/** Day-to-day budgets of the open months with a fifth or less left, as the sheet's script warns about them. The tightest first. */
export function tightBudgets(months, today) {
  const [year, month] = today.split('-').map(Number), limit = monthStart(nextMonth({ year, month }));
  return months.filter((m) => monthEnd(m) >= today && monthStart(m) <= limit).flatMap((m) => m.plan
    .filter((p) => p.tracks && isDayKey(p.tracks) && p.amount > 0 && p.remaining <= p.amount * 0.2 + 0.005)
    .map((p) => ({ m, p, over: p.remaining < -0.005, used: Math.floor((1 - p.remaining / p.amount) * 100 + 1e-6) })))
    .sort((a, b) => b.used - a.used);
}

/** So few days say little about a month: until then the usual day of the months before stands in. */
const EARLY = 5;

/**
 * Where day-to-day spending is heading: an even plan for the month, what was spent, and the day the money runs out at this pace.
 * The money is what the budgets allow; only without budgets is it what the bills leave over. Pay can come in halves, so a month that
 * cannot cover its bills yet still has a plan: `needs` is what must still come in for both. Scheduled records are in neither line.
 * The sheet's script works out the same in runsOut_, to warn about it. Null when there is nothing to plan with.
 * With `key`, the same for the budget of that category alone.
 */
export function forecast(months, month, today, key) {
  const s = summary(month, today), { start } = cycle(month, today), last = monthEnd(month);
  const rows = month.plan.filter((p) => p.tracks === key);
  const left = key ? round2(sum(rows) + Math.min(...rows.map((p) => p.remaining - p.amount)) - heldFor(month, key))
    : s.tracked.length || !s.hasIncome ? s.planLeft : s.spendable;
  if (!s.daysLeft || start > today || !Number.isFinite(left)) return null;
  const ofPlan = s.tracked.length > 0, counts = (m) => {
    const bills = new Set(billsOf(m).filter((p) => p.type).map((p) => `${p.type}:${norm(p.label)}`));
    return m.entries.filter((e) => (key ? e.key === key : ofPlan ? s.tracked.includes(e.key) : isDayKey(e.key)) && !bills.has(`${e.key}:${norm(e.activity)}`));
  };
  const mine = counts(month), spent = sum(mine), total = round2(left + spent);
  if (total <= 0) return null;
  const all = daysBetween(start, last) + 1, past = daysBetween(start, today) + 1, rest = all - past, aDay = total / all;
  const before = months.slice(0, months.indexOf(month)).filter((m) => m.entries.some((e) => e.key !== 'income')).slice(-3);
  const usual = before.length ? round2(before.reduce((t, m) => t + sum(counts(m)) / cycle(m, today).days.length, 0) / before.length) : null;
  const early = past < EARLY, rate = early ? usual : round2(spent / past);
  const short = rate === null ? null : round2(rate * rest - left), ahead = round2(spent - aDay * past);
  const gone = left <= 0, runsOut = !gone && short > aDay ? addDays(today, Math.ceil(left / rate)) : null;

  // A mistaken or later date has no place on the line, but its money is gone: it counts on the nearest day.
  const on = {};
  for (const e of mine) { const d = e.date < start ? start : e.date > today ? today : e.date; on[d] = (on[d] || 0) + e.amount; }
  let sofar = 0;
  const days = Array.from({ length: all }, (_, i) => {
    const date = addDays(start, i), future = i >= past;
    sofar += future ? rate || 0 : on[date] || 0;
    return { date, future, spent: round2(sofar), plan: round2(aDay * (i + 1)) };
  });

  // Every day has an equal share of the money, and spending fills them from the first day on: `used` is how many it has touched.
  const shares = spent / aDay, used = Math.min(all, Math.max(0, Math.ceil(shares - 0.005)));
  const tips = [];
  if (!early && rest && (runsOut || gone)) {
    const habit = topActivities({ entries: mine }, Infinity, () => true).find((a) => a.count >= 3);
    if (habit) tips.push({ kind: 'habit', ...habit, saves: Math.round((habit.amount / past) * rest / 2) });
    const pause = Math.ceil(ahead / aDay);
    if (pause > 0 && pause <= rest) tips.push({ kind: 'pause', days: pause });
  }
  return { total, spent, left, ahead, rate, early, gone, runsOut, short, aDay, perDay: Math.max(0, Math.floor(left / s.daysLeft)), days, past, last, shares, used, usedTo: used ? days[used - 1].date : null, todaySpent: round2(on[today] || 0), needs: ofPlan ? round2(Math.max(left, 0) + s.toPay - s.left) : 0, tips };
}

/** What forecast `f` lets you spend until the end of `date` and still be on plan that day. Today counts as a day to spend on until its own share is used. */
export function until(f, date) {
  const i = f.days.findIndex((d) => d.date === date), now = f.past - 1, tomorrow = i > now && f.todaySpent >= f.aDay - 0.005;
  const free = round2(f.aDay * (i + 1) - f.spent), days = i - now + (tomorrow ? 0 : 1);
  return { free, days, tomorrow, perDay: Math.max(0, Math.floor(free / days)) };
}

/** Every day-to-day budget with its own forecast: used up first, then those that run out soonest. `f` is null when scheduled records take all of it. */
export function paceBudgets(months, month, today) {
  const when = ({ f }) => (!f ? '2' : f.gone ? '0' : f.runsOut ? `1${f.runsOut}` : '2');
  return budgetsOf(month).filter((p, i, all) => isDayKey(p.tracks) && p.amount > 0 && all.findIndex((x) => x.tracks === p.tracks) === i)
    .map((p) => ({ p, f: forecast(months, month, today, p.tracks) })).sort((a, b) => (when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0));
}

/** The month that is running now, when its money will not last. */
export function paceWarning(months, today) {
  const m = months.find((x) => today.startsWith(monthStart(x).slice(0, 7))), f = m && forecast(months, m, today);
  return f && !f.early && f.runsOut ? { m, f } : null;
}

/** The month that ended last week or less ago, to look back on. */
export function monthOver(months, today) {
  const [year, month, day] = today.split('-').map(Number);
  return day <= 7 ? months.find((m) => m.entries.length && nextMonth(m).year === year && nextMonth(m).month === month) : undefined;
}

/** The month shown at launch: the newest one, but not a tab made more than a month ahead. */
export function launchMonth(months, today) {
  const [year, month] = today.split('-').map(Number), limit = monthStart(nextMonth({ year, month }));
  return months.findLast((m) => monthStart(m) <= limit) || months.at(-1);
}

/** Is `date` too far from this tab to belong there? Then also the tab it fits, when there is one. */
export function dateFit(months, month, date, today) {
  const inMonth = (m) => date.startsWith(monthStart(m).slice(0, 7));
  const { start, end } = cycle(month, today);
  if (inMonth(month) || (daysBetween(date, start) <= MAX_GAP && daysBetween(end, date) <= MAX_GAP)) return null;
  return { better: months.find(inMonth) };
}

/** Largest first. `scope`: 'day' leaves out debts, bills and savings. */
export function breakdown(month, scope = 'day') {
  const t = totals(month);
  const rows = month.categories
    .filter((c) => c.key !== 'income' && t[c.key] > 0 && (scope !== 'day' || isDayKey(c.key)))
    // Two columns can share a key (e.g. "Medical" and "Extra needs"): one row per key.
    .filter((c, i, all) => all.findIndex((x) => x.key === c.key) === i)
    .map((c) => ({ key: c.key, label: c.label, amount: t[c.key] }))
    .sort((a, b) => b.amount - a.amount);
  // 'money' is everything that came in: where it went, and what is still there.
  const left = scope === 'money' ? round2((t.income || 0) - sum(rows)) : 0;
  if (left > 0) rows.push({ key: 'left', label: 'Money left', amount: left });
  const total = sum(rows);
  return { total, rows: rows.map((r) => ({ ...r, share: r.amount / total })) };
}

/** Newest day first; inside a day, the latest sheet row first. */
export function groupByDay(entries) {
  const map = new Map();
  for (const e of entries) {
    if (!map.has(e.date)) map.set(e.date, []);
    map.get(e.date).unshift(e);
  }
  return [...map].sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, list]) => ({ date, entries: list, spent: sum(list.filter((e) => e.key !== 'income')), income: sum(list.filter((e) => e.key === 'income')) }));
}

export const norm = (s) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

export function topActivities(month, n = 8, wanted = isDayKey) {
  const map = new Map();
  for (const e of month.entries) {
    if (!wanted(e.key)) continue;
    const k = norm(e.activity);
    const row = map.get(k) || { label: nameOf(e), key: e.key, count: 0, amount: 0 };
    row.count++;
    row.amount = round2(row.amount + e.amount);
    map.set(k, row);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount).slice(0, n);
}

/**
 * Day-to-day average over the days that have happened, and the most expensive day.
 * Entries with a mistaken date have no day in the cycle, but their money was spent in it, so the average has them.
 */
export function pace(month, today) {
  const cyc = cycle(month, today), days = cyc.days.filter((d) => !d.future);
  const total = days.reduce((t, d) => t + d.spent, 0) + sum(month.entries.filter((e) => isDayKey(e.key) && !cyc.near(e)));
  const top = days.reduce((a, d) => (d.spent > (a?.spent || 0) ? d : a), null);
  return { average: days.length ? round2(total / days.length) : 0, top };
}

/** Whole numbers that add up to exactly 100: the largest remainders are rounded up. */
export function percents(shares) {
  const floors = shares.map((s) => Math.floor(s * 100 + 1e-9)), order = shares.map((s, i) => [s * 100 - floors[i], i]).sort((a, b) => b[0] - a[0]);
  let spare = 100 - floors.reduce((a, b) => a + b, 0);
  for (const [, i] of order) if (spare-- > 0) floors[i]++;
  return floors;
}

/** The figures of the monthly report. "Usual" is the average of up to three months before, null when there are none. */
export function report(months, month, today) {
  const s = summary(month, today), t = totals(month), cyc = cycle(month, today), past = cyc.days.filter((d) => !d.future);
  const before = months.slice(0, months.indexOf(month)).filter((m) => m.entries.some((e) => e.key !== 'income')).slice(-3);
  const usualOf = (value) => (before.length ? round2(before.reduce((sum, m) => sum + value(m), 0) / before.length) : null);
  const rows = month.categories.filter((c, i, all) => c.key !== 'income' && all.findIndex((x) => x.key === c.key) === i).map(({ key, label }) => {
    const amount = t[key] || 0, usual = usualOf((m) => totals(m)[key] || 0);
    return { key, label, amount, usual, more: usual === null ? 0 : round2(amount - usual) };
  }).filter((r) => r.amount > 0 || r.usual > 0).sort((a, b) => b.amount - a.amount);
  const parts = rows.filter((r) => r.amount > 0).map(({ key, label, amount }) => ({ key, label, amount }));
  if (s.left > 0) parts.push({ key: 'left', label: 'Money left', amount: s.left });
  const whole = sum(parts), percent = whole > 0 ? percents(parts.map((p) => p.amount / whole)) : [];
  const weeks = [];
  for (let i = 0; i < past.length; i += 7) { const days = past.slice(i, i + 7); weeks.push({ from: days[0].date, to: days.at(-1).date, spent: round2(days.reduce((n, d) => n + d.spent, 0)) }); }
  const { average, top } = pace(month, today);
  return {
    s, rows, weeks, average, top, months: before.length,
    open: s.daysLeft > 1, // still running, so its totals cannot be held against whole months
    usualDay: usualOf((m) => pace(m, today).average), quiet: past.filter((d) => !d.spent).length, days: past.length,
    parts: parts.map((p, i) => ({ ...p, share: p.amount / whole, percent: percent[i] })), ofIncome: s.left >= 0 && s.income > 0,
    change: rows.filter((r) => isDayKey(r.key) && Math.abs(r.more) >= 1).sort((a, b) => Math.abs(b.more) - Math.abs(a.more))[0],
    biggest: month.entries.filter((e) => e.key !== 'income' && e.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 5),
    often: topActivities(month, Infinity).filter((a) => a.count >= 5 && a.amount / a.count < average / 2).slice(0, 3), // small next to an average day
    budgets: budgetsOf(month).filter((p) => isDayKey(p.tracks) && p.amount > 0).map((p) => ({ p, spent: round2(p.amount - p.remaining), over: p.remaining < -0.005 }))
      .sort((a, b) => a.p.remaining / a.p.amount - b.p.remaining / b.p.amount),
  };
}

/** Everything about one day of a month: what went out and came in, and how the day-to-day part compares with the other days. */
export function dayInsight(month, date, today) {
  const past = cycle(month, today).days.filter((d) => !d.future), entries = month.entries.filter((e) => e.date === date);
  const { average, top } = pace(month, today), spent = past.find((d) => d.date === date)?.spent || 0;
  const alike = past.filter((d) => weekday(d.date) === weekday(date));
  const { rows, total: out } = breakdown({ categories: month.categories, entries }, 'all');
  return {
    date, entries, spent, out, rows, average, highest: top?.spent || 0, income: sum(entries.filter((e) => e.key === 'income')),
    rank: spent > 0 ? 1 + past.filter((d) => d.spent > spent).length : null, // 1 = the most expensive day
    quiet: past.filter((d) => !d.spent).length,
    sameWeekday: alike.length ? round2(sum(alike.map((d) => ({ amount: d.spent }))) / alike.length) : 0,
  };
}

/** Average day-to-day spending per weekday, Monday first; null for a weekday that has not been yet. */
export function byWeekday(month, today) {
  const past = cycle(month, today).days.filter((d) => !d.future);
  return Array.from({ length: 7 }, (_, i) => {
    const days = past.filter((d) => weekday(d.date) === i);
    return days.length ? round2(sum(days.map((d) => ({ amount: d.spent }))) / days.length) : null;
  });
}

export function compare(month, previous) {
  const now = totals(month), before = previous ? totals(previous) : {};
  const cats = new Map([...(previous?.categories || []), ...month.categories].map((c) => [c.key, c.label]));
  cats.delete('income');
  return [...cats].map(([key, label]) => ({ key, label, now: now[key] || 0, before: before[key] || 0 }))
    .filter((r) => r.now || r.before)
    .sort((a, b) => b.now - a.now || b.before - a.before);
}

/**
 * What the month already holds for a bill: `same` entries carry its name, `alike` ones start with it or the other way round
 * ("Rent partial" for "Rent"). `due` is what is still to be logged when the bill is paid. `keys`: where its entry can be.
 */
export function billLogged(month, item, keys) {
  const name = norm(item.label), starts = (a, b) => a.startsWith(`${b} `);
  const inKey = month.entries.filter((e) => keys.includes(e.key) && e.amount > 0);
  const same = inKey.filter((e) => norm(e.activity) === name);
  const alike = inKey.filter((e) => { const a = norm(e.activity); return a && (starts(a, name) || starts(name, a)); });
  const rest = round2(item.amount - sum([...same, ...alike]));
  return { same, alike, due: rest > 0 ? Math.min(item.remaining, rest) : item.remaining, covered: rest <= 0 };
}

/** What a transfer to another bank costs. */
export const BANK_FEE = 25;

/** The day a bill is due in that month; day 31 is the last day of a shorter one. */
export function dueDate(m, day) {
  const date = `${m.year}-${pad(m.month)}-${pad(day)}`, end = monthEnd(m);
  return date > end ? end : date;
}
export function dueText(date, today, due = 'Due') {
  const n = daysBetween(today, date);
  if (n < 0) return `${-n} ${n === -1 ? 'day' : 'days'} late`;
  return n === 0 ? `${due} today` : n === 1 ? `${due} tomorrow` : n < 7 ? `${due} in ${n} days` : `${due} ${fmtDate(date)}`;
}
/** Income that month `m` can expect: `looks` has it under 'i:' and its name. It has come once the month has an Income entry of that name. */
export function incomesOf(m, looks) {
  const now = `${m.year}-${pad(m.month)}`;
  return Object.entries(looks).filter(([id, x]) => id.startsWith('i:') && x.amount > 0 && x.label && (x.once ? x.from === now : !x.from || x.from <= now)).map(([id, x]) => {
    const came = m.entries.filter((e) => e.key === 'income' && e.amount > 0 && `i:${norm(e.activity).slice(0, 80)}` === id);
    return { ...x, id, income: true, came, paid: came.length > 0, remaining: came.length ? 0 : x.amount };
  }).sort((a, b) => (a.day || 32) - (b.day || 32) || (a.label < b.label ? -1 : 1));
}
/** What is scheduled, not ticked yet and has a day, soonest first. `dayOf(label)` gives a bill's day of the month, `incomes(m)` a month's expected income. */
export const dueBills = (months, dayOf, today, incomes = () => []) => months.flatMap((m) => [...m.plan.filter((p) => !p.tracks), ...incomes(m)].filter((p) => !p.paid && p.remaining > 0 && (p.income ? p.day : dayOf(p.label)))
  .map((p) => { const date = dueDate(m, p.income ? p.day : dayOf(p.label)); return { m, p, date, days: daysBetween(today, date) }; })).sort((a, b) => a.days - b.days);
export const ordinal = (n) => `${n}${(n % 100 > 10 && n % 100 < 14) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

/** The next time a bill is mentioned, from month `m` on: { date, time }. `now` is 'YYYY-MM-DDTHH:MM'. */
export function nextReminder(m, { day, time, early }, now) {
  for (let i = 0; i < 24; i++) {
    const n = m.month - 1 + i, due = dueDate({ year: m.year + Math.floor(n / 12), month: (n % 12) + 1 }, day);
    const date = [-early, 0, 1, 2, 3].map((days) => addDays(due, days)).find((d) => `${d}T${time}` > now);
    if (date) return { date, time };
  }
  return null;
}
