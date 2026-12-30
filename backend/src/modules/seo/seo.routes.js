// The pages and files for search engines and AI assistants (seo.service.js), at the website's own addresses, outside /api:
//   GET /sitemap.xml            every page worth reading, a story with the date it last changed
//   GET /llms-full.txt          every section, product and story as one plain-text file
//   GET /llms.txt               a plain-text map of the site for AI assistants
//   GET /stories                the stories, already written into the page
//   GET /stories/:story         one story
//   GET /products               the products
//   GET /products/:product      one product (a built-in product asked for by its plain id is sent to its own address)
// Vercel sends these addresses to the API function (vercel.json rewrites); the built website's own pages are untouched.
// Answers are cached by the host's CDN for 5 minutes (a day while it fetches a fresh copy), so a crawler or a busy
// day does not reach the database every time; the browser always asks again.
import { Router } from 'express';

const HTML_CACHE = 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400';
const MISSING_CACHE = 'public, max-age=0, s-maxage=60';

// www.tranzlife.in -> tranzlife.in (a permanent redirect, so search engines keep one address per page). Only for
// page requests: the API and anything but GET/HEAD are left alone. Needs the host's proxy to pass the Host header on
// (TRUST_PROXY=true); a request whose Host is something else (localhost, an IP address) is never redirected.
function canonicalHost({ siteUrl }){
  let apex = '';
  try { apex = new URL(siteUrl).hostname; } catch(err){ return (req, res, next) => next(); }
  const www = `www.${apex}`;
  return (req, res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && req.hostname === www && !req.path.startsWith('/api/')){
      return res.redirect(301, `${siteUrl}${req.originalUrl}`);
    }
    next();
  };
}

function seoRoutes({ seo, log = console }){
  const r = Router();

  // the old address of the stories page (a link with #<story> on the end carries on to /stories/<story> in the browser)
  r.get('/stories.html', (req, res) => res.redirect(301, '/stories'));

  const sendPage = (res, { status, html }) => {
    res.status(status).set({
      'Content-Type':'text/html; charset=utf-8',
      'Cache-Control':status === 200 ? HTML_CACHE : MISSING_CACHE,
      'X-Content-Type-Options':'nosniff'
    }).send(html);
  };

  // a page that cannot be made right now (the database is down): crawlers are told to come back, not to forget the page
  const failed = (res, err) => {
    log.error('[seo]', err);
    res.status(503).set({ 'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'no-store', 'Retry-After':'120' })
      .send('This page is not available right now. Please try again in a few minutes.');
  };

  const guard = handler => async (req, res) => {
    try { await handler(req, res); }
    catch(err){ failed(res, err); }
  };

  r.get('/sitemap.xml', guard(async (req, res) => {
    res.set({ 'Content-Type':'application/xml; charset=utf-8', 'Cache-Control':HTML_CACHE }).send(await seo.sitemap());
  }));

  r.get('/llms-full.txt', guard(async (req, res) => {
    res.set({ 'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':HTML_CACHE }).send(await seo.llmsFull());
  }));

  r.get('/llms.txt', guard(async (req, res) => {
    res.set({ 'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':HTML_CACHE }).send(await seo.llms());
  }));

  r.get('/stories', guard(async (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    sendPage(res, await seo.storiesPage(category));
  }));
  r.get('/stories/:story', guard(async (req, res) => sendPage(res, await seo.storyPage(req.params.story))));

  r.get('/products', guard(async (req, res) => sendPage(res, await seo.productsPage())));
  r.get('/products/:product', guard(async (req, res) => {
    const out = await seo.productPage(req.params.product);
    if (out.redirect) return res.redirect(301, out.redirect);
    sendPage(res, out);
  }));

  return r;
}

export { seoRoutes, canonicalHost };
