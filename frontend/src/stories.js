// TranzLife Biosciences - Stories page.
// One page, two views: the list of stories (stories.html) and a single story (stories.html#<slug>).
// Every story comes from the backend and is managed on the admin panel's Stories page:
//   GET /api/stories        the list (newest first, without the article text)
//   GET /api/stories/:slug  one story with its article, in plain text (utils/story-text.js turns it into the page)
import { storyHtml } from './utils/story-text.js';
import { esc } from './utils/html.js';
import { thumbs } from './app/state.js';
import { SHOTS } from './features/products/product-images.js';
import { initCart, renderCart } from './features/cart/cart.js';
import { initChatbot } from './features/chat/chatbot.js';
import { findProduct, loadCatalogue } from './features/products/catalogue.js';
import { PRODUCTS } from './data/products.js';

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
let STORIES = null;          // the list, once loaded: [{ slug, title, category, excerpt, minutes, date, productId, cover, coverAlt }]
const full = new Map();      // slug -> the story with its article (body), once opened

// a story as the page uses it: slug for its address, cover for its photo (uploaded, or one in public/assets)
const fromApi = s => ({
  ...s, slug:s.id,
  cover:s.imageVersion ? `${API}/stories/${encodeURIComponent(s.id)}/image?v=${s.imageVersion}` : s.coverUrl
});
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
  STORIES = (data?.stories || []).map(fromApi);
  return STORIES;
}

async function loadStory(slug){
  if (full.has(slug)) return full.get(slug);
  const data = await getJson(`/stories/${encodeURIComponent(slug)}`);
  const s = data ? fromApi(data) : null;
  if (s) full.set(slug, s);
  return s;
}

