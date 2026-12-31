'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, compactInr, dateTime, GATEWAY, inr, num, plural } from '../../../features/admin/lib.js';
import { Badge, DataTable, Empty, Loading, PageHead, Pager, Problem } from '../AdminUi.jsx';

const KINDS = [
  ['all', 'All'],
  ['upi', 'UPI'],
  ['card', 'Card'],
  ['cod', 'COD'],
  ['refunded', 'Refunded'],
  ['failed', 'Failed'],
  ['disputes', 'Disputes']
];

const SOON = {
  failed:
    'Failed payment attempts (for example “bank declined” or “UPI timed out”), with the reason, will show here once Razorpay is connected. They help when a customer says “I paid but there is no order”.',
  disputes:
    'Disputes and chargebacks (a customer complaining to their bank about a payment), with the date to respond by, will show here once Razorpay is connected.'
};

const BRAND = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  rupay: 'RuPay',
  amex: 'Amex',
  maestro: 'Maestro',
  diners: 'Diners Club'
};

function OrderCell({ p }) {
  const orderLink = (
    <AdminLink className="link mono" href={`#/orders/${p.orderRef}`}>
      {p.orderRef}
    </AdminLink>
  );
  if (!p.reqRef) return orderLink;
  return (
    <>
      {orderLink}
      <span className="sub">
        <AdminLink className="link mono" href={`#/returns?status=all&q=${encodeURIComponent(p.reqRef)}`}>
          {p.reqRef}
        </AdminLink>
      </span>
    </>
  );
}

function MethodCell({ p }) {
  if (p.entry === 'refund') {
    const label = p.kind === 'return_refund' ? 'Return refund' : 'Cancel refund';
    return (
      <>
        {label}
        <span className="sub">To {p.method === 'card' ? 'Card' : 'UPI'}</span>
      </>
    );
  }
  if (p.method === 'cod') {
    return (
      <>
        Cash on delivery
        <span className="sub">{p.entry === 'due' ? 'Paid to the courier at the door' : 'Collected by the courier'}</span>
      </>
    );
  }
  if (p.method === 'card') {
    const card = [BRAND[p.brand] || p.brand, p.last4 ? `•••• ${p.last4}` : ''].filter(Boolean).join(' ');
    return (
      <>
        Card
        {card && <span className="sub">{card}</span>}
      </>
    );
  }
  const sub = p.vpa || (p.via === 'manual' ? 'Manual confirmation' : null);
  return (
    <>
      UPI
      {sub && <span className="sub">{sub}</span>}
    </>
  );
}

function paymentSourceLabel(p) {
  if (p.via === 'test_card' || String(p.reference || '').startsWith('pay_TEST')) return 'Test payment';
  if (p.via === 'manual') return 'Confirmed';
  if (p.via === 'cod') return 'Collected on delivery';
  return GATEWAY[p.via] ? `Captured · ${GATEWAY[p.via]}` : 'Captured';
}

function PaymentRowBadge({ p }) {
  if (p.entry === 'refund') return <Badge tone="info">Refund completed</Badge>;
  if (p.entry === 'due') {
    return p.via === 'cod_failed' ? <Badge tone="bad">Delivery failed</Badge> : <Badge tone="wait">To collect</Badge>;
  }
  if (p.duplicate) return <Badge tone="bad">Paid twice: refund</Badge>;
  if (p.refundedTotal >= p.amount && p.refundedTotal > 0) {
    return (
      <>
        <Badge tone="muted">Refunded</Badge>
        <span className="sub">{paymentSourceLabel(p)}</span>
      </>
    );
  }
  if (p.refundedTotal > 0) {
    return (
      <>
        <Badge tone="wait">Partial refund · {inr(p.refundedTotal)}</Badge>
        <span className="sub">Net {inr(p.amount - p.refundedTotal)}</span>
      </>
    );
  }
  return <Badge tone="ok">{paymentSourceLabel(p)}</Badge>;
}

