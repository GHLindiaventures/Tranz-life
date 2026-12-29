'use client';
import Link from 'next/link';
import { ROUTES } from '../../utils/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../ui/toast.js';
import { account } from '../../features/account/account-state.js';
import { day, dayDateTime, dayTime, orderStage, trackSteps } from '../../features/account/order-status.js';
import { buyAgain } from '../../features/cart/reorder.js';
import { inr } from '../../utils/format.js';
import {
  CARD_SVG,
  CHECK_SVG,
  COPY_SM_SVG,
  COPY_SVG,
  OrderChip,
  OrderStatusPill,
  PIN_SVG,
  ProductThumb,
  RETURN_SVG,
  TRUCK_SVG
} from './AccountIcons.jsx';
import HelpSection from './HelpModal.jsx';
import ReturnModal, { itemReturnBadgeMeta, ReturnDetailBody, returnTotals } from './ReturnModal.jsx';
import OrderReviewSection from './ReviewDialogs.jsx';

const SHIPPED_STEPS = ['shipped', 'out_for_delivery', 'delivered'];
const PAY_BRANDS = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  rupay: 'RuPay',
  amex: 'Amex',
  diners: 'Diners',
  maestro: 'Maestro'
};

const canCancelOrder = (o) =>
  o.canCancel ?? (o.status !== 'cancelled' && (o.status !== 'paid' || !SHIPPED_STEPS.includes(o.deliveryStep)));

async function copyText(value, msg = 'Copied') {
  try {
    await navigator.clipboard.writeText(value);
    toast(msg);
  } catch {
    toast(value);
  }
}

function StepsOl({ steps, ariaLabel = 'Order progress' }) {
  const cls = steps.length !== 6 ? ` steps-${steps.length}` : '';
  // the line waits (paused at the first step) until the tracker is on screen, then draws from the start
  const olRef = useRef(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const el = olRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setLive(true);
      return undefined;
    }
    let timer;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          timer = setTimeout(() => setLive(true), 250);
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer);
    };
  }, []);
  return (
    <ol ref={olRef} className={`ac-track${cls}${live ? ' live' : ''}`} aria-label={ariaLabel}>
      {steps.map((s, idx) => (
        <li
          key={idx}
          className={`${s.done ? 'done' : s.bad ? 'bad' : ''}${s.current ? ' current' : ''}`}
          style={{ '--i': idx }}
        >
          <i aria-hidden="true">{s.done ? CHECK_SVG : s.bad ? '×' : ''}</i>
          <b>{s.label}</b>
          <small>{dayTime(s.at)}</small>
        </li>
      ))}
    </ol>
  );
}

function FoldBlock({ dotClass = '', dotIcon = CHECK_SVG, title, subtitle = '', extraBtn = null, defaultExpanded = false, children }) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  return (
    <div className="ac-track-item">
      <div className="ac-track-head">
        <div className="ac-track-summary">
          <span className={`ac-track-dot${dotClass ? ` ${dotClass}` : ''}`} aria-hidden="true">
            {dotIcon}
          </span>
          <div className="ac-track-copy">
            <b>{title}</b>
            {subtitle && <small>{subtitle}</small>}
          </div>
        </div>
        <div className="ac-line-actions">
          {extraBtn}
          <button
            className="ac-fold-btn"
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? 'Hide updates ▴' : 'See all updates ▾'}
          </button>
        </div>
      </div>
      <div className="ac-track-details" hidden={!expanded}>
        {children}
      </div>
    </div>
  );
}

function splitOrderReturns(o) {
  const all = o.returns || [];
  const nonCancelled = all.filter((r) => r.status !== 'cancelled');
  const activeProductIds = new Set(nonCancelled.flatMap((r) => (r.items || []).map((i) => i.productId || i.id)));
  const shownCancelled = all.filter(
    (r) => r.status === 'cancelled' && !(r.items || []).every((i) => activeProductIds.has(i.productId || i.id))
  );
  const supersededCancelled = all.filter((r) => r.status === 'cancelled' && !shownCancelled.includes(r));
  return { nonCancelled, shownCancelled, supersededCancelled };
}

