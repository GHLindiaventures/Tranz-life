// Standalone demo fallback for the admin panel when running without an active backend (e.g. static preview on Vercel)
const DEMO_PRODUCTS = [
  { id: 'gummies', name: 'TranzLife Lung Booster Gummies', price: 549, stock: 45, visible: true, pack: '60 Gummies', category: 'gummies', tracked: true },
  { id: 'inhaler', name: 'TranzLife Aromatherapy Inhaler', price: 249, stock: 120, visible: true, pack: '10 ml Pocket Inhaler', category: 'inhaler', tracked: true },
  { id: 'rollon', name: 'TranzLife CycleRelief Roll-On', price: 399, stock: 68, visible: true, pack: '50 ml Roll-On', category: 'rollon', tracked: true },
  { id: 'reviva', name: 'TranzLife Reviva Roll-On', price: 449, stock: 82, visible: true, pack: '50 ml Massage Roll-On', category: 'reviva', tracked: true },
  { id: 'liver', name: 'TranzLife Liver Booster Tonic', price: 499, stock: 35, visible: true, pack: '200 ml Polyherbal Liquid', category: 'liver', tracked: true },
  { id: 'energy', name: 'TranzLife Energy Booster Liquid', price: 449, stock: 50, visible: true, pack: '200 ml Herbal Tonic', category: 'energy', tracked: true }
];

const DEMO_ORDERS = [
  {
    ref: 'TL-261130-9X2KZ7PQ',
    createdAt: new Date(Date.now() - 15 * 60e3).toISOString(),
    status: 'verifying',
    deliveryStep: null,
    total: 1098,
    subtotal: 1098,
    shipping: 0,
    utr: '633512345678',
    customer: { id: 'cust-1', name: 'Priya Sharma', phone: '9876543210', email: 'priya@gmail.com' },
    items: [{ id: 'gummies', name: 'TranzLife Lung Booster Gummies', price: 549, qty: 2 }]
  },
  {
    ref: 'TL-261130-4H8RWP9B',
    createdAt: new Date(Date.now() - 45 * 60e3).toISOString(),
    status: 'paid',
    deliveryStep: 'packed',
    total: 648,
    subtotal: 648,
    shipping: 0,
    customer: { id: 'cust-2', name: 'Arun Kumar', phone: '9840123456', email: 'arun.k@gmail.com' },
    items: [{ id: 'inhaler', name: 'TranzLife Aromatherapy Inhaler', price: 249, qty: 1 }, { id: 'rollon', name: 'TranzLife CycleRelief Roll-On', price: 399, qty: 1 }]
  },
  {
    ref: 'TL-261130-1J6TFL8C',
    createdAt: new Date(Date.now() - 3 * 3600e3).toISOString(),
    status: 'paid',
    deliveryStep: 'shipped',
    total: 998,
    subtotal: 948,
    shipping: 50,
    customer: { id: 'cust-3', name: 'Sneha Patel', phone: '9712345678', email: 'sneha.patel@gmail.com' },
    items: [{ id: 'reviva', name: 'TranzLife Reviva Roll-On', price: 449, qty: 1 }, { id: 'liver', name: 'TranzLife Liver Booster Tonic', price: 499, qty: 1 }]
  },
  {
    ref: 'TL-261129-8W4QMN7D',
    createdAt: new Date(Date.now() - 26 * 3600e3).toISOString(),
    status: 'paid',
    deliveryStep: 'delivered',
    total: 1647,
    subtotal: 1647,
    shipping: 0,
    customer: { id: 'cust-4', name: 'Rajesh Nair', phone: '9447123456', email: 'rajesh.nair@outlook.com' },
    items: [{ id: 'gummies', name: 'TranzLife Lung Booster Gummies', price: 549, qty: 3 }]
  }
];

