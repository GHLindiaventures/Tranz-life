// After `next build`: out/stories/, out/policies/, ... hold only Next's prefetch data for in-app navigation,
// which this site does not use (every link is a full page load). Their being there makes Express and nginx
// answer /stories with a redirect to /stories/ (a 404) instead of serving stories.html, so they are removed.
// A folder is removed only if every file in it is Next's own (__next.*).
// Then the search-engine side (docs/seo.md): the Stories and Products pages move to out/_shell/ (stories.html,
// product.html), the templates the backend fills in for /stories and /products (backend/src/modules/seo), and
// robots.txt is written (src/seo/crawlers.js). The sitemap and llms.txt change with the stories and products, so the
// backend makes those.
import { cpSync, readdirSync, renameSync, rmSync, statSync, existsSync } from 'node:fs';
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

for (const name of readdirSync(out)) {
  const dir = join(out, name);
  if (!statSync(dir).isDirectory() || !existsSync(join(out, `${name}.html`))) continue;
  const files = readdirSync(dir);
  if (files.every(f => f.startsWith('__next.'))) {
    rmSync(dir, { recursive: true });
    console.log(`postbuild: removed out/${name}/`);
  } else {
    console.warn(`postbuild: kept out/${name}/ (has other files)`);
  }
}

const TEMPLATES = [['stories.html', 'stories.html'], ['products.html', 'product.html']];
mkdirSync(join(out, '_shell'), { recursive: true });
for (const [from, to] of TEMPLATES) {
  if (!existsSync(join(out, from))) { console.error(`postbuild: out/${from} not found`); process.exit(1); }
  renameSync(join(out, from), join(out, '_shell', to));
}
writeFileSync(join(out, 'robots.txt'), robotsTxt(createSite((process.env.SEO_SITE_URL || '').trim() || undefined)));
console.log('postbuild: page templates in out/_shell/, robots.txt written');
