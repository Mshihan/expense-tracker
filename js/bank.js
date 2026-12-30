// Turns a bank's text message into a suggested entry. The user checks it before anything is saved.
import { norm, todayStr, daysBetween, round2 } from './calc.js';
import { keyFor } from './suggest.js';

// shortcut: only the HNB transfer alert is worded from a real text, the rest from common alert styles; tune once there are more samples.
const MONEY = /\b(LKR|Rs|USD|EUR|GBP|AED|INR|SGD|AUD|CAD|MYR|THB)[.:]?\s*(\d[\d,]*(?:\.\d{1,2})?)|(\d[\d,]*\.\d{2})(?!\d)/gi;
const STOP = String.raw`(?=\s+(?:on|for|using|via|with|ref|dated|at|from|to|av[a-z]*|bal[a-z]*|your|amount|lkr|rs)\b|\s*,|\s*[.;:()](?:\s|$)|\s+\d{1,4}[/:.-]\d|\s*$)`;
const NAME = String.raw`(?!your\b|a\/c|ac\b|acc|card\b|the\b|atm\b)([a-z][^,;\n]*?)`;

function party(text, words) {
  for (const word of words) {
    const hit = text.match(new RegExp(`\\b${word}[: ]\\s*(?:[A-Z]{2,4}:)?${NAME}${STOP}`, 'i'))?.[1].replace(/\s+/g, ' ').trim();
    if (hit) return (hit === hit.toUpperCase() ? hit.toLowerCase().replace(/(^|[\s&/-])[a-z]/g, (c) => c.toUpperCase()) : hit).slice(0, 80);
  }
  return '';
}

/** `learned` as from suggest.js: a shop the user logged before gets their own name and category for it. */
export function readMessage({ text, at }, learned = []) {
  const found = [...text.matchAll(MONEY)].filter((m) => !/(bal|avail|avl|limit|outstand)[^\d]{0,20}$/i.test(text.slice(0, m.index)));
  const money = found.find((m) => m[1]) || found[0];
  const currency = (money?.[1] || 'LKR').toUpperCase().replace('RS', 'LKR');
  const value = money ? round2(Number((money[2] || money[3]).replace(/,/g, ''))) : 0;
  const incoming = /credited|\bcredit\b(?!\s*card)|received|deposit|refund|revers/i.test(text) && !/debited|\bdebit\b(?!\s*card)|purchase|withdraw|spent/i.test(text);
  const name = party(text, incoming ? ['from', 'reason', 'by'] : ['at', 'location', 'reason', 'to']) || (/withdraw|\bATM\b/i.test(text) ? 'Cash withdrawal' : '');
  const known = learned.find((s) => s.id === norm(name)) || learned.find((s) => s.id.length > 3 && ` ${norm(name)} `.includes(` ${s.id} `));
  return {
    bank: /\bHNB\b|hatton|2462462/i.test(text) ? 'HNB' : /com\s?bank|commercial bank/i.test(text) ? 'Commercial Bank' : 'Bank',
    // The rupee amount of a foreign purchase is not known yet, so the user types it.
    amount: currency === 'LKR' && value > 0 ? value : null,
    foreign: currency === 'LKR' ? '' : `${currency} ${value}`,
    activity: known?.label.slice(0, 80) || name,
    key: incoming ? 'income' : known && known.key !== 'income' ? keyFor(learned, known.label) : null,
    date: todayStr(new Date(at)),
    failed: /declin|unsuccess|fail|insufficient|reject/i.test(text),
  };
}

/** An entry that is probably this payment already: same amount, same direction, at most a day apart. */
export const alreadyLogged = (s, months) => (s.amount == null ? undefined : months.flatMap((m) => m.entries)
  .find((e) => e.amount === s.amount && (e.key === 'income') === (s.key === 'income') && Math.abs(daysBetween(e.date, s.date)) <= 1));
