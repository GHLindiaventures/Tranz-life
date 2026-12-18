// TranzLife Biosciences - Stories page.
// One page, three views, each with its own address:
//   /stories                       the list of stories
//   /stories?category=<category>   the list, one category
//   /stories/<story>               a single story
// Every story comes from the backend and is managed on the admin panel's Stories page:
//   GET /api/stories        the list (newest first, without the article text)
//   GET /api/stories/:slug  one story with its article, in plain text (utils/story-text.js turns it into the page)
// The backend (modules/seo) sends these pages already filled in, so search engines and AI assistants can read them
// without running this file; the markup comes from seo/views.js, the same code, so the page does not change when this
// takes over. The old addresses (stories.html#<story>) are sent to the new ones by a small script in stories.html.
import { thumbs } from './app/state.js';
import { SHOTS } from './features/products/product-images.js';
import { initCart, renderCart } from './features/cart/cart.js';
import { findProduct, loadCatalogue } from './features/products/catalogue.js';
import { PRODUCTS } from './data/products.js';
import { slugify } from './seo/slugs.js';
import { coverOf, storyArticleMain, storyListMain, storyProblemMain } from './seo/views.js';

const root = document.getElementById('stories');
const API = (import.meta.env.VITE_PAYMENT_API || '').trim().replace(/\/+$/, '');
const PER_PAGE = 6;

// the product photo beside a story (the six products' own cut-outs; an added product uses its shop photo)
const PRODUCT_IMG = {
  inhaler: new URL('./assets/products/inhaler-cut.webp', import.meta.url).href,
  gummies: new URL('./assets/products/gummies-cut.webp', import.meta.url).href,
  liver: new URL('./assets/products/liver-cut.webp', import.meta.url).href,
  rollon: new URL('./assets/products/rollon-cut.png', import.meta.url).href,
  energy: new URL('./assets/products/energy-cut.webp', import.meta.url).href,
};

// ---------- the stories, from the backend ----------
let STORIES = null;          // the list, once loaded (each story with .cover, its photo's address)
const full = new Map();      // slug -> the story with its article (body), once opened

const withCover = s => ({ ...s, cover: coverOf(s, API) });
// photos inside an article that were uploaded on the admin panel are written as ![alt](photo:<id>)
const photoUrl = id => `${API}/stories/photos/${encodeURIComponent(id)}`;

async function getJson(path){
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${API}${path}`, { cache:'no-cache', signal:ctrl.signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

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

// ---------- the views (seo/views.js makes the markup) ----------
// a page the backend already filled in keeps its own title and tags
const setTitle = text => { if (!root.dataset.ssr) document.title = text; };

let view = { cat:'all', page:1 };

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
  const img = key && (PRODUCT_IMG[key] || thumbs[key]);
  const more = (STORIES || []).filter(x => x.id !== s.id).sort((a, b) => (b.category === s.category) - (a.category === s.category)).slice(0, 3);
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

root.addEventListener('click', e => {
  const tab = e.target.closest('[data-cat]'), pg = e.target.closest('[data-page]');
  if ((tab || pg) && !STORIES) return;       // the list has not loaded yet
  if (tab){
    view = { cat:tab.dataset.cat, page:1 };
    history.replaceState(null, '', view.cat === 'all' ? '/stories' : `/stories?category=${encodeURIComponent(view.cat)}`);
    renderList();
  }
  else if (pg){ view.page = Number(pg.dataset.page); renderList(); root.querySelector('.bl-sec').scrollIntoView(); }
  else if (e.target.closest('[data-retry]')) route();
});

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
    if (s) renderStory(s);
    else { view = { cat:addressCategory(), page:1 }; renderList(); }
  } catch (e) {
    // the page the backend sent stays on screen; only a page with nothing in it shows the problem
    if (!root.firstElementChild) renderProblem();
  }
}

// a story whose product was added on the admin panel: show its card once the live catalogue knows it
document.addEventListener('tl:catalogue', () => {
  const s = full.get(addressStory());
  if (s && !root.querySelector('.bl-prod') && s.productId && findProduct(s.productId)) renderStory(s);
});
route();

// the bag, as on the shop: "Add to bag" on a story's product fills the same bag drawer
try {
  Object.assign(thumbs, SHOTS);
  initCart();
  renderCart();
  loadCatalogue().then(changed => { if (changed) renderCart(); });
} catch (e) { console.warn('Bag unavailable:', e); }
