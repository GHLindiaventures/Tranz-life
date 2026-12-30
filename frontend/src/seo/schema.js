// Structured data (schema.org JSON-LD): the same facts the page shows, in the form search engines and AI assistants
// read directly. Each page gets one graph ({ '@context', '@graph': [nodes] }); the nodes point at each other by @id.
// Only facts the website already states go in: no ratings or reviews are invented, and no health claims are added.
import { plain } from './head.js';

const SCHEMA = 'https://schema.org';

const orgId = site => site.abs('/#organization');
const siteId = site => site.abs('/#website');

function organizationNode(site){
  return {
    '@type': 'Organization',
    '@id': orgId(site),
    name: site.name,
    legalName: site.legalName,
    alternateName: site.alternateNames,
    url: site.abs('/'),
    logo: {
      '@type': 'ImageObject', '@id': site.abs('/#logo'), url: site.abs(site.logo), contentUrl: site.abs(site.logo),
      width: site.logoSize, height: site.logoSize, caption: site.name
    },
    image: [site.abs(site.logo), site.abs(site.ogImage)],
    description: site.description,
    slogan: site.tagline,
    email: site.email,
    telephone: site.phone,
    taxID: site.taxId,
    address: { '@type': 'PostalAddress', ...site.address },
    sameAs: site.sameAs,
    contactPoint: [{
      '@type': 'ContactPoint', contactType: 'customer support', email: site.email, telephone: site.phone,
      areaServed: 'IN', availableLanguage: ['English']
    }]
  };
}

function websiteNode(site){
  return {
    '@type': 'WebSite', '@id': siteId(site), url: site.abs('/'), name: site.name, alternateName: site.alternateNames,
    description: site.description,
    inLanguage: site.language, publisher: { '@id': orgId(site) }
  };
}

// items: [[name, path], …] from the home page down to the page itself
function breadcrumbNode(site, items){
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site.abs(path) }))
  };
}

// p: { id, name, description, path, images: [address, …], price, soldOut, category, barcode }
function productNode(site, p){
  const url = site.abs(p.path);
  const node = {
    '@type': 'Product',
    '@id': `${url}#product`,
    name: p.name,
    description: p.description,
    url,
    image: (p.images || []).map(site.abs),
    sku: p.id,
    category: p.category,
    brand: { '@type': 'Brand', name: site.shortName },
    manufacturer: { '@id': orgId(site) },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: site.currency,
      price: p.price,
      availability: `${SCHEMA}/${p.soldOut ? 'OutOfStock' : 'InStock'}`,
      itemCondition: `${SCHEMA}/NewCondition`,
      seller: { '@id': orgId(site) }
    }
  };
  // a 13-digit pack barcode is a GTIN-13 (EAN)
  if (/^\d{13}$/.test(p.barcode || '')) node.gtin13 = p.barcode;
  return node;
}

// a list of pages (the products, the stories): items: [{ name, path }]
function itemListNode(site, name, items){
  return {
    '@type': 'ItemList', name,
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, url: site.abs(it.path), name: it.name }))
  };
}

function collectionNode(site, { name, description, path }){
  return {
    '@type': 'CollectionPage', '@id': `${site.abs(path)}#page`, url: site.abs(path), name, description,
    inLanguage: site.language, isPartOf: { '@id': siteId(site) }, publisher: { '@id': orgId(site) }
  };
}

// s: a story with its text: { id, title, excerpt, body, category, minutes, date, updatedAt, cover }, path: its address
function articleNode(site, s, path){
  const url = site.abs(path);
  const words = String(s.body || '').split(/\s+/).filter(Boolean).length;
  const node = {
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    headline: s.title,
    description: plain(s.excerpt),
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: s.date,
    dateModified: s.updatedAt ? new Date(s.updatedAt).toISOString() : s.date,
    articleSection: s.category,
    inLanguage: site.language,
    wordCount: words,
    timeRequired: `PT${Math.max(1, Number(s.minutes) || 1)}M`,
    author: { '@id': orgId(site) },
    publisher: { '@id': orgId(site) },
    isPartOf: { '@id': siteId(site) }
  };
  if (s.cover) node.image = [site.abs(s.cover)];
  return node;
}

// the questions and answers written in a story (the "Q: … A: …" lines of its text)
function storyFaqs(body){
  const faqs = [];
  let cur = null;
  for (const raw of String(body ?? '').replace(/\r\n?/g, '\n').split('\n')){
    const line = raw.trim();
    let m;
    if (!line){ cur = null; continue; }
    if ((m = /^Q:\s*(.+)$/.exec(line))){ cur = { q: plain(m[1]), a: [] }; faqs.push(cur); continue; }
    if (cur && (m = /^A:\s*(.*)$/.exec(line))){ cur.a.push(m[1]); continue; }
    if (cur && cur.a.length) cur.a.push(line);
  }
  return faqs.map(f => ({ q: f.q, a: plain(f.a.join(' ')) })).filter(f => f.q && f.a);
}

// faqs: [{ q, a }]; null when there are none
function faqNode(site, path, faqs){
  if (!faqs?.length) return null;
  return {
    '@type': 'FAQPage', '@id': `${site.abs(path)}#faq`,
    mainEntity: faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
  };
}

// one page's structured data: the organization is on every page, so each graph stands on its own
function graph(site, ...nodes){
  return { '@context': SCHEMA, '@graph': [organizationNode(site), ...nodes.filter(Boolean)] };
}

export {
  organizationNode, websiteNode, breadcrumbNode, productNode, itemListNode, collectionNode, articleNode, storyFaqs,
  faqNode, graph
};
