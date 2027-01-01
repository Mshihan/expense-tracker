// Offline app shell. Only the files listed here are ever cached; calls to the sheet are never touched.
// Updates need no version number: after each launch every file is compared with the server's copy,
// and when any differs the whole set is swapped together and the page is told, which then reloads itself.
const CACHE = 'shell';
const SHELL = [
  './', 'manifest.webmanifest', 'css/theme.css', 'css/app.css',
  'js/bank.js', 'js/boot.js', 'js/calc.js', 'js/charts.js', 'js/demo.js', 'js/dom.js', 'js/entry.js', 'js/icons.js', 'js/lock.js', 'js/look.js', 'js/main.js',
  'js/queue.js', 'js/remind.js', 'js/screens.js', 'js/spill.js', 'js/store.js', 'js/suggest.js', 'js/water.js',
  'fonts/poppins-400.woff2', 'fonts/poppins-500.woff2', 'fonts/poppins-600.woff2', 'fonts/poppins-700.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
].map((p) => new URL(p, self.registration.scope).href);

const fetchAll = () => Promise.all(SHELL.map(async (url) => {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error('App files are not all available');
  // Read the body here, not after all have answered: an unread one can hold its connection, and then the rest never start.
  // The host's max-age would let the browser reuse old copies after a reload, so replace that header.
  return new Response(await r.arrayBuffer(), {
    headers: { 'Content-Type': r.headers.get('Content-Type'), 'Cache-Control': 'no-cache' },
  });
}));

async function refresh() {
  const cache = await caches.open(CACHE);
  let changed = false;
  const list = await fetchAll().catch(() => null); // offline: keep what we have
  if (!list) return;
  for (const [i, res] of list.entries()) {
    const old = await cache.match(SHELL[i]);
    if (!old || (await old.text()) !== (await res.clone().text())) changed = true;
  }
  if (!changed) return;
  await Promise.all(list.map((res, i) => cache.put(SHELL[i], res)));
  await tell();
}
const tell = async () => { for (const client of await self.clients.matchAll()) client.postMessage('updated'); };

let replaces = false; // whether an older version was installed
self.addEventListener('install', (e) => {
  e.waitUntil(fetchAll().then(async (list) => {
    replaces = await caches.has(CACHE);
    const cache = await caches.open(CACHE);
    await Promise.all(list.map((res, i) => cache.put(SHELL[i], res)));
    await self.skipWaiting();
  }));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim().then(() => replaces && tell())));
