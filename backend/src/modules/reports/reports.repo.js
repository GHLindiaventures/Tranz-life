// SQL for the dashboard: orders and revenue over time, best sellers, the latest orders and customers.
// "Orders" counts every order placed; "paid" and "revenue" count paid orders only (a cancelled order is not revenue).
// Times are grouped as a clock in India shows them (Asia/Kolkata).

const zero = { orders:0, paid:0, revenue:0 };
const toTotals = r => r ? { orders:Number(r.orders), paid:Number(r.paid), revenue:Number(r.revenue) } : { ...zero };
const TOTALS = `count(*) AS orders, count(*) FILTER (WHERE status = 'paid') AS paid,
  coalesce(sum(total) FILTER (WHERE status = 'paid'), 0) AS revenue`;

// totals per bar between two instants. The key is the bar's time written by to_char(…, format), e.g. 2026-11-30T14.
async function totalsByBar(db, format, from, to){
  const rows = await db.query(
    `SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', $1) AS key, ${TOTALS}
     FROM orders WHERE created_at >= $2 AND created_at < $3 GROUP BY 1`, [format, from, to]);
  return new Map(rows.map(r => [r.key, toTotals(r)]));
}

async function totalsBetween(db, from, to){
  return toTotals(await db.one(`SELECT ${TOTALS} FROM orders WHERE created_at >= $1 AND created_at < $2`, [from, to]));
}

// how many customer accounts there are, and how many were made since `since`
async function customerCounts(db, since){
  const row = await db.one('SELECT count(*) AS total, count(*) FILTER (WHERE created_at >= $1) AS new FROM customers', [since]);
  return { total:Number(row.total), new:Number(row.new) };
}

// the products sold most (in units) in paid orders placed since `since`
async function topProducts(db, since, limit = 5){
  const rows = await db.query(
    `SELECT p.slug AS id, max(oi.product_name) AS name, sum(oi.qty) AS units, sum(oi.qty * oi.unit_price) AS revenue
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN products p ON p.id = oi.product_id
     WHERE o.status = 'paid' AND o.created_at >= $1
     GROUP BY p.id, p.slug ORDER BY units DESC, revenue DESC LIMIT $2`, [since, limit]);
  return rows.map(r => ({ id:r.id, name:r.name, units:Number(r.units), revenue:Number(r.revenue) }));
}

// the latest orders, with just what the dashboard's list shows
async function latestOrders(db, limit = 8){
  const rows = await db.query(
    `SELECT o.order_ref, o.ship_name, o.total, o.status, o.delivery_step, o.created_at,
       (SELECT coalesce(sum(qty), 0) FROM order_items WHERE order_id = o.id) AS units
     FROM orders o ORDER BY o.created_at DESC LIMIT $1`, [limit]);
  return rows.map(r => ({
    ref:r.order_ref, name:r.ship_name, total:r.total, status:r.status, deliveryStep:r.delivery_step, createdAt:r.created_at, units:Number(r.units)
  }));
}

// ---------- the dashboard's and analytics pages' ranges (ranges.js) ----------
// A buyer is a customer account, or the mobile number on a guest order.
const BUYER = 'coalesce(customer_id::text, ship_phone)';
// each paid order with its place in its buyer's paid orders (1 = their first)
const PAID_WITH_NTH = `SELECT id, order_ref, total, created_at, ship_name, ship_phone, customer_id, ${BUYER} AS buyer,
  row_number() OVER (PARTITION BY ${BUYER} ORDER BY created_at) AS nth FROM orders WHERE status = 'paid'`;

async function newCustomersBetween(db, from, to){
  return Number((await db.one('SELECT count(*) AS n FROM customers WHERE created_at >= $1 AND created_at < $2', [from, to])).n);
}

// the orders placed in a span, by where they are now
async function pipelineBetween(db, from, to){
  const row = await db.one(
    `SELECT count(*) FILTER (WHERE status = 'awaiting_payment') AS awaiting_payment,
            count(*) FILTER (WHERE status = 'verifying') AS verifying,
            count(*) FILTER (WHERE status = 'paid' AND delivery_step IS NULL) AS to_pack,
            count(*) FILTER (WHERE status = 'paid' AND delivery_step = 'packed') AS to_ship,
            count(*) FILTER (WHERE status = 'paid' AND delivery_step IN ('shipped', 'out_for_delivery')) AS shipped,
            count(*) FILTER (WHERE status = 'paid' AND delivery_step = 'delivered') AS delivered,
            count(*) FILTER (WHERE status = 'rejected') AS rejected,
            count(*) FILTER (WHERE status = 'cancelled' AND (expired_at IS NULL OR paid_at IS NOT NULL)) AS cancelled,
            count(*) FILTER (WHERE status = 'cancelled' AND expired_at IS NOT NULL AND paid_at IS NULL) AS abandoned
     FROM orders WHERE created_at >= $1 AND created_at < $2`, [from, to]);
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)]));
}

