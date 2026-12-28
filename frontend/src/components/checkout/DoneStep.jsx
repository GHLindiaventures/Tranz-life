'use client';
import { useEffect, useRef, useState } from 'react';
import { dayDateTime } from '../../features/account/order-status.js';
import { ICONS, METHOD_NAMES } from './PaymentIcons.jsx';
import { inr } from '../../utils/format.js';
import { reduce } from '../../utils/media.js';

const CELEBRATE_MS = 1450;
const PETALS = [
  { tx: '-88px', ty: '-58px', rot: '-28deg', c: '#6f9e4c', d: '90ms', k: 'leaf' },
  { tx: '86px', ty: '-62px', rot: '32deg', c: '#e3a21a', d: '120ms', k: 'dot' },
  { tx: '-102px', ty: '14px', rot: '-46deg', c: '#e3a21a', d: '150ms', k: 'dot' },
  { tx: '104px', ty: '18px', rot: '42deg', c: '#6f9e4c', d: '110ms', k: 'leaf' },
  { tx: '-64px', ty: '78px', rot: '22deg', c: '#8cb86a', d: '170ms', k: 'leaf' },
  { tx: '68px', ty: '76px', rot: '-18deg', c: '#24502a', d: '140ms', k: 'dot' },
  { tx: '0px', ty: '-92px', rot: '0deg', c: '#e3a21a', d: '80ms', k: 'spark' },
  { tx: '-44px', ty: '-82px', rot: '-15deg', c: '#24502a', d: '130ms', k: 'dot' },
  { tx: '48px', ty: '-84px', rot: '18deg', c: '#8cb86a', d: '160ms', k: 'leaf' },
  { tx: '0px', ty: '88px', rot: '12deg', c: '#e3a21a', d: '190ms', k: 'spark' }
];

const DONE_TEXT = {
  paid: {
    title: 'Order confirmed',
    badge: 'Confirmed',
    lead: (first, total) => `Thank you, ${first}. Your order for ${total} is confirmed.`
  },
  cod: {
    title: 'Order confirmed',
    badge: 'Cash on delivery',
    lead: (first, total) =>
      `Thank you, ${first}. Your order is confirmed. Please keep ${total} ready to pay the delivery partner in cash or by UPI when it arrives.`
  },
  processing: {
    title: 'Payment received',
    badge: 'Processing',
    status: 'Confirming your payment with your bank. This page updates by itself.',
    lead: (first, _total, phone) =>
      `Thank you, ${first}. Your bank is finishing the payment, which usually takes under a minute. If it doesn't go through, any money taken is returned automatically, and we'll contact you on +91 ${phone}.`
  },
  verifying: {
    title: 'Order placed',
    badge: 'Verifying',
    status: 'Verifying your payment. This page updates by itself.',
    lead: (first, _total, phone) =>
      `Thank you, ${first}. We're matching your UTR with the payment in our bank account. Once it's verified, your order is confirmed and we'll contact you on +91 ${phone}.`
  }
};

const utrText = (u) => String(u ?? '').replace(/(\d{4})(?=\d)/g, '$1 ');

