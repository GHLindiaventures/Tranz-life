// Addresses of the pages that have a page of their own (the same rules in the browser, the build and the backend).
//   a story:    /stories/<story id>      the id is already a web address (see backend/src/modules/stories)
//   a product:  /products/<slug>         the six built-in products get a descriptive address; a product added on the
//                                        admin panel is filed under its id, so renaming it never breaks its address

const BUILT_IN_SLUGS = {
  gummies: 'lung-booster-gummies',
  inhaler: 'breathefree-aromatherapy-inhaler',
  rollon: 'cyclerelief-roll-on',
  reviva: 'reviva-roll-on',
  liver: 'liver-booster',
  energy: 'energy-booster'
};

const productSlug = id => BUILT_IN_SLUGS[id] || id;
const productPath = id => `/products/${encodeURIComponent(productSlug(id))}`;
const storyPath = slug => `/stories/${encodeURIComponent(slug)}`;
const storiesPath = category => (category ? `/stories?category=${encodeURIComponent(category)}` : '/stories');

// the product id behind an address part: the descriptive slug, or (for the built-in ones) the old plain id
function productIdFromSlug(slug, ids){
  const known = new Set(ids);
  for (const [id, s] of Object.entries(BUILT_IN_SLUGS)) if (s === slug && known.has(id)) return id;
  return known.has(slug) && !BUILT_IN_SLUGS[slug] ? slug : null;
}

// a built-in product asked for by its plain id (/products/gummies): the descriptive address to send the visitor to
const productRedirect = (slug, ids) => (BUILT_IN_SLUGS[slug] && ids.includes(slug) ? productPath(slug) : null);

const slugify = t => String(t).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export { BUILT_IN_SLUGS, productSlug, productPath, storyPath, storiesPath, productIdFromSlug, productRedirect, slugify };
