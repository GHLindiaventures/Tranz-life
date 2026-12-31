// The admin panel's Payments ledger (Flipkart-style): every payment received ('upi', 'card' and 'cod'),
// cash on delivery still to be collected (listed, but not counted as received until the order is delivered),
// every completed refund (cancelled orders and completed returns), refunds still due, and net 30-day totals.
import { RETURN_REASON_LABELS } from '../../lib/shared.js';

const PAGE_SIZE = 50;
const KINDS = ['all', 'upi', 'card', 'cod', 'refunded'];
const METHODS = ['upi', 'card', 'cod'];

const ORDER_METHOD_SQL = `CASE
  WHEN coalesce(
    (SELECT p.method FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at LIMIT 1),
    (SELECT e.detail->>'method' FROM order_events e WHERE e.order_id = o.id AND e.type IN ('paid', 'utr_confirmed') ORDER BY e.id DESC LIMIT 1),
    'upi'
  ) = 'card' THEN 'card'
  ELSE 'upi'
END`;

const ORDER_REFUNDED_TOTAL_SQL = `least(o.total,
  CASE WHEN o.refunded_at IS NOT NULL THEN o.total ELSE 0 END +
  coalesce((SELECT sum(rr.refund_amount) FROM return_requests rr WHERE rr.order_id = o.id AND rr.type = 'return' AND rr.refunded_at IS NOT NULL), 0)
)::int`;

// Unified ledger: positive 'payment' entries, 'due' entries (cash the courier has yet to collect: no money in yet) and
// negative 'refund' entries, newest first.
const LEDGER = `
  SELECT
    'payment' AS entry,
    CASE WHEN p.gateway = 'test' OR p.gateway_payment_id LIKE 'pay_TEST%' THEN 'test_card' ELSE p.gateway END AS kind,
    p.gateway_payment_id AS reference,
    NULL::text AS req_ref,
    o.order_ref,
    o.ship_name AS name,
    CASE WHEN p.method = 'card' THEN 'card' ELSE 'upi' END AS method,
    p.vpa,
    round(p.amount / 100.0)::int AS amount,
    CASE WHEN row_number() OVER (PARTITION BY p.order_id ORDER BY p.created_at) = 1 THEN (${ORDER_REFUNDED_TOTAL_SQL}) ELSE 0 END AS refunded_total,
    p.created_at,
    row_number() OVER (PARTITION BY p.order_id ORDER BY p.created_at) > 1 AS duplicate,
    coalesce(
      (SELECT e.detail->>'via' FROM order_events e WHERE e.order_id = p.order_id AND e.type = 'paid'
        AND (e.detail->>'paymentId' = p.gateway_payment_id OR e.detail->>'paymentId' IS NULL)
        ORDER BY e.id DESC LIMIT 1),
      CASE WHEN p.gateway = 'test' OR p.gateway_payment_id LIKE 'pay_TEST%' THEN 'test_card' ELSE p.gateway END
    ) AS via,
    (SELECT e.detail->>'brand' FROM order_events e WHERE e.order_id = p.order_id AND e.type = 'paid'
      AND e.detail->>'paymentId' = p.gateway_payment_id ORDER BY e.id DESC LIMIT 1) AS brand,
    (SELECT e.detail->>'last4' FROM order_events e WHERE e.order_id = p.order_id AND e.type = 'paid'
      AND e.detail->>'paymentId' = p.gateway_payment_id ORDER BY e.id DESC LIMIT 1) AS last4
  FROM payments p JOIN orders o ON o.id = p.order_id
  UNION ALL
  SELECT
    'payment' AS entry,
    'manual' AS kind,
    coalesce(
      nullif((SELECT e.detail->>'reference' FROM order_events e WHERE e.order_id = o.id AND e.type IN ('paid', 'utr_confirmed') ORDER BY e.id DESC LIMIT 1), ''),
      o.utr,
      o.order_ref
    ) AS reference,
    NULL::text AS req_ref,
    o.order_ref,
    o.ship_name AS name,
    CASE
      WHEN o.cod THEN 'cod'
      WHEN (SELECT e.detail->>'method' FROM order_events e WHERE e.order_id = o.id AND e.type IN ('paid', 'utr_confirmed') ORDER BY e.id DESC LIMIT 1) = 'card' THEN 'card'
      ELSE 'upi'
    END AS method,
    NULL::text AS vpa,
    o.total AS amount,
    (${ORDER_REFUNDED_TOTAL_SQL}) AS refunded_total,
    o.paid_at AS created_at,
    false AS duplicate,
    -- cash on delivery: the courier collected it (paid when delivered); otherwise marked paid by hand
    CASE WHEN o.cod THEN 'cod' ELSE 'manual' END AS via,
    NULL::text AS brand,
    NULL::text AS last4
  FROM orders o
  WHERE o.paid_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id)
  UNION ALL
  SELECT
    'due' AS entry,
    'cod' AS kind,
    o.order_ref AS reference,
    NULL::text AS req_ref,
    o.order_ref,
    o.ship_name AS name,
    'cod' AS method,
    NULL::text AS vpa,
    o.total AS amount,
    0 AS refunded_total,
    o.created_at,
    false AS duplicate,
    -- not delivered and on its way back: that cash is not coming unless it is sent again
    CASE WHEN o.delivery_step = 'returned' THEN 'cod_failed' ELSE 'cod_due' END AS via,
    NULL::text AS brand,
    NULL::text AS last4
  FROM orders o
  WHERE o.status = 'cod'
  UNION ALL
  SELECT
    'refund' AS entry,
    'order_refund' AS kind,
    coalesce(
      nullif(o.refund_note, ''),
      (SELECT p.gateway_payment_id FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at LIMIT 1),
      'Refund recorded'
    ) AS reference,
    NULL::text AS req_ref,
    o.order_ref,
    o.ship_name AS name,
    (${ORDER_METHOD_SQL}) AS method,
    NULL::text AS vpa,
    o.total AS amount,
    o.total AS refunded_total,
    o.refunded_at AS created_at,
    false AS duplicate,
    'refund' AS via,
    NULL::text AS brand,
    NULL::text AS last4
  FROM orders o
  WHERE o.refunded_at IS NOT NULL
  UNION ALL
  SELECT
    'refund' AS entry,
    'return_refund' AS kind,
    coalesce(nullif(rr.refund_ref, ''), rr.req_ref) AS reference,
    rr.req_ref,
    o.order_ref,
    o.ship_name AS name,
    (${ORDER_METHOD_SQL}) AS method,
    NULL::text AS vpa,
    rr.refund_amount AS amount,
    rr.refund_amount AS refunded_total,
    rr.refunded_at AS created_at,
    false AS duplicate,
    'refund' AS via,
    NULL::text AS brand,
    NULL::text AS last4
  FROM return_requests rr JOIN orders o ON o.id = rr.order_id
  WHERE rr.type = 'return' AND rr.refunded_at IS NOT NULL`;

