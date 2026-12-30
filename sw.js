// Offline app shell. Only the files listed here are ever cached; calls to the sheet are never touched.
// Updates need no version number: after each launch every file is compared with the server's copy,
// and when any differs the whole set is swapped together and the page is told.
const CACHE = 'shell';
const SHELL = [
  './', 'manifest.webmanifest', 'css/theme.css', 'css/app.css',
  'js/bank.js', 'js/boot.js', 'js/calc.js', 'js/charts.js', 'js/demo.js', 'js/dom.js', 'js/entry.js', 'js/icons.js', 'js/look.js', 'js/main.js',
  'js/queue.js', 'js/remind.js', 'js/screens.js', 'js/store.js', 'js/suggest.js',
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
  for (const client of await self.clients.matchAll()) client.postMessage('updated');
}

self.addEventListener('install', (e) => {
  e.waitUntil(fetchAll().then(async (list) => {
    const cache = await caches.open(CACHE);
    await Promise.all(list.map((res, i) => cache.put(SHELL[i], res)));
    await self.skipWaiting();
  }));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data === 'check') e.waitUntil(refresh()); });
self.addEventListener('fetch', (e) => {
  const url = e.request.url.split(/[?#]/)[0].replace(/index\.html$/, '');
  if (e.request.method !== 'GET' || !SHELL.includes(url)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(url)).then((hit) => hit || fetch(e.request)));
  // Wait until this page has loaded, so one page never mixes old and new files and it hears about the update.
  if (e.request.mode === 'navigate') e.waitUntil(new Promise((done) => setTimeout(done, 3000)).then(refresh));
});

// Bill reminders. The push has no content; the bills come from what the app noted on this device.
async function remind() {
  const noted = await caches.open('bills').then((c) => c.match(new URL('bills.json', self.registration.scope).href)).then((r) => (r ? r.json() : [])).catch(() => []);
  const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const due = noted.map((b) => ({ ...b, days: Math.round((Date.parse(b.date) - today) / 864e5) })).filter((b) => b.days <= 1 && b.days >= -3);
  const when = ({ label, days }) => `${label} is ${days === 1 ? 'due tomorrow' : days === 0 ? 'due today' : `${-days} ${days === -1 ? 'day' : 'days'} late`}`;
  const [title, body] = !due.length ? ['Reminders are working', 'No bill is due right now.']
    : due.length === 1 ? [when(due[0]), `${due[0].amount}. Tap to tick it off.`]
    : [`${due.length} bills to pay`, `${due.map(when).join('. ')}.`];
  await self.registration.showNotification(title, { body, tag: 'bills', icon: 'icons/icon-192.png' });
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
