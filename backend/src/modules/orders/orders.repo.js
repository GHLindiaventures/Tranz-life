// SQL for orders and what belongs to them: items, Razorpay payments and the event history.
// In PostgreSQL: orders.id is the numeric primary key (1, 2, 3...) and orders.order_ref is the customer-facing code ('TL-...').
// Child tables (order_items, payments, order_events) link cleanly via order_id -> orders(id).
import { likeText } from '../../lib/sql.js';

// The admin panel's order tabs, as SQL conditions (constants: never built from what a browser sends)
const ADMIN_VIEWS = {
  all:'true',
  awaiting_payment:"status = 'awaiting_payment'",
  verifying:"status = 'verifying'",
  paid:"status = 'paid'",
  to_pack:"status = 'paid' AND delivery_step IS NULL",
  to_ship:"status = 'paid' AND delivery_step = 'packed'",
  shipped:"status = 'paid' AND delivery_step IN ('shipped', 'out_for_delivery')",
  delivered:"status = 'paid' AND delivery_step = 'delivered'",
  rejected:"status = 'rejected'",
  cancelled:"status = 'cancelled'",
  refund_due:"status = 'cancelled' AND paid_at IS NOT NULL AND refunded_at IS NULL"
};

function toOrder(row, items = [], payments = [], events = []){
  return {
    ref:row.order_ref, dbId:String(row.id), customerId:row.customer_id === null ? null : String(row.customer_id),
    status:row.status, deliveryStep:row.delivery_step,
    customer:{ name:row.ship_name, phone:row.ship_phone, email:row.ship_email, address:row.ship_address,
      city:row.ship_city, state:row.ship_state, pincode:row.ship_pincode },
    items:items.map(i => ({ id:i.product_slug, name:i.product_name, price:i.unit_price, qty:i.qty, total:i.unit_price * i.qty })),
    subtotal:row.subtotal, shipping:row.shipping, total:row.total, currency:row.currency,
    upiId:row.upi_id, razorpayOrderId:row.razorpay_order_id,
    utr:row.utr, utrSubmittedAt:row.utr_submitted_at, rejectedReason:row.rejected_reason, reviewedAt:row.reviewed_at,
    paidAt:row.paid_at, createdAt:row.created_at,
    courier:row.courier, trackingNo:row.tracking_no, cancelledAt:row.cancelled_at, cancelReason:row.cancel_reason,
    refundedAt:row.refunded_at, refundNote:row.refund_note, stockTaken:row.stock_taken,
    payments:payments.map(p => ({ id:p.razorpay_payment_id, method:p.method, vpa:p.vpa, rrn:p.rrn, amount:p.amount, source:p.source, at:p.created_at })),
    events:events.map(e => ({ type:e.type, detail:e.detail, at:e.created_at }))
  };
}

// loads the items, payments and events for many order rows at once (three queries, however many orders)
async function withDetails(db, rows){
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const [items, payments, events] = await Promise.all([
    db.query(
      `SELECT oi.*, p.slug AS product_slug FROM order_items oi JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ANY($1) ORDER BY p.slug`, [ids]),
    db.query('SELECT * FROM payments WHERE order_id = ANY($1) ORDER BY created_at', [ids]),
    db.query('SELECT * FROM order_events WHERE order_id = ANY($1) ORDER BY id', [ids])
  ]);
  const of = (list, id) => list.filter(x => x.order_id === id);
  return rows.map(r => toOrder(r, of(items, r.id), of(payments, r.id), of(events, r.id)));
}

// ---------- reading ----------
async function getOrder(db, ref){
  const row = await db.one('SELECT * FROM orders WHERE order_ref = $1', [ref]);
  return row ? (await withDetails(db, [row]))[0] : null;
}

async function getOrderByRazorpayId(db, razorpayOrderId){
  const row = await db.one('SELECT * FROM orders WHERE razorpay_order_id = $1', [razorpayOrderId]);
  return row ? (await withDetails(db, [row]))[0] : null;
}

