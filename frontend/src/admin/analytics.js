// Sales analytics: how sales, products and customers are doing in the chosen range, against the period before.
// Key numbers, revenue by period, new vs returning buyers, product performance, where orders go, how customers pay,
// and the best customers. Owners can download each part as a CSV file.
import { columnChart } from './chart.js';
import {
  api, barRows, compactInr, delta, download, empty, fill, h, inr, kpi, loading, num, pageHead, pct, plural, PREVIOUS,
  problem, rangePicker, rangeQuery, readRange, shortName, toast
} from './lib.js';

const METHOD = { upi:'UPI', card:'Card' };
const UNIT = { hour:'hour', day:'day', month:'month' };
const CHAT_DAYS = { today:1, '24h':1, '7d':7, '30d':30, '90d':90, month:30, all:90 };

function chatAnalyticsCard(c){
  const t = c?.totals || {};
  const today = c?.today || {};
  const total = Number(t.totalTurns || 0);
  const fastShare = total ? (Number(t.fastPathTurns || 0) / total) : 0;
  const issueCount = Number(t.rateLimits || 0) + Number(t.unavailableErrors || 0);
  const topics = Array.isArray(c?.topics) ? c.topics : [];
  return h('section', { class:'card section' },
    h('div', { class:'card-head' }, h('div', {},
      h('h2', {}, 'Website assistant (privacy-safe)'),
      h('p', { class:'muted' }, `Last ${num(c.days || 7)} days · anonymous topic counts, speed & quota hits only (no chat text stored)`))),
    h('div', { class:'kpis six' },
      kpi({ label:'Questions', value:num(total), foot:`${num(t.fastPathTurns || 0)} fast · ${num(t.geminiTurns || 0)} Gemini` }),
      kpi({ label:'Zero-API rate', value:pct(fastShare), foot:'Starter/FAQ answered locally' }),
      kpi({ label:'Avg latency', value:`${num(t.avgLatencyMs || 0)} ms`, foot:`AI ${num(t.geminiAvgMs || 0)} ms · FAQ ${num(t.fastPathAvgMs || 0)} ms` }),
      kpi({ label:'Key rotations', value:num(t.keyRotations || 0), foot:`${num(issueCount)} limit/error hits` }),
      kpi({ label:'Support sent', value:num(t.escalations || 0), foot:'From inline chat callbacks' }),
      kpi({ label:'Today quota', value:`${num(today.used || 0)}/${num(today.dailyLimit || 0)}`, foot:`${num(today.keys || 0)} key(s) · ${today.model || 'gemini'}` })),
    h('div', { class:'section' },
      h('h3', { style:'margin:0 0 8px;font-size:14px' }, 'Most asked topics'),
      topics.some(x => x.count > 0)
        ? barRows(topics.filter(x => x.count > 0).map(x => ({ key:x.key, label:x.label, value:x.count, text:num(x.count) })))
        : h('p', { class:'muted' }, 'No assistant questions recorded in this period yet.')));
}

function kpis(a, range){
  const c = a.current, p = a.previous;
  return h('div', { class:'kpis six' },
    kpi({ label:'Net revenue', value:compactInr(c.netRevenue), title:inr(c.netRevenue), change:delta(c.netRevenue, p.netRevenue), foot:`${inr(c.revenue)} sales − ${inr(c.returnRefunds || 0)} return refunds` }),
    kpi({ label:'Paid orders', value:num(c.orders), change:delta(c.orders, p.orders), foot:`from ${plural(c.buyers, 'buyer')}` }),
    kpi({ label:'Average order', value:compactInr(c.aov), title:inr(c.aov), change:delta(c.aov, p.aov), foot:`was ${compactInr(p.aov)}` }),
    kpi({ label:'Repeat buyers', value:pct(c.repeatRate), change:delta(c.repeatRate, p.repeatRate, { points:true }), foot:'have bought more than once' }),
    kpi({ label:'Paid', value:pct(c.paidRate), change:delta(c.paidRate, p.paidRate, { points:true }), foot:`of ${plural(c.placed, 'order')} placed` }),
    kpi({ label:'Cancelled', value:pct(c.cancelRate), change:delta(c.cancelRate, p.cancelRate, { invert:true, points:true }), foot:`of orders placed · vs ${PREVIOUS[range]}` }));
}

function chartCard(title, sub, draw){
  const body = h('div');
  requestAnimationFrame(() => fill(body, draw(body.clientWidth || 520)));
  return h('section', { class:'card' }, h('div', { class:'card-head' }, h('div', {}, h('h2', {}, title), h('p', { class:'muted' }, sub))), body);
}

function productsCard(products){
  const total = products.reduce((s, p) => s + p.revenue, 0) || 1;
  return h('section', { class:'card flush section' },
    h('div', { class:'card-head pad' }, h('div', {}, h('h2', {}, 'Product performance'), h('p', { class:'muted' }, 'Paid orders in this period'))),
    products.length ? h('div', { class:'table-wrap plain' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Product'), h('th', { class:'right' }, 'Units'), h('th', { class:'right hide-narrow' }, 'Orders'), h('th', { class:'right' }, 'Revenue'), h('th', { class:'share hide-narrow' }, 'Share of revenue'))),
      h('tbody', {}, products.map(p => {
        const share = p.revenue / total;
        return h('tr', {},
          h('td', {}, h('a', { class:'link', href:`#/products/${p.id}` }, shortName(p.name))),
          h('td', { class:'right num' }, num(p.units)),
          h('td', { class:'right num hide-narrow' }, num(p.orders)),
          h('td', { class:'right num' }, h('b', {}, inr(p.revenue))),
          h('td', { class:'hide-narrow' }, barRows([{ key:p.id, label:'', value:share, text:pct(share) }])));
      }))))
      : empty('No sales in this period.'));
}