function PastCancelledNote({ list }) {
  if (!list.length) return null;
  return (
    <div className="ac-track-past">
      {list.map((r) => (
        <p className="ac-ret-meta" key={r.reqRef || r.id}>
          Previous {r.type === 'replacement' ? 'replacement' : 'return'} <b>{r.reqRef || r.id}</b> cancelled
          {r.decidedAt ? ` on ${dayDateTime(r.decidedAt)}` : ''}.
        </p>
      ))}
    </div>
  );
}

function ReturnFoldBlock({ order, req: r, prefixItem = false, onOrderUpdated, extraDetails = null }) {
  const isDone = r.type === 'replacement' ? r.status === 'completed' : Boolean(r.refundedAt);
  const isBad = r.status === 'rejected';
  const isCancelled = r.status === 'cancelled';
  const [, rawLabel] = itemReturnBadgeMeta(r);
  const titleText = rawLabel.replace(/^[↩↻]\s*/, '');
  const itemNames = (r.items || []).map((i) => i.name).filter(Boolean).join(', ');
  const itemPrefix = prefixItem && itemNames ? `${itemNames} — ` : '';
  const dateSuffix =
    isCancelled && r.decidedAt
      ? ` on ${day(r.decidedAt)}`
      : r.type === 'return' && r.refundedAt
        ? ` on ${day(r.refundedAt)}`
        : r.type === 'replacement' && r.completedAt
          ? ` on ${day(r.completedAt)}`
          : '';
  const subParts = [r.reqRef || r.id];
  if (r.type === 'replacement' && r.trackingNo) subParts.push(`via ${r.courier} · ${r.trackingNo}`);
  else if (!prefixItem && order.deliveredAt) subParts.push(`Delivered ${day(order.deliveredAt)}`);

  const awbCopy =
    r.type === 'replacement' && r.trackingNo ? (
      <button
        className="ac-copy ac-copy-xs"
        type="button"
        aria-label="Copy replacement tracking"
        onClick={() => copyText(r.trackingNo, 'Tracking number copied')}
      >
        {COPY_SVG} Copy AWB
      </button>
    ) : null;

  return (
    <FoldBlock
      dotClass={isBad ? 'bad' : isCancelled ? 'muted' : isDone ? '' : 'wait'}
      dotIcon={isBad || isCancelled ? '×' : isDone ? CHECK_SVG : RETURN_SVG}
      title={`${itemPrefix}${titleText}${dateSuffix}`}
      subtitle={subParts.join(' · ')}
      extraBtn={awbCopy}
      defaultExpanded={!isDone && !isBad && !isCancelled}
    >
      <ReturnDetailBody orderRefCode={order.ref} req={r} onCopy={copyText} onOrderUpdated={onOrderUpdated} />
      {extraDetails}
    </FoldBlock>
  );
}

