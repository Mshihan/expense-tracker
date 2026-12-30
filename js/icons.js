// Icons the user can choose from: [name, label, words that suggest it, path]. 24 x 24, drawn as lines.
// The first nine are also the categories' own icons.
export const PICKS = [
  ['income', 'Money in', 'refund cashback', 'M12 4.5v11M7 11l5 5 5-5M5 20h14'],
  ['expenses', 'Shopping bag', 'shopping shop', 'M6 8.5h12l1 11.5H5zM9 8.5V7a3 3 0 0 1 6 0v1.5'],
  ['debts', 'Bill', 'bill invoice tax fee fine', 'M7 4h10v16l-2.5-1.7L12 20l-2.5-1.7L7 20zM10 9h4M10 13h4'],
  ['saving', 'Plant', 'savings plant garden', 'M12 20v-8M12 12c0-4 2.5-6.5 7-6.5 0 4.5-2.5 6.5-7 6.5M12 14.5c0-3-2-5-6-5 0 3.5 2 5 6 5'],
  ['needs', 'Heart', 'donation charity zakat', 'M12 19.5C6 15.5 4 12.5 4 9.5a4 4 0 0 1 8-1.2 4 4 0 0 1 8 1.2c0 3-2 6-8 10z'],
  ['leisure', 'Ticket', 'ticket event concert', 'M4 7.5h16v3a1.7 1.7 0 0 0 0 3.3v3H4v-3a1.7 1.7 0 0 0 0-3.3zM14 8v8'],
  ['vehicle', 'Car', 'car vehicle taxi uber pickme parking highway toll tyre', 'M4 16.5v-4l2-5.5h12l2 5.5v4zM4 12.5h16M7 16.5V19M17 16.5V19'],
  ['sport', 'Ball', 'futsal football cricket badminton match', 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16M12 8.5l3.3 2.4-1.3 3.9h-4l-1.3-3.9zM12 4v4.5M19.6 10.2l-4.3.7M8.7 10.9l-4.3-.7M10 14.8 7.5 18.5M14 14.8l2.5 3.7'],
  ['petrol', 'Fuel pump', 'petrol fuel diesel', 'M5.5 20V5.5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1V20M4 20h11M5.5 11h8M13.5 13h1.5a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 0 3 0V9.5L16.5 6.5'],
  ['water', 'Drop', 'water gas oil', 'M12 4c3.5 4.2 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2-5.8 5.5-10z'],
  ['cart', 'Trolley', 'grocery groceries supermarket keells cargills', 'M3.5 5h2.2l2 10h9.6l2-7.2H6.5M9 18.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2M16.5 18.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2'],
  ['food', 'Fork and knife', 'food lunch dinner breakfast rice kottu meal restaurant biriyani', 'M7.5 4v16M5 4v4.5a2.5 2.5 0 0 0 5 0V4M16.5 20v-6.5H14V8c0-2.5 1-4 2.5-4z'],
  ['bread', 'Bread', 'bread bun bakery roti cake pastry sandwich', 'M6.5 19.5v-8.7A3.5 3.5 0 0 1 8 4.5h8a3.5 3.5 0 0 1 1.5 6.3v8.7z'],
  ['cup', 'Cup', 'tea coffee nescafe cafe', 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.8M8.5 3.5V6M12.5 3.5V6'],
  ['drink', 'Cold drink', 'drink juice milo milk soda shake', 'M6.5 8.5h11L16 20H8zM11.5 8.5 13 4h3'],
  ['ice', 'Ice cream', 'ice icecream dessert snack snacks sweets chocolate', 'M8 11l4 9 4-9M6 11h12M7.5 11a4.5 4.5 0 0 1 9 0'],
  ['fruit', 'Fruit', 'fruit fruits vegetable vegetables', 'M12 8c-1.5-1.3-6-1.6-6 4 0 4 2.5 8 4.5 8 .7 0 1-.4 1.5-.4s.8.4 1.5.4c2 0 4.5-4 4.5-8 0-5.6-4.5-5.3-6-4zM12 8c0-2 .8-3.5 2.5-4'],
  ['bike', 'Bike', 'bike bicycle motorbike scooter helmet', 'M6.5 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M17.5 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M6.5 16.5 10 9.5h4.5l3 7M10 9.5l3 7M12.5 6.5h2v3M8.5 9.5h2'],
  ['bus', 'Bus', 'bus train tuk transport travel', 'M5 5.5h14V17H5zM5 12h14M8 17v2.5M16 17v2.5'],
  ['plane', 'Plane', 'flight trip hotel visa holiday', 'M12 3.5c1 0 1.5 1 1.5 2.5v3.5l6.5 4v2l-6.5-2v4l2 1.5v1.5l-3.5-1-3.5 1V19l2-1.5v-4l-6.5 2v-2l6.5-4V6c0-1.5.5-2.5 1.5-2.5z'],
  ['tool', 'Hammer', 'repair service tool tools hardware maintenance', 'M5 19l8-8M10 7.5l2.5-2.5c2-1.5 4-1.5 5.5-.5L15.5 7l3 3-2.5 2.5z'],
  ['house', 'House', 'rent house home room', 'M5 11v8.5h14V11M3.5 12 12 4.5l8.5 7.5M10 19.5V14h4v5.5'],
  ['bolt', 'Electricity', 'electricity power current', 'M13 3.5 6 13.5h5l-1 7 7-10h-5z'],
  ['wifi', 'Wi-Fi', 'wifi internet broadband router', 'M4 10a12 12 0 0 1 16 0M7 13.5a7.5 7.5 0 0 1 10 0M10 17a3 3 0 0 1 4 0'],
  ['phone', 'Phone', 'phone mobile reload dialog data', 'M7.5 3.5h9v17h-9zM11 17.5h2'],
  ['laptop', 'Laptop', 'laptop computer software subscription hosting', 'M6 5.5h12V15H6zM3.5 18.5h17'],
  ['tv', 'TV', 'tv netflix', 'M4 6h16v11H4zM9 20h6'],
  ['bank', 'Bank', 'bank loan finance lease leasing instalment', 'M4 9.5 12 4.5l8 5zM6 9.5V17M10 9.5V17M14 9.5V17M18 9.5V17M4 19.5h16'],
  ['card', 'Card', 'card credit', 'M4 6h16v12H4zM4 10h16M7 14.5h3'],
  ['cash', 'Cash', 'cash atm withdrawal funds fund', 'M3.5 7h17v10h-17zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5'],
  ['swap', 'Transfer', 'transfer sent', 'M5 9h13M15 6l3 3-3 3M19 15.5H6M9 12.5l-3 3 3 3'],
  ['shirt', 'Clothes', 'clothes shirt trouser dress boot boots shoes shoe tailor laundry', 'M9 4.5 4 7.5l2 4 2-1v9h8v-9l2 1 2-4-5-3a3 3 0 0 1-6 0z'],
  ['scissors', 'Scissors', 'haircut salon saloon barber', 'M6.5 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M17.5 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M8 15.5 15.5 4M16 15.5 8.5 4'],
  ['medical', 'Medical', 'medicine medical doctor pharmacy hospital clinic dentist', 'M9.5 4.5h5v5h5v5h-5v5h-5v-5h-5v-5h5z'],
  ['gym', 'Gym', 'gym fitness protein', 'M7 7v10M17 7v10M4 9.5v5M20 9.5v5M7 12h10'],
  ['book', 'Book', 'book books class course school tuition exam', 'M12 6.5C10 5 7.5 4.5 4.5 4.5V18c3 0 5.5.5 7.5 2 2-1.5 4.5-2 7.5-2V4.5c-3 0-5.5.5-7.5 2zM12 6.5V20'],
  ['gift', 'Gift', 'gift present birthday wedding', 'M4.5 9h15v3.5h-15zM6 12.5V20h12v-7.5M12 9v11M12 9C9 9 7.5 7.5 8 6s3-1.5 4 3c1-4.5 3.5-4.5 4-3s-1 3-4 3'],
  ['toy', 'Toys', 'toy toys baby kids diapers', 'M4.5 12.5H12v7H4.5zM12 12.5h7.5v7H12zM8.3 5.5h7.5v7H8.3z'],
  ['game', 'Games', 'game games playstation steam', 'M8 8h8a5 5 0 0 1 5 5.5c0 3-2.5 4.5-4.5 2.5L15 14.5H9L7.5 16C5.5 18 3 16.5 3 13.5A5 5 0 0 1 8 8zM8.5 9.7v3M7 11.2h3'],
  ['film', 'Film', 'film movie movies cinema', 'M4.5 5h15v14h-15zM8.5 5v14M15.5 5v14M4.5 9.7h4M4.5 14.3h4M15.5 9.7h4M15.5 14.3h4'],
  ['music', 'Music', 'music spotify', 'M9 17.5V6l10-2v11.5M6.5 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M16.5 13a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5'],
  ['people', 'People', 'family friend friends amma umma mother father brother sister wife', 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3.5 19.5C3.5 16 6 14 9 14s5.5 2 5.5 5.5M15.5 5.5a3 3 0 0 1 0 5.5M17 14.3c2.2.6 3.5 2.5 3.5 5.2'],
  ['paw', 'Pet', 'pet cat dog vet', 'M12 12c-2.5 0-5 3-5 5.2 0 1.8 1.5 2.3 2.7 2.3.9 0 1.4-.5 2.3-.5s1.4.5 2.3.5c1.2 0 2.7-.5 2.7-2.3 0-2.2-2.5-5.2-5-5.2M5.5 10v1.5M9.5 5.5v2M14.5 5.5v2M18.5 10v1.5'],
  ['star', 'Star', '', 'M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6L4 9.8l5.6-.6z'],
];
/** The same icons as emoji, for places that show only text, such as a list in Shortcuts. */
export const EMOJI = {
  income: '💰', expenses: '🛍️', debts: '🧾', saving: '🌱', needs: '❤️', leisure: '🎟️', vehicle: '🚗', sport: '⚽', petrol: '⛽', water: '💧', cart: '🛒',
  food: '🍽️', bread: '🍞', cup: '☕', drink: '🥤', ice: '🍦', fruit: '🍎', bike: '🛵', bus: '🚌', plane: '✈️', tool: '🔨', house: '🏠',
  bolt: '⚡', wifi: '📶', phone: '📱', laptop: '💻', tv: '📺', bank: '🏦', card: '💳', cash: '💵', swap: '↔️', shirt: '👕', scissors: '✂️',
  medical: '💊', gym: '🏋️', book: '📚', gift: '🎁', toy: '🧸', game: '🎮', film: '🎬', music: '🎵', people: '👪', paw: '🐾', star: '⭐',
};
/** Rounds every corner between two straight lines, so all icons are as soft as the rest of the app. Curves stay as drawn. */
export function soften(path, most = 2.2) {
  const parts = [];
  let x = 0, y = 0, sub = null;
  const line = (nx, ny) => { if (Math.hypot(nx - x, ny - y) > 0.01) sub.segs.push({ line: true, x0: x, y0: y, x: nx, y: ny }); [x, y] = [nx, ny]; };
  for (const [, cmd, rest] of path.matchAll(/([a-z])([^a-z]*)/gi)) {
    const nums = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number), rel = cmd === cmd.toLowerCase(), kind = cmd.toUpperCase();
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, A: 7, Z: 0 }[kind];
    if (kind === 'Z') { line(sub.x, sub.y); sub.shut = true; continue; }
    for (let i = 0; i < nums.length; i += size) {
      const n = nums.slice(i, i + size), dx = rel ? x : 0, dy = rel ? y : 0;
      if (kind === 'M' && i === 0) { [x, y] = [n[0] + dx, n[1] + dy]; parts.push(sub = { x, y, segs: [] }); }
      else if (kind === 'M' || kind === 'L') line(n[0] + dx, n[1] + dy);
      else if (kind === 'H') line(n[0] + dx, y);
      else if (kind === 'V') line(x, n[0] + dy);
      else { const [ex, ey] = [n[size - 2] + dx, n[size - 1] + dy]; sub.segs.push({ raw: cmd + n.join(' '), x0: x, y0: y, x: ex, y: ey }); [x, y] = [ex, ey]; }
    }
  }
  const long = (s) => Math.hypot(s.x - s.x0, s.y - s.y0), r2 = (v) => Math.round(v * 100) / 100;
  return parts.map(({ x: sx, y: sy, segs, shut }) => {
    // The corner at the end of segment k: where the round begins and ends.
    const corner = (k) => {
      const a = segs[k], b = segs[k + 1] || (shut ? segs[0] : null);
      if (!a?.line || !b?.line || a === b) return null;
      const la = long(a), lb = long(b), r = Math.min(most, la * 0.45, lb * 0.45);
      return { from: [a.x - (a.x - a.x0) / la * r, a.y - (a.y - a.y0) / la * r], to: [b.x0 + (b.x - b.x0) / lb * r, b.y0 + (b.y - b.y0) / lb * r] };
    };
    const first = shut ? corner(segs.length - 1) : null, start = first ? first.to : [sx, sy];
    return `M${start.map(r2).join(' ')}` + segs.map((s, k) => {
      if (s.raw) return s.raw;
      const c = corner(k);
      return c ? `L${c.from.map(r2).join(' ')}Q${r2(s.x)} ${r2(s.y)} ${c.to.map(r2).join(' ')}` : `L${r2(s.x)} ${r2(s.y)}`;
    }).join('') + (shut ? 'Z' : '');
  }).join('');
}
export const PATHS = Object.fromEntries(PICKS.map(([name, , , path]) => [name, soften(path)]));

const BY_WORD = new Map(PICKS.flatMap(([name, , words]) => words.split(' ').filter(Boolean).map((w) => [w, name])));
/** The icon an activity's name suggests, by whole words. */
export const guessIcon = (activity) => activity.toLowerCase().split(/[^\p{L}\p{N}]+/u).map((w) => BY_WORD.get(w)).find(Boolean);
