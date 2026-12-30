// The add / edit sheet: own keypad, learned suggestions, category, date.
import { h, icon, openSheet, confirmDelete, toast } from './dom.js';
import { catClass, catIcon, colorOf, activityIcon, activityId, lookOf, pickIcon } from './look.js';
import { todayStr, nameOf, addDays, fmtRs, fmtDate, sumExpr, pressKey, monthLabel, monthName, dateFit, round2, BANK_FEE } from './calc.js';
import { learn, suggest, keyFor } from './suggest.js';
import { months, write, setLook, isDemo } from './store.js';

const KEYS = ['1', '2', '3', 'back', '4', '5', '6', '+', '7', '8', '9', 'save', '.', '0', '000'];
let open = false;

const snapOf = ({ date, activity, key, amount }) => ({ date, activity, key, amount });

export function attempt(op) {
  try { return write(op); } catch { toast('Not saved: this phone has no storage left for the app.'); return null; }
}

/** Says what was saved, or in the demo that nothing was. */
export function saved(text, ...actions) {
  if (isDemo()) toast('Demo only, not saved', { label: 'Connect', run: () => { location.hash = 'settings'; } });
  else toast(text, ...actions);
}

/** Asks, then deletes the entry. `after` runs once it is gone. */
export function deleteEntry(entry, monthId, after) {
  const snap = snapOf(entry);
  confirmDelete('Delete this entry?', `${nameOf(snap)}, ${fmtRs(snap.amount)}, ${fmtDate(snap.date)}. It is also removed from your sheet.`, () => {
    if (!attempt({ action: 'remove', monthId, id: entry.id, snap })) return 'Not deleted: this phone has no storage left for the app.';
    return () => {
      after?.();
      // The sheet takes only named, positive amounts, so an odd entry cannot be put back.
      const valid = snap.activity.trim() && snap.amount > 0;
      saved(`Deleted ${nameOf(snap)}`, valid && { label: 'Undo', run: () => attempt({ action: 'add', monthId, ...snap, activity: snap.activity.trim() }) });
    };
  });
}

