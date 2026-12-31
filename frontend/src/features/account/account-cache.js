// The signed-in customer's orders and notifications, loaded once and shared by every account page. A page shows what
// is already here straight away and refreshes it in the background, so moving between the tabs never waits.
// Kept in memory only, and emptied as soon as a different customer (or nobody) is logged in.
//   useAccountData(key)      { data, error }   key: 'orders' | 'notifications'; data is null until it has loaded
//   refresh(key, maxAge)     loads it again; with maxAge (ms) only when what we have is older than that
//   putOrder(order)          an order that changed (cancelled, reviewed, ...): updates it in the list
//                            (changed = false: it was only read again)
//   putNotifications(data)   the answer to marking them all as read
//   cachedOrder(ref)         that order from the list, or null
//   keepSame(old, next)      next, reusing every part of old that did not change
import { useSyncExternalStore } from 'react';
import { account, onUser } from './account-state.js';

const EMPTY = { data: null, error: '' };
const LOAD = { orders: () => account.orders(), notifications: () => account.notifications() };
const newSlot = () => ({ state: EMPTY, at: 0, loading: null });
const slots = { orders: newSlot(), notifications: newSlot() };
const listeners = new Set();

function setState(slot, state) {
  slot.state = state;
  listeners.forEach((fn) => fn());
}

// An answer that matches what is on screen keeps the same objects, so a background refresh never redraws a card or
// resets a form the customer is filling in.
export function keepSame(old, next) {
  if (Object.is(old, next)) return old;
  if (!old || !next || typeof old !== 'object' || typeof next !== 'object' || Array.isArray(old) !== Array.isArray(next)) return next;
  const keys = Object.keys(next);
  const out = Array.isArray(next) ? [] : {};
  let same = keys.length === Object.keys(old).length;
  for (const k of keys) {
    out[k] = keepSame(old[k], next[k]);
    if (!(k in old) || out[k] !== old[k]) same = false;
  }
  return same ? old : out;
}

export function refresh(key, maxAge = 0) {
  const slot = slots[key];
  if (maxAge && slot.loading) return slot.loading;
  if (maxAge && slot.at && Date.now() - slot.at < maxAge) return Promise.resolve();
  if (slot.state.error) setState(slot, EMPTY);
  // only the newest request may write: an older answer arriving late is dropped
  const run = LOAD[key]().then(
    (data) => {
      if (slot.loading !== run) return;
      slot.loading = null;
      slot.at = Date.now();
      setState(slot, { data: keepSame(slot.state.data, data), error: '' });
    },
    (err) => {
      if (slot.loading !== run) return;
      slot.loading = null;
      slot.at = 0;
      // a failed background refresh keeps what is on screen, unless the login has ended
      if (!slot.state.data || err.code === 'auth') setState(slot, { data: null, error: err.message });
    }
  );
  slot.loading = run;
  return run;
}

export function putOrder(order, changed = true) {
  const slot = slots.orders;
  if (!order) return;
  if (slot.state.data) {
    setState(slot, { data: slot.state.data.map((o) => (o.ref === order.ref ? keepSame(o, order) : o)), error: '' });
  }
  if (changed && slot.loading) refresh('orders');   // the request on its way may still carry the order as it was
}

export function putNotifications(data) {
  const slot = slots.notifications;
  slot.loading = null;
  slot.at = Date.now();
  setState(slot, { data, error: '' });
}

export const cachedOrder = (ref) => slots.orders.state.data?.find((o) => o.ref === ref) || null;

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export function useAccountData(key) {
  return useSyncExternalStore(subscribe, () => slots[key].state, () => EMPTY);
}

let owner = null;
onUser((user) => {
  const id = user?.id ?? null;
  if (id === owner) return;
  owner = id;
  Object.values(slots).forEach((slot) => {
    slot.loading = null;
    slot.at = 0;
    setState(slot, EMPTY);
  });
});

// a new order was placed (anywhere on the site)
if (typeof document !== 'undefined') {
  document.addEventListener('tl:ordered', () => {
    if (owner === null) return;
    refresh('orders');
    refresh('notifications');
  });
}
