// The live catalogue: prices, stock and products added on the admin panel, from the backend (GET /api/products).
// Without a backend (NEXT_PUBLIC_PAYMENT_API empty, test mode) the site sells the six built-in products at their built-in
// prices, exactly as before.
//   built-in products (data/products.js): their price comes from the backend; a hidden one leaves the shop
//   added products: shown with their photo (they have no 3D scene) in the shop grid, the bag and the checkout
//   stock: how many more can be bought, at most the per-order limit; 0 shows "Sold out"
// The backend checks prices and stock again when the order is placed, so this is for showing, not for trusting.
import { thumbs } from '../../site/state.js';
import { PRODUCTS } from '../../data/products.js';
import { SHIPPING } from '../../data/shipping.js';

const API = (process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
const added = [];          // products added on the admin panel, in the shop's order
const stock = new Map();   // id -> how many can still be bought (capped at SHIPPING.maxQty)
const hidden = new Set();  // built-in products hidden on the admin panel
let loading = null;
let loaded = !API;         // whether the live catalogue has answered (or there is none to ask)

// any product the shop knows, built-in or added
const findProduct = id => PRODUCTS.find(p => p.id === id) || added.find(p => p.id === id) || null;

// what the shop sells now: the built-in products that are not hidden, then the added ones
const shopProducts = () => [...PRODUCTS.filter(p => !hidden.has(p.id)), ...added];

// how many of a product can be in the bag (the per-order limit, unless fewer are left)
const canBuy = id => Math.min(SHIPPING.maxQty, stock.get(id) ?? SHIPPING.maxQty);
const isSoldOut = id => hidden.has(id) || stock.get(id) === 0;

// Whether a product in the bag can be bought:
//   'ok'          on sale
//   'sold_out'    still sold, but none left right now
//   'gone'        removed or hidden on the admin panel (or unknown once the catalogue has loaded)
//   'checking'    not known yet: the live catalogue has not answered
function availability(id){
  const p = findProduct(id);
  if (!p) return loaded ? 'gone' : 'checking';
  if (hidden.has(id)) return 'gone';
  if (stock.get(id) === 0) return 'sold_out';
  return 'ok';
}

// a backend product in the shape the website's own products have
function asShopProduct(p, i){
  return {
    id:p.id, no:String(PRODUCTS.length + i + 1).padStart(2, '0'), short:p.short, name:p.name, cat:p.category, tag:p.tag,
    price:p.price, size:p.size, desc:p.description, ing:p.ingredients, dosage:p.directions, added:true,
    image:p.imageVersion ? `${API}/products/${encodeURIComponent(p.id)}/image?v=${p.imageVersion}` : null
  };
}

function apply(products){
  const live = new Map(products.map(p => [p.id, p]));
  hidden.clear(); stock.clear(); added.length = 0;
  for (const p of PRODUCTS){
    const l = live.get(p.id);
    if (l) p.price = l.price; else hidden.add(p.id);
  }
  for (const l of products){
    stock.set(l.id, l.available);
    if (PRODUCTS.some(p => p.id === l.id)) continue;
    const p = asShopProduct(l, added.length);
    added.push(p);
    if (p.image) thumbs[p.id] = p.image; // the bag, the mini bag and the checkout show it like any product shot
  }
}

// asks the backend once per page; fires "tl:catalogue" when the shop has changed. Never throws: the built-in
// catalogue stays when the backend cannot be reached.
function loadCatalogue(){
  if (!API) return Promise.resolve(false);
  loading ||= (async () => {
    try {
      const res = await fetch(`${API}/products`, { cache:'no-store' });
      if (!res.ok) return false;
      apply((await res.json()).products || []);
      return true;
    } catch(e){ return false; }
    finally {
      // answered or not, stop "checking": the bag then shows what it can (the backend re-checks every order anyway)
      loaded = true;
      document.dispatchEvent(new CustomEvent('tl:catalogue'));
    }
  })();
  return loading;
}

// asks the backend again (at most every 15 seconds), so the bag shows "Out of stock" for a product that sold out since
// the page opened: called when the bag opens and when the checkout closes
let lastFresh = 0;
function refreshCatalogue(){
  if (!API || !loaded || Date.now() - lastFresh < 15e3) return loading || Promise.resolve(false);
  lastFresh = Date.now();
  loading = null;
  return loadCatalogue();
}

export { findProduct, shopProducts, canBuy, isSoldOut, availability, loadCatalogue, refreshCatalogue };
