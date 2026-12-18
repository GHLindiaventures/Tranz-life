// The <head> tags a search engine, a social share card or an AI assistant reads: title, description, canonical address,
// robots, Open Graph, Twitter card and structured data (JSON-LD). Pure text in, text out.
import { esc } from '../utils/html.js';

const ROBOTS_ON = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const ROBOTS_OFF = 'noindex, nofollow';

// at most n characters, cut at a word end ("…" added when something was cut)
function clip(text, n){
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  return `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…`;
}

// the text of a markdown-ish line without its marks (**bold**, [link](address))
const plain = t => String(t ?? '').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();

// JSON that is safe inside <script>: "<" is escaped (as a unicode escape), so no text can close the script early
const jsonLd = data => JSON.stringify(data).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, c => `\\u${c.charCodeAt(0).toString(16)}`);

const meta = (attr, name, content) => `  <meta ${attr}="${name}" content="${esc(content)}">`;

// page: { title, description, path, image, imageAlt, type, noindex, jsonLd: [graph, …], article: { published, modified, section } }
function headTags(site, page){
  const url = site.abs(page.path || '/');
  const title = clip(page.title, 70);
  const description = clip(page.description || site.description, 200);
  const image = site.abs(page.image || site.ogImage);
  const imageAlt = page.imageAlt || title;
  const lines = [`  <title>${esc(title)}</title>`, meta('name', 'description', description)];
  // the site's icon: Google shows it beside every search result, and browsers in their tabs. The same on every page.
  const i = site.icons;
  lines.push(
    `  <link rel="icon" href="${i.ico}" sizes="48x48">`,
    `  <link rel="icon" type="image/png" href="${i.png96}" sizes="96x96">`,
    `  <link rel="icon" type="image/png" href="${i.png192}" sizes="192x192">`,
    `  <link rel="apple-touch-icon" href="${i.apple}">`,
    `  <link rel="manifest" href="${i.manifest}">`,
    meta('name', 'application-name', site.shortName),
    meta('name', 'apple-mobile-web-app-title', site.shortName)
  );
  lines.push(meta('name', 'robots', page.noindex ? ROBOTS_OFF : ROBOTS_ON));
  if (!page.noindex){
    lines.push(`  <link rel="canonical" href="${esc(url)}">`);
    lines.push(
      meta('property', 'og:site_name', site.name),
      meta('property', 'og:locale', site.locale),
      meta('property', 'og:type', page.type || 'website'),
      meta('property', 'og:title', title),
      meta('property', 'og:description', description),
      meta('property', 'og:url', url),
      meta('property', 'og:image', image),
      meta('property', 'og:image:alt', imageAlt)
    );
    if (page.image === undefined) lines.push(meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630'));
    if (page.article){
      const a = page.article;
      if (a.published) lines.push(meta('property', 'article:published_time', a.published));
      if (a.modified) lines.push(meta('property', 'article:modified_time', a.modified));
      if (a.section) lines.push(meta('property', 'article:section', a.section));
    }
    lines.push(
      meta('name', 'twitter:card', 'summary_large_image'),
      meta('name', 'twitter:title', title),
      meta('name', 'twitter:description', description),
      meta('name', 'twitter:image', image),
      meta('name', 'twitter:image:alt', imageAlt)
    );
    for (const graph of page.jsonLd || []) lines.push(`  <script type="application/ld+json">${jsonLd(graph)}</script>`);
  }
  return lines.join('\n');
}

// the tags a page may already carry by hand, removed before the generated ones go in (so nothing is said twice)
const OLD_TAGS = [
  /[ \t]*<title>[\s\S]*?<\/title>[ \t]*\r?\n?/gi,
  /[ \t]*<meta\s+name=["'](?:description|robots|keywords|twitter:[^"']*)["'][^>]*>[ \t]*\r?\n?/gi,
  /[ \t]*<meta\s+property=["'](?:og|article):[^"']*["'][^>]*>[ \t]*\r?\n?/gi,
  /[ \t]*<link\s+rel=["']canonical["'][^>]*>[ \t]*\r?\n?/gi,
  /[ \t]*<link\s+rel=["'](?:shortcut icon|icon|apple-touch-icon|manifest)["'][^>]*>[ \t]*\r?\n?/gi,
  /[ \t]*<meta\s+name=["'](?:application-name|apple-mobile-web-app-title)["'][^>]*>[ \t]*\r?\n?/gi,
  /[ \t]*<script\s+type=["']application\/ld\+json["']>[\s\S]*?<\/script>[ \t]*\r?\n?/gi
];

// html with its own SEO tags swapped for `tags` (placed at the end of <head>)
function withHead(html, tags){
  const end = html.search(/<\/head>/i);
  if (end < 0) return html;
  let head = html.slice(0, end);
  for (const re of OLD_TAGS) head = head.replace(re, '');
  return `${head.replace(/\s+$/, '')}\n${tags}\n${html.slice(end)}`;
}

export { headTags, withHead, clip, plain, jsonLd, ROBOTS_ON, ROBOTS_OFF };
