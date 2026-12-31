// SQL for orders and what belongs to them: items, gateway payments (Razorpay, Cashfree), UPI QR codes and the event history.
// In PostgreSQL: orders.id is the numeric primary key (1, 2, 3...) and orders.order_ref is the customer-facing code ('TL-...').
// Child tables (order_items, payments, order_events, return_requests, order_support) link cleanly via order_id -> orders(id).
import { likeText } from '../../lib/sql.js';
import { findOrderReviews, toOrderReview } from '../products/reviews.repo.js';
import { loadOrderReturns } from '../returns/returns.repo.js';
import { loadOrderTickets } from '../support/support.repo.js';

// An order is "placed" once it is paid, confirmed for cash on delivery (cod), or its UTR was sent (being checked, or
// rejected). A checkout that was opened but never paid is not an order, for the admin panel as for the customer (as on
// Flipkart): it is not listed or counted.
const PLACED = "(paid_at IS NOT NULL OR cod OR status IN ('verifying', 'rejected'))";
// an order to send to the customer: paid, or cash on delivery (the courier collects; it becomes paid when delivered)
const TO_FULFIL = "status IN ('paid', 'cod')";

// The admin panel's order tabs, as SQL conditions (constants: never built from what a browser sends)
const ADMIN_VIEWS = {
  all:PLACED,
  paid:"status = 'paid'",
  // everything still going on: to pack, to ship, on its way, or coming back after a failed delivery
  active:`${TO_FULFIL} AND delivery_step IS DISTINCT FROM 'delivered'`,
  // cash on delivery, not delivered yet: the courier still has to collect
  cod:"status = 'cod'",
  to_pack:`${TO_FULFIL} AND delivery_step IS NULL`,
  to_ship:`${TO_FULFIL} AND delivery_step = 'packed'`,
  shipped:`${TO_FULFIL} AND delivery_step IN ('shipped', 'out_for_delivery')`,
  // the courier could not deliver and is returning the parcel: re-ship it or cancel (and refund, when it was paid)
  delivery_failed:`${TO_FULFIL} AND delivery_step = 'returned'`,
  delivered:`${TO_FULFIL} AND delivery_step = 'delivered'`,
  // the Shipments page: to send and not on its way yet (to pack or packed), and the ones whose courier booking failed
  ready_to_ship:`${TO_FULFIL} AND (delivery_step IS NULL OR delivery_step = 'packed')`,
  booking_failed:`${TO_FULFIL} AND (delivery_step IS NULL OR delivery_step IN ('packed', 'returned')) AND shipment_error IS NOT NULL`,
  cancelled:`status = 'cancelled' AND ${PLACED}`,
  refund_due:`((status = 'cancelled' AND paid_at IS NOT NULL AND refunded_at IS NULL)
    OR EXISTS (
      SELECT 1 FROM return_requests rr
      WHERE rr.order_id = orders.id AND rr.type = 'return'
        AND rr.status = 'completed' AND rr.refunded_at IS NULL AND rr.refund_amount > 0
    ))`
};

