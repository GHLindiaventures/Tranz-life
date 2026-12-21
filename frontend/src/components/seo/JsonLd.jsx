import { pageJsonLd } from '../../seo/next-meta.js';

// a page's structured data (seo/pages.js), for search engines and AI assistants
export default function JsonLd({ file }) {
  return pageJsonLd(file).map((text, i) => (
    <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: text }} />
  ));
}
