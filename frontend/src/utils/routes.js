// Every page address of the site in one place. Pages link with next/link to these, never to .html files or #views.
const enc = encodeURIComponent;

export const ROUTES = {
  home: '/',
  section: (id) => `/#${id}`,
  products: '/products',
  stories: '/stories',
  sitemap: '/sitemap',
  policies: '/policies',
  policy: (key) => `/policies/${key}`,
  account: '/account',
  orders: '/account/orders',
  order: (ref) => `/account/order?ref=${enc(ref)}`,
  notifications: '/account/notifications',
  profile: '/account/profile',
  addresses: '/account/addresses',
  contact: '/account/contact',
  admin: '/admin'
};

export const POLICY_KEYS = ['terms', 'shipping', 'refunds', 'disclaimer', 'grievance', 'privacy'];
const ACCOUNT_VIEWS = new Set(['orders', 'notifications', 'profile', 'addresses', 'contact']);

// Links from before the pages had their own addresses (emails already sent, bookmarks, the chat):
// /account#orders/<ref> -> /account/order?ref=<ref>, /account#profile -> /account/profile, ...
export function accountRouteFromHash(hash) {
  const [view, ref] = String(hash || '').replace(/^#/, '').split('/');
  if (view === 'orders' && ref) return ROUTES.order(decodeURIComponent(ref));
  return ACCOUNT_VIEWS.has(view) ? `/account/${view}` : ROUTES.orders;
}

// /policies#shipping -> /policies/shipping
export function policyRouteFromHash(hash) {
  const key = String(hash || '').replace(/^#/, '');
  return ROUTES.policy(POLICY_KEYS.includes(key) ? key : POLICY_KEYS[0]);
}

// an old-style address (account.html#orders, /policies#refunds, index.html#shop) as today's route
export function cleanHref(href) {
  const s = String(href || '').trim();
  const m = /^\/?(index|policies|account|stories|sitemap)(?:\.html)?(?:#([\w/-]+))?$/i.exec(s);
  if (!m) return s;
  const [, page, hash] = m;
  const p = page.toLowerCase();
  if (p === 'index') return hash ? `/#${hash}` : '/';
  if (p === 'account') return hash ? accountRouteFromHash(hash) : ROUTES.orders;
  if (p === 'policies') return hash ? policyRouteFromHash(hash) : ROUTES.policies;
  return `/${p}`;
}
