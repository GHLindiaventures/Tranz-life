// Bag state & controller: add, change quantity, subtotal, and checkout trigger.
// setQty is the one quantity rule shared by the drawer, the mini bag bar, and the checkout's order summary.
import { cart, thumbs } from '../../site/state.js';
import { toast } from '../../components/ui/toast.js';
import { SHIPPING } from '../../data/shipping.js';
import { availability, canBuy, findProduct, isSoldOut, refreshCatalogue } from '../products/catalogue.js';
import { inr } from '../../utils/format.js';

const CART_KEY = 'tl.cart';
const LOGIN_REASON =
  'Log in to check out. Your order is saved in your account, delivered to your address, and you can follow it in My Orders.';

const WHY_TEXT = {
  gone: 'No longer available',
  sold_out: 'Out of stock',
  checking: 'Checking availability…'
};

// The name each bag product had when it was added, so a product removed from the shop since can still be named.
const names = new Map();
const nameOf = (id) => findProduct(id)?.name || names.get(id) || 'This product';

const EMPTY_SNAPSHOT = Object.freeze({
  buyable: [],
  unavailable: [],
  total: 0,
  count: 0,
  bagOpen: false,
  lastAdded: null,
  version: 0
});

let booted = false;
let bagOpen = false;
let version = 0;
let addedSeq = 0;
let lastAdded = null;
let snapshot = EMPTY_SNAPSHOT;
const listeners = new Set();

function emit() {
  listeners.forEach((fn) => fn());
}

function saveCart() {
  try {
    if (cart.size) {
      localStorage.setItem(CART_KEY, JSON.stringify([...cart].map(([id, qty]) => [id, qty, nameOf(id)])));
    } else {
      localStorage.removeItem(CART_KEY);
    }
  } catch {}
}

function loadSavedCart() {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    if (!Array.isArray(raw)) return;
    for (const entry of raw) {
      const [id, qty, name] = Array.isArray(entry) ? entry : [];
      if (typeof id === 'string' && Number.isInteger(qty) && qty > 0) {
        cart.set(id, qty);
        if (typeof name === 'string' && name) names.set(id, name.slice(0, 120));
      }
    }
  } catch {}
}

// Splits the bag into what can be bought now and what cannot.
function bagLines() {
  const buyable = [];
  const unavailable = [];
  for (const [id, qty] of cart) {
    const why = availability(id);
    if (why === 'ok') {
      const p = findProduct(id);
      const maxCanBuy = canBuy(id);
      buyable.push({ id, qty, p, maxCanBuy, over: Math.max(0, qty - maxCanBuy), thumb: thumbs[id] || '' });
    } else {
      unavailable.push({ id, qty, why, name: nameOf(id), thumb: thumbs[id] || '', whyText: WHY_TEXT[why] || '' });
    }
  }
  return { buyable, unavailable };
}

function tooMany(p) {
  const n = canBuy(p.id);
  return n < SHIPPING.maxQty
    ? `Only ${n} of ${p.name} left`
    : `You can order up to ${SHIPPING.maxQty} of ${p.name}`;
}

function rebuildSnapshot(addedId) {
  const { buyable, unavailable } = bagLines();
  const total = buyable.reduce((s, l) => s + l.p.price * l.qty, 0);
  const count = [...cart.values()].reduce((n, q) => n + q, 0);
  if (addedId) {
    lastAdded = { id: addedId, seq: ++addedSeq };
  }
  snapshot = {
    buyable,
    unavailable,
    total,
    count,
    bagOpen,
    lastAdded,
    version: ++version
  };
  emit();
}

// Redraws the bag drawer, the bag count and the mini bag bar (`addedId`: the product just added).
function renderCart(addedId) {
  saveCart();
  rebuildSnapshot(addedId);
}