// products in paid orders placed in a span, by revenue
async function productSalesBetween(db, from, to, limit = 50){
  const rows = await db.query(
    `SELECT p.slug AS id, max(oi.product_name) AS name, sum(oi.qty) AS units, count(DISTINCT o.id) AS orders,
       sum(oi.qty * oi.unit_price) AS revenue
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN products p ON p.id = oi.product_id
     WHERE o.status = 'paid' AND o.created_at >= $1 AND o.created_at < $2
     GROUP BY p.id, p.slug ORDER BY revenue DESC, units DESC LIMIT $3`, [from, to, limit]);
  return rows.map(r => ({ id:r.id, name:r.name, units:Number(r.units), orders:Number(r.orders), revenue:Number(r.revenue) }));
}

// first orders and orders from returning buyers, per bucket
async function buyerMixByBar(db, format, from, to){
  const rows = await db.query(
    `SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', $1) AS key,
       count(*) FILTER (WHERE nth = 1) AS first, count(*) FILTER (WHERE nth > 1) AS repeat
     FROM (${PAID_WITH_NTH}) p WHERE created_at >= $2 AND created_at < $3 GROUP BY 1`, [format, from, to]);
  return new Map(rows.map(r => [r.key, { first:Number(r.first), repeat:Number(r.repeat) }]));
}

// buyers with a paid order in the span, and how many of them have bought more than once (up to the span's end)
async function buyerStatsBetween(db, from, to){
  const row = await db.one(
    `SELECT count(*) AS buyers, count(*) FILTER (WHERE paid_orders > 1) AS repeat FROM (
       SELECT ${BUYER} AS buyer, count(*) AS paid_orders FROM orders WHERE status = 'paid' AND created_at < $2
       GROUP BY 1 HAVING max(created_at) >= $1) b`, [from, to]);
  return { buyers:Number(row.buyers), repeat:Number(row.repeat) };
}

// where paid orders went: by state or by city, by revenue
async function placesBetween(db, from, to, by, limit = 8){
  const column = by === 'city' ? 'initcap(lower(trim(ship_city)))' : 'initcap(lower(trim(ship_state)))';
  const rows = await db.query(
    `SELECT ${column} AS name, count(*) AS orders, sum(total) AS revenue FROM orders
     WHERE status = 'paid' AND created_at >= $1 AND created_at < $2 GROUP BY 1 ORDER BY revenue DESC LIMIT $3`, [from, to, limit]);
  return rows.map(r => ({ name:r.name, orders:Number(r.orders), revenue:Number(r.revenue) }));
}

async function topCustomersBetween(db, from, to, limit = 8){
  const rows = await db.query(
    `SELECT ${BUYER} AS buyer, max(customer_id::text) AS customer_id, max(ship_name) AS name, max(ship_phone) AS phone,
       count(*) AS orders, sum(total) AS spent
     FROM orders WHERE status = 'paid' AND created_at >= $1 AND created_at < $2
     GROUP BY 1 ORDER BY spent DESC LIMIT $3`, [from, to, limit]);
  return rows.map(r => ({ id:r.customer_id, name:r.name, phone:r.phone, orders:Number(r.orders), spent:Number(r.spent) }));
}

// how paid orders were paid, grouped into the two checkout payment types: 'upi' and 'card'
async function paymentMixBetween(db, from, to){
  const rows = await db.query(
    `SELECT CASE
       WHEN coalesce(
         (SELECT p.method FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at LIMIT 1),
         (SELECT e.detail->>'method' FROM order_events e WHERE e.order_id = o.id AND e.type IN ('paid', 'utr_confirmed') ORDER BY e.id DESC LIMIT 1),
         'upi'
       ) = 'card' THEN 'card'
       ELSE 'upi'
     END AS method,
       count(*) AS orders, sum(total) AS revenue
     FROM orders o WHERE status = 'paid' AND created_at >= $1 AND created_at < $2 GROUP BY 1 ORDER BY orders DESC`, [from, to]);
  return rows.map(r => ({ method:r.method, orders:Number(r.orders), revenue:Number(r.revenue) }));
}

// refunds recorded in a span: cancelled paid orders (`cancelled`) and returns (`returns`). amount is both together.
async function refundsBetween(db, from, to){
  const row = await db.one(
    `SELECT
       (SELECT count(*) FROM orders WHERE refunded_at >= $1 AND refunded_at < $2) AS cancelled_n,
       (SELECT coalesce(sum(total), 0) FROM orders WHERE refunded_at >= $1 AND refunded_at < $2) AS cancelled_amount,
       (SELECT count(*) FROM return_requests WHERE type = 'return' AND refunded_at >= $1 AND refunded_at < $2) AS returns_n,
       (SELECT coalesce(sum(refund_amount), 0) FROM return_requests WHERE type = 'return' AND refunded_at >= $1 AND refunded_at < $2) AS returns_amount`,
    [from, to]);
  const cancelled = Number(row.cancelled_amount), returns = Number(row.returns_amount);
  return { count:Number(row.cancelled_n) + Number(row.returns_n), amount:cancelled + returns, cancelled, returns };
}

export {
  totalsByBar, totalsBetween, customerCounts, topProducts, latestOrders, newCustomersBetween, pipelineBetween,
  productSalesBetween, buyerMixByBar, buyerStatsBetween, placesBetween, topCustomersBetween, paymentMixBetween, refundsBetween
};
