// The write queue as pure functions over { months, queue }. store.js adds storage and network.
import { round2 } from './calc.js';

/** Codes that mean the sheet was certainly not changed. */
export const REJECTED = ['BAD_REQUEST', 'NOT_FOUND', 'CONFLICT'];

const same = (e, s) => e.date === s.date && e.key === s.key && e.activity.trim() === s.activity.trim() && round2(e.amount) === round2(s.amount);
const pick = ({ date, activity, key, amount }) => ({ date, activity, key, amount });
const rowOf = (id) => Number(String(id).split(':')[0]);
/** Two amounts on one sheet row share its date and activity, so writes to a row go one at a time. */
const rowKey = (monthId, id) => `${monthId}/${id.startsWith('tmp:') ? id : rowOf(id)}`;
const targetsEntry = (op) => op.action === 'update' || op.action === 'remove';

/** Budget rows are formulas over the totals, so what is left moves with the entry. */
function spend(plan, key, amount) {
  return plan.map((p) => (p.tracks === key && !p.group ? { ...p, remaining: round2(p.remaining - amount) } : p));
}

/** What the sheet will look like once `op` is written. */
export function applyOp(months, op) {
  return months.map((m) => {
    if (m.id !== op.monthId) return m;
    const old = m.entries.find((e) => e.id === op.id);
    const freed = old ? spend(m.plan, old.key, -old.amount) : m.plan;
    const row = targetsEntry(op) && rowKey(m.id, op.id);
    switch (op.action) {
      case 'add':
        return { ...m, plan: spend(m.plan, op.key, op.amount), entries: [...m.entries, { id: op.tmp, ...pick(op), pending: true }] };
      case 'update':
        if (!old) return m;
        return { ...m, plan: spend(freed, op.key, op.amount), entries: m.entries.map((e) => (e === old ? { ...e, ...pick(op), pending: true }
          : rowKey(m.id, e.id) === row ? { ...e, date: op.date, activity: op.activity } : e)) };
      case 'remove':
        return { ...m, plan: freed, entries: m.entries.filter((e) => e !== old) };
      case 'setPaid':
        return { ...m, plan: m.plan.map((p) => (p.row === op.row ? { ...p, paid: op.paid, remaining: op.paid ? 0 : op.remaining ?? p.amount } : p)) };
      default:
        return m;
    }
  });
}

export const view = ({ months, queue }) => queue.filter((op) => !op.failed).reduce(applyOp, months);

/**
 * Rows move whenever the sheet changes, so point waiting edits at the row that still holds what the user saw.
 * An edit behind another queued write to the same row waits until that write is done.
 */
export function relink(state) {
  const claimed = new Set(), moved = new Map(), movedRows = new Map(), seen = new Set(), todo = [];
  for (const op of state.queue) {
    if (op.action === 'add') seen.add(rowKey(op.monthId, op.tmp));
    if (!targetsEntry(op) || seen.has(rowKey(op.monthId, op.id))) continue;
    seen.add(rowKey(op.monthId, op.id));
    const entries = state.months.find((m) => m.id === op.monthId)?.entries || [];
    if (entries.some((e) => e.id === op.id && same(e, op.snap))) claimed.add(`${op.monthId}/${op.id}`);
    else todo.push([op, entries]);
  }
  for (const [op, entries] of todo) {
    const near = (e) => (op.id.startsWith('tmp:') ? -rowOf(e.id) : Math.abs(rowOf(e.id) - rowOf(op.id)));
    const hit = entries.filter((e) => same(e, op.snap) && !claimed.has(`${op.monthId}/${e.id}`)).sort((a, b) => near(a) - near(b))[0];
    if (!hit) continue;
    claimed.add(`${op.monthId}/${hit.id}`);
    moved.set(`${op.monthId}/${op.id}`, hit.id);
    movedRows.set(rowKey(op.monthId, op.id), rowOf(hit.id));
  }
  const newId = ({ monthId, id }) => {
    const row = movedRows.get(rowKey(monthId, id));
    return moved.get(`${monthId}/${id}`) ?? (row ? `${row}:${id.split(':')[1]}` : id);
  };
  const queue = state.queue.map((op) => {
    if (targetsEntry(op)) return { ...op, id: newId(op) };
    if (op.action !== 'setPaid') return op;
    const rows = (state.months.find((m) => m.id === op.monthId)?.plan || []).filter((p) => p.label === op.label);
    rows.sort((a, b) => Math.abs(a.row - op.row) - Math.abs(b.row - op.row));
    return { ...op, row: rows[0]?.row ?? op.row };
  });
  return { ...state, queue };
}

