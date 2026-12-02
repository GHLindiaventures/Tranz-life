// SQL for dedicated order support tickets (table order_support, migration 006).
import { SUPPORT_STATUS_LABELS, SUPPORT_TOPIC_LABELS } from '../../lib/shared.js';
import { likeText } from '../../lib/sql.js';

const SUPPORT_STATUSES = ['open', 'replied', 'resolved'];

function toTicket(r){
  if (!r) return null;
  const out = {
    id: r.ticket_ref,
    ticketRef: r.ticket_ref,
    orderId: r.order_id !== undefined ? String(r.order_id) : undefined,
    orderRef: r.order_ref,
    customerId: String(r.customer_id),
    topic: r.topic,
    topicLabel: SUPPORT_TOPIC_LABELS[r.topic] || r.topic,
    status: r.status,
    statusLabel: SUPPORT_STATUS_LABELS[r.status] || r.status,
    customerMessage: r.customer_message,
    adminReply: r.admin_reply || '',
    repliedBy: r.replied_by || '',
    repliedAt: r.replied_at,
    resolvedAt: r.resolved_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
  if (r.ship_name !== undefined){
    out.customer = { name:r.ship_name, phone:r.ship_phone, email:r.ship_email || '' };
    out.orderTotal = Number(r.order_total || 0);
    out.orderStatus = r.order_status;
    out.deliveryStep = r.delivery_step || '';
  }
  return out;
}

const ADMIN_SELECT = `
  SELECT s.*, o.order_ref, o.ship_name, o.ship_phone, o.ship_email, o.total AS order_total,
    o.status AS order_status, o.delivery_step
  FROM order_support s
  JOIN orders o ON o.id = s.order_id`;

async function loadOrderTickets(db, orderIds){
  if (!orderIds.length) return [];
  const rows = await db.query(
    `SELECT s.*, o.order_ref
     FROM order_support s
     JOIN orders o ON o.id = s.order_id
     WHERE s.order_id = ANY($1)
     ORDER BY s.created_at DESC, s.id DESC`,
    [orderIds]);
  return rows.map(toTicket);
}

async function getTicket(db, ticketRef){
  const row = await db.one(`${ADMIN_SELECT} WHERE s.ticket_ref = $1`, [ticketRef]);
  return toTicket(row);
}

async function lockTicket(db, ticketRef){
  const row = await db.one(
    `SELECT s.*, o.order_ref FROM order_support s
     JOIN orders o ON o.id = s.order_id
     WHERE s.ticket_ref = $1 FOR UPDATE OF s`, [ticketRef]);
  return toTicket(row);
}

async function insertTicket(db, { ticketRef, orderId, customerId, topic, message }){
  await db.query(
    `INSERT INTO order_support (ticket_ref, order_id, customer_id, topic, customer_message)
     VALUES ($1, $2, $3, $4, $5)`,
    [ticketRef, orderId, customerId, topic, message]);
  return getTicket(db, ticketRef);
}

async function searchTickets(db, { status = 'open', q = '' }, { limit, offset }){
  const where = [], params = [];
  if (SUPPORT_STATUSES.includes(status)){ params.push(status); where.push(`s.status = $${params.length}`); }
  if (q){
    params.push(likeText(q));
    const n = params.length;
    where.push(`(s.ticket_ref ILIKE $${n} OR o.order_ref ILIKE $${n} OR o.ship_name ILIKE $${n} OR o.ship_phone ILIKE $${n} OR o.ship_email ILIKE $${n} OR s.customer_message ILIKE $${n} OR s.admin_reply ILIKE $${n})`);
  }
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.query(
    `${ADMIN_SELECT} ${sql} ORDER BY s.created_at DESC, s.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  const { total } = await db.one(`SELECT count(*) AS total FROM order_support s JOIN orders o ON o.id = s.order_id ${sql}`, params);
  return { tickets:rows.map(toTicket), total:Number(total) };
}

async function countTickets(db){
  const row = await db.one(`
    SELECT count(*) AS all,
      count(*) FILTER (WHERE status = 'open') AS open,
      count(*) FILTER (WHERE status = 'replied') AS replied,
      count(*) FILTER (WHERE status = 'resolved') AS resolved
    FROM order_support`);
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)]));
}

async function saveReply(db, ticketRef, { adminReply, by, status }){
  await db.query(
    `UPDATE order_support
     SET admin_reply = $2,
         replied_by = $3,
         replied_at = now(),
         status = $4,
         resolved_at = CASE WHEN $4 = 'resolved' THEN coalesce(resolved_at, now()) ELSE NULL END,
         updated_at = now()
     WHERE ticket_ref = $1`,
    [ticketRef, adminReply, by, status]);
}

async function saveStatus(db, ticketRef, status){
  await db.query(
    `UPDATE order_support
     SET status = $2,
         resolved_at = CASE WHEN $2 = 'resolved' THEN coalesce(resolved_at, now()) ELSE NULL END,
         updated_at = now()
     WHERE ticket_ref = $1`,
    [ticketRef, status]);
}

export {
  SUPPORT_STATUSES, loadOrderTickets, getTicket, lockTicket, insertTicket,
  searchTickets, countTickets, saveReply, saveStatus
};
