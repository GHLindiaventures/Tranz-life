// The search tags of the pages that are built with the website (scripts/seo-plugin.js adds them to each HTML file at
// build time). The pages that come from the database (a story, a product, the lists) are made by backend/src/modules/seo.
import { PRODUCTS } from '../data/products.js';
import { esc } from '../utils/html.js';
import { fromBuiltIn, productView } from './catalog.js';
import { graph, itemListNode, websiteNode } from './schema.js';

// file name -> the page's tags (without the site: those come from createSite)
function staticPage(site, file){
  const products = PRODUCTS.map(p => productView(fromBuiltIn(p)));
  switch (file){
    case 'index.html':
      return {
        title: 'TranzLife Biosciences: Plant-Based Ayurvedic Wellness Products',
        description: 'Plant-based Ayurvedic wellness products from TranzLife: Lung Booster gummies, BreatheFree inhaler, '
          + 'roll-ons, Liver Booster and Energy Booster. Made in India, delivered across India.',
        path: '/',
        jsonLd: [graph(site, websiteNode(site),
          itemListNode(site, 'TranzLife products', products.map(p => ({ name: p.name, path: p.path }))))]
      };
    case 'policies.html':
      return {
        title: 'Policies | TranzLife Biosciences',
        description: 'Terms and conditions, privacy policy, shipping and delivery, cancellation and refunds, health disclaimer '
          + 'and grievance contact for TranzLife Biosciences.',
        path: '/policies',
        jsonLd: [graph(site, websiteNode(site))]
      };
    case 'sitemap.html':
      return {
        title: 'Sitemap | TranzLife Biosciences',
        description: 'Every page of the TranzLife Biosciences website in one place: products, stories, company information, help and policies.',
        path: '/sitemap'
      };
    case 'account.html':
      return { title: 'My Account | TranzLife Biosciences', description: 'Your TranzLife orders, profile and saved addresses.', path: '/account', noindex: true };
    case 'admin.html':
      return { title: 'TranzLife Admin', description: 'TranzLife staff panel.', path: '/admin', noindex: true };
    // the page templates the backend fills in (see modules/seo): never indexed as they are
    case 'stories.html':
    case 'product.html':
      return { title: 'TranzLife Biosciences', description: 'TranzLife Biosciences.', path: '/', noindex: true };
    default:
      return null;
  }
}

// What a visitor without scripts (and a crawler that does not run them) reads on the home page, whose sections are
// drawn by scripts. Plain links to every product page, so every product can be reached without running anything.
function homeNoscript(site){
  const items = PRODUCTS.map(p => productView(fromBuiltIn(p)));
  return `<noscript>
    <div style="position:relative;z-index:1000;background:#e9efe3;color:#1f4423;padding:28px 20px;font-family:Archivo,Arial,sans-serif;line-height:1.55">
      <h2 style="margin:0 0 8px">${esc(site.name)}: ${esc(site.tagline)}</h2>
      <p>${esc(site.description)}</p>
      <h2 style="margin:18px 0 6px">Products</h2>
      <ul>${items.map(p => `<li><a href="${esc(p.path)}">${esc(p.name)}</a>: ${esc(p.description)} ${esc(p.size)}, ₹${p.price.toLocaleString('en-IN')}.</li>`).join('')}</ul>
      <p><a href="/products">All products</a> · <a href="/stories">Stories</a> · <a href="/policies">Policies</a> · <a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>
      <style>.loader{display:none!important}</style>
    </div>
  </noscript>`;
}

export { staticPage, homeNoscript };