// Adds one item, updates the reactive cart store (bag badge, mini bag bar), and notifies listeners.
function addToCart(id) {
  const p = findProduct(id);
  if (!p) return { ok: false, message: 'Product not found.' };
  if (isSoldOut(id)) {
    const msg = `Sorry, ${p.name} is sold out`;
    toast(msg);
    return { ok: false, message: msg };
  }
  if ((cart.get(id) || 0) >= canBuy(id)) {
    const msg = tooMany(p);
    toast(msg);
    return { ok: false, message: msg };
  }
  names.set(id, p.name);
  cart.set(id, (cart.get(id) || 0) + 1);
  renderCart(id);
  if (typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent('tl:added', { detail: { id } }));
  }
  return { ok: true, qty: cart.get(id) };
}

// Sets a product's quantity in the bag (0 or less removes it) and syncs the store.
function setQty(id, n) {
  if (n > canBuy(id) && n > (cart.get(id) || 0)) {
    const p = findProduct(id);
    if (p) toast(tooMany(p));
    return false;
  }
  if (n <= 0) cart.delete(id);
  else cart.set(id, n);
  renderCart();
  return true;
}

function removeFromBag(id) {
  cart.delete(id);
  names.delete(id);
  renderCart();
}

function openBag(open) {
  if (open) refreshCatalogue();
  if (bagOpen === !!open) return;
  bagOpen = !!open;
  rebuildSnapshot();
}

// Checking out needs a login: the order belongs to the customer's account and goes to their address.
async function beginCheckout(lines, { temporary = false, deniedToast = '' } = {}) {
  if (!lines?.length) return false;
  openBag(false);
  const [{ currentUser, loginMode, ready }, { requireLogin }, { openCheckout }] = await Promise.all([
    import('../account/account-state.js'),
    import('../account/login-dialog.js'),
    import('../checkout/checkout-store.js')
  ]);
  await ready;
  if (!currentUser() && !loginMode()) {
    toast('Checkout is not available right now. Please try again later.');
    return false;
  }
  if (!(await requireLogin(LOGIN_REASON))) {
    if (deniedToast) toast(deniedToast);
    return false;
  }
  const problem = openCheckout(lines, { temporary });
  if (problem) {
    toast(problem);
    return false;
  }
  return true;
}

// Checks out only what can be bought now; unavailable items stay in the bag, marked, until removed.
async function startCheckout() {
  if (!cart.size) return toast('Your bag is empty');
  const { buyable, unavailable } = bagLines();
  if (!buyable.length) {
    openBag(true);
    return toast(
      unavailable.some((l) => l.why === 'checking')
        ? 'Checking what is in stock. Please try again in a moment.'
        : 'The items in your bag are not available right now.'
    );
  }
  const over = buyable.find((l) => l.over);
  if (over) {
    openBag(true);
    return toast(`Only ${canBuy(over.id)} of ${over.p.name} left. Reduce the quantity to check out.`);
  }
  if (unavailable.length) {
    toast(
      unavailable.length === 1
        ? '1 item is not available. It stays in your bag.'
        : `${unavailable.length} items are not available. They stay in your bag.`
    );
  }
  await beginCheckout(
    buyable.map(({ id, qty }) => ({ id, qty })),
    { deniedToast: 'Log in to check out. Your bag is saved.' }
  );
}

// Wires persisted bag load, Escape to close the drawer, and catalogue/order sync events once.
function initCart() {
  if (booted || typeof document === 'undefined') return;
  booted = true;
  loadSavedCart();
  rebuildSnapshot();

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bagOpen) openBag(false);
  });
  document.addEventListener('tl:qty', (e) => {
    if (!e.detail?.temporary) setQty(e.detail.id, e.detail.qty);
  });
  document.addEventListener('tl:catalogue', () => renderCart());
  document.addEventListener('tl:ordered', (e) => {
    if (e.detail?.temporary) return;
    for (const { id } of bagLines().buyable) cart.delete(id);
    renderCart();
  });
}

function subscribeCart(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getCartSnapshot() {
  return snapshot;
}

function getCartServerSnapshot() {
  return EMPTY_SNAPSHOT;
}

export {
  renderCart,
  initCart,
  openBag,
  beginCheckout,
  startCheckout,
  addToCart,
  setQty,
  removeFromBag,
  loadSavedCart,
  bagLines,
  subscribeCart,
  getCartSnapshot,
  getCartServerSnapshot,
  inr
};