function TrackingCard({ order: o, onOrderUpdated }) {
  const stage = orderStage(o);

  if (o.status === 'cancelled') {
    const paid = Boolean(o.payment?.paidAt);
    const steps = [
      { label: 'Ordered', done: true, bad: false, current: false, at: o.createdAt },
      { label: 'Cancelled', done: false, bad: true, current: !paid, at: o.cancelledAt },
      ...(paid
        ? [
            {
              label: o.refund ? 'Refund completed' : 'Refund pending',
              done: Boolean(o.refund),
              bad: false,
              current: !o.refund,
              at: o.refund?.at || null
            }
          ]
        : [])
    ];
    const sub =
      o.cancelReason ||
      (o.refund ? `Refund completed on ${dayDateTime(o.refund.at)}` : paid ? 'Refund in progress' : 'Cancelled before payment');

    return (
      <section className="ac-card">
        <FoldBlock
          dotClass="bad"
          dotIcon="×"
          title={`Cancelled${o.cancelledAt ? ` on ${dayDateTime(o.cancelledAt)}` : ''}`}
          subtitle={sub}
          defaultExpanded
        >
          <StepsOl steps={steps} ariaLabel="Cancellation status" />
          <p className="ac-ret-meta">{stage.note}</p>
        </FoldBlock>
      </section>
    );
  }

  // paid, or cash on delivery (it ships the same way; paid when it is delivered)
  if (o.status !== 'paid' && o.status !== 'cod') {
    return (
      <section className="ac-card">
        <div className={`ac-note ${stage.tone}`}>
          <OrderChip order={o} />
          <p>{stage.note}</p>
        </div>
      </section>
    );
  }

  const steps = trackSteps(o);

  if (o.deliveryStep !== 'delivered') {
    return (
      <section className="ac-card">
        <h2 className="ac-card-title">Order Tracking</h2>
        <StepsOl steps={steps} ariaLabel="Order progress" />
        {o.shipment ? (
          <div className="ac-ship">
            <span className="ac-ship-copy">
              {TRUCK_SVG} Shipped with <b>{o.shipment.courier}</b> <span className="ac-ship-sep">|</span> Tracking
              number: <b>{o.shipment.trackingNo}</b>
            </span>
            <button
              className="ac-copy"
              type="button"
              aria-label="Copy tracking number"
              onClick={() => copyText(o.shipment.trackingNo, 'Tracking number copied')}
            >
              {COPY_SVG} Copy
            </button>
          </div>
        ) : (
          <p className="ac-ret-meta" style={{ marginTop: 12 }}>
            We pack and ship orders within 1–3 business days. For delivery times, see our{' '}
            <Link href={ROUTES.policy('shipping')} target="_blank" rel="noopener">
              Shipping Policy
            </Link>
            .
          </p>
        )}
      </section>
    );
  }

  const deliveredAt = o.deliveredAt || steps.find((s) => s.key === 'delivered')?.at || null;
  const { nonCancelled, shownCancelled, supersededCancelled } = splitOrderReturns(o);

  if (o.items.length === 1 && nonCancelled.length === 1) {
    return (
      <section className="ac-card">
        <ReturnFoldBlock
          order={o}
          req={nonCancelled[0]}
          onOrderUpdated={onOrderUpdated}
          extraDetails={
            <>
              <PastCancelledNote list={supersededCancelled} />
              <details className="ac-track-foot-fold">
                <summary>
                  Delivered{deliveredAt ? ` on ${dayDateTime(deliveredAt)}` : ''}
                  {o.shipment ? ` · via ${o.shipment.courier} (${o.shipment.trackingNo})` : ''} · Delivery steps ▾
                </summary>
                <div className="ac-track-foot-body">
                  <StepsOl steps={steps} ariaLabel="Order progress" />
                </div>
              </details>
            </>
          }
        />
      </section>
    );
  }

  const returnBlocks = [...nonCancelled, ...shownCancelled];
  const deliveredBlock = (
    <FoldBlock
      title={`Delivered${deliveredAt ? ` on ${dayDateTime(deliveredAt)}` : ''}`}
      subtitle={o.shipment ? `via ${o.shipment.courier} · ${o.shipment.trackingNo}` : ''}
      extraBtn={
        o.shipment ? (
          <button
            className="ac-copy ac-copy-xs"
            type="button"
            aria-label="Copy tracking number"
            onClick={() => copyText(o.shipment.trackingNo, 'Tracking number copied')}
          >
            {COPY_SVG} Copy AWB
          </button>
        ) : null
      }
      defaultExpanded={false}
    >
      <StepsOl steps={steps} ariaLabel="Order progress" />
      <PastCancelledNote list={supersededCancelled} />
    </FoldBlock>
  );

  return (
    <section className="ac-card">
      {returnBlocks.length ? (
        <div className="ac-track-list">
          {deliveredBlock}
          {returnBlocks.map((r) => (
            <ReturnFoldBlock
              key={r.reqRef || r.id}
              order={o}
              req={r}
              prefixItem={o.items.length > 1}
              onOrderUpdated={onOrderUpdated}
            />
          ))}
        </div>
      ) : (
        deliveredBlock
      )}
    </section>
  );
}