const COLUMNS = [
  { title: 'Date', class: 'nowrap', cell: (p) => dateTime(p.at) },
  { title: 'Order', cell: (p) => <OrderCell p={p} /> },
  { title: 'Customer', class: 'hide-narrow', cell: (p) => p.name },
  { title: 'Type', cell: (p) => <MethodCell p={p} /> },
  { title: 'Reference', class: 'hide-narrow', cell: (p) => <span className="mono">{p.reference || p.orderRef}</span> },
  { title: 'Status', cell: (p) => <PaymentRowBadge p={p} /> },
  {
    title: 'Amount',
    class: 'right num',
    cell: (p) => (p.entry === 'refund' ? <span className="amt-out">−{inr(p.amount)}</span> : inr(p.amount))
  }
];

function RefundList({ rows, done }) {
  if (!rows.length) return <p className="muted">{done ? 'No refunds recorded yet.' : 'Nothing to refund.'}</p>;
  return (
    <ul className="rows">
      {rows.map((r, idx) => {
        const isRet = r.kind === 'return' && r.reqRef;
        const meta = done
          ? `${r.name} · ${isRet ? 'return refund ' : ''}refunded ${dateTime(r.refundedAt)}${r.note ? ` · ${r.note}` : ''}`
          : `${r.name} · ${isRet ? `return approved ${dateTime(r.at || r.cancelledAt)}` : `cancelled ${dateTime(r.cancelledAt)}`}${r.reason ? ` · ${r.reason}` : ''}`;

        return (
          <li key={`${r.kind}:${r.ref}:${r.reqRef || idx}`}>
            <span>
              {isRet ? (
                <>
                  <AdminLink
                    className="link mono"
                    href={`#/returns?status=${done ? 'all' : 'refund_due'}&q=${encodeURIComponent(r.reqRef)}`}
                  >
                    {r.reqRef}
                  </AdminLink>
                  {' · '}
                  <AdminLink className="link mono" href={`#/orders/${r.ref}`}>
                    {r.ref}
                  </AdminLink>
                </>
              ) : (
                <AdminLink className="link mono" href={`#/orders/${r.ref}`}>
                  {r.ref}
                </AdminLink>
              )}
              <small>{meta}</small>
            </span>
            <b className="num">{inr(r.total)}</b>
          </li>
        );
      })}
    </ul>
  );
}

