// The admin panel's Payments page: every payment received, newest first: payments Razorpay reported (UPI app, QR
// code or card; a second one on the same order is a duplicate to refund) and payments to TranzLife's own UPI QR code
// that staff confirmed with the UTR. Beside them: refunds still due and refunds recorded.
const PAGE_SIZE = 50;
const KINDS = ['all', 'razorpay', 'utr'];

// one list from both sources; amounts in whole rupees (Razorpay reports paise)
const RECEIVED = `
  SELECT 'razorpay' AS kind, p.razorpay_payment_id AS reference, o.order_ref, o.ship_name AS name, p.method, p.vpa, p.rrn,
    round(p.amount / 100.0)::int AS amount, p.created_at,
    row_number() OVER (PARTITION BY p.order_id ORDER BY p.created_at) > 1 AS duplicate
  FROM payments p JOIN orders o ON o.id = p.order_id
  UNION ALL
  SELECT 'utr', o.utr, o.order_ref, o.ship_name, 'upi_qr', NULL, o.utr, o.total, o.paid_at, false
  FROM orders o
  WHERE o.utr IS NOT NULL AND o.paid_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id)`;

const toPayment = r => ({
  kind:r.kind, reference:r.reference, orderRef:r.order_ref, name:r.name, method:r.method, vpa:r.vpa, rrn:r.rrn,
  amount:Number(r.amount), at:r.created_at, duplicate:r.duplicate
});
const toRefund = r => ({ ref:r.order_ref, name:r.ship_name, total:r.total, reason:r.cancel_reason, cancelledAt:r.cancelled_at, refundedAt:r.refunded_at, note:r.refund_note });

function createPaymentAdminService({ db, razorpay }){
  async function list(query = {}){
    const kind = KINDS.includes(query.kind) ? query.kind : 'all';
    const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
    const where = kind === 'all' ? '' : 'WHERE kind = $1';
    const params = kind === 'all' ? [] : [kind];
    const [rows, count, summary, refundsDue, refunded] = await Promise.all([
      db.query(`SELECT * FROM (${RECEIVED}) r ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE]),
      db.one(`SELECT count(*) AS n FROM (${RECEIVED}) r ${where}`, params),
      db.one(`SELECT count(*) AS n, coalesce(sum(amount), 0) AS amount, count(*) FILTER (WHERE duplicate) AS duplicates
              FROM (${RECEIVED}) r WHERE created_at > now() - interval '30 days'`),
      db.query(`SELECT * FROM orders WHERE status = 'cancelled' AND paid_at IS NOT NULL AND refunded_at IS NULL
                ORDER BY cancelled_at DESC LIMIT 50`),
      db.query('SELECT * FROM orders WHERE refunded_at IS NOT NULL ORDER BY refunded_at DESC LIMIT 10')
    ]);
    const total = Number(count.n);
    return {
      payments:rows.map(toPayment), page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), total,
      last30:{ count:Number(summary.n), amount:Number(summary.amount), duplicates:Number(summary.duplicates) },
      refundsDue:refundsDue.map(toRefund), refunds:refunded.map(toRefund), razorpay:!!razorpay
    };
  }

  return { list };
}

export { createPaymentAdminService };
