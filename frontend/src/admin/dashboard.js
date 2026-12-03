// Dashboard: what needs doing now, how the shop is doing in the chosen range (against the period before), the sales
// trend, where orders are, best sellers, new vs returning buyers, how they paid, stock to watch and the latest orders.
import { lineChart, sparkline } from './chart.js';
import {
  ago, api, badge, barRows, compactInr, deliveryBadge, delta, empty, fill, h, inr, kpi, loading, num, paymentBadge, plural,
  PREVIOUS, problem, rangePicker, rangeQuery, readRange, shortName, split
} from './lib.js';

const METHOD = { upi:'UPI', card:'Card' };
const PIPELINE = [
  ['awaiting_payment', 'Awaiting payment', 'awaiting_payment'], ['verifying', 'Pending review', 'verifying'],
  ['to_pack', 'To pack', 'to_pack'], ['to_ship', 'Ready to ship', 'to_ship'], ['shipped', 'On the way', 'shipped'],
  ['delivered', 'Delivered', 'delivered'], ['rejected', 'Payment rejected', 'rejected'], ['cancelled', 'Cancelled', 'cancelled']
];
const QUIET = ['verifying', 'rejected', 'cancelled'];
let metric = 'revenue';

function greeting(name){
  const hour = new Date().getHours();
  return `${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, ${String(name || '').split(' ')[0]}`;
}

function attention(items){
  if (!items.length) return h('div', { class:'all-clear' }, '✓ All clear: no orders to pack, no pending returns or refunds, stock is fine.');
  return h('section', { 'aria-label':'Needs your attention' },
    h('p', { class:'eyebrow' }, 'Needs your attention'),
    h('div', { class:'attention' }, items.map(a => h('a', { class:`tone-${a.tone}`, href:a.href },
      h('strong', { class:'num' }, num(a.count)), h('span', {}, a.label, a.detail ? h('small', {}, a.detail) : null)))));
}

function kpis(d, range){
  const c = d.current, p = d.previous, before = `vs ${PREVIOUS[range]}`;
  return h('div', { class:'kpis' },
    kpi({ label:'Revenue', value:compactInr(c.revenue), title:inr(c.revenue), change:delta(c.revenue, p.revenue),
      spark:sparkline(d.trend.map(t => t.revenue)), foot:`${before}: ${compactInr(p.revenue)}` }),
    kpi({ label:'Orders', value:num(c.orders), change:delta(c.orders, p.orders),
      spark:sparkline(d.trend.map(t => t.orders)), foot:`${num(c.paid)} paid · ${before}: ${num(p.orders)}` }),
    kpi({ label:'Average order', value:compactInr(c.aov), title:inr(c.aov), change:delta(c.aov, p.aov), foot:`${before}: ${compactInr(p.aov)}` }),
    kpi({ label:'New customers', value:num(c.newCustomers), change:delta(c.newCustomers, p.newCustomers), foot:`accounts made · ${before}: ${num(p.newCustomers)}` }));
}

function trendCard(d, range, redraw){
  const body = h('div');
  const total = d.trend.reduce((s, t) => s + t[metric], 0);
  const seg = h('div', { class:'segmented', role:'group', 'aria-label':'Measure' },
    [['revenue', 'Revenue'], ['orders', 'Orders']].map(([k, label]) => h('button', { type:'button', 'aria-pressed':String(k === metric), on:{ click:() => { metric = k; redraw(); } } }, label)));
  const card = h('section', { class:'card' },
    h('div', { class:'card-head' },
      h('div', {}, h('h2', {}, 'Sales trend'), h('p', { class:'muted' }, metric === 'revenue' ? `${inr(total)} from paid orders` : plural(total, 'order placed', 'orders placed'))),
      seg),
    body);
  const isMoney = metric === 'revenue';
  requestAnimationFrame(() => fill(body, lineChart({
    rows:d.trend, width:body.clientWidth || 700, whole:!isMoney,
    title:`Line chart of ${metric} in this period against ${PREVIOUS[range]}`,
    series:[
      { key:metric, label:'This period', cls:'c1' },
      { key:isMoney ? 'prevRevenue' : 'prevOrders', label:`${PREVIOUS[range][0].toUpperCase()}${PREVIOUS[range].slice(1)}`, cls:'prev', dashed:true }
    ],
    format:{ axis:isMoney ? compactInr : num, value:isMoney ? inr : num }
  })));
  return card;
}

function pipelineCard(pipeline){
  const rows = PIPELINE.filter(([k]) => pipeline[k] > 0 || !QUIET.includes(k)).map(([k, label, tab]) => ({
    key:k, label, value:pipeline[k] || 0, text:num(pipeline[k] || 0), href:`#/orders?status=${tab}`, muted:QUIET.includes(k)
  }));
  return h('section', { class:'card' },
    h('div', { class:'card-head' }, h('div', {}, h('h2', {}, 'Order pipeline'), h('p', { class:'muted' }, 'Orders placed in this period, by where they are now'))),
    barRows(rows));
}

