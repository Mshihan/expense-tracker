// Which icon and colour things have: what the user chose, else what the name suggests, else the category's own.
import { h, icon, openSheet } from './dom.js';
import { EMOJI, PICKS, PATHS, guessIcon } from './icons.js';
import { incomesOf, norm } from './calc.js';
import * as S from './store.js';

/** Each is a .cat- class in theme.css. The first eight are the categories' own colours. */
export const COLORS = {
  expenses: 'Blue', needs: 'Pink', leisure: 'Purple', petrol: 'Orange', vehicle: 'Teal', sport: 'Olive',
  debts: 'Violet', saving: 'Green', red: 'Red', gold: 'Gold', lime: 'Lime', slate: 'Slate',
};
const known = (table, name) => (Object.hasOwn(table, name ?? '') ? name : undefined);

export const activityId = (activity) => `a:${norm(activity).slice(0, 80)}`;
/** What is remembered for a name: { icon, day: its bill's due day, time: 'HH:MM' to remind, early: days before, transfer: paid by bank transfer, once: not copied to new months }. */
export const lookOf = (activity) => S.looks()[activityId(activity)] || {};
export const incomeId = (name) => `i:${norm(name).slice(0, 80)}`;
export const expected = (m) => incomesOf(m, S.looks());
export const colorOf = (key) => (key === 'income' ? 'income' : known(COLORS, S.looks()[`c:${key}`]?.color) || known(COLORS, key) || 'other');
/** CSS class that sets --c to the category's colour. */
export const catClass = (key) => (key === 'left' ? 'cat-left' : `cat-${colorOf(key)}`); // 'left' is the money left in the ring
export const catIcon = (key) => known(PATHS, S.looks()[`c:${key}`]?.icon) || known(PATHS, key) || 'other';
export const catEmoji = (key) => EMOJI[catIcon(key)] || '🏷️';
export const activityIcon = (activity, key) => known(PATHS, S.looks()[activityId(activity)]?.icon) || guessIcon(activity) || catIcon(key);
export const mark = (name, color) => h('span', { class: `mark cat-${color}` }, icon(name));
export const activityMark = (activity, key) => mark(activityIcon(activity, key), colorOf(key));

export function pickIcon(current, color, onPick) {
  openSheet('Choose an icon', (close) => h('div', { class: `sheet-body icon-grid cat-${color}` }, PICKS.map(([name, label]) => h('button', {
    'aria-label': label, 'aria-pressed': String(name === current), onclick: () => { close(); onPick(name); },
  }, icon(name)))));
}
