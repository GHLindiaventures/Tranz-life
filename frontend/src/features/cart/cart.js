// Bag drawer: add, change quantity, subtotal, checkout. setQty is the one quantity rule for the drawer, the mini bag bar
// and the checkout's order summary.
import { cart, thumbs } from '../../app/state.js';
import { toast } from '../../components/toast.js';
import { SHIPPING } from '../../data/shipping.js';
import { availability, canBuy, findProduct, isSoldOut, refreshCatalogue } from '../products/catalogue.js';
import { currentUser, loginMode, ready } from '../account/account-state.js';
import { requireLogin } from '../account/login-dialog.js';
import { openCheckout } from '../checkout/checkout.js';
import { initMiniBag, syncMiniBag } from './mini-bag.js';
import { $ } from '../../utils/dom.js';
import { inr } from '../../utils/format.js';
import { esc } from '../../utils/html.js';

<<<<<<< HEAD
=======
const CART_KEY = 'tl.cart';
// the name each bag product had when it was added, so a product removed from the shop since can still be named
const names = new Map();
const nameOf = id => findProduct(id)?.name || names.get(id) || 'This product';

function saveCart(){
  try {
    if (cart.size) localStorage.setItem(CART_KEY, JSON.stringify([...cart].map(([id, qty]) => [id, qty, nameOf(id)])));
    else localStorage.removeItem(CART_KEY);
  } catch(e){}
}

function loadSavedCart(){
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    if (!Array.isArray(raw)) return;
    for (const entry of raw){
      const [id, qty, name] = Array.isArray(entry) ? entry : [];
      if (typeof id === 'string' && Number.isInteger(qty) && qty > 0){
        cart.set(id, qty);
        if (typeof name === 'string' && name) names.set(id, name.slice(0, 120));
      }
    }
  } catch(e){}
}

// Splits the bag into what can be bought now and what cannot (Flipkart keeps both in the bag and says why).
//   buyable: [{ id, qty, p, over }]  over: how many more are in the bag than are left (0 normally)
//   unavailable: [{ id, qty, why }]  why: 'gone' | 'sold_out' | 'checking'
function bagLines(){
  const buyable = [], unavailable = [];
  for (const [id, qty] of cart){
    const why = availability(id);
    if (why === 'ok'){
      const p = findProduct(id);
      buyable.push({ id, qty, p, over:Math.max(0, qty - canBuy(id)) });
    } else unavailable.push({ id, qty, why });
  }
  return { buyable, unavailable };
}

const WHY_TEXT = { gone:'No longer available', sold_out:'Out of stock', checking:'Checking availability…' };

>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
// the message when the bag already has as many of a product as can be bought (the per-order limit, or the stock left)
function tooMany(p){
  const n = canBuy(p.id);
  return n < SHIPPING.maxQty ? `Only ${n} of ${p.name} left` : `You can order up to ${SHIPPING.maxQty} of ${p.name}`;
}