async function listCustomerOrders(db, customerId){
  return withDetails(db, await db.query('SELECT * FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 100', [customerId]));
}

// ---------- the admin panel ----------
// the WHERE clause for the order list: a tab, words to search for (order number, name, phone, email) and dates
// (YYYY-MM-DD, as days in India)
function adminFilter({ view = 'all', q = '', from = '', to = '' }){
  const where = [ADMIN_VIEWS[view] || 'false'], params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replaceAll('?', `$${params.length}`)); };
  if (q) add('(order_ref ILIKE ? OR ship_name ILIKE ? OR ship_phone LIKE ? OR ship_email ILIKE ?)', likeText(q));
  if (from) add("created_at >= (?::date)::timestamp AT TIME ZONE 'Asia/Kolkata'", from);
  if (to) add("created_at < (?::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'", to);
  return { where:where.join(' AND '), params };
}

// one page of orders, newest first, and how many match in all
async function searchOrders(db, filter, { limit, offset }){
  const { where, params } = adminFilter(filter);
  const rows = await db.query(
    `SELECT * FROM orders WHERE ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  const { n } = await db.one(`SELECT count(*) AS n FROM orders WHERE ${where}`, params);
  return { orders:await withDetails(db, rows), total:Number(n) };
}

// how many orders each tab has
async function countOrdersByView(db){
  const columns = Object.entries(ADMIN_VIEWS).map(([key, cond]) => `count(*) FILTER (WHERE ${cond}) AS "${key}"`);
  const row = await db.one(`SELECT ${columns.join(', ')} FROM orders`);
  return Object.fromEntries(Object.keys(ADMIN_VIEWS).map(k => [k, Number(row[k])]));
}

// orders placed after `since`, newest first (the panel's new-order alert): only what the alert shows
async function ordersPlacedSince(db, since, limit = 20){
  const rows = await db.query(
    'SELECT order_ref, ship_name, total, status, created_at FROM orders WHERE created_at > $1 ORDER BY created_at DESC LIMIT $2', [since, limit]);
  return rows.map(r => ({ ref:r.order_ref, name:r.ship_name, total:r.total, status:r.status, createdAt:r.created_at }));
}

// how many orders an account has placed, and how much it has paid in all
async function customerOrderStats(db, customerId){
  const row = await db.one(
    "SELECT count(*) AS orders, coalesce(sum(total) FILTER (WHERE status = 'paid'), 0) AS spent FROM orders WHERE customer_id = $1", [customerId]);
  return { orders:Number(row.orders), spent:Number(row.spent) };
}

// unpaid Razorpay orders from the last few days, to ask Razorpay about in case a webhook never arrived
async function recentUnpaidRazorpayOrders(db, days, limit){
  return withDetails(db, await db.query(
    `SELECT * FROM orders WHERE razorpay_order_id IS NOT NULL AND status = 'awaiting_payment'
     AND created_at > now() - make_interval(days => $1) ORDER BY created_at DESC LIMIT $2`, [days, limit]));
}

// is this UTR already on another order that is being checked or is paid?
async function utrInUse(db, utr, exceptRef){
  return !!await db.one("SELECT 1 FROM orders WHERE utr = $1 AND order_ref <> $2 AND status IN ('verifying', 'paid')", [utr, exceptRef]);
}

// was this UTR checked and turned down for this order before?
async function utrRejectedBefore(db, ref, utr){
  return !!await db.one(
    "SELECT 1 FROM order_events e JOIN orders o ON o.id = e.order_id WHERE o.order_ref = $1 AND e.type = 'utr_rejected' AND e.detail->>'utr' = $2",
    [ref, utr]);
}

// ---------- writing ----------
async function insertOrder(db, { ref, customerId, customer:c, priced, upiId, razorpayOrderId }){
  const { id: orderId } = await db.one(
    `INSERT INTO orders (order_ref, customer_id, ship_name, ship_phone, ship_email, ship_address, ship_city, ship_state, ship_pincode,
       subtotal, shipping, total, currency, upi_id, razorpay_order_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING id`,
    [ref, customerId, c.name, c.phone, c.email, c.address, c.city, c.state, c.pincode,
      priced.subtotal, priced.shipping, priced.total, priced.currency, upiId, razorpayOrderId]);
  for (const i of priced.items){
    await db.query(
      `INSERT INTO order_items (order_id, product_id, product_name, unit_price, qty)
       SELECT $1, id, $3, $4, $5 FROM products WHERE slug = $2`,
      [orderId, i.id, i.name, i.price, i.qty]);
  }
}

// the order's status, locked until the transaction ends (so two payment reports cannot both mark it paid)
async function lockOrderStatus(db, ref){
  return (await db.one('SELECT status FROM orders WHERE order_ref = $1 FOR UPDATE', [ref]))?.status ?? null;
}

async function saveUtr(db, ref, utr){
  await db.query("UPDATE orders SET status = 'verifying', utr = $2, utr_submitted_at = now(), rejected_reason = NULL WHERE order_ref = $1", [ref, utr]);
}

async function markPaid(db, ref, { utr = null, reviewed = false } = {}){
  await db.query(
    `UPDATE orders SET status = 'paid', paid_at = now(), rejected_reason = NULL, utr = coalesce($2, utr),
       reviewed_at = CASE WHEN $3 THEN now() ELSE reviewed_at END WHERE order_ref = $1`, [ref, utr, reviewed]);
}

// money arrived for an order that was already cancelled: it stays cancelled, and paid_at makes its refund due
async function markPaidAfterCancel(db, ref){
  await db.query('UPDATE orders SET paid_at = coalesce(paid_at, now()) WHERE order_ref = $1', [ref]);
}

async function markRejected(db, ref, reason){
  await db.query("UPDATE orders SET status = 'rejected', rejected_reason = $2, reviewed_at = now() WHERE order_ref = $1", [ref, reason]);
}

async function saveDeliveryStep(db, ref, step){
  await db.query('UPDATE orders SET delivery_step = $2 WHERE order_ref = $1', [ref, step]);
}

async function saveShipment(db, ref, { courier, trackingNo }){
  await db.query("UPDATE orders SET delivery_step = 'shipped', courier = $2, tracking_no = $3 WHERE order_ref = $1", [ref, courier, trackingNo]);
}

async function markCancelled(db, ref, reason){
  await db.query("UPDATE orders SET status = 'cancelled', cancel_reason = $2, cancelled_at = now() WHERE order_ref = $1", [ref, reason]);
}

async function markRefunded(db, ref, note){
  await db.query('UPDATE orders SET refunded_at = now(), refund_note = $2 WHERE order_ref = $1', [ref, note]);
}

// returns true when the payment is new (false when this Razorpay payment was already recorded)
async function addPayment(db, ref, p, source){
  const row = await db.one(
    `INSERT INTO payments (order_id, razorpay_payment_id, method, vpa, rrn, amount, source)
     SELECT id, $2, $3, $4, $5, $6, $7 FROM orders WHERE order_ref = $1
     ON CONFLICT (razorpay_payment_id) DO NOTHING RETURNING id`,
    [ref, p.id, p.method || 'upi', p.vpa || null, p.acquirer_data?.rrn || null, p.amount, source]);
  return !!row;
}

async function addEvent(db, ref, type, detail = {}, adminId = null){
  await db.query(
    'INSERT INTO order_events (order_id, admin_id, type, detail) SELECT id, $2, $3, $4 FROM orders WHERE order_ref = $1',
    [ref, adminId, type, JSON.stringify(detail)]);
}

export {
  ADMIN_VIEWS, getOrder, getOrderByRazorpayId, listCustomerOrders, searchOrders, countOrdersByView, ordersPlacedSince,
  customerOrderStats, recentUnpaidRazorpayOrders, utrInUse, utrRejectedBefore, insertOrder, lockOrderStatus, saveUtr,
  markPaid, markPaidAfterCancel, markRejected, saveDeliveryStep, saveShipment, markCancelled, markRefunded, addPayment, addEvent
};
