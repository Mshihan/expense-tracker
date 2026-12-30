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
    const arc = h('circle', { cx: 60, cy: 60, r: R, class: `arc ${catClass(r.key)}`, 'stroke-dasharray': `${len} ${C - len}`, 'stroke-dashoffset': -at });
    at += r.share * C;
    return arc;
  });
  return h('div', { class: 'ring', role: 'img', 'aria-label': `${caption}: ${fmtRs(middle)}. ${rows.map((r) => `${r.label} ${Math.round(r.share * 100)}%`).join(', ')}` },
    h('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, h('circle', { cx: 60, cy: 60, r: R, class: 'arc-track' }), h('g', null, arcs)),
    h('div', { class: 'ring-mid' }, h('strong', null, fmtShort(middle)), h('span', null, caption)));
}

/** Calendar of the cycle, Monday first. Shade = day-to-day spending in five steps. */
export function heatmap(cyc, today, selected, onPick) {
  const spent = cyc.days.filter((d) => d.spent > 0).map((d) => d.spent).sort((a, b) => a - b);
  // Steps by rank, so one expensive day does not leave the rest looking empty.
  const step = (v) => (v > 0 ? 1 + Math.min(4, Math.floor((spent.filter((s) => s < v).length / spent.length) * 5)) : 0);
  const blanks = Array.from({ length: weekday(cyc.start) }, () => h('span'));
  const cells = cyc.days.map((d, i) => {
    const [, m, n] = d.date.split('-').map(Number);
    return h('button', {
      class: `cell heat-${step(d.spent)} ${d.future ? 'future' : ''} ${d.date === today ? 'today' : ''}`,
      'aria-pressed': String(d.date === selected), disabled: d.future,
      'aria-label': `${fmtDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}${d.future ? '' : `, ${fmtRs(Math.round(d.spent))}`}`,
      onclick: () => onPick(d.date),
    }, i === 0 || n === 1 ? h('small', null, monthName(2024, m, 'short')) : null, String(n));
  });
  return h('div', { class: 'heat' },
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('b', { 'aria-hidden': 'true' }, d)), blanks, cells);
}

/** Horizontal bar with an optional marker for last month. */
export const meter = (cls, value, max, marker) => h('div', { class: `meter ${cls}`, 'aria-hidden': 'true' },
  h('i', { vars: { w: max > 0 ? Math.min(1, value / max) : 0 } }),
  marker != null && marker > 0 && h('b', { vars: { w: max > 0 ? Math.min(1, marker / max) : 0 } }));

/** Stacked columns per month: day to day at the base so it can be compared, commitments above it. */
export function monthColumns(items, currentId, onPick) {
  const max = Math.max(1, ...items.map((m) => m.day + m.committed));
  return h('div', { class: 'cols' }, items.map((m) => h('button', {
    class: 'col', 'aria-pressed': String(m.id === currentId), onclick: () => onPick(m.id),
    'aria-label': `${monthLabel(m)}: day to day ${fmtRs(m.day)}, debts, bills and savings ${fmtRs(m.committed)}`,
  },
  h('span', { class: 'col-plot' },
    h('i', { class: 'col-committed c-committed', vars: { v: m.committed / max } }),
    h('i', { class: 'col-day c-day', vars: { v: m.day / max } })),
  h('span', { class: 'col-val' }, fmtShort(m.day)),
  h('span', { class: 'col-name' }, monthName(m.year, m.month, 'short')))));
}
