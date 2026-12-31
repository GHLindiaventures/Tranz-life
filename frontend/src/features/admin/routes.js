// The admin panel's routes. Each section is a page of its own (app/(admin)/admin/<section>/page.jsx):
//   /admin/dashboard, /admin/orders, /admin/order?ref=<ref>, /admin/customers, /admin/customer?id=<id>,
//   /admin/products, /admin/products/new, /admin/product?id=<id>, /admin/stories, /admin/stories/new,
//   /admin/story?id=<id>, /admin/returns, /admin/support, ... (filters stay in the query: /admin/orders?status=to_pack)
// Inside the panel a place is still named by a short key such as '#/orders/TL-1234' or '#/orders?status=to_pack' (the
// backend's alerts use them too); adminPath() turns one into its route and adminRouteNow() reads the open one back.

export const ADMIN_SECTIONS = [
  'dashboard', 'orders', 'order', 'shipments', 'returns', 'support', 'payments', 'customers', 'customer', 'products', 'product',
  'stories', 'story', 'inventory', 'compliance', 'analytics', 'reviews', 'enquiries', 'team', 'system', 'activity',
  'account', 'notifications'
];

// a detail page: the list it belongs to, the single page's name and the query field that carries the id
const DETAIL = [
  ['orders', 'order', 'ref'],
  ['customers', 'customer', 'id'],
  ['products', 'product', 'id'],
  ['stories', 'story', 'id']
];

// '#/orders/TL-1?x=1' -> '/admin/order?ref=TL-1&x=1', '#/products/new' -> '/admin/products/new', '#/team' -> '/admin/team'
export function adminPath(route) {
  const raw = String(route || '').replace(/^#?\/?/, '');
  const [path, qs = ''] = raw.split('?');
  const [list, id] = path.split('/');
  const query = new URLSearchParams(qs);
  if (!list) return '/admin/dashboard';
  if (id === 'new') return `/admin/${list}/new${qs ? `?${qs}` : ''}`;
  const detail = id && DETAIL.find(([l]) => l === list);
  if (detail) {
    const [, single, field] = detail;
    const q = new URLSearchParams([[field, decodeURIComponent(id)], ...query]);
    return `/admin/${single}?${q}`;
  }
  return `/admin/${list}${qs ? `?${qs}` : ''}`;
}

// the open page as a '#/…' key ('' on /admin itself)
export function adminRouteOf(pathname, search) {
  const parts = String(pathname || '').replace(/\/+$/, '').split('/').slice(2);
  const query = new URLSearchParams(search || '');
  const [section, sub] = parts;
  if (!section) return '';
  if (sub === 'new') return `#/${section}/new`;
  const detail = DETAIL.find(([, single]) => single === section);
  if (detail) {
    const [list, , field] = detail;
    const id = query.get(field);
    query.delete(field);
    if (!id) return `#/${list}`;
    const rest = query.toString();
    return `#/${list}/${encodeURIComponent(id)}${rest ? `?${rest}` : ''}`;
  }
  const rest = query.toString();
  return `#/${section}${rest ? `?${rest}` : ''}`;
}

export const adminRouteNow = () =>
  typeof window === 'undefined' ? '' : adminRouteOf(window.location.pathname, window.location.search);

// The panel's router (AdminShell hands over Next's), so the views and timers can move between pages.
let router = null;
export function setAdminRouter(r) {
  router = r;
}

export function adminGo(route, { replace = false } = {}) {
  const to = adminPath(route);
  if (router) {
    if (replace) router.replace(to);
    else router.push(to);
  } else {
    window.location[replace ? 'replace' : 'assign'](to);
  }
}

// rewrite the address of the open page (a filter changed) without opening it again
export function adminReplaceUrl(route) {
  window.history.replaceState(null, '', adminPath(route));
}

// Links from before the panel had routes (/admin#/orders/TL-1): the route they name
export function adminRouteFromOldHash(hash) {
  return /^#\/./.test(hash || '') ? hash : '';
}
