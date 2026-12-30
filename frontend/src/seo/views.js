// The content of the Stories and Products pages, as HTML text. The browser (src/stories.js, src/product.js) and the
// backend (modules/seo, which sends the finished page to search engines and AI assistants that do not run scripts)
// both use these, so a visitor and a crawler read the same page.
// Every address is complete from the site's root (/stories/…, /products/…), so the pages work from any depth.
import { esc } from '../utils/html.js';
import { storyHtml } from '../utils/story-text.js';
import { productPath, slugify, storyPath, storiesPath } from './slugs.js';
import { productFaqs } from './catalog.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = iso => {
  const [y, m, d] = String(iso).split('-').map(Number);
  return y && m && d ? `${d} ${MONTHS[m - 1]} ${y}` : '';
};
const arrow = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
const rupees = n => `₹${Number(n).toLocaleString('en-IN')}`;

const crumbs = items => `<nav class="bl-crumbs" aria-label="Breadcrumb">${items.map(([label, href], i) =>
  (href ? `<a href="${esc(href)}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`) + (i < items.length - 1 ? '<i>/</i>' : '')).join('')}</nav>`;

// ---------- stories ----------
const altOf = s => s.coverAlt || s.title;
const metaLine = (s, withDate) => `${esc(s.category)} · ${s.minutes} min read${withDate ? ` · ${fmtDate(s.date)}` : ''}`;
// a story's cover photo: an uploaded one (served by the backend), or one of the website's own (/assets/…)
const coverOf = (s, api = '/api') => (s.imageVersion ? `${api}/stories/${encodeURIComponent(s.id)}/image?v=${s.imageVersion}` : s.coverUrl || '');

const hero = (title, text, trail) => `
  <section class="bl-hero">
    <div class="wrap">
      ${crumbs(trail)}
      <h1>${esc(title)}</h1>
      <p>${esc(text)}</p>
    </div>
  </section>`;

const storyCard = s => `<a class="bl-card" href="${esc(storyPath(s.id))}">
    <span class="bl-card-img"><img src="${esc(s.cover)}" alt="${esc(altOf(s))}" loading="lazy" decoding="async"></span>
    <span class="bl-meta">${metaLine(s)}</span>
    <h3>${esc(s.title)}</h3>
    <p>${esc(s.excerpt)}</p>
    <span class="bl-date">${fmtDate(s.date)}</span>
  </a>`;

// every story as a plain link, by category: a crawler reaches every story from the list page, whatever page of the
// cards is showing
function storyIndex(stories){
  const byCat = new Map();
  for (const s of stories){
    if (!byCat.has(s.category)) byCat.set(s.category, []);
    byCat.get(s.category).push(s);
  }
  return `<section class="bl-index" aria-labelledby="blIndexTitle">
      <h2 id="blIndexTitle">All stories</h2>
      <div class="bl-index-grid">${[...byCat].map(([cat, list]) => `<div>
        <h3><a href="${esc(storiesPath(slugify(cat)))}">${esc(cat)}</a></h3>
        <ul>${list.map(s => `<li><a href="${esc(storyPath(s.id))}">${esc(s.title)}</a></li>`).join('')}</ul>
      </div>`).join('')}</div>
    </section>`;
}

// stories: each with .cover (the photo's address). Returns { html, page } (page: the page of cards actually shown).
function storyListMain({ stories, cat = 'all', page = 1, perPage = 6 }){
  const cats = [...new Set(stories.map(s => s.category))];
  const list = stories.filter(s => cat === 'all' || slugify(s.category) === cat);
  const [feature, ...rest] = list;
  const pages = Math.max(1, Math.ceil(rest.length / perPage));
  const shownPage = Math.min(Math.max(1, page), pages);
  const shown = rest.slice((shownPage - 1) * perPage, shownPage * perPage);
  const go = (n, label, on) => (n < 1 || n > pages
    ? `<span class="bl-pg off">${label}</span>`
    : `<button type="button" class="bl-pg${on ? ' on' : ''}" data-page="${n}"${on ? ' aria-current="page"' : ''}>${label}</button>`);
  const html = `
    ${hero('Stories', 'Our wellness journal: practical, easy-to-read guides on how your body works and the small habits that help it.', [['Home', '/'], ['Stories']])}
    <section class="wrap bl-sec">
      <div class="bl-tabs" role="tablist">
        ${[['all', 'All'], ...cats.map(c => [slugify(c), c])].map(([k, label]) => `<button type="button" role="tab" data-cat="${esc(k)}" class="${cat === k ? 'is-active' : ''}" aria-selected="${cat === k}">${esc(label)}</button>`).join('')}
      </div>
      ${feature && shownPage === 1 ? `
      <a class="bl-feature" href="${esc(storyPath(feature.id))}">
        <span class="bl-feature-img"><img src="${esc(feature.cover)}" alt="${esc(altOf(feature))}" decoding="async"></span>
        <span class="bl-feature-body">
          <span class="bl-meta">${metaLine(feature)}</span>
          <h2>${esc(feature.title)}</h2>
          <p>${esc(feature.excerpt)}</p>
          <span class="bl-link">Read article ${arrow}</span>
        </span>
      </a>` : ''}
      ${list.length ? '' : '<p class="bl-none">New stories are on their way. Please check back soon.</p>'}
      <div class="bl-grid">${shown.map(storyCard).join('')}</div>
      ${pages > 1 ? `<nav class="bl-pages" aria-label="Story pages">
        ${go(shownPage - 1, '← Previous')}
        ${Array.from({ length: pages }, (_, k) => go(k + 1, k + 1, k + 1 === shownPage)).join('')}
        ${go(shownPage + 1, 'Next →')}
      </nav>` : ''}
      ${cat === 'all' && stories.length ? storyIndex(stories) : ''}
    </section>`;
  return { html, page: shownPage };
}

