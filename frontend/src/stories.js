// TranzLife Biosciences - Stories page.
// One page, two views: the list of stories (stories.html) and a single story (stories.html#<slug>).
import { STORIES as PDF_STORIES } from './data/stories.js';
import { SITE_BLOGS } from './data/site-blogs.js';

// every blog: the first ten (block-based, with PDF photos) and the ones from the website blog (ready-made html)
// card text and dates of the first five (as on the website blog)
const PDF_META = {
  "quit-smoking-naturally": {
    "excerpt": "Nicotine creates dependence and daily rituals create triggers. Seven herbal and Ayurvedic approaches that support your quit journey, with an honest note on what each can and can’t do.",
    "date": "2026-11-24",
    "minutes": 5
  },
  "immunity-boosting-indian-foods": {
    "excerpt": "You don’t need exotic ingredients. Ten everyday foods from the Indian kitchen, used for generations to support the body’s natural defences, plus a sample immunity-friendly day.",
    "date": "2026-11-23",
    "minutes": 6
  },
  "liver-detox-myths-and-facts": {
    "excerpt": "Juice cleanses, detox teas and quick-fix kits promise to flush out toxins in days. Your liver already detoxifies your body every day. Here is what’s myth, what’s fact, and what actually helps.",
    "date": "2026-11-22",
    "minutes": 6
  },
  "period-cramps-natural-relief": {
    "excerpt": "Period pain is one of the most common reasons women miss work, school and plans. Eight natural approaches many women find helpful, and an honest note on when to see a doctor.",
    "date": "2026-11-21",
    "minutes": 6
  },
  "detox-lungs-after-smoking": {
    "excerpt": "Your lungs don’t need a magic cleanse. They already know how to heal. What happens after your last cigarette, and the habits that actually help your lungs recover.",
    "date": "2026-11-20",
    "minutes": 6
  }
};
const ALL_BLOGS = [...PDF_STORIES.map(b => ({ ...b, ...(PDF_META[b.slug] || {}) })), ...SITE_BLOGS];
import { esc } from './utils/html.js';
import { thumbs } from './app/state.js';
import { SHOTS } from './features/products/product-images.js';
import { initCart, renderCart } from './features/cart/cart.js';
import { loadCatalogue } from './features/products/catalogue.js';
import { PRODUCTS } from './data/products.js';

const root = document.getElementById('stories');

// which product page each story's "Explore ..." button leads to
const PRODUCT_FOR = [
  [/BreatheFree/, 'inhaler'], [/PulmoClear|Lung Booster/, 'gummies'],
  [/Liver Booster/, 'liver'], [/CycleRelief/, 'rollon'],
];
const ctaHref = label => {
  const hit = PRODUCT_FOR.find(([re]) => re.test(label));
  return hit ? `product-details.html?id=${hit[1]}` : 'index.html#products';
};

// Photos taken from TranzLife-Blogs.pdf (public/assets/stories). A story that has none here simply shows no picture.
// hero: the cover (list card + top of the article); inline: [photo, where, alt], placed right after the heading that
// starts with `where` ('h:...') or right before the caption that starts with it ('c:...').
const img = f => `/assets/stories/${f}.webp`;
const PHOTOS = {
  'quit-smoking-naturally': { hero: ['quit-cravings', 'Offering a flower instead of a cigarette'], inline: [
    ['quit-tulsi-tea', 'h:2. Tulsi', 'A cup of tulsi tea'], ['quit-aromatherapy', 'h:6. Aromatherapy', 'Essential oil bottles'], ['quit-lifestyle', 'h:7. Lifestyle', 'Meditating at home']] },
  'immunity-boosting-indian-foods': { hero: ['immunity-spices', 'Indian spices'], inline: [
    ['immunity-turmeric', 'h:2. Turmeric', 'Turmeric and ginger root'], ['immunity-citrus', 'c:Citrus fruits', 'Oranges'], ['immunity-greens', 'h:10. Green Leafy', 'Fresh spinach leaves']] },
  'liver-detox-myths-and-facts': { hero: ['liver-juice', 'Pouring a green juice'], inline: [
    ['liver-herbs', 'c:Classical liver herbs', 'Grinding herbs with a mortar and pestle'], ['liver-walk', 'h:8 Daily Habits', 'An evening walk'], ['liver-greens', 'c:Leafy greens', 'A bunch of leafy greens']] },
  'period-cramps-natural-relief': { hero: ['period-cramps', 'Holding the stomach in period pain'], inline: [
    ['period-warmth', 'h:1. Start with warmth', 'Pouring hot water'], ['period-childs-pose', 'c:Child', 'Child’s pose'], ['period-ginger-tea', 'h:3. Sip something', 'Ginger and lemon tea']] },
  'detox-lungs-after-smoking': { hero: ['lungs-breathe', 'Breathing in fresh air'], inline: [
    ['lungs-walk', 'h:What actually helps', 'A walk in the park'], ['lungs-kadha', 'c:A simple tulsi-ginger', 'A warm herbal tea']] },
};
// [file, alt] of the cover photo, if the blog has one
const heroOf = s => (s.image ? [null, s.imageAlt || s.title, s.image] : (PHOTOS[s.slug] || {}).hero);
const heroSrc = h => h[2] || img(h[0]);
// only blogs that have a picture are shown, newest first, six to a page
const STORIES = ALL_BLOGS.filter(heroOf).sort((a, b) => b.date.localeCompare(a.date));
const PER_PAGE = 6;
const photo = (f, alt) => `<figure class="st-photo"><img src="${img(f)}" alt="${esc(alt)}" loading="lazy" decoding="async"></figure>`;

