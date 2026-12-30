'use client';
import Link from 'next/link';
import { ROUTES } from '../../utils/routes.js';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { SHIPPING } from '../../data/shipping.js';
import { ICONS } from './PaymentIcons.jsx';
import { inr } from '../../utils/format.js';

// Right-hand order summary with inline quantity controls, free-delivery bar, and totals.
const CheckoutSummary = forwardRef(function CheckoutSummary(
  { priced, defaultOpen, orderRefCode, customer, isDone, busy, liveStatus, thumbs, onChangeQty },
  ref
) {
  const detailsRef = useRef(null);
  const foldRef = useRef(null);
  const itemsRef = useRef(null);

  useImperativeHandle(ref, () => ({
    setSummaryOpen(open) {
      if (detailsRef.current) detailsRef.current.open = open;
    },
    openItemsFold() {
      if (foldRef.current) foldRef.current.open = true;
    },
    focusQtyButton(id, d) {
      const root = itemsRef.current;
      const sum = detailsRef.current?.querySelector('summary');
      const target =
        root?.querySelector(`.co-qty button[data-id="${id}"][data-qty="${d}"]:not(:disabled)`) ||
        root?.querySelector(`.co-qty button[data-id="${id}"]:not(:disabled)`) ||
        sum;
      target?.focus({ preventScroll: true });
    },
    getFocusedQtyTarget() {
      const f = document.activeElement?.closest?.('.co-qty button');
      if (!f || !itemsRef.current?.contains(f)) return null;
      return { id: f.dataset.id, d: f.dataset.qty };
    }
  }));

  const items = priced?.items || [];
  const totalQty = items.reduce((s, i) => s + Number(i.qty || 0), 0);
  const onlyOne = items.length === 1;

  return (
    <details className="co-summary" ref={detailsRef} open={defaultOpen}>
      <summary>
        <span>Order summary</span>
        <b data-sum-total>{priced ? `${inr(priced.total)}${priced.shipping == null ? ' + delivery' : ''}` : ''}</b>
      </summary>
      <details className="co-items-fold" ref={foldRef} open>
        <summary className="co-items-toggle">
          <span>
            Items (<b data-items-count>{totalQty}</b>)
          </span>
          <span className="co-items-chev" aria-hidden="true">
            ⌄
          </span>
        </summary>
        <div className="co-items" ref={itemsRef}>
          {items.map((i) => {
            const last = i.qty === 1;
            const thumb = thumbs[i.id];
            return (
              <div className="co-item" key={i.id}>
                {thumb ? <img src={thumb} alt="" /> : <span />}
                <div>
                  <b>{i.name}</b>
                  <small>
                    <span className="co-q">{i.qty} × </span>
                    {inr(i.price)}
                    <span className="co-each"> each</span>
                  </small>
                  <div className="co-qty" role="group" aria-label={`${i.name}: ${i.qty}`}>
                    <button
                      type="button"
                      data-qty="-1"
                      data-id={i.id}
                      aria-label={last ? `Remove ${i.name} from the order` : `One less ${i.name}`}
                      disabled={busy || isDone || (last && onlyOne)}
                      title={last && onlyOne ? 'Your order needs at least one product' : undefined}
                      onClick={() => onChangeQty(i.id, -1)}
                    >
                      {last && !onlyOne ? ICONS.trash : '−'}
                    </button>
                    <output>{i.qty}</output>
                    <button
                      type="button"
                      data-qty="1"
                      data-id={i.id}
                      aria-label={`One more ${i.name}`}
                      disabled={busy || isDone || i.qty >= SHIPPING.maxQty}
                      title={i.qty >= SHIPPING.maxQty ? `Up to ${SHIPPING.maxQty} of each product` : undefined}
                      onClick={() => onChangeQty(i.id, 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
                <span>{inr(i.total)}</span>
              </div>
            );
          })}
        </div>
      </details>

      <dl className="co-totals">
        {priced && (
          <>
            <div>
              <dt>
                Subtotal ({totalQty} {totalQty === 1 ? 'item' : 'items'})
              </dt>
              <dd>{inr(priced.subtotal)}</dd>
            </div>
            <div>
              <dt>{priced.deliveryLabel || 'Delivery'}</dt>
              <dd>{priced.shipping == null ? priced.deliveryNote || 'Enter your PIN code' : priced.shipping ? inr(priced.shipping) : 'Free'}</dd>
            </div>
            {priced.subtotal < SHIPPING.freeFrom && (
              <p className="co-free">Add {inr(SHIPPING.freeFrom - priced.subtotal)} more for free delivery.</p>
            )}
            <div className="co-grand">
              <dt>Total Amount</dt>
              <dd>{priced.shipping == null ? `${inr(priced.total)} + delivery` : inr(priced.total)}</dd>
            </div>
          </>
        )}
      </dl>

      <p className="co-sum-ref">
        Order <b data-ref>{orderRefCode || ''}</b> · Deliver to{' '}
        <span data-to>{customer ? `${customer.city}, ${customer.pincode}` : ''}</span>
      </p>
      <p className="co-tax">
        Prices include all taxes. Ships in 1–3 business days ·{' '}
        <Link href={ROUTES.policy('shipping')} target="_blank" rel="noopener">
          Shipping Policy
        </Link>{' '}
        ·{' '}
        <Link href={ROUTES.policy('refunds')} target="_blank" rel="noopener">
          Refunds
        </Link>
      </p>
      <p className="sr" role="status" data-sum-live>
        {liveStatus}
      </p>
    </details>
  );
});

export default CheckoutSummary;
