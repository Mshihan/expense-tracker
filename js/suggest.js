// Learns activity -> category from past entries.
import { norm, daysBetween } from './calc.js';

/** Sorted by how often and how recently each activity was used. */
export function learn(months, today) {
  const map = new Map();
  for (const m of months) for (const e of m.entries) {
    const id = norm(e.activity);
    if (!id) continue;
    const s = map.get(id) || { id, label: '', last: '', score: 0, keys: {} };
    // Halves every 30 days, so last month's habits outrank last year's.
    const weight = 0.5 ** (Math.max(0, daysBetween(e.date, today)) / 30);
    s.score += weight;
    s.keys[e.key] = (s.keys[e.key] || 0) + weight;
    if (e.date >= s.last) { s.last = e.date; s.label = e.activity.trim().replace(/\s+/g, ' '); }
    map.set(id, s);
  }
  return [...map.values()]
    .map(({ keys, ...s }) => ({ ...s, key: Object.entries(keys).sort((a, b) => b[1] - a[1])[0][0] }))
    .sort((a, b) => b.score - a.score);
}

/** Most used first, but the first six hold the top activity of every category that makes up 5% or more of the logging. */
function usual(learned) {
  const list = learned.filter((s) => s.key !== 'income'), cats = {};
  for (const s of list) (cats[s.key] ||= { top: s, score: 0 }).score += s.score;
  const all = list.reduce((t, s) => t + s.score, 0);
  const tops = Object.values(cats).filter((c) => c.score >= all / 20).sort((a, b) => b.score - a.score).slice(0, 6).map((c) => c.top);
  const first = new Set([...tops, ...list.filter((s) => !tops.includes(s)).slice(0, 6 - tops.length)]);
  return [...list.filter((s) => first.has(s)), ...list.filter((s) => !first.has(s))];
}

/** No query: the usual spending. With a query: matches at the start, then at a word, then anywhere. `key`: one category only. */
export function suggest(learned, query, n = 8, key = null) {
  if (key) learned = learned.filter((s) => s.key === key);
  const q = norm(query);
  if (!q) return (key ? learned : usual(learned)).slice(0, n);
  const rank = (s) => (s.id.startsWith(q) ? 0 : s.id.includes(` ${q}`) ? 1 : s.id.includes(q) ? 2 : 3);
  return learned.map((s) => [rank(s), s]).filter(([r]) => r < 3)
    .sort((a, b) => a[0] - b[0]).slice(0, n).map(([, s]) => s);
}

export const keyFor = (learned, activity) => learned.find((s) => s.id === norm(activity))?.key;