const fmtDate = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
// "How to eat it: ..." -> bold lead-in
const lead = t => {
  const m = /^([A-Z][A-Za-z0-9 ()’'\/-]{1,34}):\s+(.*)$/.exec(t);
  return m ? `<b>${esc(m[1])}:</b> ${esc(m[2])}` : esc(t);
};
// numbered / bullet item: bold the first short sentence ("Limit or avoid alcohol.")
const item = t => {
  const m = /^([^.:]{3,46}[.:])\s+(.+)$/.exec(t);
  return m ? `<b>${esc(m[1])}</b> ${esc(m[2])}` : esc(t);
};

function block(b) {
  switch (b.t) {
    case 'h2': return `<h2>${esc(b.text)}</h2>`;
    case 'p': return `<p>${lead(b.text)}</p>`;
    case 'cap': return `<p class="st-cap">${esc(b.text)}</p>`;
    case 'ul': return `<ul class="st-list">${b.items.map(i => `<li>${item(i)}</li>`).join('')}</ul>`;
    case 'ol': return `<ol class="st-list st-ol">${b.items.map(i => `<li>${item(i.text)}</li>`).join('')}</ol>`;
    case 'callout': return `<aside class="st-callout"><p>${lead(b.text)}</p>${b.cta ? `<a class="pill" href="${ctaHref(b.cta)}"><i aria-hidden="true">↗</i><b>${esc(b.cta.replace(/^Explore\s+/, 'Explore '))}</b></a>` : ''}</aside>`;
    case 'table': return `<div class="st-table"><table><thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    case 'faq': return `<details class="st-faq"><summary>${esc(b.q)}</summary><p>${esc(b.a)}</p></details>`;
    case 'fine': return `<p class="st-fine">${esc(b.text)}</p>`;
    default: return '';
  }
}

// the story's blocks as HTML, with its photos placed in
function body(s) {
  if (s.html) return s.html + (s.disclaimer ? `<p class="st-fine">${esc(s.disclaimer)}</p>` : '');
  const inline = (PHOTOS[s.slug] || {}).inline || [];
  return s.blocks.map(b => {
    let html = block(b);
    for (const [f, where, alt] of inline) {
      if (where.startsWith('c:') && b.t === 'cap' && b.text.startsWith(where.slice(2))) html = photo(f, alt) + html;
      if (where.startsWith('h:') && b.t === 'h2' && b.text.startsWith(where.slice(2))) html += photo(f, alt);
    }
    return html;
  }).join('');
}

// ---------- the blog list and a single blog: same layout as the TranzLife web shop's blog ----------
const slugify = t => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const CATS = [...new Set(STORIES.map(s => s.category))];
// the product shown beside a blog of each category
const PRODUCT_OF = { 'Quit Smoking': 'inhaler', 'Immunity & Nutrition': 'gummies', 'Liver & Digestion': 'liver', 'Menstrual Comfort': 'rollon', 'Lungs & Breathing': 'gummies', 'Energy & Vitality': 'energy' };
const PRODUCT_IMG = {
  inhaler: new URL('./assets/products/inhaler-cut.webp', import.meta.url).href,
  gummies: new URL('./assets/products/gummies-cut.webp', import.meta.url).href,
  liver: new URL('./assets/products/liver-cut.webp', import.meta.url).href,
  rollon: new URL('./assets/products/rollon-cut.png', import.meta.url).href,
  energy: new URL('./assets/products/energy-cut.webp', import.meta.url).href,
};
const arrow = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
const metaLine = (s, withDate) => `${esc(s.category)} · ${s.minutes} min read${withDate ? ` · ${fmtDate(s.date)}` : ''}`;
const crumbs = items => `<nav class="bl-crumbs" aria-label="Breadcrumb">${items.map(([label, href], i) => (href ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`) + (i < items.length - 1 ? '<i>/</i>' : '')).join('')}</nav>`;

const card = s => {
  const [, alt] = heroOf(s);
  return `<a class="bl-card" href="#${s.slug}">
    <span class="bl-card-img"><img src="${heroSrc(heroOf(s))}" alt="${esc(alt)}" loading="lazy" decoding="async"></span>
    <span class="bl-meta">${metaLine(s)}</span>
    <h3>${esc(s.title)}</h3>
    <p>${esc(s.excerpt)}</p>
    <span class="bl-date">${fmtDate(s.date)}</span>
  </a>`;
};

let view = { cat: 'all', page: 1 };

function renderList() {
  document.title = 'Stories | TranzLife Biosciences';
  const list = STORIES.filter(s => view.cat === 'all' || slugify(s.category) === view.cat);
  const [feature, ...rest] = list;
  const pages = Math.max(1, Math.ceil(rest.length / PER_PAGE));
  view.page = Math.min(Math.max(1, view.page), pages);
  const shown = rest.slice((view.page - 1) * PER_PAGE, view.page * PER_PAGE);
  const go = (n, label, on) => (n < 1 || n > pages
    ? `<span class="bl-pg off">${label}</span>`
    : `<button type="button" class="bl-pg${on ? ' on' : ''}" data-page="${n}"${on ? ' aria-current="page"' : ''}>${label}</button>`);
  root.innerHTML = `
    <section class="bl-hero">
      <div class="wrap">
        ${crumbs([['Home', 'index.html'], ['Stories']])}
        <h1>Stories</h1>
        <p>Our wellness journal: practical, easy-to-read guides on how your body works and the small habits that help it.</p>
      </div>
    </section>
    <section class="wrap bl-sec">
      <div class="bl-tabs" role="tablist">
        ${[['all', 'All'], ...CATS.map(c => [slugify(c), c])].map(([k, label]) => `<button type="button" role="tab" data-cat="${k}" class="${view.cat === k ? 'is-active' : ''}" aria-selected="${view.cat === k}">${esc(label)}</button>`).join('')}
      </div>
      ${feature && view.page === 1 ? `
      <a class="bl-feature" href="#${feature.slug}">
        <span class="bl-feature-img"><img src="${heroSrc(heroOf(feature))}" alt="${esc(heroOf(feature)[1])}" decoding="async"></span>
        <span class="bl-feature-body">
          <span class="bl-meta">${metaLine(feature)}</span>
          <h2>${esc(feature.title)}</h2>
          <p>${esc(feature.excerpt)}</p>
          <span class="bl-link">Read article ${arrow}</span>
        </span>
      </a>` : ''}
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
  const key = PRODUCT_OF[s.category];
  const prod = key && PRODUCTS.find(p => p.id === key);
  const more = STORIES.filter(x => x !== s).sort((a, b) => (b.category === s.category) - (a.category === s.category)).slice(0, 3);
  root.innerHTML = `
    <article>
      <header class="wrap bl-head">
        ${crumbs([['Home', 'index.html'], ['Stories', 'stories.html'], [s.category]])}
        <p class="bl-meta">${metaLine(s, true)}</p>
        <h1>${esc(s.title)}</h1>
        <p class="bl-lead">${esc(s.excerpt)}</p>
      </header>
      <div class="wrap"><div class="bl-hero-img"><img src="${heroSrc(heroOf(s))}" alt="${esc(heroOf(s)[1])}" decoding="async"></div></div>
      <div class="wrap bl-layout">
        <div class="st-body bl-body">${body(s)}</div>
        <aside class="bl-aside">
          <a class="bl-aside-card" href="#cat-${slugify(s.category)}"><small>Full guide</small><strong>${esc(s.category)}</strong><span class="bl-link">Read guide ${arrow}</span></a>
          ${prod ? `<article class="bl-prod">
            <div class="bl-prod-img"><img src="${PRODUCT_IMG[key]}" alt="${esc(prod.name)}" loading="lazy"></div>
            <div class="bl-prod-body">
              <p class="bl-prod-fmt">${esc(prod.tag)} · ${esc(prod.size)}</p>
              <h3>${esc(prod.name)}</h3>
              <p class="bl-prod-price">₹${prod.price}</p>
              <button class="add pill bl-prod-btn" type="button" data-id="${esc(prod.id)}"><i aria-hidden="true">+</i>Add to bag</button>
            </div>
          </article>` : ''}
        </aside>
      </div>
      <section class="bl-more">
        <div class="wrap">
          <div class="bl-more-head"><div><p class="bl-eyebrow">Keep reading</p><h2>More stories</h2></div><a class="bl-link" href="stories.html">All stories ${arrow}</a></div>
          <div class="bl-grid">${more.map(card).join('')}</div>
        </div>
      </section>
    </article>`;
}

root.addEventListener('click', e => {
  const tab = e.target.closest('[data-cat]'), pg = e.target.closest('[data-page]');
  if (tab) { view = { cat: tab.dataset.cat, page: 1 }; renderList(); }
  else if (pg) { view.page = Number(pg.dataset.page); renderList(); root.querySelector('.bl-sec').scrollIntoView(); }
});

function route() {
  const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
  const s = STORIES.find(x => x.slug === slug);
  if (s) renderStory(s);
  else {
    const c = /^cat-(.+)$/.exec(slug);
    view = { cat: c ? c[1] : 'all', page: 1 };
    renderList();
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();

// the bag, as on the shop: "Add to bag" on a story's product fills the same bag drawer
try {
  Object.assign(thumbs, SHOTS);
  initCart();
  renderCart();
  loadCatalogue().then(changed => { if (changed) renderCart(); });
} catch (e) { console.warn('Bag unavailable:', e); }
