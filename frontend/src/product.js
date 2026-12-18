// TranzLife Biosciences - product pages.
//   /products            every product
//   /products/<product>  one product: its photo, price, what is in it, how to use it, questions and answers
// The backend (modules/seo) sends these pages already filled in from the live catalogue, so search engines and AI
// assistants can read them without running this file. Here the page only comes alive: "Add to bag", the bag, and the
// "Sold out" state when stock runs out after the page was sent. Without a backend page (npm run dev:web), this file draws
// the page itself from the built-in catalogue; the markup comes from seo/views.js, the same code the backend uses.
import { thumbs } from './app/state.js';
import { SHOTS } from './features/products/product-images.js';
import { initCart, renderCart } from './features/cart/cart.js';
import { isSoldOut, loadCatalogue, shopProducts } from './features/products/catalogue.js';
import { fromBuiltIn, productView } from './seo/catalog.js';
import { FACTS } from './seo/site.js';
import { productIdFromSlug, productRedirect } from './seo/slugs.js';
import { coverOf, productPageMain, productProblemMain, productsIndexMain } from './seo/views.js';

const root = document.getElementById('product');
const API = (import.meta.env.VITE_PAYMENT_API || '').trim().replace(/\/+$/, '');

const addressSlug = () => {
  const m = /^\/products\/([^/]+)\/?$/.exec(location.pathname);
  return m ? decodeURIComponent(m[1]) : '';
};

// the stories about a product (or the newest ones), for the end of its page
async function relatedStories(id){
  if (!API) return [];
  try {
    const res = await fetch(`${API}/stories`, { cache:'no-cache' });
    if (!res.ok) return [];
    const stories = ((await res.json()).stories || []).map(s => ({ ...s, cover:coverOf(s, API) }));
    const own = stories.filter(s => s.productId === id);
    return (own.length ? own : stories).slice(0, 3);
  } catch (e){ return []; }
}

const setTitle = text => { if (!root.dataset.ssr) document.title = text; };

// no page from the backend: draw it from the catalogue
async function draw(){
  await loadCatalogue();
  const products = shopProducts().map(p => productView({ ...fromBuiltIn(p), soldOut:isSoldOut(p.id) }, API));
  const slug = addressSlug();
  if (!slug){
    setTitle('Products | TranzLife Biosciences');
    root.innerHTML = productsIndexMain({ products, disclaimer:FACTS.disclaimer });
    return;
  }
  const ids = products.map(p => p.id);
  const moved = productRedirect(slug, ids);
  if (moved) history.replaceState(null, '', moved);
  const id = productIdFromSlug(slug, ids) || (moved ? slug : null);
  const p = products.find(x => x.id === id);
  if (!p){
    setTitle('Product not found | TranzLife Biosciences');
    root.innerHTML = productProblemMain();
    return;
  }
  setTitle(`${p.name} | TranzLife Biosciences`);
  root.innerHTML = productPageMain({ product:p, related:await relatedStories(p.id), disclaimer:FACTS.disclaimer });
}

// the stock may have changed since the page was sent: a product that sold out says so
function syncStock(){
  for (const btn of root.querySelectorAll('.pd-add[data-id]')){
    if (!isSoldOut(btn.dataset.id)) continue;
    btn.disabled = true;
    btn.classList.remove('add');
    btn.innerHTML = '<i aria-hidden="true">×</i>Sold out right now';
  }
  const stock = root.querySelector('[data-stock]');
  const add = root.querySelector('.pd-buy .pd-add');
  if (stock && add?.disabled){ stock.textContent = 'Sold out right now'; stock.className = 'pd-stock out'; }
}

document.addEventListener('tl:catalogue', syncStock);

// the bag, as on the shop: "Add to bag" fills the same bag drawer
try {
  Object.assign(thumbs, SHOTS);
  initCart();
  renderCart();
  loadCatalogue().then(changed => { if (changed) renderCart(); syncStock(); });
} catch (e) { console.warn('Bag unavailable:', e); }

if (!root.dataset.ssr) draw().catch(() => { root.innerHTML = productProblemMain('Products could not be loaded right now. Please try again.'); });
else syncStock();
