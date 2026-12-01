// Dashboard: today's numbers, the work waiting, the orders chart (hour / day / month / year), the latest orders,
// best sellers and products running low.
import { barChart } from './chart.js';
import { ago, api, badge, deliveryBadge, empty, fill, h, inr, loading, num, pageHead, paymentBadge, plural, problem } from './lib.js';

const RANGES = [['hour', 'Today'], ['day', 'This month'], ['month', 'This year'], ['year', '5 years']];
const RANGE_TITLE = { hour: 'today, by hour', day: 'this month, by day', month: 'this year, by month', year: 'the last five years' };
let range = 'day', metric = 'orders';
try { range = sessionStorage.getItem('tl-admin-range') || 'day'; } catch (e) { }

function greeting(name) {
  const hour = new Date().getHours();
  return `${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, ${name.split(' ')[0]}`;
}

// a number tile; href makes it a link to the list behind it
function stat(label, value, sub, { href, tone } = {}) {
  return h(href ? 'a' : 'div', { class: `stat ${tone || ''}`, href },
    h('span', { class: 'stat-label' }, label), h('span', { class: 'stat-value' }, value), sub ? h('span', { class: 'stat-sub' }, sub) : null);
}

function delta(change, label) {
  if (change === null || change === undefined) return h('span', { class: 'delta faint' }, `no orders to compare ${label.replace(/^vs /, 'with ')}`);
  const up = change >= 0;
  return h('span', { class: `delta ${up ? 'up' : 'down'}` }, `${up ? '▲' : '▼'} ${Math.abs(change)}% ${label}`);
}

function chartCard(chart, redraw) {
  const body = h('div');
  const segmented = (options, current, set) => h('div', { class: 'segmented', role: 'group' },
    options.map(([key, label]) => h('button', { type: 'button', 'aria-pressed': String(key === current), on: { click: () => set(key) } }, label)));
  const total = metric === 'orders' ? plural(chart.total.orders, 'order') : inr(chart.total.revenue);
  const sub = metric === 'orders' ? `${num(chart.total.paid)} paid · ${inr(chart.total.revenue)} revenue` : `from ${plural(chart.total.paid, 'paid order')}`;
  const change = metric === 'orders' ? chart.compare.ordersChange : chart.compare.revenueChange;

  const card = h('section', { class: 'card section' },
    h('div', { class: 'card-head' },
      h('h2', {}, `${metric === 'orders' ? 'Orders placed' : 'Revenue (paid orders)'}, ${RANGE_TITLE[chart.range]}`),
      h('div', { class: 'chart-controls' },
        segmented(RANGES, range, key => { range = key; try { sessionStorage.setItem('tl-admin-range', key); } catch (e) { } redraw(true); }),
        segmented([['orders', 'Orders'], ['revenue', 'Revenue']], metric, key => { metric = key; redraw(false); }))),
    h('div', { class: 'chart-summary' }, h('span', { class: 'big' }, total), h('span', { class: 'muted' }, sub), delta(change, chart.compare.label)),
    body);
  // drawn once the card is on the page, at the width it has
  requestAnimationFrame(() => fill(body, barChart({
    bars: chart.bars, metric, width: body.clientWidth || 800,
    title: `${metric === 'orders' ? 'Orders placed' : 'Revenue'}, ${RANGE_TITLE[chart.range]}`
  })));
  return card;
}

function latestOrders(orders) {
  if (!orders.length) return empty('No orders yet. They show here as soon as a customer places one.');
  return h('ul', { class: 'history' }, orders.map(o => h('li', {},
    h('a', { class: 'link', href: `#/orders/${o.ref}` }, o.ref), ' ', paymentBadge(o), ' ', deliveryBadge(o),
    h('span', { class: 'when' }, `${o.name} · ${plural(o.units, 'item')} · ${inr(o.total)} · ${ago(o.createdAt)}`))));
}

function bestSellers(products) {
  if (!products.length) return empty('No paid orders in the last 30 days yet.');
  return h('ol', { class: 'history' }, products.map(p => h('li', {},
    h('b', {}, p.name), h('span', { class: 'when' }, `${plural(p.units, 'unit')} sold · ${inr(p.revenue)}`))));
}

function lowStock(products) {
  if (!products.length) return h('p', { class: 'muted' }, 'Every counted product has enough stock.');
  const label = { low: ['Low', 'wait'], out: ['Sold out', 'bad'], oversold: ['Oversold', 'bad'] };
  return h('ul', { class: 'history' }, products.map(p => h('li', {},
    h('b', {}, p.name, ' ', badge(...label[p.stockStatus])),
    h('span', { class: 'when' }, `${num(Math.max(p.available, 0))} available · warn at ${num(p.lowStockAt)}`))));
}

export async function render(view, { admin }) {
  fill(view, pageHead(greeting(admin.name), new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })), loading());
  let data;
  const load = async () => { data = await api(`/dashboard?range=${range}`); };
  try { await load(); } catch (err) { fill(view, pageHead('Dashboard'), problem(err)); return; }

  const draw = () => {
    const q = data.queue;
    fill(view,
      pageHead(greeting(admin.name), new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
        h('a', { class: 'btn', href: '#/orders' }, 'All orders')),
      q.refundDue ? h('p', { class: 'note bad' }, `${plural(q.refundDue, 'cancelled order')} still to refund. `, h('a', { class: 'link', href: '#/orders?status=refund_due' }, 'See them')) : null,
      h('div', { class: 'stats' },
        stat('Orders today', num(data.today.orders), `${num(data.today.paid)} paid`),
        stat('Revenue today', inr(data.today.revenue), 'paid orders'),
        stat('Payments to verify', num(q.toVerify), 'UTRs to check in the bank', { href: '#/orders?status=verifying', tone: q.toVerify ? 'alert' : '' }),
        stat('To pack', num(q.toPack), 'paid, not packed', { href: '#/orders?status=to_pack', tone: q.toPack ? 'alert' : '' }),
        stat('To ship', num(q.toShip), 'packed, not shipped', { href: '#/orders?status=to_ship' }),
        stat('Awaiting payment', num(q.awaitingPayment), 'placed, not paid yet', { href: '#/orders?status=awaiting_payment' }),
        stat('Customers', num(data.customers.total), `${num(data.customers.new)} new today`, { href: '#/customers' }),
        stat('Low on stock', num(data.lowStock.length), 'low, sold out or oversold', { href: '#/inventory', tone: data.lowStock.length ? 'bad' : '' })),
      chartCard(data.chart, async refetch => {
        if (refetch) { try { await load(); } catch (err) { return; } }
        draw();
      }),
      h('div', { class: 'grid-2 section' },
        h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', {}, 'Latest orders'), h('a', { class: 'link', href: '#/orders' }, 'See all')), latestOrders(data.latestOrders)),
        h('div', { class: 'stack' },
          h('section', { class: 'card' }, h('h2', {}, 'Best sellers, last 30 days'), bestSellers(data.topProducts)),
          h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', {}, 'Stock to watch'), h('a', { class: 'link', href: '#/inventory' }, 'Inventory')), lowStock(data.lowStock)))));
  };
  draw();

  // redraw the chart at the new width when the window is resized
  let t = 0;
  const onResize = () => { clearTimeout(t); t = setTimeout(() => { if (view.isConnected && location.hash.startsWith('#/dashboard')) draw(); }, 200); };
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}