// story: a story with its text and .cover; more: other stories (each with .cover); product: the story's product, if it has
// one: { id, name, tag, size, price, img } (img: its picture, when there is one)
function storyArticleMain({ story: s, more = [], product = null, bodyOptions }){
  const p = product;
  return `
    <article>
      <header class="wrap bl-head">
        ${crumbs([['Home', '/'], ['Stories', '/stories'], [s.category, storiesPath(slugify(s.category))]])}
        <p class="bl-meta">${metaLine(s, true)}</p>
        <h1>${esc(s.title)}</h1>
        <p class="bl-lead">${esc(s.excerpt)}</p>
      </header>
      <div class="wrap"><div class="bl-hero-img"><img src="${esc(s.cover)}" alt="${esc(altOf(s))}" decoding="async"></div></div>
      <div class="wrap bl-layout">
        <div class="st-body bl-body">${storyHtml(s.body, bodyOptions)}</div>
        <aside class="bl-aside">
          <a class="bl-aside-card" href="${esc(storiesPath(slugify(s.category)))}"><small>Full guide</small><strong>${esc(s.category)}</strong><span class="bl-link">Read guide ${arrow}</span></a>
          ${p ? `<article class="bl-prod">
            <div class="bl-prod-img">${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy">` : ''}</div>
            <div class="bl-prod-body">
              <p class="bl-prod-fmt">${esc(p.tag)} · ${esc(p.size)}</p>
              <h3><a href="${esc(productPath(p.id))}">${esc(p.name)}</a></h3>
              <p class="bl-prod-price">${rupees(p.price)}</p>
              <button class="add pill bl-prod-btn" type="button" data-id="${esc(p.id)}"><i aria-hidden="true">+</i>Add to bag</button>
            </div>
          </article>` : ''}
        </aside>
      </div>
      ${more.length ? `<section class="bl-more">
        <div class="wrap">
          <div class="bl-more-head"><div><p class="bl-eyebrow">Keep reading</p><h2>More stories</h2></div><a class="bl-link" href="/stories">All stories ${arrow}</a></div>
          <div class="bl-grid">${more.map(storyCard).join('')}</div>
        </div>
      </section>` : ''}
    </article>`;
}

function storyProblemMain(text = 'Stories could not be loaded right now. Please check your connection and try again.', retry = true){
  return `${hero('Stories', text, [['Home', '/'], ['Stories']])}
    ${retry ? '<section class="wrap bl-sec"><button type="button" class="pill bl-retry" data-retry><b>Try again</b></button></section>' : ''}`;
}

// ---------- products ----------
const addButton = p => (p.soldOut
  ? '<button class="pill pd-add" type="button" disabled><i aria-hidden="true">×</i>Sold out right now</button>'
  : `<button class="add pill pd-add" type="button" data-id="${esc(p.id)}"><i aria-hidden="true">+</i>Add to bag</button>`);

const productCard = p => `<article class="pd-card">
    <a class="pd-card-img" href="${esc(p.path)}" aria-label="${esc(p.name)}">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" width="480" height="480" loading="lazy" decoding="async">` : ''}</a>
    <div class="pd-card-body">
      <p class="bl-meta">${esc(p.tag || p.categoryLabel)}</p>
      <h2><a href="${esc(p.path)}">${esc(p.name)}</a></h2>
      <p class="pd-card-text">${esc(p.description)}</p>
      <p class="pd-card-price"><b>${rupees(p.price)}</b><small>${esc(p.size)}</small></p>
      <div class="pd-card-act"><a class="bl-link" href="${esc(p.path)}">View details ${arrow}</a>${addButton(p)}</div>
    </div>
  </article>`;

// products: product views (catalog.js productView)
function productsIndexMain({ products, disclaimer }){
  return `
    ${hero('TranzLife products', 'Plant-based wellness products rooted in Ayurveda and backed by science. Every price includes all taxes.', [['Home', '/'], ['Products']])}
    <section class="wrap bl-sec">
      <div class="pd-list">${products.map(productCard).join('')}</div>
      ${disclaimer ? `<p class="pd-fine">${esc(disclaimer)}</p>` : ''}
    </section>`;
}

const list = (items, render) => (items.length ? `<ul class="pd-list-plain">${items.map(render).join('')}</ul>` : '');

// p: a product view; related: stories (each with .cover); disclaimer: the website's health disclaimer
function productPageMain({ product: p, related = [], disclaimer }){
  const d = p.details;
  const faqs = productFaqs(p, disclaimer);
  const note = d?.note || '';
  return `
    <article class="pd">
      <div class="wrap pd-top">
        ${crumbs([['Home', '/'], ['Products', '/products'], [p.name]])}
        <div class="pd-grid">
          <div class="pd-media">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" width="960" height="960" decoding="async" fetchpriority="high">` : ''}</div>
          <div class="pd-info">
            <p class="bl-meta">${esc(p.tag || p.categoryLabel)} · ${esc(p.categoryLabel)}</p>
            <h1>${esc(p.name)}</h1>
            ${d?.tagline ? `<p class="pd-tagline">${esc(d.tagline)}</p>` : ''}
            <p class="pd-lead">${esc(p.description)}</p>
            <p class="pd-price"><b>${rupees(p.price)}</b><small>${esc(p.size)} · inclusive of all taxes</small></p>
            <p class="pd-stock ${p.soldOut ? 'out' : 'in'}" data-stock>${p.soldOut ? 'Sold out right now' : 'In stock'}</p>
            <div class="pd-buy">${addButton(p)}</div>
            ${disclaimer ? `<p class="pd-fine">${esc(disclaimer)}</p>` : ''}
          </div>
        </div>
      </div>

      <div class="wrap pd-body">
        ${d?.intro?.length ? `<section><h2>About ${esc(p.short)}</h2>${d.intro.map(t => `<p>${esc(t)}</p>`).join('')}</section>` : ''}
        ${d?.list?.length
    ? `<section><h2>${esc(d.listTitle || 'Ingredients')}</h2>${list(d.list, ([name, text]) => `<li><b>${esc(name)}</b><span>${esc(text)}</span></li>`)}</section>`
    : (p.ingredients.length ? `<section><h2>Ingredients</h2>${list(p.ingredients, t => `<li><b>${esc(t)}</b></li>`)}</section>` : '')}
        ${d?.highlights?.length ? `<section><h2>${esc(d.highlightsTitle || `Why choose ${p.short}?`)}</h2>${list(d.highlights, ([name, text]) => `<li><b>${esc(name)}</b><span>${esc(text)}</span></li>`)}</section>` : ''}
        ${d?.closing || p.directions ? `<section><h2>${esc(d?.closingTitle || 'How to use')}</h2><p>${esc(d?.closing || p.directions)}</p></section>` : ''}
        ${note ? `<p class="pd-fine">${esc(note)}</p>` : ''}
        ${faqs.length ? `<section class="pd-faq"><h2>Questions about ${esc(p.short)}</h2>${faqs.map(f => `<details class="st-faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>` : ''}
      </div>

      ${related.length ? `<section class="bl-more">
        <div class="wrap">
          <div class="bl-more-head"><div><p class="bl-eyebrow">Read more</p><h2>Wellness stories</h2></div><a class="bl-link" href="/stories">All stories ${arrow}</a></div>
          <div class="bl-grid">${related.map(storyCard).join('')}</div>
        </div>
      </section>` : ''}
    </article>`;
}

function productProblemMain(text = 'That product was not found.'){
  return `${hero('Products', text, [['Home', '/'], ['Products']])}
    <section class="wrap bl-sec"><a class="pill" href="/products"><i aria-hidden="true">↗</i><b>See all products</b></a></section>`;
}

export {
  fmtDate, coverOf, storyListMain, storyArticleMain, storyProblemMain, productsIndexMain, productPageMain, productProblemMain
};
