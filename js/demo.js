// Invented data for the demo. Every name and number here is made up.
import { addDays, monthEnd, monthStart } from './calc.js';

const CATS = [
  ['income', 'Income', 'Incomes'], ['expenses', 'Everyday', 'Expenses'], ['debts', 'Debts & bills', 'Debts'],
  ['saving', 'Savings', 'Saving'], ['needs', 'Needs & medical', 'Home Needs'], ['leisure', 'Leisure', 'Leisure'],
  ['petrol', 'Petrol', 'Patrol Filling'],
].map(([key, label, header], i) => ({ key, label, header, col: i + 3 }));

// Small seeded generator, so the demo looks the same all day.
function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const DAILY = [
  ['Lunch', 'expenses', 550, 950, 0.72], ['Bus fare', 'expenses', 80, 220, 0.5], ['Groceries', 'expenses', 1400, 5200, 0.3],
  ['Tea and short eats', 'expenses', 180, 480, 0.42], ['Dinner out', 'leisure', 1800, 4600, 0.11], ['Cinema', 'leisure', 1600, 2400, 0.05],
  ['Petrol', 'petrol', 2000, 4000, 0.17], ['Pharmacy', 'needs', 600, 3200, 0.09], ['Kitchen things', 'needs', 900, 4200, 0.07],
];

export function demoMonths(today) {
  const [y, m] = today.split('-').map(Number);
  return [4, 3, 2, 1, 0].map((back) => {
    const d = new Date(y, m - 1 - back, 1);
    return demoMonth(d.getFullYear(), d.getMonth() + 1, today, back);
  });
}

function demoMonth(year, month, today, back) {
  const random = rng(year * 12 + month * 977);
  const entries = [];
  const add = (date, activity, key, amount) => {
    if (date > today) return;
    const row = entries.length + 3, col = CATS.find((c) => c.key === key).col;
    entries.push({ id: `${row}:${col}`, row, col, date, activity, key, amount, formula: false });
  };
  const me = { year, month };
  const start = addDays(monthStart(me), -6); // pay day falls before the month begins
  const end = back ? addDays(monthEnd(me), -6) : monthEnd(me);
  const fixed = {
    0: [['Salary', 'income', 236000], ['Rent', 'debts', 58000]],
    1: [['Savings transfer', 'saving', 20000]],
    3: [['Phone and internet', 'debts', 6400]],
    5: [['Laptop instalment', 'debts', 31500]],
    9: [['Weekend design job', 'income', 18000 + back * 2500]],
    12: [['Electricity and water', 'debts', 8200 + back * 350]],
  };
  let i = 0;
  for (let d = start; d <= end && d <= today; d = addDays(d, 1), i++) {
    for (const f of fixed[i] || []) add(d, ...f);
    for (const [activity, key, lo, hi, chance] of DAILY) {
      if (random() < chance) add(d, activity, key, Math.round((lo + random() * (hi - lo)) / 10) * 10);
    }
  }
  const has = (a) => entries.some((e) => e.activity === a);
  const plan = [
    ['Everyday spending', 47500, 'expenses'], ['Petrol', 15000, 'petrol'], ['Rent', 58000], ['Laptop instalment', 31500],
    ['Electricity and water', 8500], ['Gym membership', 4500], ['Gift for a friend', 6000],
  ].map(([label, amount, tracks = null], n) => {
    const paid = !tracks && (back > 0 || has(label));
    const spent = entries.reduce((t, e) => t + (e.key === tracks ? e.amount : 0), 0);
    return { row: 200 + n, label, amount, remaining: tracks ? amount - spent : paid ? 0 : amount, tracks, paid };
  });
  return { id: year * 100 + month, title: `Demo ${month}/${year}`, year, month, categories: CATS, entries, plan, sheetTotals: {}, totalsOk: true };
}
