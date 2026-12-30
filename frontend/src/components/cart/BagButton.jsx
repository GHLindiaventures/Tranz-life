'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getCartServerSnapshot, getCartSnapshot, openBag, subscribeCart } from '../../features/cart/cart.js';

export default function BagButton() {
  const { count, lastAdded } = useSyncExternalStore(subscribeCart, getCartSnapshot, getCartServerSnapshot);
  const [bump, setBump] = useState(false);
  const lastSeqRef = useRef(0);
  const timerRef = useRef(0);
  const rafRef = useRef(0);
  const btnRef = useRef(null);

  useEffect(() => {
    if (!lastAdded || lastAdded.seq === lastSeqRef.current) return;
    lastSeqRef.current = lastAdded.seq;
    window.clearTimeout(timerRef.current);
    cancelAnimationFrame(rafRef.current);
    setBump(false);
    rafRef.current = requestAnimationFrame(() => {
      if (btnRef.current) void btnRef.current.offsetWidth;
      setBump(true);
      timerRef.current = window.setTimeout(() => setBump(false), 520);
    });
  }, [lastAdded]);

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current);
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <button
      ref={btnRef}
      className={`bag${bump ? ' bump' : ''}`}
      id="bagBtn"
      type="button"
      aria-label={`Open bag, ${count} items`}
      onClick={(event) => {
        event.stopPropagation();
        openBag(true);
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M5 8h14l-1.2 12H6.2z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </svg>
      <em id="bagCount" className={count > 0 ? 'has' : ''}>{count}</em>
    </button>
  );
}