/** `op` has action + payload; update/remove also carry `snap`, the entry as the user saw it. */
export function enqueue(state, op, opId) {
  if (targetsEntry(op)) {
    const add = state.queue.find((q) => q.action === 'add' && q.tmp === op.id);
    // The sheet has certainly never seen this add, so change it in place.
    if (add && (!add.sent || REJECTED.includes(add.failed?.code))) {
      const queue = op.action === 'remove'
        ? state.queue.filter((q) => q !== add)
        : state.queue.map((q) => (q === add ? { ...q, ...pick(op), monthId: op.monthId, opId, sent: false, failed: undefined } : q));
      return { ...state, queue };
    }
  }
  const full = { ...op, opId, ...(op.action === 'add' && { tmp: `tmp:${opId}` }) };
  return relink({ ...state, queue: [...state.queue, full] });
}

/** Next write to send. A write behind a rejected one on the same row waits for the user's answer. */
export function nextOp(queue) {
  const blocked = new Set();
  for (const op of queue) {
    const lock = op.action === 'setPaid' ? `${op.monthId}/plan:${op.label}` : rowKey(op.monthId, op.tmp ?? op.id);
    if (op.failed) blocked.add(lock);
    else if (!blocked.has(lock)) return op;
  }
  return null;
}

/** The request body for the API contract. */
export function toRequest(op) {
  const { action, opId, monthId } = op;
  const base = { action, opId, monthId };
  if (action === 'add') return { ...base, ...pick(op) };
  if (action === 'setPaid') return { ...base, row: op.row, expect: { label: op.label }, paid: op.paid, ...(!op.paid && op.remaining && { remaining: op.remaining }) };
  const target = { ...base, id: op.id, expect: { activity: op.snap.activity, amount: op.snap.amount, date: op.snap.date } };
  return action === 'update' ? { ...target, ...pick(op) } : target;
}

const change = (state, opId, patch) => ({ ...state, queue: state.queue.map((q) => (q.opId === opId ? { ...q, ...patch } : q)) });
export const markSent = (state, opId) => change(state, opId, { sent: true });

/** Folds the server's answer in. `go`: false = stop sending for now. */
export function settle(state, op, res) {
  if (res.ok) {
    const months = state.months.map((m) => (m.id === res.month.id ? res.month : m));
    return { state: relink({ months, queue: state.queue.filter((q) => q.opId !== op.opId) }), go: true };
  }
  const tries = (op.tries || 0) + (res.code === 'SERVER' ? 1 : 0);
  if (REJECTED.includes(res.code) || tries >= 3) {
    return { state: change(state, op.opId, { failed: { code: res.code, message: res.message }, tries: 0 }), go: true };
  }
  return { state: change(state, op.opId, { tries }), go: false };
}

/** The live entry a rejected edit is about: exact, same activity on the same day, or same row with only its date changed. */
export function liveTarget(state, op) {
  const entries = state.months.find((m) => m.id === op.monthId)?.entries || [];
  return entries.find((e) => e.id === op.id && same(e, op.snap)) || entries.find((e) => same(e, op.snap))
    || entries.find((e) => e.date === op.snap.date && e.activity.trim() === op.snap.activity.trim())
    || entries.find((e) => e.id === op.id && same({ ...e, date: op.snap.date }, op.snap));
}

/** Why an add that was refused cannot simply be tried again: its month tab is gone, or the sheet already has the entry. */
export function stuckAdd(months, op) {
  const alike = (e) => e.key === op.key && e.activity.trim().toLowerCase() === op.activity.trim().toLowerCase() && round2(e.amount) === round2(op.amount) && e.date === op.date;
  return { noTab: !months.some((m) => m.id === op.monthId), savedIn: months.find((m) => m.entries.some((e) => !e.pending && alike(e))) };
}

/** Retry after the user agreed. A clearly rejected write gets a new opId; an unclear one (SERVER) keeps it. */
export function retry(state, op, newId) {
  const patch = { failed: undefined };
  if (REJECTED.includes(op.failed.code)) Object.assign(patch, { opId: newId, sent: false });
  const live = targetsEntry(op) && liveTarget(state, op);
  if (live) Object.assign(patch, { id: live.id, snap: pick(live) });
  return change(state, op.opId, patch);
}

/** Drops a write and everything that was waiting on it. */
export function discard(state, op) {
  const id = op.tmp ?? op.id;
  return { ...state, queue: state.queue.filter((q) => q.opId !== op.opId && !(targetsEntry(q) && op.tmp && q.monthId === op.monthId && q.id === id)) };
}