// redraws the bag drawer, the bag count and the mini bag bar (addedId: the product just added)
function renderCart(addedId){
<<<<<<< HEAD
  const list = $('#dList'); let total = 0, count = 0;
  if (!cart.size){ list.innerHTML = '<p class="d-empty">Your bag is empty. Add a product to get started.</p>'; }
  else list.innerHTML = [...cart].map(([id, q]) => { const p = findProduct(id); if (!p){ cart.delete(id); return ''; } total += p.price*q; count += q;
    return `<div class="d-item">${thumbs[id] ? `<img src="${esc(thumbs[id])}" alt="">` : '<div></div>'}<div><b>${esc(p.name)}</b><small>${inr(p.price)}</small></div><div class="qty"><button data-id="${id}" data-d="-1" aria-label="Remove one">−</button>${q}<button data-id="${id}" data-d="1" aria-label="Add one">+</button></div></div>`; }).join('');
=======
  saveCart();
  const list = $('#dList');
  const { buyable, unavailable } = bagLines();
  const total = buyable.reduce((s, l) => s + l.p.price * l.qty, 0);
  const count = [...cart.values()].reduce((n, q) => n + q, 0);
  const thumb = id => thumbs[id] ? `<img src="${esc(thumbs[id])}" alt="">` : '<div></div>';
  if (!cart.size){ list.innerHTML = '<p class="d-empty">Your bag is empty. Add a product to get started.</p>'; }
  else list.innerHTML = buyable.map(({ id, qty, p, over }) =>
    `<div class="d-item">${thumb(id)}<div><b>${esc(p.name)}</b><small>${inr(p.price)}</small>${over ? `<span class="d-warn">Only ${canBuy(id)} left. Reduce the quantity to check out.</span>` : ''}</div><div class="qty"><button data-id="${esc(id)}" data-d="-1" aria-label="Remove one">−</button>${qty}<button data-id="${esc(id)}" data-d="1" aria-label="Add one">+</button></div></div>`).join('')
    + unavailable.map(({ id, qty, why }) =>
    `<div class="d-item d-off">${thumb(id)}<div><b>${esc(nameOf(id))}</b><span class="d-warn${why === 'checking' ? ' wait' : ''}">${WHY_TEXT[why]}</span><small>Qty ${qty} · not counted in the total</small></div>${why === 'checking' ? '<span></span>' : `<button class="d-remove" type="button" data-remove="${esc(id)}" aria-label="Remove ${esc(nameOf(id))} from the bag">Remove</button>`}</div>`).join('');
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
  $('#dTotal').textContent = inr(total);
  const c = $('#bagCount'); c.textContent = count; c.classList.toggle('has', count > 0);
  syncMiniBag(addedId);
}

// adds one, bumps the bag icon and flashes the product on the mini bag bar (features/cart/mini-bag.js)
function addToCart(id, btn){
  const p = findProduct(id);
  if (!p) return;
  if (isSoldOut(id)) return toast(`Sorry, ${p.name} is sold out`);
  if ((cart.get(id) || 0) >= canBuy(id)) return toast(tooMany(p));
  names.set(id, p.name);
  cart.set(id, (cart.get(id) || 0) + 1); renderCart(id);
  const bag = $('#bagBtn'); bag.classList.remove('bump'); void bag.offsetWidth; bag.classList.add('bump');
  if (btn && btn.classList.contains('add')){
    // keep the button's own markup (its + icon) to put back, even after quick repeat clicks
    btn.dataset.label ??= btn.innerHTML;
    btn.classList.add('ok'); btn.textContent = 'Added ✓';
    clearTimeout(btn._added);
    btn._added = setTimeout(() => { btn.classList.remove('ok'); btn.innerHTML = btn.dataset.label; }, 1400);
  }
  // a logged-out customer is asked to log in (features/account/account-menu.js)
  document.dispatchEvent(new CustomEvent('tl:added', { detail:{ id } }));
}

// sets a product's quantity in the bag (0 or less removes it) and redraws; the one rule used by the bag drawer, the mini bag
// bar's − / + and the checkout's order summary. Returns false (with a message) above the per-product limit.
function setQty(id, n){
  // lowering is always allowed (even past "only 2 left"); raising only up to what can be bought
  if (n > canBuy(id) && n > (cart.get(id) || 0)){ const p = findProduct(id); if (p) toast(tooMany(p)); return false; }
  if (n <= 0) cart.delete(id); else cart.set(id, n);
  renderCart();
  return true;
}

function openBag(open){
  if (open) refreshCatalogue();   // fresh stock: anything that sold out meanwhile shows "Out of stock"
  $('#drawer').classList.toggle('open', open); $('#scrim').classList.toggle('open', open); $('#drawer').setAttribute('aria-hidden', !open);
}

