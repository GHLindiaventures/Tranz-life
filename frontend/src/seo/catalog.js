// A product as the product pages (and their structured data) need it, built from either source:
//   a built-in product (data/products.js)    plus its write-up (products-page/data/product-details.js)
//   a shop product from the backend         (GET /api/products: price and stock are live; admin-added products too)
// Pure code: shared by the browser (src/product.js), the build and the backend (modules/seo).
import { PRODUCTS } from '../data/products.js';
import { DETAILS } from '../products-page/data/product-details.js';
import { productPath } from './slugs.js';

const CATEGORY_LABELS = {
  gummies: 'Wellness gummies', rollon: 'Wellness roll-on', inhaler: 'Aromatherapy inhaler', liquid: 'Herbal wellness liquid'
};

// a built-in product (or an added one in the website's own product shape) as the plain form productView reads
const fromBuiltIn = p => ({
  id: p.id, name: p.name, short: p.short, category: p.cat, tag: p.tag, price: p.price, size: p.size,
  description: p.desc, ingredients: p.ing || [], directions: p.dosage || '', image: p.image || '', soldOut: false
});

// a product from GET /api/products: { id, name, short, category, tag, price, size, description, ingredients, directions,
// imageVersion, soldOut }. api: where the backend's pictures are served from.
const fromShop = p => ({ ...p, ingredients: p.ingredients || [], directions: p.directions || '' });

function productView(raw, api = '/api'){
  const base = PRODUCTS.find(p => p.id === raw.id);
  const image = raw.image
    || (base ? `/assets/seo/product-${raw.id}.webp` : (raw.imageVersion ? `${api}/products/${encodeURIComponent(raw.id)}/image?v=${raw.imageVersion}` : ''));
  return {
    id: raw.id,
    name: raw.name,
    short: raw.short || raw.name,
    category: raw.category,
    categoryLabel: CATEGORY_LABELS[raw.category] || 'Wellness product',
    tag: raw.tag || '',
    price: Number(raw.price),
    size: raw.size || '',
    description: raw.description || '',
    ingredients: raw.ingredients || [],
    directions: raw.directions || '',
    barcode: base?.barcode || '',
    soldOut: !!raw.soldOut,
    path: productPath(raw.id),
    image,
    details: DETAILS[raw.id] || null
  };
}

// questions people ask about a product, answered only from facts the site already states
function productFaqs(p, disclaimer){
  const d = p.details;
  const ingredients = d?.list?.length ? d.list.map(([name]) => name) : p.ingredients;
  const faqs = [{ q: `What is ${p.name}?`, a: (d?.intro?.[0] || p.description) }];
  if (ingredients.length) faqs.push({ q: `What is in ${p.name}?`, a: `${p.name} contains ${ingredients.join(', ')}.` });
  const use = d?.closing || p.directions;
  if (use) faqs.push({ q: `How do I use ${p.name}?`, a: use });
  faqs.push({
    q: `How much does ${p.name} cost?`,
    a: `${p.name} (${p.size}) costs ₹${p.price.toLocaleString('en-IN')} on the TranzLife website. Prices include all taxes.`
  });
  if (disclaimer) faqs.push({ q: `Is ${p.name} a medicine?`, a: disclaimer });
  return faqs.filter(f => f.a);
}

export { productView, fromBuiltIn, fromShop, productFaqs, CATEGORY_LABELS };
