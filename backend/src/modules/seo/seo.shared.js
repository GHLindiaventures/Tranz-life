// The search-engine code the website and the backend share: it is plain text-in, text-out code in frontend/src/seo, so
// the page a visitor's browser draws and the page a crawler is sent are made by the same functions.
// (backend/src/lib/shared.js does the same for the product catalogue and the shipping rules.)
export { createSite } from '../../../../frontend/src/seo/site.js';
export { headTags, withHead, clip } from '../../../../frontend/src/seo/head.js';
export { robotsTxt, sitemapXml, llmsTxt, llmsFullTxt } from '../../../../frontend/src/seo/crawlers.js';
export {
  graph, websiteNode, breadcrumbNode, productNode, itemListNode, collectionNode, articleNode, storyFaqs, faqNode
} from '../../../../frontend/src/seo/schema.js';
export { productView, fromBuiltIn, fromShop, productFaqs } from '../../../../frontend/src/seo/catalog.js';
export {
  productPath, storyPath, storiesPath, productIdFromSlug, productRedirect, slugify
} from '../../../../frontend/src/seo/slugs.js';
export {
  coverOf, storyListMain, storyArticleMain, storyProblemMain, productsIndexMain, productPageMain, productProblemMain
} from '../../../../frontend/src/seo/views.js';
export { FACTS } from '../../../../frontend/src/seo/site.js';
export { SECTION_PAGES } from '../../../../frontend/src/seo/sections.js';
