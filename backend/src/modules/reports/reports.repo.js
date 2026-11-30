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
    `SELECT oi.product_id AS id, max(oi.name) AS name, sum(oi.qty) AS units, sum(oi.qty * oi.price) AS revenue
     FROM order_items oi JOIN orders o ON o.ref = oi.order_ref
     WHERE o.status = 'paid' AND o.created_at >= $1
     GROUP BY oi.product_id ORDER BY units DESC, revenue DESC LIMIT $2`, [since, limit]);
  return rows.map(r => ({ id:r.id, name:r.name, units:Number(r.units), revenue:Number(r.revenue) }));
}

// the latest orders, with just what the dashboard's list shows
async function latestOrders(db, limit = 8){
  const rows = await db.query(
    `SELECT o.ref, o.ship_name, o.total, o.status, o.delivery_step, o.created_at,
       (SELECT sum(qty) FROM order_items WHERE order_ref = o.ref) AS units
     FROM orders o ORDER BY o.created_at DESC LIMIT $1`, [limit]);
  return rows.map(r => ({
    ref:r.ref, name:r.ship_name, total:r.total, status:r.status, deliveryStep:r.delivery_step, createdAt:r.created_at, units:Number(r.units)
  }));
}

export { totalsByBar, totalsBetween, customerCounts, topProducts, latestOrders };