function formatPaymentMethod(pay, o) {
  if (pay.method === 'cod') return 'Cash on delivery';
  if (pay.method === 'card') {
    const raw = String(pay.brand || '').trim();
    const brand = PAY_BRANDS[raw.toLowerCase()] || raw;
    const kind = pay.cardType ? `${pay.cardType[0].toUpperCase()}${pay.cardType.slice(1)} card` : '';
    const lead = brand ? (kind ? `${brand} ${kind}` : `${brand} Card`) : kind || 'Card';
    return pay.last4 ? `${lead} •••• ${pay.last4}` : lead;
  }
  if (pay.method === 'upi') {
    return pay.via === 'upi_qr' || (pay.utr && !pay.paymentId) ? 'UPI QR (UTR)' : 'UPI';
  }
  if (pay.method === 'netbanking') return pay.bank ? `Net banking (${pay.bank})` : 'Net banking';
  if (pay.method === 'wallet') return pay.wallet ? `Wallet (${pay.wallet})` : 'Wallet';
  if (o.status === 'verifying') return 'UPI QR (UTR)';
  if (o.status === 'cancelled') return 'Not paid';
  return 'Awaiting payment';
}

function paymentStatusBadge(o, pay, ret) {
  const paidAmt = Number(pay.amount || o.total || 0);
  if (o.status === 'cod') return { tone: 'wait', text: 'Pay on delivery' };
  if (o.status === 'paid') {
    if (ret.refunded >= paidAmt && paidAmt > 0) return { tone: 'done', text: 'Refunded' };
    if (ret.refunded > 0) return { tone: 'done', text: 'Partially refunded' };
    if (ret.processing > 0) return { tone: 'wait', text: 'Refund initiated' };
    return { tone: 'done', text: 'Paid' };
  }
  if (o.status === 'cancelled' && pay.paidAt) {
    return o.refund ? { tone: 'done', text: 'Refunded' } : { tone: 'wait', text: 'Refund due' };
  }
  if (o.status === 'verifying') return { tone: 'wait', text: 'Verifying' };
  if (o.status === 'rejected') return { tone: 'bad', text: 'Issue' };
  if (o.status === 'cancelled') return { tone: 'bad', text: 'Not paid' };
  return { tone: 'wait', text: 'Pending' };
}