export default function PaymentsView({ params }) {
  const initialKind = KINDS.some(([k]) => k === params.get('kind')) ? params.get('kind') : 'all';
  const [kind, setKind] = useState(initialKind);
  const [page, setPage] = useState(Number(params.get('page')) || 1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const reqSeqRef = useRef(0);

  const load = useCallback(async (kVal, pVal) => {
    const seq = ++reqSeqRef.current;
    const soon = SOON[kVal];
    const qs = new URLSearchParams({
      ...(kVal !== 'all' ? { kind: kVal } : {}),
      ...(pVal > 1 && !soon ? { page: pVal } : {})
    }).toString();
    adminReplaceUrl(`#/payments${qs ? `?${qs}` : ''}`);
    const apiQs = soon ? '' : qs;
    setError(null);
    try {
      const res = await api(`/payments${apiQs ? `?${apiQs}` : ''}`);
      if (seq === reqSeqRef.current) setData(res);
    } catch (err) {
      if (seq === reqSeqRef.current) setError(err);
    }
  }, []);

  useEffect(() => {
    load(kind, page);
  }, [kind, page, load]);

  const selectKind = (k) => {
    setKind(k);
    setPage(1);
  };

  const soon = SOON[kind];
  const dueHref =
    data?.refundsDue?.length && data.refundsDue.every((r) => r.kind === 'return')
      ? '#/returns?status=refund_due'
      : '#/orders?status=refund_due';
  const itemWord = kind === 'refunded' ? 'refund' : kind === 'all' ? 'transaction' : kind === 'cod' ? 'COD order' : 'payment';

  return (
    <div className="page">
      <PageHead title="Payments" sub="All UPI, card and cash on delivery payments, completed refunds, and net settlements." />

      <nav className="tabs" aria-label="Transaction type">
        {KINDS.map(([k, label]) => (
          <AdminLink
            key={k}
            href={`#/payments${k === 'all' ? '' : `?kind=${k}`}`}
            aria-current={k === kind ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              selectKind(k);
            }}
          >
            {label}
            {data && <em>{num(data.counts?.[k] ?? 0)}</em>}
          </AdminLink>
        ))}
      </nav>

      {error ? (
        <Problem err={error} />
      ) : !data ? (
        <Loading kind="stats" />
      ) : (
        <>
          {!data.online && (
            <p className="note">
              No payment gateway is connected: customers can only pay with your fallback UPI QR code, and QR payments do not confirm by themselves. Add Razorpay and/or Cashfree keys on the server for
              live UPI &amp; Card confirmation.
            </p>
          )}

          <div className="stats">
            <div className="stat">
              <span className="stat-label">Received, last 30 days</span>
              <span className="stat-value" title={inr(data.last30.amount)}>
                {compactInr(data.last30.amount)}
              </span>
              <span className="stat-sub">
                {plural(data.last30.count, 'payment')} · {num(data.last30.upi ?? 0)} UPI · {num(data.last30.card ?? 0)} Card ·{' '}
                {num(data.last30.cod ?? 0)} COD
              </span>
            </div>

            <AdminLink
              className="stat"
              href="#/payments?kind=refunded"
              onClick={(e) => {
                e.preventDefault();
                selectKind('refunded');
              }}
            >
              <span className="stat-label">Refunded, last 30 days</span>
              <span className="stat-value" title={inr(data.last30.refundedAmount ?? 0)}>
                {compactInr(data.last30.refundedAmount ?? 0)}
              </span>
              <span className="stat-sub">
                {plural(data.last30.refundedCount ?? 0, 'refund')} · Net{' '}
                {inr(data.last30.netAmount ?? data.last30.amount)}
              </span>
            </AdminLink>

            <div className={`stat${data.last30.duplicates ? ' bad' : ''}`}>
              <span className="stat-label">Paid twice</span>
              <span className="stat-value">{num(data.last30.duplicates)}</span>
              <span className="stat-sub">second payments to refund</span>
            </div>

            <AdminLink className={`stat${data.refundsDue.length ? ' bad' : ''}`} href={dueHref}>
              <span className="stat-label">Refunds due</span>
              <span className="stat-value">{num(data.refundsDue.length)}</span>
              <span className="stat-sub">{inr(data.refundsDue.reduce((s, r) => s + r.total, 0))}</span>
            </AdminLink>
          </div>

          <section className="section">
            {soon ? (
              <Empty text={soon} />
            ) : (
              <>
                {data.payments.length ? (
                  <DataTable
                    columns={COLUMNS}
                    rows={data.payments}
                    rowKey={(p, idx) => `${p.entry}:${p.kind}:${p.orderRef}:${p.reqRef || p.reference || ''}:${idx}`}
                  />
                ) : (
                  <Empty text={kind === 'refunded' ? 'No completed refunds yet.' : 'No transactions here yet.'} />
                )}
                <p className="pager faint">
                  {data.total ? plural(data.total, itemWord) : null}
                  {kind === 'cod' && data.codDue > 0 && ` · ${inr(data.codDue)} still to collect`}
                </p>
                <Pager page={page} pages={data.pages} go={(p) => setPage(p)} />
              </>
            )}
          </section>

          <div className="grid-2 section">
            <section className="card">
              <h2>Refunds due</h2>
              <p className="muted">
                Cancelled paid orders and accepted returns waiting for refund. Refund the customer and record it on the
                order or return request.
              </p>
              <RefundList rows={data.refundsDue} done={false} />
            </section>
            <section className="card">
              <h2>Recent refunds</h2>
              <RefundList rows={data.refunds} done />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
