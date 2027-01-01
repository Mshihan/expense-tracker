// Charts as plain SVG/HTML. Colours come from CSS classes; every value is also available as text.
import { h } from './dom.js';
import { catClass } from './look.js';
import { fmtRs, fmtShort, fmtDate, weekday, monthName, monthLabel } from './calc.js';

/** Thin segmented ring. Rows are { key, label, amount, share }; `middle` is the amount written inside. */
export function ring(rows, middle, caption) {
  const R = 52, C = 2 * Math.PI * R, gap = rows.length > 1 ? 3 : 0;
  let at = 0;
  const arcs = rows.map((r) => {
    const len = Math.max(1.5, r.share * C - gap);
    const arc = (cls, more) => h('circle', { cx: 60, cy: 60, r: R, class: cls, 'stroke-dasharray': `${len} ${C - len}`, 'stroke-dashoffset': -at, ...more });
    const both = [arc(`arc ${catClass(r.key)}`), arc('arc-shine', { stroke: 'url(#shine)' })];
    at += r.share * C;
    return both;
  });
  // Lit from above. The ring is turned a quarter, so its top is at the right of the gradient.
  const shine = h('defs', null, h('linearGradient', { id: 'shine' }, [[0, '#000', 0.22], [0.45, '#000', 0], [0.6, '#fff', 0], [1, '#fff', 0.2]].map(([offset, color, o]) => h('stop', { offset, 'stop-color': color, 'stop-opacity': o }))));
  return h('div', { class: 'ring', role: 'img', 'aria-label': `${caption}: ${fmtRs(middle)}. ${rows.map((r) => `${r.label} ${Math.round(r.share * 100)}%`).join(', ')}` },
    h('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, shine, h('circle', { cx: 60, cy: 60, r: R, class: 'arc-track' }), h('g', { class: 'arcs' }, arcs)),
    h('div', { class: 'ring-mid' }, h('strong', { class: caption === 'left' && 'in' }, fmtShort(middle)), h('span', null, caption)));
}

/** Calendar of the cycle, Monday first. Shade = day-to-day spending in five steps. */
export function heatmap(cyc, today, selected, onPick) {
  const spent = cyc.days.filter((d) => d.spent > 0).map((d) => d.spent).sort((a, b) => a - b);
  // Steps by rank, so one expensive day does not leave the rest looking empty.
  const step = (v) => (v > 0 ? 1 + Math.min(4, Math.floor((spent.filter((s) => s < v).length / spent.length) * 5)) : 0);
  const blanks = Array.from({ length: weekday(cyc.start) }, () => h('span'));
  const several = cyc.start.slice(0, 7) !== cyc.end.slice(0, 7); // a tab can begin in the month before
  const cells = cyc.days.map((d, i) => {
    const [, m, n] = d.date.split('-').map(Number);
    return h('button', {
      class: `cell heat-${step(d.spent)} ${d.future ? 'future' : ''} ${d.date === today ? 'today' : ''} ${d.income > 0 ? 'has-in' : ''}`,
      'aria-pressed': String(d.date === selected), disabled: d.future,
      'aria-label': `${fmtDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}${d.future ? '' : `, ${fmtRs(Math.round(d.spent))}${d.income > 0 ? `, ${fmtRs(d.income)} came in` : ''}`}`,
      onclick: () => onPick(d.date),
    }, several && (i === 0 || n === 1) ? h('small', null, monthName(2024, m, 'short')) : null, h('span', null, String(n)));
  });
  return h('div', { class: 'heat' },
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('b', { 'aria-hidden': 'true' }, d)), blanks, cells);
}

