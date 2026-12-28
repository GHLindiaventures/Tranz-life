'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { thumbs } from '../../site/state.js';
import { SHOTS } from '../../features/products/product-images.js';
import {
  getCartServerSnapshot,
  getCartSnapshot,
  initCart,
  openBag,
  removeFromBag,
  renderCart,
  setQty,
  startCheckout,
  subscribeCart
} from '../../features/cart/cart.js';
import { inr } from '../../utils/format.js';

// Slide-out shopping bag drawer driven by the reactive cart store.
export default function CartDrawer() {
  const snap = useSyncExternalStore(subscribeCart, getCartSnapshot, getCartServerSnapshot);

  useEffect(() => {
    Object.assign(thumbs, SHOTS);
    initCart();
    renderCart();
  }, []);

  return (
    <>
      <div className={`scrim${snap.bagOpen ? ' open' : ''}`} id="scrim" onClick={() => openBag(false)} />
      <aside className={`drawer${snap.bagOpen ? ' open' : ''}`} id="drawer" aria-label="Your bag" aria-hidden={!snap.bagOpen}>
        <div className="d-head">
          <h3>Your bag</h3>
          <button className="x" id="closeBag" type="button" aria-label="Close bag" onClick={() => openBag(false)}>
            ×
          </button>
        </div>
        <div className="d-list" id="dList">
          {snap.count === 0 && snap.unavailable.length === 0 ? (
            <p className="d-empty">Your bag is empty. Add a product to get started.</p>
          ) : (
            <>
              {snap.buyable.map(({ id, qty, p, over, maxCanBuy, thumb }) => (
                <div className="d-item" key={id}>
                  {thumb ? <img src={thumb} alt="" /> : <div />}
                  <div>
                    <b>{p.name}</b>
                    <small>{inr(p.price)}</small>
                    {over > 0 && (
                      <span className="d-warn">Only {maxCanBuy} left. Reduce the quantity to check out.</span>
                    )}
                  </div>
                  <div className="qty">
                    <button type="button" aria-label="Remove one" onClick={() => setQty(id, qty - 1)}>
                      −
                    </button>
                    {qty}
                    <button type="button" aria-label="Add one" onClick={() => setQty(id, qty + 1)}>
                      +
                    </button>
                  </div>
                </div>
              ))}
              {snap.unavailable.map(({ id, qty, why, name, thumb, whyText }) => (
                <div className="d-item d-off" key={`off:${id}`}>
                  {thumb ? <img src={thumb} alt="" /> : <div />}
                  <div>
                    <b>{name}</b>
                    <span className={`d-warn${why === 'checking' ? ' wait' : ''}`}>{whyText}</span>
                    <small>Qty {qty} · not counted in the total</small>
                  </div>
                  {why === 'checking' ? (
                    <span />
                  ) : (
                    <button
                      className="d-remove"
                      type="button"
                      aria-label={`Remove ${name} from the bag`}
                      onClick={() => removeFromBag(id)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
        <div className="d-foot">
          <div className="d-total">
            <span>Subtotal</span>
            <b id="dTotal">{inr(snap.total)}</b>
          </div>
          <button className="btn-cream" id="checkout" type="button" onClick={() => startCheckout()}>
            Checkout <i aria-hidden="true">→</i>
          </button>
          <p className="d-note">
            Free delivery on orders of ₹999 or more. Prices include all taxes. Pay by card, UPI or QR code, or cash on
            delivery on orders up to ₹1,500.
          </p>
        </div>
      </aside>
    </>
  );
}
