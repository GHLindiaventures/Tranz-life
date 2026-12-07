// Sitemap page (sitemap.html): every page of the site as links, grouped by category like Flipkart's sitemap. The fixed
// groups are in the HTML; this fills the ones that change on the admin panel. Every link goes to a real address:
//   Shop                each product type (index.html#shop-<type>: the shop with that filter on) and each product
//                       (index.html#product-<id>: its card in the shop). See app/arrival.js.
//   Wellness Articles   each story category (stories.html#cat-<category>) and each published story (stories.html#<slug>)
//   Health & Wellness   each need in the product finder (index.html#finder-<product id>)
import { esc } from './utils/html.js';
import { initChatbot } from './features/chat/chatbot.js';
import { loadCatalogue, shopProducts } from './features/products/catalogue.js';
import { NEEDS } from './data/needs.js';
import { PRODUCTS } from './data/products.js';

const API = (import.meta.env.VITE_PAYMENT_API || '').trim().replace(/\/+$/, '');
const slugify = t => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;
// one column: a subcategory heading (a link, or plain text when it has no page of its own) and its links
const column = (title, href, items) => `<div class="sm-col">
    <h3>${href ? link(href, title) : esc(title)}</h3>
    <ul>${items.map(([h, t]) => `<li>${link(h, t)}</li>`).join('')}</ul>
  </div>`;

// the shop's filters (index.html #filters), in their order; "other" has no filter of its own
const TYPES = [['gummies', 'Wellness Gummies'], ['rollon', 'Wellness Roll-Ons'], ['inhaler', 'Aromatherapy Inhalers'], ['liquid', 'Herbal Wellness Liquids'], ['other', 'Other products']];

async function fillShop(){
  await loadCatalogue();
  const products = shopProducts();
  const known = new Set(TYPES.map(([k]) => k));
  document.getElementById('smShop').innerHTML = TYPES
    .map(([key, label]) => [key, label, products.filter(p => (known.has(p.cat) ? p.cat : 'other') === key)])
    .filter(([, , list]) => list.length)
    .map(([key, label, list]) => column(label, key === 'other' ? '' : `index.html#shop-${key}`,
      list.map(p => [`index.html#product-${p.id}`, p.name])))
    .join('');
}

async function fillStories(){
  const el = document.getElementById('smStories');
  let stories = [];
  if (API){
    try {
      const res = await fetch(`${API}/stories`, { cache:'no-cache' });
      if (res.ok) ({ stories = [] } = await res.json());
    } catch(e){ /* the heading still links to all stories */ }
  }
  const byCat = new Map();
  for (const s of stories){
    if (!byCat.has(s.category)) byCat.set(s.category, []);
    byCat.get(s.category).push(s);
  }
  el.innerHTML = [...byCat].map(([cat, list]) =>
    column(cat, `stories.html#cat-${slugify(cat)}`, list.map(s => [`stories.html#${s.id}`, s.title]))).join('');
}

function fillHealth(){
  document.getElementById('smHealth').innerHTML = NEEDS
    .filter(n => PRODUCTS[n.p])
    .map(n => link(`index.html#finder-${PRODUCTS[n.p].id}`, n.t)).join('');
}

// going to the home page from here opens it without its logo sketch and entrance animation (see app/intro.js)
document.addEventListener('click', e => {
  if (e.target.closest('a[href^="index.html"]')){ try { sessionStorage.setItem('tl.quickHome', String(Date.now())); } catch(err){} }
});

fillHealth();
fillShop();
fillStories();
initChatbot();