function toOrder(row, items = [], payments = [], events = [], reviews = [], returns = [], supportTickets = []){
  return {
    ref:row.order_ref, dbId:String(row.id), customerId:row.customer_id === null ? null : String(row.customer_id),
    status:row.status, deliveryStep:row.delivery_step, cod:!!row.cod,
    customer:{ name:row.ship_name, phone:row.ship_phone, email:row.ship_email, address:row.ship_address,
      city:row.ship_city, state:row.ship_state, pincode:row.ship_pincode },
    items:items.map(i => ({ id:i.product_slug, name:i.product_name, price:i.unit_price, qty:i.qty, total:i.unit_price * i.qty })),
    subtotal:row.subtotal, shipping:row.shipping, total:row.total, currency:row.currency,
    upiId:row.upi_id, razorpayOrderId:row.razorpay_order_id,
    cashfreeOrderId:row.cashfree_order_id || null, cashfreeSessionId:row.cashfree_session_id || null,
    utr:row.utr, utrSubmittedAt:row.utr_submitted_at, rejectedReason:row.rejected_reason, reviewedAt:row.reviewed_at,
    paidAt:row.paid_at, deliveredAt:row.delivered_at, createdAt:row.created_at,
    courier:row.courier, trackingNo:row.tracking_no,
    parcel:typeof row.parcel === 'string' ? JSON.parse(row.parcel) : row.parcel || null,
    shipment:{ booked:!!row.shiprocket_shipment_id, label:!!row.shipping_label_url, error:row.shipment_error || null }, deliveryFailedAt:row.delivery_failed_at || null, deliveryFailedReason:row.delivery_failed_reason || null,
    cancelledAt:row.cancelled_at, cancelReason:row.cancel_reason, expiredAt:row.expired_at || null,
    refundedAt:row.refunded_at, refundNote:row.refund_note, stockTaken:row.stock_taken,
    payments:payments.map(p => ({ id:p.gateway_payment_id, gateway:p.gateway, method:p.method, vpa:p.vpa, rrn:p.rrn, amount:p.amount, source:p.source, at:p.created_at })),
    events:events.map(e => ({ type:e.type, detail:e.detail, at:e.created_at })),
    reviews:reviews.map(toOrderReview),
    returns,
    supportTickets,
    orderReview:row.order_rating ? { rating:row.order_rating, comment:row.order_review, at:row.order_reviewed_at } : null
  };
}

// loads the items, payments, events, reviews, return requests and support tickets for many order rows at once
async function withDetails(db, rows){
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const [items, payments, events, reviews, returns, supportTickets] = await Promise.all([
    db.query(
      `SELECT oi.*, p.slug AS product_slug FROM order_items oi JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ANY($1) ORDER BY p.slug`, [ids]),
    db.query('SELECT * FROM payments WHERE order_id = ANY($1) ORDER BY created_at', [ids]),
    db.query('SELECT * FROM order_events WHERE order_id = ANY($1) ORDER BY id', [ids]),
    findOrderReviews(db, rows),
    loadOrderReturns(db, ids),
    loadOrderTickets(db, ids)
  ]);
  const of = (list, id) => list.filter(x => String(x.order_id) === String(id));
  return rows.map(r => {
    const orderItems = of(items, r.id);
    const pids = new Set(orderItems.map(i => String(i.product_id)));
    const orderRevs = reviews.filter(x => String(x.customer_id) === String(r.customer_id) && pids.has(String(x.product_id)));
    const orderRets = returns.filter(x => String(x.orderId) === String(r.id));
    const orderTickets = supportTickets.filter(x => String(x.orderId) === String(r.id));
    return toOrder(r, orderItems, of(payments, r.id), of(events, r.id), orderRevs, orderRets, orderTickets);
  });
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

async function getOrderByCashfreeId(db, cashfreeOrderId){
  const row = await db.one('SELECT * FROM orders WHERE cashfree_order_id = $1', [cashfreeOrderId]);
  return row ? (await withDetails(db, [row]))[0] : null;
}

// the order a gateway's QR code was made for
async function getOrderByQr(db, gateway, ref){
  const row = await db.one(
    'SELECT o.* FROM orders o JOIN payment_qrs q ON q.order_id = o.id WHERE q.gateway = $1 AND q.gateway_ref = $2', [gateway, ref]);
  return row ? (await withDetails(db, [row]))[0] : null;
}

// an abandoned checkout: it expired before it was paid. Customers never see it (My Orders, notifications).
// What a customer sees in My Orders and notifications: only orders actually placed, i.e. paid (or a UPI reference sent
// and being checked / rejected). A checkout they opened but never paid (went to the payment step and came back, or let
// it expire) is not an order to them, as on Flipkart: the products are still in their bag.
const NOT_ABANDONED = "(paid_at IS NOT NULL OR cod OR status IN ('verifying', 'rejected'))";
const NOT_ABANDONED_O = "(o.paid_at IS NOT NULL OR o.cod OR o.status IN ('verifying', 'rejected'))";

async function listCustomerOrders(db, customerId){
  return withDetails(db, await db.query(`SELECT * FROM orders WHERE customer_id = $1 AND ${NOT_ABANDONED} ORDER BY created_at DESC LIMIT 100`, [customerId]));
}

async function listCustomerNotifications(db, customerId, limit = 60){
  const rows = await db.query(
    `SELECT e.id, o.order_ref, e.type, e.detail, e.created_at, o.total, o.courier, o.tracking_no,
       (e.id > c.notifications_read_id) AS unread
     FROM order_events e
     JOIN orders o ON o.id = e.order_id
     JOIN customers c ON c.id = o.customer_id
     WHERE o.customer_id = $1 AND e.type <> 'note' AND ${NOT_ABANDONED_O}
     ORDER BY e.id DESC
     LIMIT $2`,
    [customerId, limit]);
  return rows.map(r => ({
    id: Number(r.id), orderRef: r.order_ref, type: r.type, detail: r.detail || {}, createdAt: r.created_at,
    total: r.total, courier: r.courier, trackingNo: r.tracking_no, unread: r.unread
  }));
}

async function markNotificationsRead(db, customerId){
  await db.query(
    `UPDATE customers SET notifications_read_id = GREATEST(
       notifications_read_id,
       coalesce((SELECT max(e.id) FROM order_events e JOIN orders o ON o.id = e.order_id
                 WHERE o.customer_id = $1 AND e.type <> 'note' AND ${NOT_ABANDONED_O}), 0)
     ) WHERE id = $1`,
    [customerId]);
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
    `SELECT order_ref, ship_name, total, status, created_at FROM orders
     WHERE ${PLACED} AND coalesce(paid_at, utr_submitted_at, created_at) > $1
     ORDER BY coalesce(paid_at, utr_submitted_at, created_at) DESC LIMIT $2`, [since, limit]);
  return rows.map(r => ({ ref:r.order_ref, name:r.ship_name, total:r.total, status:r.status, createdAt:r.created_at }));
}