function PricePaymentCard({ order: o }) {
  const pay = o.payment || {};
  const ret = returnTotals(o);
  const itemUnits = o.items.reduce((n, i) => n + Number(i.qty || 0), 0);
  const paidAmt = Number(pay.amount || o.total || 0);
  const cancelRefunded = o.status === 'cancelled' && o.refund?.at ? paidAmt : 0;
  const totalRefunded = cancelRefunded + ret.refunded;
  const netPaid = Math.max(0, Number(o.total || 0) - totalRefunded - ret.processing);
  const badge = paymentStatusBadge(o, pay, ret);
  const methodText = formatPaymentMethod(pay, o);
  const refVal = pay.paymentId || pay.utr || pay.reference || '';

  return (
    <section className="ac-card ac-pay-card">
      <div className="ac-side-head">
        <h2 className="ac-card-title ac-icon-head">
          {CARD_SVG} Price &amp; Payment
        </h2>
        <span className={`ac-status-pill ${badge.tone}`}>
          {badge.tone === 'done' ? CHECK_SVG : <i aria-hidden="true" />}
          {badge.text}
        </span>
      </div>

      <dl className="ac-price">
        <div>
          <dt>Items ({itemUnits})</dt>
          <dd>{inr(o.subtotal)}</dd>
        </div>
        <div>
          <dt>Delivery</dt>
          <dd className={o.shipping ? undefined : 'ac-free'}>{o.shipping ? inr(o.shipping) : 'Free'}</dd>
        </div>
        <div className="total">
          <dt>{o.status === 'paid' || pay.paidAt ? 'Total Paid' : o.status === 'cod' ? 'To pay on delivery' : 'Total'}</dt>
          <dd>{inr(o.total)}</dd>
        </div>
        {totalRefunded > 0 && (
          <div>
            <dt>Refunded</dt>
            <dd className="ac-amt-refund">−{inr(totalRefunded)}</dd>
          </div>
        )}
        {ret.processing > 0 && (
          <div>
            <dt>Refund initiated</dt>
            <dd className="ac-amt-refund">−{inr(ret.processing)}</dd>
          </div>
        )}
        {totalRefunded + ret.processing > 0 && (
          <div className="total">
            <dt>Net Paid</dt>
            <dd>{inr(netPaid)}</dd>
          </div>
        )}
      </dl>

      <div className="ac-pay-meta">
        <div className="ac-pay-meta-row">
          <span>
            <b>{methodText}</b>
            {pay.vpa ? ` · ${pay.vpa}` : ''}
          </span>
          {pay.paidAt && <span>{day(pay.paidAt)}</span>}
        </div>
        {refVal && (
          <div className="ac-pay-meta-row">
            <span>
              Ref: <span className="ac-pay-code">{refVal}</span>
            </span>
            <button
              className="ac-copy ac-copy-xs"
              type="button"
              aria-label="Copy payment reference"
              onClick={() => copyText(refVal, 'Reference copied')}
            >
              {COPY_SM_SVG} Copy
            </button>
          </div>
        )}
        {o.status === 'cancelled' && pay.paidAt && o.refund?.at && (
          <div className="ac-pay-meta-row">
            <span>Refunded on {day(o.refund.at)}</span>
            {o.refund.note && <span>{o.refund.note}</span>}
          </div>
        )}
      </div>

      {o.status === 'cod' ? (
        <p className="ac-pay-note">
          Please keep <b>{inr(o.total)}</b> ready. You can pay the delivery partner in cash or by UPI when your order
          arrives.
        </p>
      ) : o.status === 'rejected' && o.rejectedReason ? (
        <p className="ac-pay-note bad">{o.rejectedReason}</p>
      ) : o.status === 'verifying' ? (
        <p className="ac-pay-note">Matching your UPI reference against our bank statement.</p>
      ) : o.status === 'cancelled' && pay.paidAt && !o.refund ? (
        <p className="ac-pay-note">
          Refund of <b>{inr(paidAmt)}</b> will be initiated within 3–5 business days after approval to your original
          payment method (bank credit depends on your payment provider).
        </p>
      ) : o.status === 'paid' && ret.processing > 0 ? (
        <p className="ac-pay-note">
          Refund of <b>{inr(ret.processing)}</b> is initiated within 3–5 business days after approval to your original
          payment method (bank credit depends on your payment provider).
        </p>
      ) : null}
    </section>
  );
}