/** Spending so far and where it is heading, against an even plan. Lines stretch with the card; words and dots are HTML, so they do not. */
export function paceLines(f) {
  const end = f.days.at(-1), drawn = f.days.filter((d) => d.future && (!f.runsOut || d.date <= f.runsOut)), top = Math.max(f.total, f.spent, f.rate === null ? 0 : Math.min(end.spent, f.total)) * 1.04;
  const x = (i) => ((i + 1) / f.days.length) * 100, y = (v) => 100 - (v / top) * 100, at = (d) => `${x(f.days.indexOf(d)).toFixed(2)} ${y(Math.min(d.spent, top)).toFixed(2)}`;
  const line = (cls, points) => h('path', { class: cls, d: `M${points.join('L')}`, 'vector-effect': 'non-scaling-stroke' });
  const now = f.days[f.past - 1], out = f.runsOut && { i: f.days.findIndex((d) => d.date === f.runsOut) }, day = (d) => fmtDate(d.date);
  const tick = (text, i, cls = '') => h('span', { class: cls, vars: { x: x(i) / 100 } }, text), near = (a, b, room = 26) => Math.abs(x(a) - x(b)) < room;
  return h('div', { class: 'pace', role: 'img', 'aria-label': `${fmtRs(Math.round(f.spent))} of ${fmtRs(Math.round(f.total))} spent by ${day(now)}, where an even plan has ${fmtRs(Math.round(now.plan))}.${f.runsOut ? ` At this pace it is gone on ${fmtDate(f.runsOut)}.` : ''}` },
    h('span', { class: 'pace-top' }, `${fmtRs(Math.round(f.total))} for the month`),
    h('div', { class: 'pace-plot' }, h('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      line('pace-limit', [`0 ${y(f.total)}`, `100 ${y(f.total)}`]), line('pace-plan', ['0 100', `100 ${y(f.total)}`]),
      f.rate !== null && drawn.length > 0 && line(`pace-next ${f.runsOut ? 'bad' : ''}`, [now, ...drawn].map(at)), line('pace-real', ['0 100', ...f.days.slice(0, f.past).map(at)])),
      h('i', { vars: { x: x(f.past - 1) / 100, y: y(Math.min(f.spent, top)) / 100 } }), out && h('i', { class: 'bad', vars: { x: x(out.i) / 100, y: y(f.total) / 100 } })),
    h('div', { class: 'pace-days', 'aria-hidden': 'true' }, !near(f.past - 1, 0) && tick(day(f.days[0]), 0, 'first'), tick('Today', f.past - 1, f.past < 3 ? 'first' : x(f.past - 1) > 93 ? 'last' : ''),
      out && !near(out.i, f.past - 1, 19) && tick(fmtDate(f.runsOut), out.i, x(out.i) > 93 ? 'last over' : 'over'), !near(out ? out.i : f.past - 1, f.days.length - 1) && !near(f.past - 1, f.days.length - 1) && tick(day(end), f.days.length - 1, 'last')));
}

/** Every day is one equal share of the money. Spending fills them from the first day on, so the last filled one says how far the money is used. */
export function paceCalendar(f, today, picked, onPick) {
  const [, first] = f.days[0].date.split('-').map(Number);
  return h('div', { class: 'heat' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('b', { 'aria-hidden': 'true' }, d)), Array.from({ length: weekday(f.days[0].date) }, () => h('span')),
    f.days.map((d, i) => {
      const [, m, n] = d.date.split('-').map(Number), full = i < f.used ? Math.min(1, f.shares - i) : 0;
      const kind = full ? (d.future ? 'early' : 'used') : d.future ? 'free' : 'saved';
      const word = { early: 'used early', used: 'used', free: 'not used', saved: 'saved' }[kind];
      return h('button', { class: `cell share-${kind} ${d.date === today ? 'today' : ''}`, vars: { v: full }, disabled: d.date < today, 'aria-pressed': String(d.date === picked), onclick: () => onPick(d.date === picked ? null : d.date), 'aria-label': `${fmtDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${full && full < 0.995 ? `${Math.round(full * 100)}% ` : ''}${word}` },
        n === 1 && m !== first ? h('small', null, monthName(2024, m, 'short')) : null, h('span', null, String(n)));
    }));
}

/** Horizontal bar with an optional marker for last month. */
export const meter = (cls, value, max, marker) => h('div', { class: `meter ${cls}`, 'aria-hidden': 'true' },
  h('i', { vars: { w: max > 0 ? Math.min(1, value / max) : 0 } }),
  marker != null && marker > 0 && h('b', { vars: { w: max > 0 ? Math.min(1, marker / max) : 0 } }));

/** Per month: what came in, beside what went out, with day to day at the base so it can be compared. */
export function monthColumns(items, currentId, onPick) {
  const max = Math.max(1, ...items.flatMap((m) => [m.income, m.day + m.committed]));
  return h('div', { class: 'cols' }, items.map((m) => h('button', {
    class: 'col', 'aria-pressed': String(m.id === currentId), onclick: () => onPick(m.id),
    'aria-label': `${monthLabel(m)}: ${fmtRs(m.income)} in, day to day ${fmtRs(m.day)}, debts, bills and savings ${fmtRs(m.committed)}`,
  },
  h('span', { class: 'col-plot' },
    h('span', null, h('i', { class: 'col-one c-in', vars: { v: m.income / max } })),
    h('span', null, h('i', { class: 'col-committed c-committed', vars: { v: m.committed / max } }), h('i', { class: 'c-day', vars: { v: m.day / max } }))),
  h('span', { class: 'col-val in' }, fmtShort(m.income)), h('span', { class: 'col-val' }, fmtShort(m.day + m.committed)),
  h('span', { class: 'col-name' }, monthName(m.year, m.month, 'short')))));
}