/** With an `entry` it edits; without one it adds to that month, `preset` = { amount, activity, key, date } already filled in; `paid`: that amount left the bank, so any transfer fee is in it. `onLogged(true | false)`: saved | undone. */
export function openEntry(entry, monthId, preset, onLogged) {
  const all = months();
  if (open || !all.length) return;
  open = true;
  const today = todayStr();
  const learned = learn(all, today);
  const s = {
    expr: String((entry || preset)?.amount ?? ''), fresh: Boolean(entry || preset),
    activity: (entry || preset)?.activity?.trim() || '', key: (entry || preset)?.key || null, chosen: Boolean((entry || preset)?.key),
    only: entry || preset?.activity ? null : preset?.key, // suggestions from this category only
    date: (entry || preset)?.date || today, month: all.find((m) => m.id === monthId) || all.at(-1),
  };
  const cats = () => s.month.categories.filter((c, i, list) => !taken.has(c.key) && list.findIndex((x) => x.key === c.key) === i)
    .sort((a, b) => (a.key === 'income') - (b.key === 'income')); // income is rare, so it goes last
  // Another amount on this sheet row already fills that column, so the sheet cannot take this one there.
  const taken = new Set(entry ? s.month.entries.filter((e) => e.id !== entry.id && parseInt(e.id, 10) === parseInt(entry.id, 10)).map((e) => e.key) : []);
  const allowed = (key) => !taken.has(key) && cats().some((c) => c.key === key);
  const usual = () => (allowed('expenses') ? 'expenses' : cats().find((c) => c.key !== 'income')?.key);
  const given = s.activity;
  // A bank transfer adds the bank's fee. Remembered per name, so "Rent" has it the next time by itself.
  const isTransfer = (name) => lookOf(name).transfer === true;
  const whole = entry || (preset?.paid && preset);
  if (whole && isTransfer(given) && whole.amount > BANK_FEE && (whole.amount - BANK_FEE) % 50 === 0) Object.assign(s, { transfer: true, expr: String(round2(whole.amount - BANK_FEE)) });
  else s.transfer = !whole && isTransfer(given);
  const totalWith = (transfer) => { const sum = sumExpr(s.expr); return sum > 0 && transfer && s.key !== 'income' ? round2(sum + BANK_FEE) : sum; };
  const sumUp = () => totalWith(s.transfer);
  if (!s.key) s.key = usual();
  const where = () => monthName(s.month.year, s.month.month);

  const amount = h('output', { class: 'amount', 'aria-live': 'polite' });
  const hint = h('p', { class: 'hint', role: 'status' });
  const picks = h('div', { class: 'picks' });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Category' });
  const dates = h('div', { class: 'dates' });
  const far = h('div', { class: 'far', role: 'status' });
  const saveBar = h('button', { class: 'btn save-bar', onclick: () => (sumExpr(s.expr) ? save() : input.blur()) });
  const input = h('input', {
    type: 'text', value: s.activity, placeholder: 'What was it for?', 'aria-label': 'Activity', maxlength: 80,
    autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done',
    oninput: () => {
      s.activity = input.value;
      const known = keyFor(learned, s.activity);
      if (!s.chosen) s.key = known && allowed(known) ? known : usual();
      hint.textContent = '';
      recall(); drawPicks(); drawChips();
    },
    onfocus: () => sheet.dialog.classList.add('typing'),
    onblur: () => { sheet.dialog.classList.remove('typing'); window.scrollTo(0, 0); },
    onkeydown: (e) => { if (e.key === 'Enter') input.blur(); },
  });
  // The icon belongs to the activity's name; its colour is always the category's.
  const face = h('button', { 'aria-label': 'Choose an icon', onclick: () => pickIcon(s.icon || activityIcon(s.activity, s.key), colorOf(s.key), (name) => { s.icon = name; drawFace(); }) });
  function drawFace() {
    face.className = `mark face ${catClass(s.key)}`;
    face.replaceChildren(icon(s.icon || activityIcon(s.activity, s.key)));
  }
  const pad = h('div', { class: 'keypad' }, KEYS.map((k) => h('button', {
    class: `key key-${k === '+' ? 'plus' : k === '.' ? 'dot' : k}`,
    'aria-label': { back: 'Delete last digit', '+': 'Plus, add another amount', '.': 'Decimal point' }[k],
    onclick: () => (k === 'save' ? save() : press(k)),
  }, k === 'back' ? icon('erase') : k === 'save' ? 'Save' : k)));

  function press(k) {
    s.expr = pressKey(s.expr, k, s.fresh);
    s.fresh = false;
    hint.textContent = '';
    drawAmount(); drawPicks(); drawSave();
  }
  const fee = h('button', { onclick: () => { s.transfer = !s.transfer; s.asked = true; drawFee(); drawPicks(); } }, icon('swap'), `Transfer +${BANK_FEE}`);
  function drawFee() {
    fee.className = 'chip option';
    fee.hidden = s.key === 'income';
    fee.setAttribute('aria-pressed', String(s.transfer));
    fee.setAttribute('aria-label', `Bank transfer, adds ${fmtRs(BANK_FEE)}`);
    drawAmount(); drawSave();
  }
  function recall() { if (!whole && !s.asked) s.transfer = isTransfer(s.activity); }
  function drawAmount() {
    const total = sumUp(), withFee = total !== sumExpr(s.expr);
    const parts = (withFee || s.expr.includes('+')) && h('small', null, (withFee ? s.expr.replace(/[.+]+$/, '') : s.expr).replaceAll('+', ' + ').replace(/\d+(?=\.|\s|$)/g, (n, at, all) => (all[at - 1] === '.' ? n : Number(n).toLocaleString('en-US'))), withFee && ` + ${BANK_FEE} bank fee`);
    amount.replaceChildren(h('span', { class: `figure ${!total ? 'empty' : s.key === 'income' ? 'in' : ''}` }, fmtRs(total) + (!withFee && /\.0?$/.test(s.expr) ? s.expr.match(/\.0?$/)[0] : '')), parts || '');
  }
  function drawSave() {
    const total = sumUp();
    saveBar.textContent = total ? `Save ${fmtRs(total)} to ${cats().find((c) => c.key === s.key)?.label}` : 'Enter the amount';
  }
  function drawPicks() {
    const total = sumExpr(s.expr);
    const query = s.activity === given ? '' : s.activity;
    const own = suggest(learned, query, 12, s.only);
    const found = own.length ? own : suggest(learned, query, 12);
    const instant = !entry && !given && total > 0;
    const cost = (name) => fmtRs(totalWith(s.asked ? s.transfer : isTransfer(name)));
    picks.replaceChildren(
      h('p', { class: 'picks-title' }, !found.length ? 'New activity. It will be suggested next time.' : instant ? (found.every((p) => cost(p.label) === fmtRs(total)) ? `Tap one to save ${fmtRs(total)}` : 'Tap one to save it now') : 'Usual activities'),
      h('div', { class: 'picks-row' }, found.map((p) => h('button', {
        class: `pick ${catClass(p.key)}`, 'aria-label': instant ? `Save ${cost(p.label)} as ${p.label}` : p.label,
        onclick: () => choose(p, instant),
      }, icon(activityIcon(p.label, p.key)), h('span', null, p.label)))));
  }
  function choose(p, instant) {
    s.activity = input.value = p.label.slice(0, 80);
    s.icon = null;
    recall();
    if (!s.chosen) s.key = allowed(p.key) ? p.key : usual();
    if (instant) { save(); return; }
    input.blur();
    hint.textContent = '';
    drawPicks(); drawChips();
  }
  // Sideways only: scrollIntoView would also push the field being typed in off a small screen.
  function showChip() {
    const on = chips.querySelector('[aria-pressed=true]');
    if (on) chips.scrollLeft = on.offsetLeft - chips.offsetLeft - (chips.clientWidth - on.offsetWidth) / 2;
  }
  function drawChips() {
    drawFee();
    chips.replaceChildren(...cats().map((c) => h('button', {
      class: `chip ${catClass(c.key)}`, 'aria-pressed': String(c.key === s.key),
      // A second tap on the same one brings all suggestions back.
      onclick: () => { s.only = s.only === c.key ? null : c.key; s.key = c.key; s.chosen = true; drawChips(); drawPicks(); },
    }, icon(catIcon(c.key)), c.label)));
    drawFace();
    showChip();
  }
  function pickTab(m) {
    s.month = m;
    if (!allowed(s.key)) { s.key = usual(); s.chosen = false; s.only = null; }
    drawDates(); drawChips(); drawPicks();
  }
  function drawDates() {
    if (!entry) title.textContent = `Add to ${where()}`;
    const fit = !entry && dateFit(all, s.month, s.date, today);
    far.replaceChildren(...(fit ? [h('p', null, `${fmtDate(s.date, { day: 'numeric', month: 'long', year: 'numeric' })} is far from ${monthLabel(s.month)}.`),
      fit.better && h('button', { class: 'text-btn', onclick: () => pickTab(fit.better) }, `Add to ${monthName(fit.better.year, fit.better.month)}`)].filter(Boolean) : []));
    if (fit) far.scrollIntoView({ block: 'nearest' });
    const yesterday = addDays(today, -1);
    const other = s.date !== today && s.date !== yesterday;
    const set = (d) => { if (d) { s.date = d; drawDates(); } };
    const day = (d, label) => h('button', { class: 'chip', 'aria-pressed': String(s.date === d), onclick: () => set(d) }, label);
    dates.replaceChildren(...[fee, day(today, 'Today'), day(yesterday, 'Yesterday'),
      h('label', { class: `chip date ${other ? 'on' : ''}` }, h('span', null, other ? fmtDate(s.date) : 'Pick a date'),
        h('input', { type: 'date', value: s.date, 'aria-label': 'Date', onchange: (e) => set(e.target.value) })),
      !entry && all.length > 1 && h('label', { class: 'chip month-pick' },
        h('span', null, fmtDate(`${s.month.year}-${String(s.month.month).padStart(2, '0')}-01`, { month: 'short' }), ' tab'), icon('down'),
        h('select', {
          'aria-label': 'Month tab in the sheet',
          onchange: (e) => pickTab(all.find((m) => m.id === Number(e.target.value))),
        }, [...all].reverse().map((m) => h('option', { value: m.id, selected: m === s.month }, monthLabel(m)))))].filter(Boolean));
  }
  function save() {
    const total = sumUp();
    const activity = s.activity.trim().replace(/\s+/g, ' ');
    if (!(total > 0)) { hint.textContent = total < 0 ? 'The amount must be more than zero.' : 'Type an amount first.'; return; }
    if (total > 1e9) { hint.textContent = 'That amount is too large for the sheet.'; return; }
    if (!activity) { hint.textContent = 'Pick an activity or type a new one.'; return; }
    const next = { date: s.date, activity, key: s.key, amount: total };
    const keepIcon = () => {
      const news = { ...(s.icon && { icon: s.icon }), ...(s.asked && s.key !== 'income' && s.transfer !== isTransfer(activity) && { transfer: s.transfer || undefined }) };
      if (Object.keys(news).length) setLook(activityId(activity), news);
    };
    if (!entry) {
      const id = attempt({ action: 'add', monthId: s.month.id, ...next });
      if (!id) return;
      keepIcon();
      sheet.close();
      onLogged?.(true);
      saved(`Saved to ${where()}: ${activity}, ${fmtRs(total)}`, { label: 'Undo', run: () => { if (attempt({ action: 'remove', monthId: s.month.id, id, snap: next })) onLogged?.(false); } });
      return;
    }
    const before = snapOf(entry);
    if (JSON.stringify({ ...before, activity: before.activity.trim() }) !== JSON.stringify(next) || entry.rejected) {
      if (!attempt({ action: 'update', monthId: s.month.id, id: entry.id, snap: before, ...next })) return;
      saved(`Saved to ${where()}: ${activity}, ${fmtRs(total)}`);
    }
    keepIcon();
    sheet.close();
  }

  const sheet = openSheet(entry ? 'Edit entry' : `Add to ${where()}`, () => [
    h('div', { class: 'entry-body' }, amount, hint, h('div', { class: 'field with-face' }, face, input), picks, chips, dates, far), saveBar, pad,
  ], { className: 'entry', onClose: () => { open = false; } });
  const title = sheet.dialog.querySelector('h2');
  drawAmount(); drawPicks(); drawChips(); drawDates();
  // On iPhone the first tap would only close the keyboard: the sheet moves and the tap misses its button.
  // So while typing, press the button on touchend. A touch that scrolled is not cancelable and is left alone.
  sheet.dialog.addEventListener('touchend', (e) => {
    const button = e.target.closest('button');
    if (document.activeElement !== input || !e.cancelable || !button) return;
    e.preventDefault();
    button.click();
  });
  if (entry) sheet.dialog.querySelector('.sheet-head').append(h('button', { class: 'text-btn danger', onclick: () => deleteEntry(entry, s.month.id, () => sheet.close()) }, 'Delete'));
  showChip();
}
