// SQL for post-delivery return and replacement requests (tables return_requests and return_items, migration 005).
import { RETURN_REASON_LABELS } from '../../lib/shared.js';
import { likeText } from '../../lib/sql.js';

const RETURN_STATUSES = ['requested', 'approved', 'shipped', 'completed', 'rejected', 'cancelled'];
const RETURN_TYPES = ['return', 'replacement'];

function toReturnRequest(r, items = []){
  if (!r) return null;
  const out = {
    id: r.req_ref,
    reqRef: r.req_ref,
    orderId: r.order_id !== undefined ? String(r.order_id) : undefined,
    orderRef: r.order_ref,
    customerId: String(r.customer_id),
    type: r.type,
    status: r.status,
    reason: r.reason,
    reasonLabel: RETURN_REASON_LABELS[r.reason] || r.reason,
    customerNote: r.customer_note,
    adminNote: r.admin_note,
    refundAmount: Number(r.refund_amount || 0),
    restoreStock: !!r.restore_stock,
    stockUpdated: !!r.stock_updated,
    courier: r.courier,
    trackingNo: r.tracking_no,
    refundRef: r.refund_ref,
    refundDue: r.type === 'return' && r.status === 'completed' && !r.refunded_at && Number(r.refund_amount || 0) > 0,
    decidedBy: r.decided_by,
    decidedAt: r.decided_at,
    shippedAt: r.shipped_at,
    completedAt: r.completed_at,
    refundedAt: r.refunded_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    items: items.map(i => ({ id:i.product_slug, productId:i.product_slug, name:i.name, price:Number(i.price), qty:Number(i.qty) }))
  };
  if (r.ship_name !== undefined){
    out.customer = { name:r.ship_name, phone:r.ship_phone, email:r.ship_email || '' };
    out.orderTotal = Number(r.order_total || 0);
    out.paymentMethod = r.pay_method || (r.order_utr ? 'upi' : null);
    out.paymentId = r.pay_id || null;
    out.paymentGateway = r.pay_gateway || null;
    out.orderUtr = r.order_utr || null;
  }
  return out;
}

async function attachItems(db, rows){
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const items = await db.query(
    `SELECT ri.*, p.slug AS product_slug
     FROM return_items ri
     JOIN products p ON p.id = ri.product_id
     WHERE ri.request_id = ANY($1)
     ORDER BY p.slug`, [ids]);
  return rows.map(r => toReturnRequest(r, items.filter(i => String(i.request_id) === String(r.id))));
}

async function loadOrderReturns(db, orderIds){
  if (!orderIds.length) return [];
  const rows = await db.query(
    `SELECT rr.*, o.order_ref
     FROM return_requests rr
     JOIN orders o ON o.id = rr.order_id
     WHERE rr.order_id = ANY($1)
     ORDER BY rr.created_at DESC, rr.id DESC`, [orderIds]);
  return attachItems(db, rows);
}

const ADMIN_SELECT = `
  SELECT rr.*, o.order_ref, o.ship_name, o.ship_phone, o.ship_email, o.total AS order_total, o.utr AS order_utr,
    (SELECT p.gateway_payment_id FROM payments p WHERE p.order_id = rr.order_id ORDER BY p.created_at LIMIT 1) AS pay_id,
    (SELECT p.gateway FROM payments p WHERE p.order_id = rr.order_id ORDER BY p.created_at LIMIT 1) AS pay_gateway,
    (SELECT p.method FROM payments p WHERE p.order_id = rr.order_id ORDER BY p.created_at LIMIT 1) AS pay_method
  FROM return_requests rr
  JOIN orders o ON o.id = rr.order_id`;

async function getReturn(db, reqRef){
  const row = await db.one(`${ADMIN_SELECT} WHERE rr.req_ref = $1`, [reqRef]);
  return row ? (await attachItems(db, [row]))[0] : null;
}

async function lockReturn(db, reqRef){
  const row = await db.one(
    `SELECT rr.*, o.order_ref FROM return_requests rr
     JOIN orders o ON o.id = rr.order_id
     WHERE rr.req_ref = $1 FOR UPDATE OF rr`, [reqRef]);
  return row ? (await attachItems(db, [row]))[0] : null;
}