function bestCard(best){
  return h('section', { class:'card' },
    h('div', { class:'card-head' }, h('div', {}, h('h2', {}, 'Best sellers'), h('p', { class:'muted' }, 'By revenue in this period')), h('a', { class:'link', href:'#/products' }, 'Products')),
    barRows(best.map(b => ({ key:b.id, label:shortName(b.name), value:b.revenue, text:`${compactInr(b.revenue)} · ${num(b.units)} u` })), 'No sales in this period yet.'));
}

function mixCard(d){
  const methods = d.payments.length
    ? ['upi', 'card'].map(k => {
        const m = d.payments.find(x => x.method === k);
        return { key:k, label:METHOD[k], value:m?.orders || 0, text:plural(m?.orders || 0, 'order') };
      })
    : [];
  return h('section', { class:'card stack-gap' },
    h('div', {}, h('h3', {}, 'New vs returning buyers'),
      split({ label:'First order', n:d.customers.first, text:num(d.customers.first) }, { label:'Returning', n:d.customers.repeat, text:num(d.customers.repeat) })),
    h('div', {}, h('h3', {}, 'How they paid'), barRows(methods, 'No paid orders in this period.')));
}

function stockCard(products){
  const watch = products.filter(p => p.status === 'active' && ['low', 'out', 'oversold'].includes(p.stockStatus));
  const label = { low:['Low', 'wait'], out:['Sold out', 'bad'], oversold:['Oversold', 'bad'] };
  return h('section', { class:'card' },
    h('div', { class:'card-head' }, h('div', {}, h('h2', {}, 'Stock to watch'), h('p', { class:'muted' }, 'Low, sold out or oversold')), h('a', { class:'link', href:'#/inventory' }, 'Inventory')),
    watch.length ? h('ul', { class:'rows' }, watch.map(p => h('li', {},
      h('span', {}, h('b', {}, shortName(p.name)), h('small', {}, `${num(Math.max(p.available ?? p.stock ?? 0, 0))} available · warn at ${num(p.lowStockAt ?? 0)}`)),
      badge(...label[p.stockStatus]))))
      : h('p', { class:'muted' }, 'Every counted product has enough stock.'));
}

function latestCard(orders){
  return h('section', { class:'card flush' },
    h('div', { class:'card-head pad' }, h('h2', {}, 'Latest orders'), h('a', { class:'link', href:'#/orders' }, 'All orders')),
    orders.length ? h('div', { class:'table-wrap plain' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Order'), h('th', {}, 'Customer'), h('th', { class:'hide-narrow' }, 'Placed'), h('th', {}, 'Payment'), h('th', { class:'hide-narrow' }, 'Delivery'), h('th', { class:'right' }, 'Total'))),
      h('tbody', {}, orders.map(o => h('tr', {},
        h('td', {}, h('a', { class:'link mono', href:`#/orders/${o.ref}` }, o.ref)),
        h('td', {}, o.name, h('span', { class:'sub' }, plural(o.units || 0, 'item'))),
        h('td', { class:'hide-narrow nowrap' }, ago(o.createdAt)),
        h('td', {}, paymentBadge(o)),
        h('td', { class:'hide-narrow' }, deliveryBadge(o) || h('span', { class:'faint' }, '—')),
        h('td', { class:'right num' }, inr(o.total)))))))
      : empty('No orders yet. They show here the moment a customer checks out.'));
}

export async function render(view, { admin, alerts }){
  const range = readRange();
  const today = new Date().toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long' });
  const body = h('div', {}, loading());
  let data = null, products = [], items = [];

  const draw = () => {
    if (!data) return;
    fill(body,
      attention(items),
      kpis(data, range.range),
      h('div', { class:'grid-2 wide-left section' }, trendCard(data, range.range, draw), pipelineCard(data.pipeline)),
      h('div', { class:'grid-3 section' }, bestCard(data.best), mixCard(data), stockCard(products)),
      h('div', { class:'section' }, latestCard(data.latest)));
  };

  const load = async () => {
    body.classList.add('refreshing');
    try {
      [data, products, items] = await Promise.all([
        api(`/overview?${rangeQuery(range)}`),
        api('/products').then(r => r.products || []).catch(() => []),
        alerts ? alerts().then(r => r.items || []).catch(() => []) : Promise.resolve([])
      ]);
      draw();
    } catch(err){ fill(body, problem(err)); }
    finally { body.classList.remove('refreshing'); }
  };

  fill(view,
    h('div', { class:'page-head hello' },
      h('div', {}, h('p', { class:'eyebrow' }, today), h('h1', {}, greeting(admin.name))),
      h('div', { class:'page-actions' }, rangePicker(range, load))),
    body);
  await load();

  // redraw the chart at the new width when the window is resized
  let t = 0;
  const onResize = () => { clearTimeout(t); t = setTimeout(() => { if (view.isConnected) draw(); }, 200); };
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}