function downloads(range){
  const menu = h('details', { class:'menu' },
    h('summary', { class:'btn' }, 'Download ▾'),
    h('div', { class:'popover' }, [['sales', 'Sales by period'], ['products', 'Product performance'], ['customers', 'Top customers']].map(([k, label]) =>
      h('button', { type:'button', class:'pop-item', on:{ click:async () => {
        menu.open = false;
        try { await download(`/analytics/export?${rangeQuery(range)}&report=${k}`); } catch(err){ toast(err.message, { tone:'bad' }); }
      } } }, h('b', {}, label), h('small', {}, 'CSV, opens in Excel')))));
  return menu;
}

export async function render(view, { admin }){
  const range = readRange();
  const body = h('div', {}, loading());
  let a = null, chatStats = null;

  const draw = () => {
    if (!a) return;
    const unit = UNIT[a.unit] || 'day';
    fill(body,
      kpis(a, range.range),
      h('div', { class:'grid-2 section' },
        chartCard('Revenue', `${inr(a.series.reduce((s, x) => s + x.revenue, 0))} · by ${unit}`, width => columnChart({
          rows:a.series, width, title:`Revenue by ${unit}`,
          series:[{ key:'revenue', label:'Revenue', cls:'c1' }],
          format:{ axis:compactInr, value:inr }
        })),
        chartCard('New vs returning buyers', `${num(a.series.reduce((s, x) => s + x.first, 0))} first orders · ${num(a.series.reduce((s, x) => s + x.repeat, 0))} from returning buyers`, width => columnChart({
          rows:a.series, width, title:'Stacked bars of first orders and orders from returning buyers', whole:true, stacked:true,
          series:[{ key:'first', label:'First order', cls:'c1' }, { key:'repeat', label:'Returning buyer', cls:'c2' }],
          format:{ axis:num, value:num }
        }))),
      productsCard(a.products),
      h('div', { class:'grid-3 section' },
        h('section', { class:'card' }, h('h2', {}, 'Top states'), h('p', { class:'muted' }, 'By revenue'),
          barRows(a.states.map(s => ({ key:s.name, label:s.name, value:s.revenue, text:`${compactInr(s.revenue)} · ${num(s.orders)}` })))),
        h('section', { class:'card' }, h('h2', {}, 'Top cities'), h('p', { class:'muted' }, 'By revenue'),
          barRows(a.cities.map(s => ({ key:s.name, label:s.name, value:s.revenue, text:`${compactInr(s.revenue)} · ${num(s.orders)}` })))),
        h('section', { class:'card' }, h('h2', {}, 'How customers paid'), h('p', { class:'muted' }, 'Paid orders (UPI & Card)'),
          barRows(a.payments.length ? ['upi', 'card'].map(k => {
            const m = a.payments.find(x => x.method === k);
            return { key:k, label:METHOD[k], value:m?.orders || 0, text:`${num(m?.orders || 0)} · ${compactInr(m?.revenue || 0)}` };
          }) : [], 'No paid orders in this period.'))),
      h('section', { class:'card section' },
        h('div', { class:'card-head' }, h('div', {}, h('h2', {}, 'Top customers'), h('p', { class:'muted' }, 'By spend in this period'))),
        a.topCustomers.length ? h('ol', { class:'rows ranked' }, a.topCustomers.map(c => h('li', {},
          h('span', {}, c.id ? h('a', { class:'link', href:`#/customers/${c.id}` }, c.name) : h('b', {}, c.name), h('small', {}, `+91 ${c.phone} · ${plural(c.orders, 'order')}`)),
          h('b', { class:'num' }, inr(c.spent)))))
          : h('p', { class:'muted' }, 'No paid orders in this period.')),
      admin?.role === 'owner' && chatStats ? chatAnalyticsCard(chatStats) : null);
  };

  const load = async () => {
    body.classList.add('refreshing');
    try {
      const chatDays = CHAT_DAYS[range.range] || 7;
      const [sales, chat] = await Promise.all([
        api(`/analytics?${rangeQuery(range)}`),
        admin?.role === 'owner' ? api(`/chat-analytics?days=${chatDays}`).catch(() => null) : Promise.resolve(null)
      ]);
      a = sales; chatStats = chat;
      draw();
    }
    catch(err){ fill(body, problem(err)); }
    finally { body.classList.remove('refreshing'); }
  };

  fill(view,
    pageHead('Sales analytics', 'How sales, products and customers are doing, against the period before.',
      rangePicker(range, load), admin.role === 'owner' ? downloads(range) : null),
    body);
  await load();

  let t = 0;
  const onResize = () => { clearTimeout(t); t = setTimeout(() => { if (view.isConnected) draw(); }, 200); };
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}
