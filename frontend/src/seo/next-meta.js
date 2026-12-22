// The search tags of the pages Next.js builds (home, policies, sitemap, account, admin), from the same page list the
// backend's pages use (pages.js): title, description, canonical address, robots, social cards, icons, and the
// structured data (JSON-LD) as script text. The story and product pages get theirs from the backend (modules/seo).
import { clip, jsonLd, ROBOTS_OFF, ROBOTS_ON } from './head.js';
import { homeNoscript, staticPage } from './pages.js';
import { createSite } from './site.js';

// SEO_SITE_URL changes the address every page is filed under (site.js), read when the site is built
const site = createSite((process.env.SEO_SITE_URL || '').trim() || undefined);

// file: the page's name in pages.js ('index.html', 'policies.html', ...) -> Next.js metadata
// over: what differs for one route of that page (a policy's own title, description and address)
function pageMetadata(file, over = {}) {
  const page = { ...staticPage(site, file), ...over };
  const title = clip(page.title, 70);
  const description = clip(page.description || site.description, 200);
  const i = site.icons;
  const meta = {
    title,
    description,
    applicationName: site.shortName,
    appleWebApp: { title: site.shortName },
    manifest: i.manifest,
    icons: {
      icon: [
        { url: i.ico, sizes: '48x48' },
        { url: i.png96, type: 'image/png', sizes: '96x96' },
        { url: i.png192, type: 'image/png', sizes: '192x192' }
      ],
      apple: i.apple
    },
    robots: page.noindex ? ROBOTS_OFF : ROBOTS_ON
  };
  if (page.noindex) return meta;
  const url = site.abs(page.path || '/');
  const image = site.abs(page.image || site.ogImage);
  const imageAlt = page.imageAlt || title;
  return {
    ...meta,
    alternates: { canonical: url },
    openGraph: {
      siteName: site.name,
      locale: site.locale,
      type: page.type || 'website',
      title,
      description,
      url,
      images: [{ url: image, alt: imageAlt, ...(page.image === undefined ? { width: 1200, height: 630 } : {}) }]
    },
    twitter: { card: 'summary_large_image', title, description, images: [{ url: image, alt: imageAlt }] }
  };
}

// the page's structured data, each graph as the text of a <script type="application/ld+json">
const pageJsonLd = file => (staticPage(site, file)?.jsonLd || []).map(jsonLd);

// the home page's text for visitors and crawlers that do not run scripts
const homeNoscriptHtml = () => homeNoscript(site).replace(/^<noscript>|<\/noscript>$/g, '');

export { pageMetadata, pageJsonLd, homeNoscriptHtml };
