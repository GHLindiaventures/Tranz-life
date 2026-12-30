// SSR-safe store connecting "View design" triggers to <LightboxModal />.
import { DESIGNS } from '../../features/products/product-images.js';
import { PRODUCTS } from '../../data/products.js';

const EMPTY_SNAPSHOT = Object.freeze({
  isOpen: false,
  productId: null,
  trigger: null,
  sessionId: 0
});

let seq = 0;
let state = EMPTY_SNAPSHOT;
const listeners = new Set();

function emit(next) {
  state = next;
  listeners.forEach((fn) => fn());
}

/** Opens the packaging design lightbox for a product id. */
export function openLightbox(productId, trigger = null) {
  const product = PRODUCTS.find((item) => item.id === productId);
  if (!product || !DESIGNS[productId]) return false;
  emit({
    isOpen: true,
    productId,
    trigger: trigger || (typeof document !== 'undefined' ? document.activeElement : null),
    sessionId: ++seq
  });
  return true;
}

/** Closes the active packaging design lightbox. */
export function closeLightbox() {
  if (!state.isOpen) return;
  emit({ ...state, isOpen: false });
}

export function subscribeLightbox(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getLightboxSnapshot() {
  return state;
}

export function getLightboxServerSnapshot() {
  return EMPTY_SNAPSHOT;
}