// Step 3 of checkout: confirmation receipt, live status banner, delivery address & tracking summary.
export default function DoneStep({ hidden, order, receipt, isDemo, onClose }) {
  const [hasUser, setHasUser] = useState(false);
  const [phase, setPhase] = useState('receipt'); // celebrate | receipt
  const playedRef = useRef(null);
  const timerRef = useRef(0);
  const rootRef = useRef(null);

  useEffect(() => {
    let active = true;
    let unsub = null;
    import('../../features/account/account-state.js').then(({ onUser }) => {
      if (!active) return;
      unsub = onUser((u) => {
        if (active) setHasUser(!!u);
      });
    });
    return () => {
      active = false;
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  useEffect(() => {
    clearTimeout(timerRef.current);
    if (hidden || !order?.ref || !receipt) {
      if (hidden) playedRef.current = null;
      return;
    }
    if (playedRef.current === order.ref) return;
    playedRef.current = order.ref;

    if (reduce) {
      setPhase('receipt');
      return;
    }

    setPhase('celebrate');
    timerRef.current = setTimeout(() => {
      setPhase('receipt');
      setTimeout(() => {
        rootRef.current?.querySelector('.co-done-hero .co-h')?.focus({ preventScroll: true });
      }, 40);
    }, CELEBRATE_MS);

    return () => clearTimeout(timerRef.current);
  }, [hidden, order?.ref, receipt]);

  if (!order || !receipt) {
    return <div className="co-view co-done" data-view="done" aria-live="polite" hidden={hidden} />;
  }

  const c = order.customer;
  const first = c.name.split(' ')[0];
  const paid = receipt.status === 'paid';
  const cod = receipt.status === 'cod';
  // confirmed: paid, or cash on delivery (nothing to wait for either way)
  const confirmed = paid || cod;
  const t = DONE_TEXT[receipt.status] || DONE_TEXT.verifying;
  const showUtr = receipt.via === 'upi' && receipt.utr;
  const placedText = dayDateTime(order.placedAt || new Date().toISOString());
  const methodText = receipt.paidWith || METHOD_NAMES[receipt.via] || 'Card';
  const ordHref = `${typeof window !== 'undefined' && location.protocol === 'file:' ? '' : '/'}account.html#orders/${encodeURIComponent(order.ref)}`;

  const showReceiptNow = () => {
    clearTimeout(timerRef.current);
    setPhase('receipt');
    setTimeout(() => {
      rootRef.current?.querySelector('.co-done-hero .co-h')?.focus({ preventScroll: true });
    }, 30);
  };

  const handleViewOrders = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const targetHash = `#orders/${encodeURIComponent(order.ref)}`;
    if (/(?:^|\/)account(?:\.html)?\/?$/i.test(location.pathname)) {
      onClose();
      if (location.hash === targetHash) window.dispatchEvent(new HashChangeEvent('hashchange'));
      else location.hash = targetHash;
    } else {
      location.assign(ordHref);
    }
  };

  if (phase === 'celebrate') {
    return (
      <div ref={rootRef} className="co-view co-done is-celebrating" data-view="done" aria-live="polite" hidden={hidden}>
        <section className={`co-done-stage${confirmed ? '' : ' is-wait'}`}>
          <div className="co-stage-burst" aria-hidden="true">
            <span className="co-stage-ring" />
            <span className="co-stage-ring r2" />
            {PETALS.map((p, idx) => (
              <i
                key={idx}
                className={`co-petal is-${p.k}`}
                style={{ '--tx': p.tx, '--ty': p.ty, '--rot': p.rot, '--pc': p.c, '--pd': p.d }}
              />
            ))}
            <div className={`co-stage-seal${confirmed ? '' : ' wait'}`}>
              <svg className="co-stage-wreath" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="46" pathLength={1} />
              </svg>
              <span className="co-stage-core">
                {confirmed ? (
                  <svg className="co-stage-check" viewBox="0 0 24 24">
                    <path d="m5.5 12.6 4.4 4.4 8.6-9.2" pathLength={1} />
                  </svg>
                ) : (
                  ICONS.wait
                )}
              </span>
            </div>
          </div>

          <span className={`co-done-badge co-stage-pill${confirmed ? '' : ' wait'}`}>
            {t.badge} · {order.ref}
          </span>
          <h4 className="co-h co-stage-h" tabIndex={-1}>
            Thank you, {first}!
          </h4>
          <p className="co-lead co-stage-sub">
            {confirmed
              ? `Order for ${inr(order.total)} confirmed${cod ? ' · cash on delivery' : ''} · Preparing your TranzLife wellness order`
              : `${t.title} · Checking confirmation for ${inr(order.total)}`}
          </p>
          <div className="co-stage-bar" aria-hidden="true">
            <i />
          </div>
          <button type="button" className="co-link co-stage-skip" onClick={showReceiptNow}>
            View receipt →
          </button>
        </section>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="co-view co-done is-receipt" data-view="done" aria-live="polite" hidden={hidden}>
      <section className={`co-done-hero${confirmed ? '' : ' is-wait'}`}>
        <div className="co-done-toprow">
          <div key={receipt.status} className={`co-done-mark${confirmed ? '' : ' wait'}`}>
            {confirmed ? (
              <svg className="co-done-check" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m5 12.5 4.5 4.5L19 7.5" pathLength={1} />
              </svg>
            ) : (
              ICONS.wait
            )}
          </div>
          <div className="co-done-copy">
            <span className={`co-done-badge${confirmed ? '' : ' wait'}`}>{t.badge}</span>
            <h4 className="co-h" tabIndex={-1}>
              {t.title}
            </h4>
            <p className="co-lead">{t.lead(first, inr(order.total), c.phone)}</p>
          </div>
        </div>
        {t.status && (
          <p className="co-status">
            <span className="co-dot" aria-hidden="true" />
            {t.status}
          </p>
        )}
        <dl className="co-receipt">
          <div>
            <dt>Order ID</dt>
            <dd>{order.ref}</dd>
          </div>
          <div>
            <dt>{paid ? 'Amount paid' : cod ? 'To pay on delivery' : 'Order total'}</dt>
            <dd>{inr(order.total)}</dd>
          </div>
          <div>
            <dt>Placed on</dt>
            <dd>{placedText}</dd>
          </div>
          <div>
            <dt>{cod ? 'Payment' : 'Paid with'}</dt>
            <dd>{methodText}</dd>
          </div>
          {showUtr && (
            <div>
              <dt>UTR</dt>
              <dd>{utrText(receipt.utr)}</dd>
            </div>
          )}
          {receipt.paymentId && (
            <div className={showUtr ? undefined : 'full'}>
              <dt>Payment ID</dt>
              <dd>{receipt.paymentId}</dd>
            </div>
          )}
        </dl>
      </section>

      <section className="co-done-card">
        <div className="co-done-card-h">
          {ICONS.pin}
          <h5>Delivery address</h5>
        </div>
        <p className="co-done-name">
          <b>{c.name}</b>
          <span>+91 {c.phone}</span>
        </p>
        <p className="co-done-addr">
          {c.address}, {c.city}, {c.state} {c.pincode}
        </p>
        <ol className="co-done-track" aria-label="Order progress">
          <li className="on">
            <span aria-hidden="true">{confirmed ? ICONS.check : '•'}</span>
            <div>
              <b>{confirmed ? 'Order Confirmed' : 'Order Placed'}</b>
              <small>{placedText}</small>
            </div>
          </li>
          <li>
            <span aria-hidden="true">2</span>
            <div>
              <b>Preparing to Pack</b>
              <small>{confirmed ? 'Dispatched in 1–3 business days' : 'Starts once payment confirms'}</small>
            </div>
          </li>
          <li>
            <span aria-hidden="true">3</span>
            <div>
              <b>Delivery Updates</b>
              <small>Metro 3–7 · urban 5–8 · remote 7–12 business days</small>
            </div>
          </li>
        </ol>
      </section>

      {isDemo && paid && (
        <p className="co-note co-test-note">
          <b>Test payment</b>
          <span>No money moved.</span>
        </p>
      )}

      <div className="co-done-actions">
        {hasUser ? (
          <>
            <a className="btn-cream co-cta co-done-primary" href={ordHref} onClick={handleViewOrders}>
              <span>View in My Orders</span>
              <i aria-hidden="true">→</i>
            </a>
            <button className="co-done-sec" type="button" onClick={onClose}>
              Continue shopping
            </button>
          </>
        ) : (
          <button className="btn-cream co-cta co-done-primary" type="button" onClick={onClose}>
            <span>Continue shopping</span>
            <i aria-hidden="true">→</i>
          </button>
        )}
      </div>
    </div>
  );
}
