// The Stories and Products pages (Naveen's src/stories.js and src/product.js, on Next.js).
//   /stories                       the list of stories          /products            every product
//   /stories?category=<category>   the list, one category       /products/<product>  one product
//   /stories/<story>               a single story
// The backend (modules/seo) sends these pages already filled in (<main data-ssr="…">), so search engines and AI
// assistants read them without running scripts; the markup comes from seo/views.js, the same code the backend uses,
// so the page does not change when this takes over. Without a backend page (npm run dev) these draw the page here.
// Each start function returns its clean-up (React runs effects twice in development).
import { thumbs } from '../../site/state.js';
import { CUTS, SHOTS } from '../products/product-images.js';
import { addToCart, initCart, renderCart } from '../cart/cart.js';
import { findProduct, isSoldOut, loadCatalogue, shopProducts } from '../products/catalogue.js';
import { PRODUCTS } from '../../data/products.js';
import { fromBuiltIn, productView } from '../../seo/catalog.js';
import { FACTS } from '../../seo/site.js';
import { productIdFromSlug, productRedirect, slugify } from '../../seo/slugs.js';
import {
  coverOf, productPageMain, productProblemMain, productsIndexMain, storyArticleMain, storyListMain, storyProblemMain
} from '../../seo/views.js';

const API = (process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
const PER_PAGE = 6;
const assetUrl = img => (typeof img === 'string' ? img : img?.src || '');

async function getJson(path){
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${API}${path}`, { cache:'no-cache', signal:ctrl.signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

// the bag, as on the shop: "Add to bag" in the page's markup fills the same bag drawer
function startBag(root){
  Object.assign(thumbs, SHOTS);
  initCart();
  renderCart();
  const timers = new Set();
  const onClick = e => {
    const btn = e.target.closest('.add[data-id]');
    if (!btn || btn.disabled || !root.contains(btn)) return;
    if (!addToCart(btn.dataset.id).ok) return;
    const label = btn.innerHTML;
    btn.classList.add('ok');
    btn.innerHTML = '<i aria-hidden="true">✓</i>Added';
    const t = setTimeout(() => { timers.delete(t); btn.classList.remove('ok'); btn.innerHTML = label; }, 1400);
    timers.add(t);
  };
  root.addEventListener('click', onClick);
  return () => { root.removeEventListener('click', onClick); timers.forEach(clearTimeout); };
}

// a page the backend already filled in keeps its own title and tags
const titler = root => text => { if (!root.dataset.ssr) document.title = text; };

// ---------- stories ----------
function startStories(root){
  let alive = true;
  const setTitle = titler(root);
  const stopBag = startBag(root);
  let STORIES = null;          // the list, once loaded (each story with .cover, its photo's address)
  const full = new Map();      // slug -> the story with its article (body), once opened
  let view = { cat:'all', page:1 };

  const withCover = s => ({ ...s, cover:coverOf(s, API) });
  // photos inside an article that were uploaded on the admin panel are written as ![alt](photo:<id>)
  const photoUrl = id => `${API}/stories/photos/${encodeURIComponent(id)}`;

  async function loadList(){
    if (STORIES) return STORIES;
    if (!API) throw new Error('no backend');
    const data = await getJson('/stories');
    STORIES = (data?.stories || []).map(withCover);
    return STORIES;
  }
  async function loadStory(slug){
    if (full.has(slug)) return full.get(slug);
    const data = await getJson(`/stories/${encodeURIComponent(slug)}`);
    const s = data ? withCover(data) : null;
    if (s) full.set(slug, s);
    return s;
  }

  function renderList(){
    setTitle('Stories | TranzLife Biosciences');
    // an address with a category that has no stories (an old link) shows them all
    if (view.cat !== 'all' && !STORIES.some(s => slugify(s.category) === view.cat)) view.cat = 'all';
    const { html, page } = storyListMain({ stories:STORIES, cat:view.cat, page:view.page, perPage:PER_PAGE });
    view.page = page;
    root.innerHTML = html;
  }
  function renderStory(s){
    setTitle(`${s.title} | TranzLife Stories`);
    const key = s.productId;
    const prod = key && (findProduct(key) || PRODUCTS.find(p => p.id === key));
    const img = key && (assetUrl(CUTS[key]) || thumbs[key]);
    const more = (STORIES || []).filter(x => x.id !== s.id)
      .sort((a, b) => (b.category === s.category) - (a.category === s.category)).slice(0, 3);
    root.innerHTML = storyArticleMain({
      story:s, more, bodyOptions:{ photoUrl },
      product:prod ? { id:prod.id, name:prod.name, tag:prod.tag, size:prod.size, price:prod.price, img } : null
    });
  }
  function renderProblem(){
    setTitle('Stories | TranzLife Biosciences');
    root.innerHTML = storyProblemMain();
  }

  // the category in the address, as the tab's key (stories?category=liver-and-digestion)
  const addressCategory = () => new URLSearchParams(location.search).get('category') || 'all';
  const addressStory = () => {
    const m = /^\/stories\/([^/]+)\/?$/.exec(location.pathname);
    return m ? decodeURIComponent(m[1]) : '';
  };

  const onClick = e => {
    const tab = e.target.closest('[data-cat]'), pg = e.target.closest('[data-page]');
    if ((tab || pg) && !STORIES) return;       // the list has not loaded yet
    if (tab){
      view = { cat:tab.dataset.cat, page:1 };
      history.replaceState(null, '', view.cat === 'all' ? '/stories' : `/stories?category=${encodeURIComponent(view.cat)}`);
      renderList();
    }
    else if (pg){ view.page = Number(pg.dataset.page); renderList(); root.querySelector('.bl-sec')?.scrollIntoView(); }
    else if (e.target.closest('[data-retry]')) route();
  };
  root.addEventListener('click', onClick);

  async function route(){
    // a page the backend already filled in stays as it is; only the list is loaded, for the tabs and their pages
    if (root.dataset.ssr){
      view = { cat:addressCategory(), page:1 };
      await loadList().catch(() => {});
      return;
    }
    const slug = addressStory();
    try {
      // the list is needed either way (the category tabs, "More stories")
      const list = await loadList();
      const s = slug && list.some(x => x.id === slug) ? await loadStory(slug) : null;
      if (!alive) return;
      if (s) renderStory(s);
      else { view = { cat:addressCategory(), page:1 }; renderList(); }
    } catch (e) {
      // the page the backend sent stays on screen; only a page with nothing in it shows the problem
      if (alive && !root.firstElementChild) renderProblem();
    }
  }

  // a story whose product was added on the admin panel: show its card once the live catalogue knows it
  const onCatalogue = () => {
    renderCart();
    const s = full.get(addressStory());
    if (s && !root.querySelector('.bl-prod') && s.productId && findProduct(s.productId)) renderStory(s);
  };
  document.addEventListener('tl:catalogue', onCatalogue);
  route();
  loadCatalogue();

  return () => {
    alive = false;
    stopBag();
    root.removeEventListener('click', onClick);
    document.removeEventListener('tl:catalogue', onCatalogue);
  };
}

// ---------- products ----------
function startProducts(root){
  let alive = true;
  const setTitle = titler(root);
  const stopBag = startBag(root);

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

  // no page from the backend: draw it from the catalogue
  async function draw(){
    await loadCatalogue();
    if (!alive) return;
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
    const related = await relatedStories(p.id);
    if (alive) root.innerHTML = productPageMain({ product:p, related, disclaimer:FACTS.disclaimer });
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
  const onCatalogue = () => { renderCart(); syncStock(); };
  document.addEventListener('tl:catalogue', onCatalogue);
  loadCatalogue().then(() => { if (alive) syncStock(); });

  if (!root.dataset.ssr){
    draw().catch(() => {
      if (alive) root.innerHTML = productProblemMain('Products could not be loaded right now. Please try again.');
    });
  }
  else syncStock();

  return () => {
    alive = false;
    stopBag();
    document.removeEventListener('tl:catalogue', onCatalogue);
  };
}

export { startStories, startProducts };
