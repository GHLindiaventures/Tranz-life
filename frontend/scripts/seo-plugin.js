// Vite plugin: the search-engine side of the build.
//   every page     gets its title, description, canonical address, social cards and structured data (src/seo/pages.js)
//   the home page  also gets a plain-text list of products for visitors and crawlers that do not run scripts
//   build          writes robots.txt, and moves the two page templates (stories.html, product.html) to _shell/, so
//                  /stories and /products are answered by the backend, which fills in the stories and products
//                  (backend/src/modules/seo)
//   dev / preview  /stories/<story>, /products/<product> and the clean addresses (/policies, /sitemap, /account) open
//                  the right page, since there is no host here to do it
// The sitemap and llms.txt change whenever a story or product does, so the backend makes those, not the build.
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { basename, join } from 'node:path';
import { robotsTxt } from '../src/seo/crawlers.js';
import { headTags, withHead } from '../src/seo/head.js';
import { homeNoscript, staticPage } from '../src/seo/pages.js';
import { createSite } from '../src/seo/site.js';

const TEMPLATES = ['stories.html', 'product.html'];

// request path -> the page that shows it; shell: the folder the templates are in (_shell/ once built)
function pageFor(pathname, shell){
  const t = name => `${shell}${name}`;
  if (/^\/stories(\/.*)?$/.test(pathname)) return t('stories.html');
  if (/^\/products(\/.*)?$/.test(pathname)) return t('product.html');
  const m = /^\/(policies|sitemap|account)\/?$/.exec(pathname);
  return m ? `/${m[1]}.html` : null;
}

function seoPlugin({ siteUrl, single = false } = {}){
  const site = createSite(siteUrl);
  let outDir = '';
  const redirect = shell => (req, res, next) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/robots.txt'){
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.end(robotsTxt(site));
    }
    const page = pageFor(url.pathname, shell);
    if (page) req.url = page + url.search;
    next();
  };
  return {
    name: 'tranzlife-seo',
    configResolved(config){ outDir = join(config.root, config.build.outDir); },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx){
        if (single) return html;
        const file = basename(String(ctx.path || '').split('?')[0]);
        const page = staticPage(site, file);
        if (!page) return html;
        let out = withHead(html, headTags(site, page));
        if (file === 'index.html') out = out.replace(/<body([^>]*)>/i, m => `${m}\n  ${homeNoscript(site)}`);
        return out;
      }
    },
    configureServer(server){ if (!single) server.middlewares.use(redirect('/')); },
    configurePreviewServer(server){ if (!single) server.middlewares.use(redirect('/_shell/')); },
    generateBundle(){
      if (single) return;
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt(site) });
    },
    writeBundle(){
      if (single) return;
      mkdirSync(join(outDir, '_shell'), { recursive: true });
      for (const name of TEMPLATES){
        const from = join(outDir, name);
        if (existsSync(from)) renameSync(from, join(outDir, '_shell', name));
      }
    }
  };
}

export { seoPlugin };
