// Charts as plain SVG/HTML. Colours come from CSS classes; every value is also available as text.
import { h } from './dom.js';
import { catClass } from './look.js';
import { fmtRs, fmtShort, fmtDate, weekday, monthName, monthLabel } from './calc.js';

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

/**
 * The hero: one bar per day of the pay cycle. Past days stand as tall as what was spent;
 * days still to come stand as tall as the daily allowance.
 */
export function cycleStrip(cyc, perDay, today) {
  const spent = cyc.days.filter((d) => d.spent > 0).map((d) => d.spent);
  const max = Math.max(1, perDay, ...spent);
  // One huge day must not flatten the rest: bars above the cap show a break near the top.
  // With hardly any days spent yet there is nothing to compare with, so the days to come stand low.
  const cap = spent.length > 4 ? Math.min(max, 3.5 * median(spent)) : 4 * perDay || max;
  const now = cyc.days.find((d) => d.date === today);
  const readout = h('p', { class: 'strip-readout', 'aria-hidden': 'true' });
  const rest = () => {
    readout.replaceChildren(h('span', null, fmtDate(cyc.start)), h('span', null, fmtDate(cyc.end)));
  };
  const bars = cyc.days.map((d) => {
    const v = d.future ? perDay : d.spent;
    const kind = d.future ? 'future' : d.date === today ? 'today' : '';
    return h('i', { class: `bar ${kind} ${v > cap ? 'broken' : ''} ${v ? '' : 'zero'}`, vars: { v: Math.min(1, v / cap) } });
  });
  const show = (e) => {
    const first = bars[0].getBoundingClientRect();
    const i = Math.min(bars.length - 1, Math.max(0, Math.floor((e.clientX - first.left) / first.width)));
    bars.forEach((b, n) => b.classList.toggle('on', n === i));
    const d = cyc.days[i];
    readout.replaceChildren(h('span', null, fmtDate(d.date, { weekday: 'short', day: 'numeric', month: 'short' })),
      h('span', null, d.future ? `${fmtRs(perDay)} to spend` : `${fmtRs(Math.round(d.spent))} spent`));
  };
  const clear = () => { bars.forEach((b) => b.classList.remove('on')); rest(); };
  const past = cyc.days.filter((d) => !d.future);
  const plot = h('div', {
    class: 'strip', role: 'img',
    'aria-label': `Day-to-day spending for ${past.length} days, ${fmtRs(past.reduce((t, d) => t + d.spent, 0))} in total. ${cyc.days.length - past.length} days to come.`,
    onpointerdown: show, onpointermove: show, onpointerleave: clear, onpointerup: clear, onpointercancel: clear,
  }, bars);
  rest();
  return h('div', { class: 'strip-wrap' },
    h('p', { class: 'strip-title' }, 'Spent per day', now && h('span', null, h('i'), `Today ${fmtRs(Math.round(now.spent))}`)), plot, readout);
}

/** Thin segmented ring. Rows are { key, label, amount, share }. */
export function ring(rows, total, caption) {
  const R = 52, C = 2 * Math.PI * R, gap = rows.length > 1 ? 3 : 0;
  let at = 0;
  const arcs = rows.map((r) => {
    const len = Math.max(1.5, r.share * C - gap);
    const arc = h('circle', { cx: 60, cy: 60, r: R, class: `arc ${catClass(r.key)}`, 'stroke-dasharray': `${len} ${C - len}`, 'stroke-dashoffset': -at });
    at += r.share * C;
    return arc;
  });
  return h('div', { class: 'ring', role: 'img', 'aria-label': `${caption}: ${fmtRs(total)}. ${rows.map((r) => `${r.label} ${Math.round(r.share * 100)}%`).join(', ')}` },
    h('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, h('circle', { cx: 60, cy: 60, r: R, class: 'arc-track' }), h('g', null, arcs)),
    h('div', { class: 'ring-mid' }, h('strong', null, fmtShort(total)), h('span', null, caption)));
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

/** One whole split into parts: [{ cls, amount }], `whole` sets the full width. */
export const splitBar = (parts, whole) => h('div', { class: 'split', 'aria-hidden': 'true' },
  parts.filter((p) => p.amount > 0).map((p) => h('i', { class: p.cls, vars: { w: p.amount / whole } })));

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