// Single order full detail view: tracking, items, returns, reviews, support help, address & payment breakdown.
export default function OrderDetailView({ orderRefCode, onChange }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelErr, setCancelErr] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reordering, setReordering] = useState(false);

  const cancelInputRef = useRef(null);
  const returnModalRef = useRef(null);
  const reviewModalRef = useRef(null);

  const load = useCallback(async () => {
    setError('');
    setOrder(null);
    setCancelOpen(false);
    setCancelReason('');
    setCancelErr('');
    try {
      const o = await account.order(orderRefCode);
      setOrder(o);
    } catch (err) {
      setError(err.message);
    }
  }, [orderRefCode]);

  useEffect(() => {
    load();
  }, [load]);

  const applyOrderUpdate = useCallback(
    async (next) => {
      const updated = next || (await account.order(orderRefCode));
      setOrder(updated);
      onChange?.();
    },
    [orderRefCode, onChange]
  );

  const handleBuyAgain = async () => {
    if (!order || reordering) return;
    setReordering(true);
    try {
      await buyAgain(order.items);
    } finally {
      setReordering(false);
    }
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!order || cancelling) return;
    setCancelErr('');
    setCancelling(true);
    try {
      const updated = await account.cancelOrder(order.ref, cancelReason);
      toast('Order cancelled');
      setCancelOpen(false);
      await applyOrderUpdate(updated);
    } catch (ex) {
      setCancelErr(ex.message);
      setCancelling(false);
    }
  };

  if (error) {
    return (
      <>
        <Link className="ac-back" href={ROUTES.orders}>
          ← All Orders
        </Link>
        <div className="ac-card ac-empty">
          <p>{error}</p>
          <button className="ac-btn ghost" type="button" onClick={load}>
            Try again
          </button>
        </div>
      </>
    );
  }

  if (!order) {
    return (
      <>
        <Link className="ac-back" href={ROUTES.orders}>
          ← All Orders
        </Link>
        <p className="ac-loading" role="status">Loading the order…</p>
      </>
    );
  }

  const to = order.deliverTo;
  const allowCancel = canCancelOrder(order);
  const allowReview = order.canReview ?? (order.status === 'paid' && order.deliveryStep === 'delivered');
  const reviewedIds = new Set((order.reviews || []).map((r) => r.productId));
  const returnableById = new Map((order.returnableItems || []).map((r) => [r.id, r]));

  return (
    <>
      <Link className="ac-back" href={ROUTES.orders}>
        ← All Orders
      </Link>

      <div className="ac-detail-layout">
        <div className="ac-detail-main">
          <header className="ac-order-head">
            <div className="ac-order-title">
              <div className="ac-order-id-line">
                <h1 className="ac-h">
                  Order <span className="ac-order-id ac-order-id-lg">{order.ref}</span>
                </h1>
                <button
                  className="ac-copy"
                  type="button"
                  aria-label="Copy order ID"
                  onClick={() => copyText(order.ref, 'Order ID copied')}
                >
                  {COPY_SVG} Copy
                </button>
              </div>
              <p className="ac-order-placed">Placed on {dayDateTime(order.createdAt)}</p>
            </div>
            <div className="ac-order-head-actions">
              <OrderStatusPill order={order} />
              {allowCancel && (
                <button
                  className="ac-btn danger-ghost sm"
                  type="button"
                  onClick={() => {
                    setCancelOpen(true);
                    setCancelErr('');
                    setTimeout(() => cancelInputRef.current?.focus(), 0);
                  }}
                >
                  Cancel order
                </button>
              )}
            </div>
          </header>

          {allowCancel && (
            <div className="ac-detail-slot">
              <section className="ac-card ac-cancel-box" hidden={!cancelOpen}>
                <form className="ac-cancel-form" noValidate onSubmit={handleCancelSubmit}>
                  <h2 className="ac-sub">Cancel this order?</h2>
                  <p>
                    {order.status === 'paid' ? (
                      <>
                        Cancellations are allowed before dispatch. We start your refund to your original payment method
                        within 3–5 business days after approval. For more info, see our{' '}
                        <Link href={ROUTES.policy('refunds')} target="_blank" rel="noopener">
                          Refund Policy
                        </Link>
                        .
                      </>
                    ) : (
                      'Cancellations are allowed before dispatch. This order will be cancelled immediately and no payment will be needed.'
                    )}
                  </p>
                  <div className="ac-field">
                    <label htmlFor="ac-cancel-reason">
                      Reason <small>(optional)</small>
                    </label>
                    <input
                      ref={cancelInputRef}
                      id="ac-cancel-reason"
                      name="reason"
                      maxLength={200}
                      placeholder="e.g. Ordered by mistake or delivery address changed"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                    />
                  </div>
                  <p className="ac-form-err" role="alert" hidden={!cancelErr}>
                    {cancelErr}
                  </p>
                  <div className="ac-cancel-actions">
                    <button className="ac-btn danger sm" type="submit" disabled={cancelling}>
                      {cancelling ? 'Cancelling…' : 'Yes, cancel order'}
                    </button>
                    <button
                      className="ac-btn ghost sm"
                      type="button"
                      onClick={() => {
                        setCancelOpen(false);
                        setCancelErr('');
                      }}
                    >
                      Keep order
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}

          <TrackingCard order={order} onOrderUpdated={applyOrderUpdate} />

          <section className="ac-card">
            <div className="ac-card-head-row">
              <h2 className="ac-card-title">Items ({order.items.length})</h2>
              <button
                className="ac-btn ghost sm ac-btn-outline-green"
                type="button"
                disabled={reordering}
                onClick={handleBuyAgain}
              >
                {reordering ? 'Opening…' : 'Buy again'}
              </button>
            </div>

            <ul className="ac-lines ac-lines-divided">
              {order.items.map((i) => {
                const canRetItem = Boolean(order.canReturn && (returnableById.get(i.id)?.remainingQty || 0) > 0);
                return (
                  <li className="ac-line-row" key={i.id}>
                    <div className="ac-line-item">
                      <ProductThumb id={i.id} />
                      <div className="ac-line-meta">
                        <b>{i.name}</b>
                        <small>
                          Qty: {i.qty} · {inr(i.total)}
                        </small>
                      </div>
                    </div>
                    {(allowReview || canRetItem) && (
                      <div className="ac-line-actions">
                        {canRetItem && (
                          <button
                            className="ac-btn ghost sm"
                            type="button"
                            onClick={() => returnModalRef.current?.openForItem(i.id)}
                          >
                            Return / Replace
                          </button>
                        )}
                        {allowReview && (
                          <button
                            className="ac-btn ghost sm"
                            type="button"
                            onClick={() => reviewModalRef.current?.openProductReview(i.id)}
                          >
                            {reviewedIds.has(i.id) ? 'Reviewed ✓' : 'Rate & Review'}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {order.canReturn && (
              <div>
                <p className="ac-ret-note" style={{ marginTop: 12 }}>
                  Eligible for return or replacement until {dayDateTime(order.returnDeadline)} (48 hours from
                  delivery). Opened consumables do not qualify for change-of-mind returns — see{' '}
                  <Link href={ROUTES.policy('refunds')} target="_blank" rel="noopener">
                    Cancellation &amp; Refunds
                  </Link>
                  .
                </p>
              </div>
            )}
          </section>

          <ReturnModal ref={returnModalRef} order={order} onOrderUpdated={applyOrderUpdate} />
          <HelpSection order={order} onOrderUpdated={applyOrderUpdate} />
        </div>

        <aside className="ac-detail-side">
          <section className="ac-card">
            <h2 className="ac-card-title ac-icon-head">
              {PIN_SVG} Delivery Address
            </h2>
            <p className="ac-addr">
              <b>{to.name}</b>
              <span>{to.address}</span>
              <span>
                {to.city}, {to.state} - {to.pincode}
              </span>
              <span>Phone: +91 {to.phone}</span>
              {to.email && <span>Email: {to.email}</span>}
            </p>
          </section>

          <div className="ac-detail-slot">
            <PricePaymentCard order={order} />
          </div>

          <OrderReviewSection ref={reviewModalRef} order={order} onOrderUpdated={applyOrderUpdate} />
        </aside>
      </div>
    </>
  );
}
