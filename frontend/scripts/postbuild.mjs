// After `next build`: out/sitemap/, out/policies/, out/account/, ... hold Next's page data (__next.*) that <Link> loads
// to change pages without a reload, so they are kept. (backend/src/app.js serves /sitemap as sitemap.html even though a
// sitemap/ folder exists; Vercel's cleanUrls does the same.)
// Then the search-engine side (docs/seo.md): the Stories and Products pages move to out/_shell/ (stories.html,
// product.html), the templates the backend fills in for /stories and /products (backend/src/modules/seo), and
// robots.txt is written (src/seo/crawlers.js). The sitemap and llms.txt change with the stories and products, so the
// backend makes those.
import { cpSync, renameSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { robotsTxt } from '../src/seo/crawlers.js';
import { createSite } from '../src/seo/site.js';

const nextBuild = fileURLToPath(new URL('../.next-build', import.meta.url));
const out = fileURLToPath(new URL('../out', import.meta.url));

if (existsSync(join(nextBuild, 'index.html'))) {
  rmSync(out, { recursive: true, force: true });
  try {
    renameSync(nextBuild, out);
  } catch {
    cpSync(nextBuild, out, { recursive: true });
    rmSync(nextBuild, { recursive: true, force: true });
  }
}

if (!existsSync(out)) { console.error('postbuild: out/ not found'); process.exit(1); }

const TEMPLATES = [['stories.html', 'stories.html'], ['products.html', 'product.html']];
mkdirSync(join(out, '_shell'), { recursive: true });
for (const [from, to] of TEMPLATES) {
  if (!existsSync(join(out, from))) { console.error(`postbuild: out/${from} not found`); process.exit(1); }
  renameSync(join(out, from), join(out, '_shell', to));
}
writeFileSync(join(out, 'robots.txt'), robotsTxt(createSite((process.env.SEO_SITE_URL || '').trim() || undefined)));
console.log('postbuild: page templates in out/_shell/, robots.txt written');