// Checking out needs a login: the order belongs to the customer's account and goes to their address. A logged-out
// customer is asked to log in first, then the checkout opens; closing the login window leaves the bag as it was.
const LOGIN_REASON = 'Log in to check out. Your order is saved in your account, delivered to your address, and you can follow it in My Orders.';
<<<<<<< HEAD
async function startCheckout(){
  if (!cart.size) return toast('Your bag is empty');
  openBag(false);
  await ready;
  if (!currentUser() && !loginMode()) return toast('Checkout is not available right now. Please try again later.');
  if (!await requireLogin(LOGIN_REASON)) return toast('Log in to check out. Your bag is saved.');
  const problem = openCheckout([...cart].map(([id, qty]) => ({ id, qty })));
  if (problem) toast(problem);
=======
async function beginCheckout(bagLines, { temporary = false, deniedToast = '' } = {}){
  if (!bagLines?.length) return false;
  openBag(false);
  await ready;
  if (!currentUser() && !loginMode()){
    toast('Checkout is not available right now. Please try again later.');
    return false;
  }
  if (!await requireLogin(LOGIN_REASON)){
    if (deniedToast) toast(deniedToast);
    return false;
  }
  const problem = openCheckout(bagLines, { temporary });
  if (problem){ toast(problem); return false; }
  return true;
}

// checks out only what can be bought now; unavailable items stay in the bag, marked, until the customer removes them
async function startCheckout(){
  if (!cart.size) return toast('Your bag is empty');
  const { buyable, unavailable } = bagLines();
  if (!buyable.length){
    openBag(true);
    return toast(unavailable.some(l => l.why === 'checking')
      ? 'Checking what is in stock. Please try again in a moment.'
      : 'The items in your bag are not available right now.');
  }
  const over = buyable.find(l => l.over);
  if (over){
    openBag(true);
    return toast(`Only ${canBuy(over.id)} of ${over.p.name} left. Reduce the quantity to check out.`);
  }
  if (unavailable.length) toast(unavailable.length === 1
    ? '1 item is not available. It stays in your bag.'
    : `${unavailable.length} items are not available. They stay in your bag.`);
  await beginCheckout(buyable.map(({ id, qty }) => ({ id, qty })), { deniedToast:'Log in to check out. Your bag is saved.' });
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
}

// wires the bag drawer, quantity buttons and checkout (features/checkout); a placed order empties the bag
function initCart(){
  document.addEventListener('click', e => {
    const a = e.target.closest('.add, .mini-add'); if (a && a.dataset.id) addToCart(a.dataset.id, a);
    const q = e.target.closest('.qty button');
    if (q) setQty(q.dataset.id, (cart.get(q.dataset.id) || 0) + +q.dataset.d);
    const rm = e.target.closest('[data-remove]');
    if (rm){ cart.delete(rm.dataset.remove); names.delete(rm.dataset.remove); renderCart(); }
  });
  $('#bagBtn').addEventListener('click', () => openBag(true));
  $('#closeBag').addEventListener('click', () => openBag(false));
  $('#scrim').addEventListener('click', () => openBag(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') openBag(false); });
  $('#checkout').addEventListener('click', startCheckout);
<<<<<<< HEAD
  initMiniBag({ viewBag:() => { openBag(true); $('#closeBag').focus({ preventScroll:true }); }, checkout:startCheckout, setQty });
  // quantities changed in the checkout's order summary: the bag follows
  document.addEventListener('tl:qty', e => setQty(e.detail.id, e.detail.qty));
  document.addEventListener('tl:ordered', () => { cart.clear(); renderCart(); });
=======
  initMiniBag({ viewBag:() => { openBag(true); $('#closeBag').focus({ preventScroll:true }); }, checkout:startCheckout, setQty, lines:bagLines });
  // quantities changed in the checkout's order summary: the bag follows (ignored for temporary Buy Again checkouts)
  document.addEventListener('tl:qty', e => { if (!e.detail?.temporary) setQty(e.detail.id, e.detail.qty); });
  // the live catalogue arrived: redraw, marking anything removed or sold out since it was added (kept, not dropped)
  document.addEventListener('tl:catalogue', () => renderCart());
  // an order was placed from the bag: what was bought leaves it; unavailable items stay, still marked
  document.addEventListener('tl:ordered', e => {
    if (e.detail?.temporary) return;
    for (const { id } of bagLines().buyable) cart.delete(id);
    renderCart();
  });
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
}

export { renderCart, initCart };
