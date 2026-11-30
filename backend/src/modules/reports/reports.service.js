// The admin panel's dashboard: today's numbers, the work waiting (payments to check, orders to pack and ship,
// refunds), the orders chart for one range (hour / day / month / year, see periods.js), best sellers, the latest
// orders and products running low.
import { countOrdersByView } from '../orders/orders.repo.js';
import { period, RANGE_NAMES, today } from './periods.js';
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

  return { dashboard };
}

export { createReportService };
