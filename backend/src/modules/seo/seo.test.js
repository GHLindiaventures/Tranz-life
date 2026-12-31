// The pages and files for search engines and AI assistants, tried through the real app on an in-memory database.
import { request } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig } from '../../config.js';
import { connectDb } from '../../db/index.js';
import { migrate } from '../../db/migrate.js';
import { addBuiltInProducts } from '../products/products.service.js';
import * as stories from '../stories/stories.repo.js';
import { createIndexNow } from './indexnow.js';
import { createShells, BARE } from './seo.shell.js';
import { FACTS, createSite, headTags, llmsTxt, robotsTxt, sitemapXml, storyFaqs, withHead } from './seo.shared.js';

const quiet = { info(){}, warn(){}, error(){}, log(){} };
const SITE = 'https://tranzlife.in';

let db, server, base;
const get = async (path, opts) => {
  const res = await fetch(`${base}${path}`, { redirect:'manual', ...opts });
  return { res, text:await res.text() };
};

beforeAll(async () => {
  db = await connectDb({ log:quiet });
  await migrate(db, quiet);
  await addBuiltInProducts(db);
  await stories.insertStory(db, {
    id:'five-habits-for-a-happier-liver', title:'Five habits for a happier liver', category:'Liver & Digestion',
    excerpt:'Small daily habits that look after your liver.', minutes:4, date:'2026-12-01', status:'published', productId:'liver',
    coverAlt:'A bowl of greens',
    body:'Your liver works quietly all day.\n\n## Habit one\n\nEat more greens & bitter herbs.\n\nQ: How much water should I drink?\nA: Sip water through the day; **plain water** is enough.\n\n~ This is not medical advice.'
  });
  await stories.updateStory(db, 'five-habits-for-a-happier-liver', { coverUrl:'/assets/blogs/liver-the-silent-worker-cover.webp' });
  // a title that tries to break out of the structured data
  await stories.insertStory(db, {
    id:'sneaky', title:'Sneaky </script><b>title', category:'Immunity', excerpt:'x'.repeat(50), minutes:2, date:'2026-12-02',
    status:'published', productId:'', coverAlt:'', body:'A body that is long enough to be a story, about nothing in particular.'
  });
  await stories.updateStory(db, 'sneaky', { coverUrl:'/assets/blogs/sleep-for-more-energy-cover.webp' });
  await stories.insertStory(db, {
    id:'hidden-draft', title:'A hidden draft', category:'Immunity', excerpt:'not public', minutes:1, date:'2026-12-03', status:'hidden',
    productId:'', coverAlt:'', body:'A hidden story that readers must never see anywhere on the site.'
  });
  await stories.updateStory(db, 'hidden-draft', { coverUrl:'/assets/blogs/sleep-for-more-energy-cover.webp' });

  const config = { ...loadConfig({}), staticDir:'', seo:{ siteUrl:SITE, shellOrigin:'', indexNowKey:'' } };
  const app = createApp({ db, config, log:quiet });
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
  await db.close();
});

// fetch cannot send a Host header of its own, so this asks with node:http
const asHost = (host, path, method = 'GET') => new Promise((resolve, reject) => {
  const req = request({ host:'127.0.0.1', port:server.address().port, path, method, headers:{ host } }, res => {
    res.resume();
    res.on('end', () => resolve({ status:res.statusCode, location:res.headers.location }));
  });
  req.on('error', reject);
  req.end();
});