const DEMO_CUSTOMERS = [
  { id: 'cust-1', name: 'Priya Sharma', phone: '9876543210', email: 'priya@gmail.com', orders: 1, spent: 1098, lastOrder: DEMO_ORDERS[0].createdAt },
  { id: 'cust-2', name: 'Arun Kumar', phone: '9840123456', email: 'arun.k@gmail.com', orders: 3, spent: 2450, lastOrder: DEMO_ORDERS[1].createdAt },
  { id: 'cust-3', name: 'Sneha Patel', phone: '9712345678', email: 'sneha.patel@gmail.com', orders: 2, spent: 1890, lastOrder: DEMO_ORDERS[2].createdAt },
  { id: 'cust-4', name: 'Rajesh Nair', phone: '9447123456', email: 'rajesh.nair@outlook.com', orders: 5, spent: 4890, lastOrder: DEMO_ORDERS[3].createdAt }
];

const DEMO_TEAM = [
  { id: 'adm-1', name: 'Karthi (Owner)', email: 'karthi@gmail.com', role: 'owner', active: true },
  { id: 'adm-2', name: 'Support Staff', email: 'support@tranzlife.in', role: 'staff', active: true }
];

export function handleDemoApi(path, body) {
  if (path === '/login') {
    return {
      token: 'demo-admin-token',
      expiresAt: Date.now() + 86400000,
      admin: { id: 'adm-1', name: 'Karthi (Owner)', email: body?.email || 'karthi@gmail.com', role: 'owner' }
    };
  }
  if (path === '/me') {
    return { admin: { id: 'adm-1', name: 'Karthi (Owner)', email: 'karthi@gmail.com', role: 'owner' } };
  }
  if (path === '/logout') {
    return { ok: true };
  }
  if (path.startsWith('/dashboard')) {
    const bars = [];
    for (let i = 1; i <= 30; i++) {
      bars.push({ label: `${i}`, orders: (i * 7) % 15 + 2, revenue: ((i * 7) % 15 + 2) * 549, paid: (i * 7) % 15 + 2 });
    }
    return {
      range: 'day',
      total: { orders: 148, revenue: 81250, paid: 142 },
      compare: { ordersChange: 18, revenueChange: 24, label: 'vs last month' },
      bars,
      today: { orders: 12, revenue: 6588, ordersChange: 20, revenueChange: 25, label: 'vs yesterday' },
      waiting: { verify: 1, pack: 1, ship: 1, refund: 0 },
      latest: DEMO_ORDERS.slice(0, 4),
      bestSellers: DEMO_PRODUCTS.slice(0, 3).map(p => ({ ...p, unitsSold: 42, revenue: 42 * p.price })),
      lowStock: DEMO_PRODUCTS.filter(p => p.stock < 50)
    };
  }
  if (path.startsWith('/orders/pulse')) {
    return { since: new Date().toISOString(), orders: [] };
  }
  if (path.startsWith('/orders/')) {
    const ref = path.replace('/orders/', '');
    const found = DEMO_ORDERS.find(o => o.ref === ref) || DEMO_ORDERS[0];
    return {
      order: found,
      items: found.items,
      history: [
        { id: 1, type: 'placed', createdAt: found.createdAt, detail: {} },
        found.status === 'paid' ? { id: 2, type: 'paid', createdAt: found.createdAt, detail: { method: 'upi' } } : null
      ].filter(Boolean)
    };
  }
  if (path.startsWith('/orders')) {
    return {
      orders: DEMO_ORDERS,
      total: DEMO_ORDERS.length,
      counts: { all: 4, verifying: 1, awaiting_payment: 0, to_pack: 1, to_ship: 1, shipped: 1, delivered: 1, rejected: 0, cancelled: 0, refund_due: 0 }
    };
  }
  if (path.startsWith('/customers')) {
    return { customers: DEMO_CUSTOMERS, total: DEMO_CUSTOMERS.length };
  }
  if (path.startsWith('/products')) {
    return { products: DEMO_PRODUCTS };
  }
  if (path.startsWith('/inventory')) {
    return { items: DEMO_PRODUCTS };
  }
  if (path.startsWith('/team')) {
    return { team: DEMO_TEAM };
  }
  return { ok: true };
}
