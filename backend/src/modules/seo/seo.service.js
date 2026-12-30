// Search engines and AI assistants: the pages that come from the database, sent already filled in, and the files that
// list them. Everything a visitor's browser would draw by running scripts is in the page itself, in the same markup the
// browser draws (frontend/src/seo/views.js), plus the tags search engines read: title, description, canonical address,
// social cards and structured data (JSON-LD).
//   /stories, /stories/<story>        the stories on the admin panel's Stories page (published ones, with a cover photo)
//   /products, /products/<product>    the live catalogue: price and stock as the shop has them now
//   /sitemap.xml, /llms.txt           every page above, so a new story is listed the moment it is published
// A page is the website's template (seo.shell.js) with its <main> and <head> filled in. The browser then takes over
// (src/stories.js, src/product.js) for the bag and the live stock.
import { HttpError } from '../../lib/errors.js';
import {
  FACTS, articleNode, breadcrumbNode, clip, collectionNode, coverOf, createSite, faqNode, fromShop, graph, headTags,
  itemListNode, llmsTxt, llmsFullTxt, SECTION_PAGES, productIdFromSlug, productNode, productPageMain, productProblemMain, productRedirect,
  productView, productsIndexMain, sitemapXml, slugify, storyArticleMain, storyFaqs, storyListMain,
  storyPath, storyProblemMain, productFaqs, withHead
} from './seo.shared.js';

const API = '/api';
const SUFFIX = 'TranzLife Biosciences';

// "Title | TranzLife Biosciences" when that fits a search result, else the title alone
const pageTitle = title => (`${title} | ${SUFFIX}`.length <= 66 ? `${title} | ${SUFFIX}` : title);

// the template with its head tags and its <main> replaced (the function form keeps "$" in a story safe)
function fillShell(shell, { head, main, ssr }){
  return withHead(shell, head).replace(/<main\b([^>]*)>[\s\S]*?<\/main>/i,
    (m, attrs) => `<main${attrs.replace(/\sdata-ssr="[^"]*"/, '')} data-ssr="${ssr}">${main}</main>`);
}

const iso = d => (d ? new Date(d).toISOString() : '');

