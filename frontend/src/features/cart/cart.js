// Bag drawer: add, change quantity, subtotal, checkout. setQty is the one quantity rule for the drawer, the mini bag bar
// and the checkout's order summary.
import { cart, thumbs } from '../../app/state.js';
import { toast } from '../../components/toast.js';
import { SHIPPING } from '../../data/shipping.js';
import { canBuy, findProduct, isSoldOut } from '../products/catalogue.js';
import { currentUser, loginMode, ready } from '../account/account-state.js';
import { requireLogin } from '../account/login-dialog.js';
import { openCheckout } from '../checkout/checkout.js';
import { initMiniBag, syncMiniBag } from './mini-bag.js';
import { $ } from '../../utils/dom.js';
import { inr } from '../../utils/format.js';
import { esc } from '../../utils/html.js';

const CART_KEY = 'tl.cart';

function saveCart(){
  try {
    if (cart.size) localStorage.setItem(CART_KEY, JSON.stringify([...cart]));
    else localStorage.removeItem(CART_KEY);
  } catch(e){}
}

function loadSavedCart(){
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    if (!Array.isArray(raw)) return;
    for (const entry of raw){
      const [id, qty] = Array.isArray(entry) ? entry : [];
      if (typeof id === 'string' && Number.isInteger(qty) && qty > 0) cart.set(id, qty);
    }
  } catch(e){}
}

// the message when the bag already has as many of a product as can be bought (the per-order limit, or the stock left)
function tooMany(p){
  const n = canBuy(p.id);
  return n < SHIPPING.maxQty ? `Only ${n} of ${p.name} left` : `You can order up to ${SHIPPING.maxQty} of ${p.name}`;
}

// redraws the bag drawer, the bag count and the mini bag bar (addedId: the product just added)
function renderCart(addedId){
  saveCart();
  const list = $('#dList'); let total = 0, count = 0;
  if (!cart.size){ list.innerHTML = '<p class="d-empty">Your bag is empty. Add a product to get started.</p>'; }
  else list.innerHTML = [...cart].map(([id, q]) => { const p = findProduct(id); if (!p) return ''; total += p.price*q; count += q;
    return `<div class="d-item">${thumbs[id] ? `<img src="${esc(thumbs[id])}" alt="">` : '<div></div>'}<div><b>${esc(p.name)}</b><small>${inr(p.price)}</small></div><div class="qty"><button data-id="${id}" data-d="-1" aria-label="Remove one">−</button>${q}<button data-id="${id}" data-d="1" aria-label="Add one">+</button></div></div>`; }).join('');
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
  if (n > canBuy(id)){ toast(tooMany(findProduct(id))); return false; }
  if (n <= 0) cart.delete(id); else cart.set(id, n);
  renderCart();
  return true;
}

function openBag(open){
  $('#drawer').classList.toggle('open', open); $('#scrim').classList.toggle('open', open); $('#drawer').setAttribute('aria-hidden', !open);
}

// Checking out needs a login: the order belongs to the customer's account and goes to their address. A logged-out
// customer is asked to log in first, then the checkout opens; closing the login window leaves the bag as it was.
const LOGIN_REASON = 'Log in to check out. Your order is saved in your account, delivered to your address, and you can follow it in My Orders.';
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

async function startCheckout(){
  if (!cart.size) return toast('Your bag is empty');
  await beginCheckout([...cart].map(([id, qty]) => ({ id, qty })), { deniedToast:'Log in to check out. Your bag is saved.' });
}

// wires the bag drawer, quantity buttons and checkout (features/checkout); a placed order empties the bag unless it was a temporary Buy Again checkout
function initCart(){
  loadSavedCart();
  document.addEventListener('click', e => {
    const a = e.target.closest('.add, .mini-add'); if (a && a.dataset.id) addToCart(a.dataset.id, a);
    const q = e.target.closest('.qty button');
    if (q) setQty(q.dataset.id, (cart.get(q.dataset.id) || 0) + +q.dataset.d);
  });
  $('#bagBtn').addEventListener('click', () => openBag(true));
  $('#closeBag').addEventListener('click', () => openBag(false));
  $('#scrim').addEventListener('click', () => openBag(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') openBag(false); });
  $('#checkout').addEventListener('click', startCheckout);
  initMiniBag({ viewBag:() => { openBag(true); $('#closeBag').focus({ preventScroll:true }); }, checkout:startCheckout, setQty });
  // quantities changed in the checkout's order summary: the bag follows (ignored for temporary Buy Again checkouts)
  document.addEventListener('tl:qty', e => { if (!e.detail?.temporary) setQty(e.detail.id, e.detail.qty); });
  document.addEventListener('tl:catalogue', () => {
    for (const id of [...cart.keys()]) if (!findProduct(id)) cart.delete(id);
    renderCart();
  });
  document.addEventListener('tl:ordered', e => { if (!e.detail?.temporary){ cart.clear(); renderCart(); } });
}

export { renderCart, initCart, openBag, beginCheckout };
