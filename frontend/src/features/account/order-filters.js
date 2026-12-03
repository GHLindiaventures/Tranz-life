// Pure search and filter helpers for My Orders (status buckets, search matching, and time range filtering).

const ORDER_FILTERS = [
  { key:'all', label:'All' },
  { key:'pending', label:'Payment pending' },
  { key:'on_the_way', label:'On the way' },
  { key:'delivered', label:'Delivered' },
  { key:'cancelled', label:'Cancelled' }
];

const DAY_MS = 86400e3;

function orderStatusBucket(o){
  if (o.status === 'cancelled') return 'cancelled';
  if (o.status === 'paid') return o.deliveryStep === 'delivered' ? 'delivered' : 'on_the_way';
  return 'pending';
}

function orderYear(iso){
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : String(d.getFullYear());
}

function periodOptions(orders){
  const years = [...new Set(orders.map(o => orderYear(o.createdAt)).filter(Boolean))].sort((a, b) => b.localeCompare(a));
  return [
    { key:'all', label:'All orders' },
    { key:'30d', label:'Last 30 days' },
    { key:'6m', label:'Last 6 months' },
    ...years.map(y => ({ key:y, label:y }))
  ];
}

function matchesPeriod(o, period, now = Date.now()){
  if (!period || period === 'all') return true;
  const at = new Date(o.createdAt).getTime();
  if (Number.isNaN(at)) return false;
  if (period === '30d') return now - at <= 30 * DAY_MS;
  if (period === '6m') return now - at <= 183 * DAY_MS;
  return orderYear(o.createdAt) === period;
}

function matchesSearch(o, query){
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return true;
  const terms = q.split(/\s+/).filter(Boolean);
  const haystack = [
    o.ref,
    o.payment?.utr,
    o.shipment?.courier,
    o.shipment?.trackingNo,
    o.deliverTo?.name,
    o.deliverTo?.city,
    o.deliverTo?.state,
    o.deliverTo?.pincode,
    o.deliverTo?.phone,
    ...(o.items || []).map(i => i.name)
  ].filter(Boolean).join(' ').toLowerCase();
  return terms.every(t => haystack.includes(t));
}

function filterOrders(orders, { q = '', status = 'all', period = 'all', now = Date.now() } = {}){
  const scoped = orders.filter(o => matchesSearch(o, q) && matchesPeriod(o, period, now));
  const counts = { all:scoped.length, pending:0, on_the_way:0, delivered:0, cancelled:0 };
  for (const o of scoped) counts[orderStatusBucket(o)]++;
  const filtered = !status || status === 'all' ? scoped : scoped.filter(o => orderStatusBucket(o) === status);
  return { filtered, counts, total:orders.length };
}

export { ORDER_FILTERS, orderStatusBucket, periodOptions, matchesPeriod, matchesSearch, filterOrders };
