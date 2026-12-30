// The page templates the backend fills in: the website's stories and product pages with an empty <main>, built by Next.js
// into frontend/out/_shell/ (scripts/postbuild.mjs). They carry the site's menu, footer, styles and scripts, whose file
// names change with every build, so the backend always reads the templates of the build it runs next to:
//   1. this computer's disk  (npm start, or a build next to the backend)
//   2. the website's own public address (/_shell/<name>): on Vercel the website and the API are deployed together,
//      but the API's files do not include the built website
//   3. a bare page, so a crawler still gets the whole story or product when neither is there (it just has no styling)
// Templates are kept for a few minutes; a new deploy is picked up as soon as they expire.
import { readFile } from 'node:fs/promises';

const DIR = new URL('../../../../frontend/out/_shell/', import.meta.url);
const KEEP_MS = 5 * 60e3;

const BARE = '<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n'
  + '  <meta name="viewport" content="width=device-width, initial-scale=1">\n</head>\n<body>\n<main></main>\n</body>\n</html>\n';

// origin: the website's public address to fetch templates from ('' = disk only)
function createShells({ origin = '', dir = DIR, fetchImpl = globalThis.fetch, log = console, now = Date.now } = {}){
  const kept = new Map();   // name -> { html, at }

  async function load(name){
    try { return await readFile(new URL(`${name}.html`, dir), 'utf8'); }
    catch(err){ if (err.code !== 'ENOENT') log.warn(`[seo] could not read the ${name} template: ${err.message}`); }
    if (!origin || !fetchImpl) return null;
    try {
      const res = await fetchImpl(`${origin}/_shell/${name}`, { headers:{ accept:'text/html' }, signal:AbortSignal.timeout(4000) });
      const html = res.ok ? await res.text() : '';
      if (/<main\b/i.test(html)) return html;
      log.warn(`[seo] ${origin}/_shell/${name} answered ${res.status} without a page`);
    } catch(err){ log.warn(`[seo] could not fetch the ${name} template: ${err.message}`); }
    return null;
  }

  // the template, or the bare page
  async function get(name){
    const hit = kept.get(name);
    if (hit && now() - hit.at < KEEP_MS) return hit.html;
    const html = await load(name);
    // a bare page is not kept: the next request tries the real one again
    if (html) kept.set(name, { html, at:now() });
    return html || hit?.html || BARE;
  }

  return { get };
}

export { createShells, BARE };
