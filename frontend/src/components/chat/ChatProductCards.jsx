'use client';
import SiteLink from '../ui/SiteLink.jsx';
import { useEffect, useRef, useState } from 'react';
import { addToCart } from '../../features/cart/cart.js';
import { findProduct, isSoldOut, loadCatalogue } from '../../features/products/catalogue.js';
import { formatINR, normaliseSavedProducts, resolveProductThumb } from '../../features/chat/chat-helpers.js';

function ChatProductCard({ item }) {
  const live = findProduct(item.id);
  const name = live?.name || item.name;
  const price = Number(live?.price ?? item.price) || 0;
  const size = live?.size || item.size || '';
  const initialSoldOut = live ? isSoldOut(item.id) : !!item.soldOut;
  const thumbSrc = resolveProductThumb(item);

  const [soldOut, setSoldOut] = useState(initialSoldOut);
  const [addedQty, setAddedQty] = useState(0);
  const [note, setNote] = useState(null);
  const timerRef = useRef(0);

  useEffect(() => {
    setSoldOut(live ? isSoldOut(item.id) : !!item.soldOut);
  }, [live, item.id, item.soldOut]);

  useEffect(() => () => {
    clearTimeout(timerRef.current);
  }, []);

  async function handleAdd() {
    if (!findProduct(item.id)) await loadCatalogue();
    const res = addToCart(item.id);
    if (!res?.ok) {
      setNote({ kind: 'err', text: res?.message || 'Couldn’t add this right now. Please try again.' });
      if (isSoldOut(item.id)) setSoldOut(true);
      return;
    }
    clearTimeout(timerRef.current);
    setAddedQty(res.qty || 1);
    const hasDrawer = Boolean(document.getElementById('drawer'));
    setNote(hasDrawer ? null : { kind: 'saved' });
    timerRef.current = setTimeout(() => {
      setAddedQty(0);
      if (isSoldOut(item.id)) setSoldOut(true);
    }, 1700);
  }

  return (
    <div className="tl-chat-card" data-product-id={item.id}>
      <div className="tl-chat-card-img">
        {thumbSrc
          ? <img src={thumbSrc} alt={name} loading="lazy" />
          : <span className="logo-em" aria-hidden="true" />}
      </div>
      <div className="tl-chat-card-body">
        <b className="tl-chat-card-name">{name}</b>
        <div className="tl-chat-card-meta">
          {size ? <span>{size} · </span> : null}
          <span className={`tl-chat-stock ${soldOut ? 'is-out' : 'is-in'}`}>
            {soldOut ? 'Sold out' : 'In stock'}
          </span>
        </div>
        <div className="tl-chat-card-acts">
          <span className="tl-chat-card-price">{formatINR(price)}</span>
          <button
            type="button"
            className={`tl-chat-add${addedQty > 0 ? ' is-added' : ''}`}
            data-chat-add={item.id}
            disabled={soldOut}
            onClick={handleAdd}
          >
            {soldOut
              ? 'Sold out'
              : addedQty > 0
                ? (addedQty > 1 ? `Added ✓ (${addedQty})` : 'Added ✓')
                : '+ Add to bag'}
          </button>
        </div>
        <small className="tl-chat-card-note" hidden={!note}>
          {note?.kind === 'err' ? note.text : null}
          {note?.kind === 'saved' ? (
            <>
              Added to your bag · <SiteLink href="/#shop">See all products</SiteLink>
            </>
          ) : null}
        </small>
      </div>
    </div>
  );
}

export default function ChatProductCards({ products }) {
  const [, setCatalogueTick] = useState(0);
  const list = normaliseSavedProducts(products);

  useEffect(() => {
    const bump = () => setCatalogueTick(t => t + 1);
    document.addEventListener('tl:catalogue', bump);
    return () => document.removeEventListener('tl:catalogue', bump);
  }, []);

  if (!list.length) return null;

  return (
    <div className="tl-chat-cards">
      {list.map(item => <ChatProductCard key={item.id} item={item} />)}
    </div>
  );
}
