'use client';
import { useEffect, useState } from 'react';
import { dayDateTime } from '../../features/account/order-status.js';
import { ICONS, METHOD_NAMES } from './PaymentIcons.jsx';
import { inr } from '../../utils/format.js';

const DONE_TEXT = {
  paid: {
    title: 'Order confirmed',
    badge: 'Confirmed',
    lead: (first, total) => `Thank you, ${first}. Your order for ${total} is confirmed.`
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

  if (!order || !receipt) {
    return <div className="co-view co-done" data-view="done" aria-live="polite" hidden={hidden} />;
  }

  const c = order.customer;
  const first = c.name.split(' ')[0];
  const paid = receipt.status === 'paid';
  const t = DONE_TEXT[receipt.status] || DONE_TEXT.verifying;
  const showUtr = receipt.via === 'upi' && receipt.utr;
  const placedText = dayDateTime(order.placedAt || new Date().toISOString());
  const methodText = receipt.paidWith || METHOD_NAMES[receipt.via] || 'Card';
  const ordHref = `${typeof window !== 'undefined' && location.protocol === 'file:' ? '' : '/'}account.html#orders/${encodeURIComponent(order.ref)}`;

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

  return (
    <div className="co-view co-done" data-view="done" aria-live="polite" hidden={hidden}>
      <section className={`co-done-hero${paid ? '' : ' is-wait'}`}>
        <div className="co-done-toprow">
          <div className={`co-done-mark${paid ? '' : ' wait'}`}>{paid ? ICONS.check : ICONS.wait}</div>
          <div className="co-done-copy">
            <span className={`co-done-badge${paid ? '' : ' wait'}`}>{t.badge}</span>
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
            <dt>{paid ? 'Amount paid' : 'Order total'}</dt>
            <dd>{inr(order.total)}</dd>
          </div>
          <div>
            <dt>Placed on</dt>
            <dd>{placedText}</dd>
          </div>
          <div>
            <dt>Paid with</dt>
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
            <span aria-hidden="true">{paid ? ICONS.check : '•'}</span>
            <div>
              <b>{paid ? 'Order Confirmed' : 'Order Placed'}</b>
              <small>{placedText}</small>
            </div>
          </li>
          <li>
            <span aria-hidden="true">2</span>
            <div>
              <b>Preparing to Pack</b>
              <small>{paid ? 'Dispatched in 1–3 business days' : 'Starts once payment confirms'}</small>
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
