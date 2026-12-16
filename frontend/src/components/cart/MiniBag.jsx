'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SHIPPING } from '../../data/shipping.js';
import {
  getCartServerSnapshot,
  getCartSnapshot,
  openBag,
  setQty,
  startCheckout,
  subscribeCart
} from '../../features/cart/cart.js';
import {
  getCheckoutServerSnapshot,
  getCheckoutSnapshot,
  subscribeCheckout
} from '../../features/checkout/checkout-store.js';
import { ICONS } from '../checkout/PaymentIcons.jsx';
import { findProduct } from '../../features/products/catalogue.js';
import { inr } from '../../utils/format.js';

const FLASH_MS = 2400;

// Floating bottom mini-bag bar that stays on screen while items are in the bag.
export default function MiniBag() {
  const snap = useSyncExternalStore(subscribeCart, getCartSnapshot, getCartServerSnapshot);
  const coSnap = useSyncExternalStore(subscribeCheckout, getCheckoutSnapshot, getCheckoutServerSnapshot);

  const [narrow, setNarrow] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [flashText, setFlashText] = useState('');
  const [liveSay, setLiveSay] = useState('');
  const [pop, setPop] = useState(false);
  const [mountHidden, setMountHidden] = useState(true);
  const [shownClass, setShownClass] = useState(false);

  const lastSeqRef = useRef(0);
  const flashTimerRef = useRef(0);
  const hideTimerRef = useRef(0);
  const rafRef = useRef(0);
  const popTimerRef = useRef(0);
  const popRafRef = useRef(0);
  const barRef = useRef(null);

  const blocked = snap.bagOpen || coSnap.isOpen;
  const hasItems = snap.count > 0 || snap.unavailable.length > 0;
  const shouldShow = hasItems && !blocked;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 420px)');
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Derive current active buyable line (falling back to most recently added / last buyable item).
  const lines = snap.buyable;
  let resolvedActive = activeId;
  if (snap.lastAdded && snap.lastAdded.seq !== lastSeqRef.current && lines.some((l) => l.id === snap.lastAdded.id)) {
    resolvedActive = snap.lastAdded.id;
  } else if (!lines.some((l) => l.id === resolvedActive)) {
    resolvedActive = lines.length ? lines[lines.length - 1].id : null;
  }

  useEffect(() => {
    if (resolvedActive !== activeId) setActiveId(resolvedActive);
  }, [resolvedActive, activeId]);

  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const off = snap.unavailable.length;
  const offNote = off ? `${off} unavailable` : '';
  const itemsLabel = `${count} item${count === 1 ? '' : 's'}`;
  const summary = lines.length
    ? `${inr(total)} · ${itemsLabel}${offNote ? ` · ${offNote}` : ''}`
    : `${off} item${off === 1 ? '' : 's'} unavailable`;

  const triggerFlash = (text, say) => {
    clearTimeout(flashTimerRef.current);
    setFlashText(text);
    setLiveSay(say);
    flashTimerRef.current = setTimeout(() => setFlashText(''), FLASH_MS);
  };

  // Flash + pop when a product is added to cart.
  useEffect(() => {
    if (!snap.lastAdded || snap.lastAdded.seq === lastSeqRef.current) return;
    lastSeqRef.current = snap.lastAdded.seq;
    const p = findProduct(snap.lastAdded.id);
    if (!p) return;
    triggerFlash(`✓ ${p.short} added`, `${p.name} added. ${itemsLabel} in your bag, ${inr(total)}.`);
    clearTimeout(popTimerRef.current);
    cancelAnimationFrame(popRafRef.current);
    setPop(false);
    popRafRef.current = requestAnimationFrame(() => {
      if (barRef.current) void barRef.current.offsetWidth;
      setPop(true);
      popTimerRef.current = setTimeout(() => setPop(false), 550);
    });
  }, [snap.lastAdded, itemsLabel, total]);

  // Show/hide slide transition + html.mb-on class.
  useEffect(() => {
    document.documentElement.classList.toggle('mb-on', shouldShow);
    clearTimeout(hideTimerRef.current);
    cancelAnimationFrame(rafRef.current);

    if (shouldShow) {
      setMountHidden(false);
      rafRef.current = requestAnimationFrame(() => setShownClass(true));
    } else {
      setShownClass(false);
      hideTimerRef.current = setTimeout(() => setMountHidden(true), 450);
    }
    return () => {
      clearTimeout(hideTimerRef.current);
      cancelAnimationFrame(rafRef.current);
    };
  }, [shouldShow]);

  useEffect(() => () => {
    document.documentElement.classList.remove('mb-on');
    clearTimeout(flashTimerRef.current);
    clearTimeout(hideTimerRef.current);
    clearTimeout(popTimerRef.current);
    cancelAnimationFrame(popRafRef.current);
  }, []);

  const step = (d) => {
    const id = resolvedActive;
    const p = id ? findProduct(id) : null;
    if (!p) return;
    const line = lines.find((l) => l.id === id);
    const n = (line?.qty || 0) + d;
    if (!setQty(id, n)) return;
    const remainingTotalCount = snap.count + (n - (line?.qty || 0));
    if (remainingTotalCount <= 0) {
      document.getElementById('bagBtn')?.focus({ preventScroll: true });
      return;
    }
    triggerFlash(
      n > 0 ? `${p.short} × ${n}` : `${p.short} removed`,
      `${n > 0 ? `${p.name}: ${n} in your bag.` : `${p.name} removed.`} ${summary}.`
    );
  };

  const handleViewBag = () => {
    openBag(true);
    setTimeout(() => document.getElementById('closeBag')?.focus({ preventScroll: true }), 10);
  };

  const activeLine = lines.find((l) => l.id === resolvedActive) || null;
  const activeProduct = activeLine?.p || null;
  const activeQty = activeLine?.qty || 0;
  const ordered = activeLine ? [activeLine, ...lines.filter((l) => l.id !== resolvedActive)] : lines;
  const maxThumbs = narrow ? 2 : 3;
  const shownLines = ordered.slice(0, maxThumbs);
  const extra = ordered.length - shownLines.length;
  const left = SHIPPING.freeFrom - total;

  return (
    <div
      ref={barRef}
      className={`mb${shownClass ? ' show' : ''}${pop ? ' pop' : ''}`}
      id="miniBag"
      hidden={mountHidden}
      role="region"
      aria-label="Your bag"
    >
      <button
        className="mb-sum"
        type="button"
        aria-label={lines.length ? `View bag: ${itemsLabel}, ${inr(total)}` : `View bag: ${summary}`}
        onClick={handleViewBag}
      >
        <span className="mb-thumbs" aria-hidden="true">
          {shownLines.map((l) => (
            <span
              key={l.id}
              className={`t${l.id === resolvedActive ? ' on' : ''}${snap.lastAdded?.id === l.id ? ' new' : ''}`}
            >
              {l.thumb ? <img src={l.thumb} alt="" /> : null}
              <em>{l.qty}</em>
            </span>
          ))}
          {extra > 0 && <span className="t more">+{extra}</span>}
        </span>
        <span className="mb-text">
          <b className={`mb-line${flashText ? ' flash' : ''}`}>{flashText || summary}</b>
          <small className={`mb-ship${lines.length && left <= 0 ? ' done' : ''}`}>
            {lines.length
              ? left > 0
                ? `Add ${inr(left)} for free delivery`
                : 'Free delivery ✓'
              : snap.unavailable.some((l) => l.why === 'checking')
                ? 'Checking what is in stock…'
                : 'Open your bag to remove them'}
          </small>
        </span>
      </button>

      <div
        className="mb-qty"
        role="group"
        aria-label={activeProduct ? `${activeProduct.name} in your bag: ${activeQty}` : undefined}
        hidden={!lines.length}
      >
        <button
          className="mb-step"
          type="button"
          data-step="-1"
          aria-label={
            activeProduct
              ? activeQty === 1
                ? `Remove ${activeProduct.name} from the bag`
                : `One less ${activeProduct.name}`
              : 'Remove'
          }
          onClick={() => step(-1)}
        >
          {activeQty === 1 ? ICONS.trash : '−'}
        </button>
        <b className="mb-n" aria-hidden="true">
          {activeQty}
        </b>
        <button
          className="mb-step"
          type="button"
          data-step="1"
          aria-label={activeProduct ? `One more ${activeProduct.name}` : 'Add one'}
          disabled={activeQty >= SHIPPING.maxQty}
          title={activeQty >= SHIPPING.maxQty ? `Up to ${SHIPPING.maxQty} of each product` : undefined}
          onClick={() => step(1)}
        >
          +
        </button>
      </div>

      <button className="btn-cream mb-go" type="button" onClick={() => startCheckout()}>
        <span>Checkout</span>
        <i aria-hidden="true">→</i>
      </button>
      <span className="mb-track" aria-hidden="true">
        <i style={{ transform: `scaleX(${lines.length ? Math.min(1, total / SHIPPING.freeFrom) : 0})` }} />
      </span>
      <p className="sr mb-live" role="status" aria-live="polite">
        {liveSay}
      </p>
    </div>
  );
}
