// SQL for the admin panel's Notifications page: what customers, the payment gateways and the courier did. What staff do
// themselves is left out (order_events.admin_id is set for those; the Activity log has them).

const KINDS = ['order', 'return', 'support', 'enquiry', 'review'];

const ORDER_EVENTS = ['paid', 'cod_confirmed', 'utr_submitted', 'paid_twice', 'paid_after_cod', 'paid_after_cancel', 'cancelled',
  'delivered', 'delivery_failed'];
const RETURN_EVENTS = ['return_requested', 'return_cancelled'];
const SUPPORT_EVENTS = ['support_opened', 'support_reopened'];
const list = types => types.map(t => `'${t}'`).join(', ');

// Every notification as one shape (constants only: nothing a browser sends goes in here). A checkout that was never
// paid is not an order, so its events are left out, as in the order list.
const ALL = `
  SELECT 'e' || e.id AS id,
    CASE WHEN e.type IN (${list(RETURN_EVENTS)}) THEN 'return' WHEN e.type IN (${list(SUPPORT_EVENTS)}) THEN 'support' ELSE 'order' END AS kind,
    e.type, o.order_ref AS ref, o.ship_name AS name, o.total, e.detail, e.created_at
  FROM order_events e JOIN orders o ON o.id = e.order_id
  WHERE e.admin_id IS NULL AND e.type IN (${list([...ORDER_EVENTS, ...RETURN_EVENTS, ...SUPPORT_EVENTS])})
    AND (o.paid_at IS NOT NULL OR o.cod OR o.status IN ('verifying', 'rejected'))
  UNION ALL
  SELECT 'q' || q.id, 'enquiry', 'enquiry', NULL, q.name, NULL,
    jsonb_build_object('topic', q.topic, 'message', left(q.message, 160)), q.created_at
  FROM enquiries q WHERE q.status <> 'spam'
  UNION ALL
  SELECT 'r' || r.id, 'review', 'review', o.order_ref, o.ship_name, NULL,
    jsonb_build_object('rating', r.rating, 'product', p.name, 'title', r.title, 'comment', left(r.comment, 160)), r.created_at
  FROM product_reviews r JOIN orders o ON o.id = r.order_id JOIN products p ON p.id = r.product_id`;

// one page, newest first, and how many there are in all
async function listNotifications(db, { kind = '' }, { limit, offset }){
  const where = kind ? 'WHERE n.kind = $1' : '';
  const params = kind ? [kind] : [];
  const rows = await db.query(
    `SELECT * FROM (${ALL}) n ${where} ORDER BY n.created_at DESC, n.id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  const { n } = await db.one(`SELECT count(*) AS n FROM (${ALL}) n ${where}`, params);
  return {
    rows:rows.map(r => ({ id:r.id, kind:r.kind, type:r.type, ref:r.ref, name:r.name, total:r.total, detail:r.detail || {}, at:r.created_at })),
    total:Number(n)
  };
}

// how many came in after `since` (a Date)
async function countNotificationsSince(db, since){
  const { n } = await db.one(`SELECT count(*) AS n FROM (${ALL}) n WHERE n.created_at > $1`, [since]);
  return Number(n);
}

export { KINDS, listNotifications, countNotificationsSince };