describe('the logo and icons', () => {
  it('links the same icons on every page', async () => {
    for (const path of ['/stories', '/stories/sneaky', '/products', '/products/liver-booster']){
      const { text } = await get(path);
      expect(text).toContain('<link rel="icon" href="/favicon.ico" sizes="48x48">');
      expect(text).toContain('<link rel="icon" type="image/png" href="/favicon.png" sizes="96x96">');
      expect(text).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png">');
      expect(text).toContain('<link rel="manifest" href="/site.webmanifest">');
      expect(text.match(/<link rel="icon"/g)).toHaveLength(3);
    }
  });

  it('tells search engines the logo and the names the business goes by', async () => {
    const { text } = await get('/products/liver-booster');
    const graph = JSON.parse(text.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
    const org = graph.find(n => n['@type'] === 'Organization');
    expect(org.logo).toMatchObject({ '@type':'ImageObject', url:`${SITE}/assets/seo/logo-600.png`, width:600, height:600 });
    expect(org.alternateName).toEqual(['TranzLife', 'Tranz Life']);
  });
});

describe('addresses', () => {
  it('sends www to the one canonical address, keeping the path', async () => {
    expect(await asHost('www.tranzlife.in', '/stories/sneaky?x=1')).toEqual({ status:301, location:`${SITE}/stories/sneaky?x=1` });
  });

  it('leaves the API, other hosts and other methods alone', async () => {
    expect((await asHost('www.tranzlife.in', '/api/health')).status).toBe(200);
    expect((await asHost('tranzlife.in', '/stories/sneaky')).status).toBe(200);
    expect((await asHost('localhost:8787', '/stories/sneaky')).status).toBe(200);
    expect((await asHost('www.tranzlife.in', '/api/health', 'POST')).status).not.toBe(301);
  });

  it('sends the old stories.html to /stories', async () => {
    const { res } = await get('/stories.html');
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/stories');
  });
});

describe('a story page', () => {
  it('carries the whole story and the tags search engines read', async () => {
    const { res, text } = await get('/stories/five-habits-for-a-happier-liver');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(res.headers.get('cache-control')).toContain('s-maxage=300');
    expect(text).toContain('<title>Five habits for a happier liver | TranzLife Biosciences</title>');
    expect(text).toContain(`<link rel="canonical" href="${SITE}/stories/five-habits-for-a-happier-liver">`);
    expect(text).toContain('<meta property="og:type" content="article">');
    expect(text).toContain(`<meta property="og:image" content="${SITE}/assets/blogs/liver-the-silent-worker-cover.webp">`);
    expect(text).toContain('<main class="st-main" id="stories" aria-live="polite" data-ssr="story:five-habits-for-a-happier-liver">');
    expect(text).toContain('<h1>Five habits for a happier liver</h1>');
    expect(text).toContain('Your liver works quietly all day.');
    expect(text).toContain('Eat more greens &amp; bitter herbs.');
    // its product, and links to the other stories
    expect(text).toContain('href="/products/liver-booster"');
    expect(text).toContain('href="/stories/liver-the-silent-worker"');
  });

  it('describes the story as an article with its questions and answers', async () => {
    const { text } = await get('/stories/five-habits-for-a-happier-liver');
    const graphs = [...text.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    expect(graphs).toHaveLength(1);
    const types = graphs[0]['@graph'].map(n => n['@type']);
    expect(types).toEqual(expect.arrayContaining(['Organization', 'BlogPosting', 'BreadcrumbList', 'FAQPage']));
    const article = graphs[0]['@graph'].find(n => n['@type'] === 'BlogPosting');
    expect(article).toMatchObject({ headline:'Five habits for a happier liver', datePublished:'2026-12-01', articleSection:'Liver & Digestion' });
    const faq = graphs[0]['@graph'].find(n => n['@type'] === 'FAQPage');
    expect(faq.mainEntity[0].acceptedAnswer.text).toBe('Sip water through the day; plain water is enough.');
  });

  it('cannot be made to close its own structured data', async () => {
    const { text } = await get('/stories/sneaky');
    const scripts = text.match(/<script type="application\/ld\+json">/g);
    expect(scripts).toHaveLength(1);
    const json = text.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1];
    expect(JSON.parse(json)['@graph'].find(n => n['@type'] === 'BlogPosting').headline).toBe('Sneaky </script><b>title');
    expect(text).not.toContain('<b>title');
  });

  it('is not found for a hidden or missing story', async () => {
    for (const slug of ['hidden-draft', 'no-such-story', 'Bad%20Slug']){
      const { res, text } = await get(`/stories/${slug}`);
      expect(res.status).toBe(404);
      expect(text).toContain('<meta name="robots" content="noindex, nofollow">');
      expect(text).not.toContain('rel="canonical"');
    }
  });
});

describe('the stories list', () => {
  it('links every published story and none that is hidden', async () => {
    const { res, text } = await get('/stories');
    expect(res.status).toBe(200);
    expect(text).toContain(`<link rel="canonical" href="${SITE}/stories">`);
    expect(text).toContain('href="/stories/five-habits-for-a-happier-liver"');
    expect(text).toContain('href="/stories/sneaky"');
    expect(text).not.toContain('hidden-draft');
    expect(text).toContain('data-ssr="list"');
  });

  it('keeps one canonical address for a category view', async () => {
    const { text } = await get('/stories?category=immunity');
    expect(text).toContain(`<link rel="canonical" href="${SITE}/stories">`);
    expect(text).toContain('data-ssr="list:immunity"');
  });
});

describe('the product pages', () => {
  it('describes a product with its live price', async () => {
    const { res, text } = await get('/products/lung-booster-gummies');
    expect(res.status).toBe(200);
    expect(text).toContain('<h1>TranzLife Lung Booster Gummies</h1>');
    expect(text).toContain(`<link rel="canonical" href="${SITE}/products/lung-booster-gummies">`);
    expect(text).toContain(`<meta property="og:image" content="${SITE}/assets/seo/og-gummies.jpg">`);
    expect(text).toContain('Add to bag');
    const graph = JSON.parse(text.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
    const product = graph.find(n => n['@type'] === 'Product');
    expect(product).toMatchObject({ name:'TranzLife Lung Booster Gummies', sku:'gummies', gtin13:'8906132540147' });
    expect(product.offers).toMatchObject({ price:499, priceCurrency:'INR', availability:'https://schema.org/InStock' });
    expect(graph.map(n => n['@type'])).toEqual(expect.arrayContaining(['BreadcrumbList', 'FAQPage']));
    // no rating is made up
    expect(JSON.stringify(graph)).not.toContain('aggregateRating');
  });

  it('sends a built-in product asked for by its plain id to its own address', async () => {
    const { res } = await get('/products/gummies');
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/products/lung-booster-gummies');
  });

  it('is not found for an unknown product', async () => {
    const { res, text } = await get('/products/nothing-here');
    expect(res.status).toBe(404);
    expect(text).toContain('noindex');
  });

  it('lists every product', async () => {
    const { text } = await get('/products');
    for (const slug of ['lung-booster-gummies', 'breathefree-aromatherapy-inhaler', 'cyclerelief-roll-on', 'reviva-roll-on', 'liver-booster', 'energy-booster']){
      expect(text).toContain(`href="/products/${slug}"`);
    }
  });
});

describe('the sitemap and llms.txt', () => {
  it('lists the pages worth reading, with each story\'s date', async () => {
    const { res, text } = await get('/sitemap.xml');
    expect(res.headers.get('content-type')).toContain('application/xml');
    expect(text).toContain(`<loc>${SITE}/</loc>`);
    expect(text).toContain(`<loc>${SITE}/products/liver-booster</loc>`);
    expect(text).toContain(`<loc>${SITE}/stories/five-habits-for-a-happier-liver</loc>`);
    // the date the story was last changed on the admin panel
    expect(text).toMatch(/<loc>https:\/\/tranzlife\.in\/stories\/sneaky<\/loc>\s*<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    expect(text).not.toContain('hidden-draft');
    expect(text).not.toContain('/admin');
    expect(text).not.toContain('/account');
  });

  it('tells AI assistants what the site is', async () => {
    const { res, text } = await get('/llms.txt');
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(text.startsWith('# TranzLife Biosciences')).toBe(true);
    expect(text).toContain(`[TranzLife Liver Booster](${SITE}/products/liver-booster)`);
    expect(text).toContain(`[Five habits for a happier liver](${SITE}/stories/five-habits-for-a-happier-liver)`);
    expect(text).not.toContain('hidden-draft');
  });
});

describe('robots.txt', () => {
  const robots = robotsTxt(createSite(SITE));
  it('welcomes search engines and AI assistants to the public pages', () => {
    for (const bot of ['Googlebot', 'Bingbot', 'GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']){
      expect(robots).toContain(`User-agent: ${bot}`);
    }
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(robots).not.toMatch(/^Disallow: \/$/m);
  });
  it('keeps the private parts private but lets pictures through', () => {
    for (const path of ['/admin', '/account', '/api/', '/_shell/']) expect(robots).toContain(`Disallow: ${path}`);
    expect(robots).toContain('Allow: /api/stories/photos/');
    expect(robots).toContain('Allow: /api/products/*/image');
  });
});

describe('the building blocks', () => {
  it('writes the head tags of a page', () => {
    const tags = headTags(createSite(SITE), { title:'A "quoted" <title>', description:'d', path:'/x' });
    expect(tags).toContain('<title>A &quot;quoted&quot; &lt;title&gt;</title>');
    expect(tags).toContain(`<link rel="canonical" href="${SITE}/x">`);
  });

  it('leaves no tags on a page that must not be indexed', () => {
    const tags = headTags(createSite(SITE), { title:'t', description:'d', path:'/account', noindex:true });
    expect(tags).toContain('noindex, nofollow');
    expect(tags).not.toContain('canonical');
    expect(tags).not.toContain('og:title');
  });

  it('replaces a page\'s own tags instead of adding to them', () => {
    const html = '<html><head><title>Old</title><meta name="description" content="old"><meta property="og:title" content="old"><link rel="canonical" href="/old"></head><body></body></html>';
    const out = withHead(html, '  <title>New</title>');
    expect(out).toContain('<title>New</title>');
    expect(out).not.toContain('Old');
    expect(out).not.toContain('og:title');
    expect(out.match(/<title>/g)).toHaveLength(1);
  });

  it('reads the questions out of a story', () => {
    expect(storyFaqs('Q: One?\nA: Yes, **really**.\n\nQ: Two?\nA: No.\nStill no.')).toEqual([
      { q:'One?', a:'Yes, really.' }, { q:'Two?', a:'No. Still no.' }
    ]);
  });

  it('files an address under the canonical site, whatever the setting looks like', () => {
    expect(createSite('https://example.com///').abs('/a')).toBe('https://example.com/a');
    expect(createSite('').abs('b')).toBe('https://tranzlife.in/b');
  });

  it('writes a sitemap and llms.txt that escape their text', () => {
    const site = createSite(SITE);
    expect(sitemapXml(site, [{ path:'/a?b=1&c=2', images:['/x.jpg'] }])).toContain('<loc>https://tranzlife.in/a?b=1&amp;c=2</loc>');
    expect(llmsTxt(site, { products:[], stories:[] })).toContain(FACTS.email);
  });
});

describe('the page templates', () => {
  it('fall back to a bare page that still has a <main>', async () => {
    const shells = createShells({ origin:'', dir:new URL('file:///definitely/not/here/'), log:quiet });
    expect(await shells.get('stories')).toBe(BARE);
  });

  it('are fetched from the website when they are not on disk, and kept for a few minutes', async () => {
    let calls = 0;
    const fetchImpl = async () => { calls++; return { ok:true, status:200, text:async () => '<html><head></head><body><main id="stories"></main></body></html>' }; };
    let time = 0;
    const shells = createShells({ origin:'https://site.test', dir:new URL('file:///definitely/not/here/'), fetchImpl, log:quiet, now:() => time });
    expect(await shells.get('stories')).toContain('<main id="stories">');
    await shells.get('stories');
    expect(calls).toBe(1);
    time += 6 * 60e3;
    await shells.get('stories');
    expect(calls).toBe(2);
  });
});

describe('IndexNow', () => {
  it('stays quiet without a key', async () => {
    let called = false;
    const nope = createIndexNow({ key:'', siteUrl:SITE, fetchImpl:async () => { called = true; return { status:200 }; }, log:quiet });
    expect(nope.enabled).toBe(false);
    expect(await nope.submit(['/stories/x'])).toBe(false);
    expect(called).toBe(false);
  });

  it('announces changed pages and never throws', async () => {
    const sent = [];
    const ok = createIndexNow({ key:'abcdef123456', siteUrl:SITE, fetchImpl:async (url, init) => { sent.push(JSON.parse(init.body)); return { status:202 }; }, log:quiet });
    expect(await ok.submit(['/stories/x', '/stories/x', '/stories'])).toBe(true);
    expect(sent[0]).toEqual({ host:'tranzlife.in', key:'abcdef123456', keyLocation:`${SITE}/abcdef123456.txt`, urlList:[`${SITE}/stories/x`, `${SITE}/stories`] });
    const down = createIndexNow({ key:'abcdef123456', siteUrl:SITE, fetchImpl:async () => { throw new Error('offline'); }, log:quiet });
    expect(await down.submit(['/stories/x'])).toBe(false);
  });
});