function createSeoService({ products, stories, shells, siteUrl, log = console }){
  const site = createSite(siteUrl);
  const withCover = s => ({ ...s, cover:coverOf(s, API) });

  // the live catalogue, as product views (price and stock as the shop has them now)
  async function catalogue(){
    const { products:list } = await products.shopCatalogue();
    return list.map(p => productView(fromShop(p), API));
  }
  const storyList = async () => (await stories.shopList()).stories.map(withCover);

  const page = async (template, tags, main, ssr, status = 200) => {
    const html = fillShell(await shells.get(template), { head:headTags(site, tags), main, ssr });
    return { status, html };
  };

  const notFoundPage = (template, title, path, main) => page(template, {
    title:pageTitle(title), description:'This page was not found on the TranzLife Biosciences website.', path, noindex:true
  }, main, '404', 404);

  // ---------- stories ----------
  async function storiesPage(category = 'all'){
    const list = await storyList();
    const cat = list.some(s => slugify(s.category) === category) ? category : 'all';
    const { html:main } = storyListMain({ stories:list, cat });
    return page('stories', {
      title:'Wellness Stories & Guides | TranzLife Biosciences',
      description:'Plain-spoken wellness guides from TranzLife: quitting smoking, lung health, immunity, liver care, everyday energy and period comfort.',
      path:'/stories',
      jsonLd:[graph(site,
        collectionNode(site, { name:'TranzLife Stories', description:'Wellness guides from TranzLife Biosciences.', path:'/stories' }),
        itemListNode(site, 'TranzLife stories', list.map(s => ({ name:s.title, path:storyPath(s.id) }))),
        breadcrumbNode(site, [['Home', '/'], ['Stories', '/stories']]))]
    }, main, cat === 'all' ? 'list' : `list:${cat}`);
  }

  async function storyPage(slug){
    let story;
    try { story = await stories.shopStory(slug); }
    catch(err){
      if (err instanceof HttpError && err.status === 404){
        return notFoundPage('stories', 'Story not found', '/stories', storyProblemMain('That story was not found. It may have been moved or removed.', false));
      }
      throw err;
    }
    const [list, catalog] = await Promise.all([storyList(), catalogue().catch(err => { log.warn(`[seo] no catalogue for a story page: ${err.message}`); return []; })]);
    const s = withCover(story);
    const more = list.filter(x => x.id !== s.id).sort((a, b) => (b.category === s.category) - (a.category === s.category)).slice(0, 3);
    const p = s.productId && catalog.find(x => x.id === s.productId);
    const main = storyArticleMain({
      story:s, more, product:p ? { id:p.id, name:p.name, tag:p.tag, size:p.size, price:p.price, img:p.image } : null
    });
    const path = storyPath(s.id);
    return page('stories', {
      title:pageTitle(s.title),
      description:clip(s.excerpt, 158),
      path,
      image:s.cover || undefined,
      imageAlt:s.coverAlt || s.title,
      type:'article',
      article:{ published:s.date, modified:iso(s.updatedAt) || s.date, section:s.category },
      jsonLd:[graph(site,
        articleNode(site, s, path),
        breadcrumbNode(site, [['Home', '/'], ['Stories', '/stories'], [s.title, path]]),
        faqNode(site, path, storyFaqs(s.body)))]
    }, main, `story:${s.id}`);
  }

  // ---------- products ----------
  async function productsPage(){
    const list = await catalogue();
    return page('product', {
      title:'TranzLife Products: Gummies, Inhaler, Roll-Ons & Tonics | TranzLife',
      description:'Shop every TranzLife plant-based wellness product: Lung Booster gummies, BreatheFree inhaler, CycleRelief and Reviva roll-ons, Liver Booster and Energy Booster. Prices include all taxes.',
      path:'/products',
      jsonLd:[graph(site,
        collectionNode(site, { name:'TranzLife products', description:'Plant-based wellness products from TranzLife Biosciences.', path:'/products' }),
        itemListNode(site, 'TranzLife products', list.map(p => ({ name:p.name, path:p.path }))),
        breadcrumbNode(site, [['Home', '/'], ['Products', '/products']]))]
    }, productsIndexMain({ products:list, disclaimer:FACTS.disclaimer }), 'products');
  }

  // slug: the address part. Returns { redirect } for a built-in product asked for by its plain id (/products/gummies)
  async function productPageFor(slug){
    const list = await catalogue();
    const ids = list.map(p => p.id);
    const moved = productRedirect(slug, ids);
    if (moved) return { redirect:moved };
    const p = list.find(x => x.id === productIdFromSlug(slug, ids));
    if (!p) return notFoundPage('product', 'Product not found', '/products', productProblemMain());
    const related = await storyList().catch(() => []);
    const own = related.filter(s => s.productId === p.id);
    const stories3 = (own.length ? own : related).slice(0, 3);
    const faqs = productFaqs(p, FACTS.disclaimer);
    return page('product', {
      title:pageTitle(`Buy ${p.name} Online`),
      description:`${clip(p.description, 120)} ${p.size}, ₹${p.price.toLocaleString('en-IN')}, inclusive of all taxes.`,
      path:p.path,
      image:p.image ? (/^\/assets\/seo\//.test(p.image) ? `/assets/seo/og-${p.id}.jpg` : p.image) : undefined,
      imageAlt:p.name,
      type:'website',
      jsonLd:[graph(site,
        productNode(site, { ...p, images:p.image ? [p.image] : [] , category:p.categoryLabel }),
        breadcrumbNode(site, [['Home', '/'], ['Products', '/products'], [p.name, p.path]]),
        faqNode(site, p.path, faqs))]
    }, productPageMain({ product:p, related:stories3, disclaimer:FACTS.disclaimer }), `product:${p.id}`);
  }

  // ---------- the files that list them ----------
  async function sitemap(){
    const [list, catalog] = await Promise.all([storyList(), catalogue()]);
    const newest = list.map(s => iso(s.updatedAt) || s.date).sort().pop();
    return sitemapXml(site, [
      { path:'/', images:[site.ogImage] },
      { path:'/products' },
      ...catalog.map(p => ({ path:p.path, images:p.image ? [p.image] : [] })),
      { path:'/stories', lastmod:newest },
      ...list.map(s => ({ path:storyPath(s.id), lastmod:iso(s.updatedAt) || s.date, images:s.cover ? [s.cover] : [] })),
      ...SECTION_PAGES.map(p => ({ path:p.path })),
      { path:'/policies' }
    ]);
  }

  async function llms(){
    const [list, catalog] = await Promise.all([storyList(), catalogue()]);
    return llmsTxt(site, {
      products:catalog,
      stories:list.map(s => ({ title:s.title, path:storyPath(s.id), excerpt:s.excerpt, category:s.category }))
    });
  }

  async function llmsFull(){
    const [list, catalog] = await Promise.all([storyList(), catalogue()]);
    const full = await Promise.all(list.map(s => stories.shopStory(s.id).catch(() => s)));
    return llmsFullTxt(site, {
      products:catalog,
      stories:full.map(s => ({ title:s.title, path:storyPath(s.id), excerpt:s.excerpt, category:s.category, date:s.date, body:s.body }))
    });
  }

  // the pages that changed when a story did, for IndexNow
  const storyPaths = id => [storyPath(id), '/stories'];

  return { site, storiesPage, storyPage, productsPage, productPage:productPageFor, sitemap, llms, llmsFull, storyPaths };
}

export { createSeoService, fillShell, pageTitle };