async function insertReturn(db, { reqRef, orderId, customerId, type, reason, customerNote, refundAmount, restoreStock, items }){
  const row = await db.one(
    `INSERT INTO return_requests (req_ref, order_id, customer_id, type, reason, customer_note, refund_amount, restore_stock)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [reqRef, orderId, customerId, type, reason, customerNote, refundAmount, restoreStock]);
  for (const i of items){
    await db.query(
      `INSERT INTO return_items (request_id, product_id, name, price, qty)
       SELECT $1, id, $3, $4, $5 FROM products WHERE slug = $2`,
      [row.id, i.productId, i.name, i.price, i.qty]);
  }
  return getReturn(db, row.req_ref);
}

const REFUND_DUE_SQL = "rr.type = 'return' AND rr.status = 'completed' AND rr.refunded_at IS NULL AND rr.refund_amount > 0";

async function searchReturns(db, { status = 'requested', type = 'all', q = '' }, { limit, offset }){
  const where = [], params = [];
  if (status === 'refund_due') where.push(REFUND_DUE_SQL);
  else if (RETURN_STATUSES.includes(status)){ params.push(status); where.push(`rr.status = $${params.length}`); }
  if (RETURN_TYPES.includes(type)){ params.push(type); where.push(`rr.type = $${params.length}`); }
  if (q){
    params.push(likeText(q));
    const n = params.length;
    where.push(`(rr.req_ref ILIKE $${n} OR o.order_ref ILIKE $${n} OR o.ship_name ILIKE $${n} OR o.ship_phone ILIKE $${n} OR EXISTS (SELECT 1 FROM return_items ri WHERE ri.request_id = rr.id AND ri.name ILIKE $${n}))`);
  }
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.query(
    `${ADMIN_SELECT} ${sql} ORDER BY rr.created_at DESC, rr.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  const { total } = await db.one(`SELECT count(*) AS total FROM return_requests rr JOIN orders o ON o.id = rr.order_id ${sql}`, params);
  return { returns:await attachItems(db, rows), total:Number(total) };
}

async function countReturns(db){
  const row = await db.one(`
    SELECT count(*) AS all,
      count(*) FILTER (WHERE status = 'requested') AS requested,
      count(*) FILTER (WHERE status = 'approved') AS approved,
      count(*) FILTER (WHERE status = 'shipped') AS shipped,
      count(*) FILTER (WHERE status = 'completed') AS completed,
      count(*) FILTER (WHERE status = 'rejected') AS rejected,
      count(*) FILTER (WHERE status = 'cancelled') AS cancelled,
      count(*) FILTER (WHERE type = 'return' AND status = 'completed' AND refunded_at IS NULL AND refund_amount > 0) AS refund_due,
      coalesce(sum(refund_amount) FILTER (WHERE type = 'return' AND status = 'completed' AND refunded_at IS NULL AND refund_amount > 0), 0) AS refund_due_amount,
      -- approved returns whose product has not come back yet: their refund becomes due once it arrives
      count(*) FILTER (WHERE type = 'return' AND status = 'approved' AND refund_amount > 0) AS incoming,
      coalesce(sum(refund_amount) FILTER (WHERE type = 'return' AND status = 'approved' AND refund_amount > 0), 0) AS incoming_amount
    FROM return_requests`);
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)]));
}

async function saveApproval(db, reqRef, { adminNote, restoreStock, by }){
  await db.query(
    `UPDATE return_requests SET status = 'approved', admin_note = $2, restore_stock = $3,
       decided_by = $4, decided_at = now(), updated_at = now() WHERE req_ref = $1`,
    [reqRef, adminNote, restoreStock, by]);
}

async function saveRejection(db, reqRef, { adminNote, by }){
  await db.query(
    `UPDATE return_requests SET status = 'rejected', admin_note = $2, decided_by = $3,
       decided_at = coalesce(decided_at, now()), updated_at = now() WHERE req_ref = $1`,
    [reqRef, adminNote, by]);
}

async function saveReplacementShipped(db, reqRef, { courier, trackingNo, adminNote, stockUpdated }){
  await db.query(
    `UPDATE return_requests SET status = 'shipped', courier = $2, tracking_no = $3,
       admin_note = CASE WHEN $4 <> '' THEN $4 ELSE admin_note END,
       stock_updated = stock_updated OR $5,
       shipped_at = coalesce(shipped_at, now()), updated_at = now() WHERE req_ref = $1`,
    [reqRef, courier, trackingNo, adminNote, stockUpdated]);
}

async function saveCompleted(db, reqRef, { restoreStock, adminNote, stockUpdated }){
  await db.query(
    `UPDATE return_requests SET status = 'completed', restore_stock = $2,
       admin_note = CASE WHEN $3 <> '' THEN $3 ELSE admin_note END,
       stock_updated = stock_updated OR $4,
       completed_at = now(), updated_at = now() WHERE req_ref = $1`,
    [reqRef, restoreStock, adminNote, stockUpdated]);
}

async function saveReturnRefunded(db, reqRef, { refundRef }){
  await db.query(
    'UPDATE return_requests SET refund_ref = $2, refunded_at = now(), updated_at = now() WHERE req_ref = $1',
    [reqRef, refundRef]);
}

async function saveCancelled(db, reqRef, { by }){
  await db.query(
    `UPDATE return_requests SET status = 'cancelled', decided_by = $2,
       decided_at = coalesce(decided_at, now()), updated_at = now() WHERE req_ref = $1`,
    [reqRef, by]);
}

export {
  RETURN_STATUSES, RETURN_TYPES, loadOrderReturns, getReturn, lockReturn, insertReturn,
  searchReturns, countReturns, saveApproval, saveRejection, saveReplacementShipped, saveCompleted, saveReturnRefunded, saveCancelled
};
