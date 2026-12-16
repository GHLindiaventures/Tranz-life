// SSR-safe checkout store connecting cart/reorder actions to <CheckoutDialog />.
import { priceOrder } from '../../utils/order.js';
import { shopProducts } from '../products/catalogue.js';

const EMPTY_SNAPSHOT = { isOpen: false, lines: [], temporary: false, sessionId: 0 };

let seq = 0;
let state = EMPTY_SNAPSHOT;
const listeners = new Set();

function emit(next) {
  state = next;
  listeners.forEach((fn) => fn());
}

/** Validates bag lines and requests opening the React checkout dialog. Returns an error message string or null. */
export function openCheckout(bagLines, { temporary = false } = {}) {
  try {
    priceOrder(bagLines, shopProducts());
  } catch (err) {
    return err.message;
  }
  emit({
    isOpen: true,
    lines: bagLines.map((l) => ({ id: l.id, qty: l.qty })),
    temporary: !!temporary,
    sessionId: ++seq
  });
  return null;
}

/** Marks checkout closed in the store after the dialog closes or unmounts. */
export function markCheckoutClosed() {
  if (!state.isOpen) return;
  emit({ ...state, isOpen: false });
}

export function subscribeCheckout(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getCheckoutSnapshot() {
  return state;
}

export function getCheckoutServerSnapshot() {
  return EMPTY_SNAPSHOT;
}
