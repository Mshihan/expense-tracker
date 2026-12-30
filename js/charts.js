// Charts as plain SVG/HTML. Colours come from CSS classes; every value is also available as text.
import { h } from './dom.js';
import { catClass } from './look.js';
import { fmtRs, fmtShort, fmtDate, weekday, monthName, monthLabel } from './calc.js';

/** A stack of ten coins in a glass tube, filled to `share` (0 to 1): the part of the month's money that is left. */
export function coins(share) {
  const n = Math.max(1, Math.min(10, Math.round(share * 10))), y = (i) => 86 - i * 8; // the top face of coin i, counted from 0
  const blend = (id, ...stops) => h('linearGradient', { id }, stops.map(([offset, cls]) => h('stop', { offset, class: cls })));
  return h('svg', { class: 'coins', viewBox: '0 0 80 104', role: 'img', 'aria-label': `${Math.round(share * 100)}% of the money that came in is left` },
    h('defs', null, blend('side', [0, 'dark'], [0.28, 'lit'], [0.5, 'mid'], [1, 'dark']), blend('face', [0, 'lit'], [1, 'mid'])),
    h('path', { class: 'tube', d: 'M4 14v80a36 10 0 0 0 72 0V14a36 10 0 0 0-72 0a36 10 0 0 0 72 0' }),
    Array.from({ length: n }, (_, i) => h('g', null,
      h('path', { d: `M6 ${y(i)}v8a34 9 0 0 0 68 0v-8z`, fill: 'url(#side)' }),
      h('ellipse', { cx: 40, cy: y(i), rx: 34, ry: 9, fill: 'url(#face)' }),
      h('ellipse', { cx: 40, cy: y(i), rx: 27, ry: 6.5, class: 'rim' }))));
}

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
    h('div', { class: 'ring-mid' }, h('strong', null, fmtShort(middle)), h('span', null, caption)));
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