// how many orders an account has placed, and how much it has paid in all
async function customerOrderStats(db, customerId){
  const row = await db.one(
    `SELECT count(*) AS orders, coalesce(sum(total) FILTER (WHERE status = 'paid'), 0) AS spent FROM orders WHERE customer_id = $1 AND ${PLACED}`, [customerId]);
  return { orders:Number(row.orders), spent:Number(row.spent) };
}

// unpaid orders from the last few days that a payment gateway knows about, to ask the gateways about in case a webhook
// never arrived
async function recentUnpaidOnlineOrders(db, days, limit){
  return withDetails(db, await db.query(
    `SELECT * FROM orders WHERE status = 'awaiting_payment' AND created_at > now() - make_interval(days => $1)
     AND (razorpay_order_id IS NOT NULL OR cashfree_order_id IS NOT NULL
       OR EXISTS (SELECT 1 FROM payment_qrs q WHERE q.order_id = orders.id))
     ORDER BY created_at DESC LIMIT $2`, [days, limit]));
}

// ---------- writing ----------
async function insertOrder(db, { ref, customerId, customer:c, priced, razorpayOrderId }){
  const { id: orderId } = await db.one(
    `INSERT INTO orders (order_ref, customer_id, ship_name, ship_phone, ship_email, ship_address, ship_city, ship_state, ship_pincode,
       subtotal, shipping, total, currency, razorpay_order_id, parcel)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb)
     RETURNING id`,
    [ref, customerId, c.name, c.phone, c.email, c.address, c.city, c.state, c.pincode,
      priced.subtotal, priced.shipping, priced.total, priced.currency, razorpayOrderId,
      priced.parcel ? JSON.stringify(priced.parcel) : null]);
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

async function lockOrderForCancel(db, ref){
  const r = await db.one('SELECT id, customer_id, status, delivery_step, total FROM orders WHERE order_ref = $1 FOR UPDATE', [ref]);
  return r && {
    id: String(r.id),
    customerId: r.customer_id === null ? null : String(r.customer_id),
    status: r.status,
    deliveryStep: r.delivery_step,
    total: r.total
  };
}

async function markPaid(db, ref, { utr = null, reviewed = false } = {}){
  await db.query(
    `UPDATE orders SET status = 'paid', paid_at = now(), rejected_reason = NULL, utr = coalesce($2, utr),
       reviewed_at = CASE WHEN $3 THEN now() ELSE reviewed_at END WHERE order_ref = $1`, [ref, utr, reviewed]);
}

// cash on delivery chosen for a checkout still waiting for its payment: it is confirmed with the COD delivery charge
// (shipping, total and parcel from shipping.rates.js). False when it was no longer waiting (paid or ended meanwhile).
async function confirmCod(db, ref, { shipping, total, parcel }){
  return !!(await db.one(
    `UPDATE orders SET status = 'cod', cod = true, shipping = $2, total = $3, parcel = $4::jsonb
     WHERE order_ref = $1 AND status = 'awaiting_payment' AND paid_at IS NULL RETURNING id`,
    [ref, shipping, total, JSON.stringify(parcel)]));
}

// a cash-on-delivery order was delivered: the courier collected its total, so it is paid now (the history says so).
// Nothing happens to any other order. -> true when it became paid
async function collectCod(db, ref, by = 'Courier', adminId = null){
  const row = await db.one("UPDATE orders SET status = 'paid', paid_at = now() WHERE order_ref = $1 AND status = 'cod' RETURNING total", [ref]);
  if (row) await addEvent(db, ref, 'paid', { via:'cod', method:'cod', amount:row.total, by }, adminId);
  return !!row;
}

// money arrived for an order that was already cancelled: it stays cancelled, and paid_at makes its refund due
async function markPaidAfterCancel(db, ref){
  await db.query('UPDATE orders SET paid_at = coalesce(paid_at, now()) WHERE order_ref = $1', [ref]);
}

async function saveDeliveryStep(db, ref, step){
  await db.query(
    "UPDATE orders SET delivery_step = $2, delivered_at = CASE WHEN $2 = 'delivered' THEN coalesce(delivered_at, now()) ELSE delivered_at END WHERE order_ref = $1",
    [ref, step]);
}

async function saveShipment(db, ref, { courier, trackingNo }){
  await db.query("UPDATE orders SET delivery_step = 'shipped', courier = $2, tracking_no = $3 WHERE order_ref = $1", [ref, courier, trackingNo]);
}

// the courier could not deliver: the parcel is coming back (delivery_step 'returned')
async function markDeliveryFailed(db, ref, reason){
  await db.query("UPDATE orders SET delivery_step = 'returned', delivery_failed_reason = $2, delivery_failed_at = now() WHERE order_ref = $1", [ref, reason]);
}

async function markCancelled(db, ref, reason){
  await db.query("UPDATE orders SET status = 'cancelled', cancel_reason = $2, cancelled_at = now() WHERE order_ref = $1", [ref, reason]);
}

// an unpaid checkout ran out of time or was replaced: cancelled, and marked expired. Only while it is still waiting for
// its payment and was never paid (returns false otherwise, e.g. the payment just arrived).
async function markExpired(db, ref, reason){
  return !!(await db.one(
    `UPDATE orders SET status = 'cancelled', cancel_reason = $2, cancelled_at = now(), expired_at = now()
     WHERE order_ref = $1 AND status = 'awaiting_payment' AND paid_at IS NULL RETURNING id`, [ref, reason]));
}

// order numbers still waiting for payment after `minutes` (oldest first)
async function staleUnpaidRefs(db, minutes, limit = 200){
  const rows = await db.query(
    `SELECT order_ref FROM orders WHERE status = 'awaiting_payment' AND created_at < now() - make_interval(mins => $1)
     ORDER BY created_at LIMIT $2`, [minutes, limit]);
  return rows.map(r => r.order_ref);
}

async function markRefunded(db, ref, note){
  await db.query('UPDATE orders SET refunded_at = now(), refund_note = $2 WHERE order_ref = $1', [ref, note]);
}

async function saveOrderFeedback(db, ref, { rating, comment }){
  const r = await db.one(
    'UPDATE orders SET order_rating = $2, order_review = $3, order_reviewed_at = now() WHERE order_ref = $1 RETURNING order_rating, order_review, order_reviewed_at',
    [ref, rating, comment]);
  return r && { rating:r.order_rating, comment:r.order_review, at:r.order_reviewed_at };
}

// ---------- UPI QR codes ----------
const toQr = r => ({
  id:String(r.id), gateway:r.gateway, ref:r.gateway_ref, upi:r.upi, image:r.image, framed:r.framed,
  expiresAt:r.expires_at, closedAt:r.closed_at, createdAt:r.created_at
});

// every QR code made for the order, newest first
async function orderQrs(db, ref){
  const rows = await db.query(
    'SELECT q.* FROM payment_qrs q JOIN orders o ON o.id = q.order_id WHERE o.order_ref = $1 ORDER BY q.created_at DESC, q.id DESC', [ref]);
  return rows.map(toQr);
}

// a QR code a gateway just made for the order: { gateway, ref, upi, image, framed, expiresAt }
async function saveQr(db, orderRef, { gateway, ref, upi = null, image = null, framed = false, expiresAt }){
  const row = await db.one(
    `INSERT INTO payment_qrs (order_id, gateway, gateway_ref, upi, image, framed, expires_at)
     SELECT id, $2, $3, $4, $5, $6, $7 FROM orders WHERE order_ref = $1 RETURNING *`,
    [orderRef, gateway, ref, upi, image, framed, expiresAt]);
  return toQr(row);
}

async function markQrClosed(db, id){
  await db.query('UPDATE payment_qrs SET closed_at = coalesce(closed_at, now()) WHERE id = $1', [id]);
}

// the order's Cashfree order (and its payment session), made when the checkout opens
async function saveCashfreeOrder(db, ref, { orderId, sessionId }){
  await db.query('UPDATE orders SET cashfree_order_id = $2, cashfree_session_id = $3 WHERE order_ref = $1', [ref, orderId, sessionId]);
}

// the order's Razorpay order, made only when the order is paid through Razorpay's own tabs (not when Cashfree takes it).
// Returns false when the order already has one (two requests at once): read it again.
async function saveRazorpayOrder(db, ref, razorpayOrderId){
  const row = await db.one('UPDATE orders SET razorpay_order_id = $2 WHERE order_ref = $1 AND razorpay_order_id IS NULL RETURNING id', [ref, razorpayOrderId]);
  return !!row;
}

// a gateway's payment for the order: { id, gateway, method, vpa, rrn, amount (paise) } (gateways.js). Returns true when
// the payment is new (false when it was already recorded).
async function addPayment(db, ref, p, source){
  const row = await db.one(
    `INSERT INTO payments (order_id, gateway_payment_id, gateway, method, vpa, rrn, amount, source)
     SELECT id, $2, $3, $4, $5, $6, $7, $8 FROM orders WHERE order_ref = $1
     ON CONFLICT (gateway_payment_id) DO NOTHING RETURNING id`,
    [ref, p.id, p.gateway || 'razorpay', p.method || 'upi', p.vpa || null, p.rrn || null, p.amount, source]);
  return !!row;
}

async function addEvent(db, ref, type, detail = {}, adminId = null){
  await db.query(
    'INSERT INTO order_events (order_id, admin_id, type, detail) SELECT id, $2, $3, $4 FROM orders WHERE order_ref = $1',
    [ref, adminId, type, JSON.stringify(detail)]);
}

export {
  ADMIN_VIEWS, getOrder, getOrderByRazorpayId, getOrderByCashfreeId, getOrderByQr, listCustomerOrders, listCustomerNotifications, markNotificationsRead,
  orderQrs, saveQr, markQrClosed, saveCashfreeOrder, saveRazorpayOrder,
  searchOrders, countOrdersByView, ordersPlacedSince, customerOrderStats, recentUnpaidOnlineOrders,
  insertOrder, lockOrderStatus, lockOrderForCancel, markPaid, markPaidAfterCancel, confirmCod, collectCod, TO_FULFIL,
  markExpired, staleUnpaidRefs, saveDeliveryStep, saveShipment, markDeliveryFailed, markCancelled, markRefunded, saveOrderFeedback, addPayment, addEvent
};