// ---------- the blog list and a single blog: same layout as the TranzLife web shop's blog ----------
const fmtDate = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const slugify = t => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const arrow = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
const metaLine = (s, withDate) => `${esc(s.category)} · ${s.minutes} min read${withDate ? ` · ${fmtDate(s.date)}` : ''}`;
const crumbs = items => `<nav class="bl-crumbs" aria-label="Breadcrumb">${items.map(([label, href], i) => (href ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`) + (i < items.length - 1 ? '<i>/</i>' : '')).join('')}</nav>`;
const altOf = s => s.coverAlt || s.title;

const hero = (title, text) => `
  <section class="bl-hero">
    <div class="wrap">
      ${crumbs([['Home', 'index.html'], ['Stories']])}
      <h1>${esc(title)}</h1>
      <p>${esc(text)}</p>
    </div>
  </section>`;

const card = s => `<a class="bl-card" href="#${esc(s.slug)}">
    <span class="bl-card-img"><img src="${esc(s.cover)}" alt="${esc(altOf(s))}" loading="lazy" decoding="async"></span>
    <span class="bl-meta">${metaLine(s)}</span>
    <h3>${esc(s.title)}</h3>
    <p>${esc(s.excerpt)}</p>
    <span class="bl-date">${fmtDate(s.date)}</span>
  </a>`;

let view = { cat: 'all', page: 1 };

function renderList() {
  document.title = 'Stories | TranzLife Biosciences';
  const cats = [...new Set(STORIES.map(s => s.category))];
  const list = STORIES.filter(s => view.cat === 'all' || slugify(s.category) === view.cat);
  const [feature, ...rest] = list;
  const pages = Math.max(1, Math.ceil(rest.length / PER_PAGE));
  view.page = Math.min(Math.max(1, view.page), pages);
  const shown = rest.slice((view.page - 1) * PER_PAGE, view.page * PER_PAGE);
  const go = (n, label, on) => (n < 1 || n > pages
    ? `<span class="bl-pg off">${label}</span>`
    : `<button type="button" class="bl-pg${on ? ' on' : ''}" data-page="${n}"${on ? ' aria-current="page"' : ''}>${label}</button>`);
  root.innerHTML = `
    ${hero('Stories', 'Our wellness journal: practical, easy-to-read guides on how your body works and the small habits that help it.')}
    <section class="wrap bl-sec">
      <div class="bl-tabs" role="tablist">
        ${[['all', 'All'], ...cats.map(c => [slugify(c), c])].map(([k, label]) => `<button type="button" role="tab" data-cat="${esc(k)}" class="${view.cat === k ? 'is-active' : ''}" aria-selected="${view.cat === k}">${esc(label)}</button>`).join('')}
      </div>
      ${feature && view.page === 1 ? `
      <a class="bl-feature" href="#${esc(feature.slug)}">
        <span class="bl-feature-img"><img src="${esc(feature.cover)}" alt="${esc(altOf(feature))}" decoding="async"></span>
        <span class="bl-feature-body">
          <span class="bl-meta">${metaLine(feature)}</span>
          <h2>${esc(feature.title)}</h2>
          <p>${esc(feature.excerpt)}</p>
          <span class="bl-link">Read article ${arrow}</span>
        </span>
      </a>` : ''}
      ${list.length ? '' : '<p class="bl-none">New stories are on their way. Please check back soon.</p>'}
      <div class="bl-grid">${shown.map(card).join('')}</div>
      ${pages > 1 ? `<nav class="bl-pages" aria-label="Story pages">
        ${go(view.page - 1, '← Previous')}
        ${Array.from({ length: pages }, (_, k) => go(k + 1, k + 1, k + 1 === view.page)).join('')}
        ${go(view.page + 1, 'Next →')}
      </nav>` : ''}
    </section>`;
}

function renderStory(s) {
  document.title = `${s.title} | TranzLife Stories`;
  const key = s.productId;
  const prod = key && (findProduct(key) || PRODUCTS.find(p => p.id === key));
  const prodImg = key && (PRODUCT_IMG[key] || thumbs[key]);
  const more = (STORIES || []).filter(x => x.slug !== s.slug).sort((a, b) => (b.category === s.category) - (a.category === s.category)).slice(0, 3);
  root.innerHTML = `
    <article>
      <header class="wrap bl-head">
        ${crumbs([['Home', 'index.html'], ['Stories', 'stories.html'], [s.category]])}
        <p class="bl-meta">${metaLine(s, true)}</p>
        <h1>${esc(s.title)}</h1>
        <p class="bl-lead">${esc(s.excerpt)}</p>
      </header>
      <div class="wrap"><div class="bl-hero-img"><img src="${esc(s.cover)}" alt="${esc(altOf(s))}" decoding="async"></div></div>
      <div class="wrap bl-layout">
        <div class="st-body bl-body">${storyHtml(s.body, { photoUrl })}</div>
        <aside class="bl-aside">
          <a class="bl-aside-card" href="#cat-${esc(slugify(s.category))}"><small>Full guide</small><strong>${esc(s.category)}</strong><span class="bl-link">Read guide ${arrow}</span></a>
          ${prod ? `<article class="bl-prod">
            <div class="bl-prod-img">${prodImg ? `<img src="${esc(prodImg)}" alt="${esc(prod.name)}" loading="lazy">` : ''}</div>
            <div class="bl-prod-body">
              <p class="bl-prod-fmt">${esc(prod.tag)} · ${esc(prod.size)}</p>
              <h3>${esc(prod.name)}</h3>
              <p class="bl-prod-price">₹${prod.price}</p>
              <button class="add pill bl-prod-btn" type="button" data-id="${esc(prod.id)}"><i aria-hidden="true">+</i>Add to bag</button>
            </div>
          </article>` : ''}
        </aside>
      </div>
      ${more.length ? `<section class="bl-more">
        <div class="wrap">
          <div class="bl-more-head"><div><p class="bl-eyebrow">Keep reading</p><h2>More stories</h2></div><a class="bl-link" href="stories.html">All stories ${arrow}</a></div>
          <div class="bl-grid">${more.map(card).join('')}</div>
        </div>
      </section>` : ''}
    </article>`;
}

function renderProblem() {
  document.title = 'Stories | TranzLife Biosciences';
  root.innerHTML = `${hero('Stories', 'Stories could not be loaded right now. Please check your connection and try again.')}
    <section class="wrap bl-sec"><button type="button" class="pill bl-retry" data-retry><b>Try again</b></button></section>`;
}

root.addEventListener('click', e => {
  const tab = e.target.closest('[data-cat]'), pg = e.target.closest('[data-page]');
  if (tab) { view = { cat: tab.dataset.cat, page: 1 }; renderList(); }
  else if (pg) { view.page = Number(pg.dataset.page); renderList(); root.querySelector('.bl-sec').scrollIntoView(); }
  else if (e.target.closest('[data-retry]')) route();
});

const currentSlug = () => decodeURIComponent(location.hash.replace(/^#/, ''));
let routing = 0;

async function route() {
  const turn = ++routing;
  const slug = currentSlug();
  const c = /^cat-(.+)$/.exec(slug);
  try {
    // the list is needed either way (the category tabs, "More stories")
    const list = await loadList();
    const s = slug && !c && list.some(x => x.slug === slug) ? await loadStory(slug) : null;
    if (turn !== routing) return;                 // another link was clicked meanwhile
    if (s) renderStory(s);
    else { view = { cat: c ? c[1] : 'all', page: 1 }; renderList(); }
  } catch (e) {
    if (turn === routing) renderProblem();
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
// a story whose product was added on the admin panel: show its card once the live catalogue knows it
document.addEventListener('tl:catalogue', () => {
  const s = full.get(currentSlug());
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
initChatbot();