self.addEventListener('message', (e) => { if (e.data === 'check') e.waitUntil(refresh()); });
self.addEventListener('fetch', (e) => {
  const url = e.request.url.split(/[?#]/)[0].replace(/index\.html$/, '');
  if (e.request.method !== 'GET' || !SHELL.includes(url)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(url)).then((hit) => hit || fetch(e.request)));
  // Wait until this page has loaded, so one page never mixes old and new files and it hears about the update.
  if (e.request.mode === 'navigate') e.waitUntil(new Promise((done) => setTimeout(done, 3000)).then(refresh));
});

// What the sheet's script last had to say about budgets and the month that ended. Asked for, as the push has no content. Null when the sheet could not be reached.
async function askSheet({ link }) {
  if (!link) return { list: [] };
  const cache = await caches.open('bills');
  // Is this the first time this phone hears it?
  const isNew = async (name, at) => {
    const note = new URL(name, self.registration.scope).href, last = await cache.match(note).then((r) => r?.json());
    if (at !== last) await cache.put(note, new Response(JSON.stringify(at)));
    return at !== last;
  };
  const recent = (at) => Date.now() - at < 432e5;
  try {
    const res = await fetch(link.url, { method: 'POST', body: JSON.stringify({ action: 'warnings', key: link.key }), signal: AbortSignal.timeout(15000) });
    const { ok, at, list, summary, pace } = await res.json();
    if (!ok) return null;
    return { list, isNew: await isNew('warned.json', at), recent: recent(at), pace: pace && recent(pace.at) && { ...pace, isNew: await isNew('paced.json', pace.at) }, over: summary && recent(summary.at) && { ...summary, isNew: await isNew('summed.json', summary.at) } };
  } catch { return null; }
}
const rupees = (n) => `Rs ${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const used = ({ label, amount, left }) => (left < 0 ? `${label} is over budget` : left ? `${label} is ${Math.floor((1 - left / amount) * 100 + 1e-6)}% used` : `${label} is used up`);

// Reminders. The push has no content; the bills come from what the app noted on this device.
async function remind() {
  const kept = await caches.open('bills').then((c) => c.match(new URL('bills.json', self.registration.scope).href)).then((r) => (r ? r.json() : {})).catch(() => ({}));
  const { bills: noted = [], others = 0, budgets: tight = [] } = Array.isArray(kept) ? { bills: kept } : kept; // a list: noted by the app before it had a bell
  const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const bills = noted.map((b) => ({ time: '00:00', early: 1, ...b, days: Math.round((Date.parse(b.date) - today) / 864e5) }));
  // The bill whose time has just come is first; others that had theirs earlier today follow.
  const due = bills.filter((b) => (b.days === b.early || (b.days <= 0 && b.days >= -3)) && b.time <= clock).sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : a.days - b.days));
  const when = ({ label, days, income }) => `${label} is ${days === 1 ? `${income ? 'expected' : 'due'} tomorrow` : days > 1 ? `${income ? 'expected' : 'due'} in ${days} days` : days === 0 ? `${income ? 'expected' : 'due'} today` : `${-days} ${days === -1 ? 'day' : 'days'} late`}`;
  const [first, ...rest] = due;
  const show = (title, body, tag) => self.registration.showNotification(title, { body, tag, icon: 'icons/icon-192.png' });
  // The same count as the bell on Home.
  const badge = (labels) => self.navigator?.setAppBadge?.(others + bills.filter((b) => b.days <= 1 && b.days >= -7).length + new Set(labels).size).catch(() => {});
  await badge(tight);
  if (first) await show(when(first), `${first.amount}. ${rest.length ? `Also: ${rest.map(when).join('. ')}.` : 'Tap to tick it off.'}`, 'bills');
  const news = await askSheet(kept), over = news?.over, pace = news?.pace, quiet = !first && !(news?.list.length && news.isNew) && !over?.isNew && !pace?.isNew;
  // Shown before: only again when there is nothing else to say, as every push has to show something.
  if (over && (over.isNew || quiet)) {
    if (over.isNew) await badge([...tight, over.month]);
    const { month, came, went, left, change, since } = over;
    await show(`${month}: ${rupees(left)} ${left < 0 ? 'overspent' : 'left'}`, `${rupees(came)} came in, ${rupees(went)} went out.${change ? ` ${change.label} changed most: ${rupees(change.spent)}, ${rupees(change.more)} ${change.more > 0 ? 'more' : 'less'} than in ${since}.` : ''}`, 'month');
  }
  if (pace && (pace.isNew || quiet)) {
    if (pace.isNew) await badge([...tight, 'pace']);
    const on = new Date(`${pace.on}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    await show(`Your money runs out on ${on}`, `At this pace. You are ${rupees(Math.round(pace.ahead))} over the plan for today. Up to ${rupees(pace.perDay)} a day makes it last.`, 'pace');
  }
  if (news?.list.length && (news.isNew || (quiet && news.recent))) {
    const [worst, ...more] = news.list, { amount, left, days } = worst;
    if (news.isNew) await badge([...tight, ...news.list.map((b) => b.label)]);
    await show(used(worst), `${left < 0 ? `${rupees(left)} more than the ${rupees(amount)} you planned` : `${rupees(left)} left of ${rupees(amount)}`}, ${days > 0 ? `${days} ${days === 1 ? 'day' : 'days'} to go` : 'last day of the month'}.${more.length ? ` Also: ${more.map(used).join('. ')}.` : ''}`, 'budgets');
  } else if (first || over || pace) return;
  else if (news) await show('Reminders are working', 'Nothing needs you right now.', 'bills');
  else await show('Something is new in Expenses', 'Tap to see it.', 'bills');
}
self.addEventListener('push', (e) => e.waitUntil(remind()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async ([open]) => {
    if (!open) { await self.clients.openWindow('./#home'); return; }
    await open.focus();
    open.postMessage('bills');
  }));
});
