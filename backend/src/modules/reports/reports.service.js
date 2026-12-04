// The admin panel's reports.
// dashboard(): today's numbers, the work waiting (payments to check, orders to pack and ship, refunds), the orders
//   chart for one range (hour / day / month / year, see periods.js), best sellers, the latest orders and low stock.
// overview(): the dashboard for one range (ranges.js) compared with the period before: key numbers with their trend,
//   the order pipeline, best sellers, new vs returning buyers and how they paid.
// analytics() / analyticsCsv(): the Sales analytics page and its downloads.
import { toCsv } from '../../lib/csv.js';
import { badRequest } from '../../lib/errors.js';
import { countOrdersByView } from '../orders/orders.repo.js';
import { period, RANGE_NAMES, today } from './periods.js';
import { rangeSpan } from './ranges.js';
import * as repo from './reports.repo.js';

const TOP_PRODUCT_DAYS = 30;
const NEEDS_STOCK = ['low', 'out', 'oversold'];

// how much the current span is up or down on the previous one, in whole percent (null when there is nothing to compare)
const change = (now, before) => before ? Math.round((now - before) / before * 100) : null;

function createReportService({ db, products }){
  // the chart: one bar per hour / day / month / year with its orders, paid orders and revenue, plus the comparison
  async function chart(range, now){
    const p = period(range, now);
    const byBar = await repo.totalsByBar(db, p.sqlFormat, p.from, p.to);
    const bars = p.bars.map(b => ({ ...b, orders:0, paid:0, revenue:0, ...byBar.get(b.key) }));
    const total = bars.reduce((t, b) => ({ orders:t.orders + b.orders, paid:t.paid + b.paid, revenue:t.revenue + b.revenue }), { orders:0, paid:0, revenue:0 });
    const current = await repo.totalsBetween(db, p.compare.current.from, p.compare.current.to);
    const previous = await repo.totalsBetween(db, p.compare.previous.from, p.compare.previous.to);
    return {
      range, bars, total,
      compare:{ label:p.compare.label, current, previous,
        ordersChange:change(current.orders, previous.orders), revenueChange:change(current.revenue, previous.revenue) }
    };
  }

  async function dashboard(rangeInput){
    const range = RANGE_NAMES.includes(rangeInput) ? rangeInput : 'day';
    const now = new Date(), day = today(now);
    const counts = await countOrdersByView(db);
    const stock = (await products.adminList()).filter(p => NEEDS_STOCK.includes(p.stockStatus));
    return {
      range,
      today:await repo.totalsBetween(db, day.from, day.to),
      queue:{
        toVerify:counts.verifying, awaitingPayment:counts.awaiting_payment, toPack:counts.to_pack,
        toShip:counts.to_ship, refundDue:counts.refund_due
      },
      customers:await repo.customerCounts(db, day.from),
      chart:await chart(range, now),
      topProducts:await repo.topProducts(db, new Date(now - TOP_PRODUCT_DAYS * 864e5)),
      latestOrders:await repo.latestOrders(db),
      lowStock:stock.map(p => ({ id:p.id, name:p.name, available:p.available, stock:p.stock, lowStockAt:p.lowStockAt, stockStatus:p.stockStatus }))
    };
  }

  // the range asked for (?range=30d, or ?range=custom&from=…&to=…)
  function spanOf(query = {}){
    const span = rangeSpan(String(query.range || '30d'), new Date(), { from:query.from, to:query.to });
    if (!span) throw badRequest('Choose a date range, with the first day before the last.');
    return span;
  }

  // the dashboard's key numbers for one span
  async function numbers(from, to){
    const [totals, newCustomers] = await Promise.all([repo.totalsBetween(db, from, to), repo.newCustomersBetween(db, from, to)]);
    return { ...totals, aov:totals.paid ? Math.round(totals.revenue / totals.paid) : 0, newCustomers };
  }

  // one row per bucket of the span, with the same bucket of the previous span beside it
  async function trend(span){
    const [now, before] = await Promise.all([
      repo.totalsByBar(db, span.sqlFormat, span.from, span.to), repo.totalsByBar(db, span.sqlFormat, span.prevFrom, span.prevTo)]);
    return span.buckets.map((b, i) => {
      const c = now.get(b.key) || {}, p = before.get(span.prevBuckets[i]?.key) || {};
      return { label:b.label, orders:c.orders || 0, revenue:c.revenue || 0, prevOrders:p.orders || 0, prevRevenue:p.revenue || 0 };
    });
  }

  async function overview(query){
    const span = spanOf(query);
    const [current, previous, series, pipeline, best, mix, payments, latest] = await Promise.all([
      numbers(span.from, span.to), numbers(span.prevFrom, span.prevTo), trend(span),
      repo.pipelineBetween(db, span.from, span.to), repo.productSalesBetween(db, span.from, span.to, 5),
      repo.buyerMixByBar(db, span.sqlFormat, span.from, span.to), repo.paymentMixBetween(db, span.from, span.to),
      repo.latestOrders(db, 6)
    ]);
    const customers = [...mix.values()].reduce((t, m) => ({ first:t.first + m.first, repeat:t.repeat + m.repeat }), { first:0, repeat:0 });
    return { range:span.range, unit:span.unit, current, previous, trend:series, pipeline, best, customers, payments, latest };
  }

  // the analytics page's key numbers for one span
  async function kpis(from, to){
    const [totals, refunds, buyers, pipeline] = await Promise.all([
      repo.totalsBetween(db, from, to), repo.refundsBetween(db, from, to), repo.buyerStatsBetween(db, from, to), repo.pipelineBetween(db, from, to)]);
    const rate = (n, of) => of ? n / of : 0;
    return {
      // revenue counts paid orders only, so a cancelled order is already out of it: only return refunds come off again
      revenue:totals.revenue, refunds:refunds.amount, returnRefunds:refunds.returns, netRevenue:totals.revenue - refunds.returns,
      placed:totals.orders, orders:totals.paid, buyers:buyers.buyers,
      aov:totals.paid ? Math.round(totals.revenue / totals.paid) : 0,
      repeatRate:rate(buyers.repeat, buyers.buyers), paidRate:rate(totals.paid, totals.orders), cancelRate:rate(pipeline.cancelled, totals.orders)
    };
  }

  async function analytics(query){
    const span = spanOf(query);
    const [current, previous, totals, mix, products, states, cities, payments, topCustomers] = await Promise.all([
      kpis(span.from, span.to), kpis(span.prevFrom, span.prevTo),
      repo.totalsByBar(db, span.sqlFormat, span.from, span.to), repo.buyerMixByBar(db, span.sqlFormat, span.from, span.to),
      repo.productSalesBetween(db, span.from, span.to), repo.placesBetween(db, span.from, span.to, 'state'),
      repo.placesBetween(db, span.from, span.to, 'city'), repo.paymentMixBetween(db, span.from, span.to),
      repo.topCustomersBetween(db, span.from, span.to)
    ]);
    const series = span.buckets.map(b => ({
      label:b.label, orders:totals.get(b.key)?.paid || 0, revenue:totals.get(b.key)?.revenue || 0,
      first:mix.get(b.key)?.first || 0, repeat:mix.get(b.key)?.repeat || 0
    }));
    return { range:span.range, unit:span.unit, current, previous, series, products, states, cities, payments, topCustomers };
  }

  // report: sales (by period) | products | customers
  async function analyticsCsv(query = {}){
    const a = await analytics(query);
    if (query.report === 'products') return { name:'product-sales', csv:toCsv([
      { title:'Product', value:p => p.name }, { title:'Units', value:p => p.units }, { title:'Orders', value:p => p.orders },
      { title:'Revenue (₹)', value:p => p.revenue }], a.products) };
    if (query.report === 'customers') return { name:'top-customers', csv:toCsv([
      { title:'Name', value:c => c.name }, { title:'Mobile', value:c => c.phone }, { title:'Orders', value:c => c.orders },
      { title:'Spent (₹)', value:c => c.spent }], a.topCustomers) };
    return { name:'sales', csv:toCsv([
      { title:'Period', value:s => s.label }, { title:'Paid orders', value:s => s.orders }, { title:'Revenue (₹)', value:s => s.revenue },
      { title:'First orders', value:s => s.first }, { title:'Returning buyers', value:s => s.repeat }], a.series) };
  }

  return { dashboard, overview, analytics, analyticsCsv };
}

export { createReportService };
