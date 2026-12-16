'use client';
import { useEffect, useRef, useState } from 'react';
import { addToCart } from '../../features/cart/cart.js';

export default function AddToBagButton({ product, soldOut = false, id, className = '' }) {
  const [added, setAdded] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleAdd = (event) => {
    event.stopPropagation();
    const result = addToCart(product.id);
    if (!result.ok) return;
    setAdded(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAdded(false), 1400);
  };

  return (
    <button
      className={`add pill${className ? ` ${className}` : ''}${soldOut ? ' sold-out' : ''}${added ? ' ok' : ''}`}
      data-id={product.id}
      id={id}
      type="button"
      disabled={soldOut}
      onClick={handleAdd}
    >
      {!soldOut && <i aria-hidden="true">{added ? '✓' : '+'}</i>}
      {soldOut ? 'Sold out' : added ? 'Added' : 'Add to bag'}
    </button>
  );
}