const toEntry = r => ({
  entry:r.entry,
  kind:r.kind,
  reference:r.reference,
  reqRef:r.req_ref || null,
  orderRef:r.order_ref,
  name:r.name,
  method:r.method,
  vpa:r.vpa,
  via:r.via || r.kind,
  brand:r.brand || (r.via === 'test_card' && r.last4 === '1111' ? 'visa' : null),
  last4:r.last4 || null,
  amount:Number(r.amount),
  refundedTotal:Number(r.refunded_total || 0),
  at:r.created_at,
  duplicate:r.duplicate
});
const toRefundDue = r => ({
  kind:r.kind,
  ref:r.order_ref,
  reqRef:r.req_ref || null,
  name:r.ship_name,
  total:Number(r.total),
  reason:r.kind === 'return' ? (RETURN_REASON_LABELS[r.reason] || r.reason) : r.reason,
  at:r.at,
  cancelledAt:r.at
});
const toRefundDone = r => ({
  kind:r.kind,
  ref:r.order_ref,
  reqRef:r.req_ref || null,
  name:r.ship_name,
  total:Number(r.total),
  refundedAt:r.refunded_at,
  note:r.note || ''
});

// online: a payment gateway (Razorpay, Cashfree) is set up
function createPaymentAdminService({ db, online = false }){
  async function list(query = {}){
    const raw = String(query.kind || query.method || 'all').toLowerCase();
    const kind = KINDS.includes(raw) ? raw : 'all';
    const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
    const where = kind === 'refunded'
      ? "WHERE entry = 'refund'"
      : METHODS.includes(kind)
        ? "WHERE entry IN ('payment', 'due') AND method = $1"
        : '';
    const params = METHODS.includes(kind) ? [kind] : [];
    const [rows, countsRow, summary, refundsDue, refunded] = await Promise.all([
      db.query(`SELECT * FROM (${LEDGER}) r ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE]),
      db.one(`SELECT
                count(*) AS all,
                count(*) FILTER (WHERE entry = 'payment' AND method = 'upi') AS upi,
                count(*) FILTER (WHERE entry = 'payment' AND method = 'card') AS card,
                count(*) FILTER (WHERE entry IN ('payment', 'due') AND method = 'cod') AS cod,
                coalesce(sum(amount) FILTER (WHERE via = 'cod_due'), 0) AS cod_due,
                count(*) FILTER (WHERE entry = 'refund') AS refunded
              FROM (${LEDGER}) r`),
      db.one(`SELECT
                count(*) FILTER (WHERE entry = 'payment') AS n,
                coalesce(sum(amount) FILTER (WHERE entry = 'payment'), 0) AS amount,
                count(*) FILTER (WHERE entry = 'payment' AND duplicate) AS duplicates,
                count(*) FILTER (WHERE entry = 'payment' AND method = 'upi') AS upi,
                count(*) FILTER (WHERE entry = 'payment' AND method = 'card') AS card,
                count(*) FILTER (WHERE entry = 'payment' AND method = 'cod') AS cod,
                count(*) FILTER (WHERE entry = 'refund') AS refunded_count,
                coalesce(sum(amount) FILTER (WHERE entry = 'refund'), 0) AS refunded_amount
              FROM (${LEDGER}) r WHERE created_at > now() - interval '30 days'`),
      db.query(`SELECT * FROM (
                  SELECT 'order' AS kind, NULL::text AS req_ref, order_ref, ship_name, total,
                    cancel_reason AS reason, cancelled_at AS at
                  FROM orders
                  WHERE status = 'cancelled' AND paid_at IS NOT NULL AND refunded_at IS NULL
                  UNION ALL
                  SELECT 'return' AS kind, rr.req_ref, o.order_ref, o.ship_name, rr.refund_amount AS total,
                    rr.reason, coalesce(rr.decided_at, rr.created_at) AS at
                  FROM return_requests rr JOIN orders o ON o.id = rr.order_id
                  WHERE rr.type = 'return' AND rr.status = 'completed'
                    AND rr.refunded_at IS NULL AND rr.refund_amount > 0
                ) d ORDER BY at DESC LIMIT 50`),
      db.query(`SELECT * FROM (
                  SELECT 'order' AS kind, NULL::text AS req_ref, order_ref, ship_name, total,
                    refunded_at, refund_note AS note
                  FROM orders
                  WHERE refunded_at IS NOT NULL
                  UNION ALL
                  SELECT 'return' AS kind, rr.req_ref, o.order_ref, o.ship_name, rr.refund_amount AS total,
                    rr.refunded_at, rr.refund_ref AS note
                  FROM return_requests rr JOIN orders o ON o.id = rr.order_id
                  WHERE rr.type = 'return' AND rr.refunded_at IS NOT NULL
                ) f ORDER BY refunded_at DESC LIMIT 15`)
    ]);
    const counts = {
      all:Number(countsRow.all),
      upi:Number(countsRow.upi),
      card:Number(countsRow.card),
      cod:Number(countsRow.cod),
      refunded:Number(countsRow.refunded)
    };
    const total = counts[kind] ?? counts.all;
    const receivedAmount = Number(summary.amount);
    const refundedAmount = Number(summary.refunded_amount);
    return {
      payments:rows.map(toEntry), counts, page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), total,
      codDue:Number(countsRow.cod_due),
      last30:{
        count:Number(summary.n), amount:receivedAmount, duplicates:Number(summary.duplicates),
        upi:Number(summary.upi), card:Number(summary.card), cod:Number(summary.cod),
        refundedCount:Number(summary.refunded_count), refundedAmount, netAmount:receivedAmount - refundedAmount
      },
      refundsDue:refundsDue.map(toRefundDue), refunds:refunded.map(toRefundDone), online
    };
  }

  return { list };
}

export { createPaymentAdminService };
