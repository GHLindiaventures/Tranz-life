'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ROUTES } from '../../utils/routes.js';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { toast } from '../ui/toast.js';
import { account } from '../../features/account/account-state.js';
import { dayDateTime } from '../../features/account/order-status.js';
import { CHEVRON_RIGHT_SVG, ProductThumb, STAR_ICON } from './AccountIcons.jsx';

const STAR_VALUES = [1, 2, 3, 4, 5];
const starsText = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

let wantSpecificRef = null;
let scrollPending = false;

export function requestSpecificReview(ref) {
  wantSpecificRef = ref;
  scrollPending = true;
}

export function StarButtons({ selected, onPick, extraClass = '' }) {
  return (
    <div
      className={extraClass ? `ac-stars ${extraClass}` : 'ac-stars'}
      role="radiogroup"
      aria-label="Rating out of 5 stars"
    >
      {STAR_VALUES.map((v) => (
        <button
          key={v}
          className={`ac-star${selected > 0 && v <= selected ? ' on' : ''}`}
          type="button"
          role="radio"
          aria-checked={selected > 0 && v === selected ? 'true' : 'false'}
          aria-label={`${v} star${v > 1 ? 's' : ''}`}
          onClick={() => onPick(v)}
        >
          ★
        </button>
      ))}
    </div>
  );
}

// Custom hook returning the inline quick-review badge and expandable drawer JSX for an order list card.
export function useCardReview(order, onOrderUpdated) {
  const delivered = order.canReview ?? (order.status === 'paid' && order.deliveryStep === 'delivered');
  const items = order.items || [];
  const byProduct = new Map((order.reviews || []).map((r) => [r.productId, r]));
  const reviewedCount = items.filter((i) => byProduct.has(i.id)).length;
  const done = Boolean(order.orderReview) || (items.length > 0 && reviewedCount >= items.length);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const commentRef = useRef(null);
  const router = useRouter();

  if (!delivered) return { badge: null, drawer: null };

  if (done) {
    const label = order.orderReview ? `★ Reviewed (${order.orderReview.rating}★)` : '★ Reviewed';
    return {
      badge: (
        <Link className="ac-review-tag done" href={ROUTES.order(order.ref)}>
          {label}
        </Link>
      ),
      drawer: null
    };
  }

  const specificLabel = items.length === 1 ? 'Specific product' : 'Specific products';
  const countSuffix = reviewedCount ? ` (${reviewedCount}/${items.length})` : '';

  const pickStar = (val) => {
    setRating(val);
    setErr('');
    setDrawerOpen(true);
    setTimeout(() => commentRef.current?.focus({ preventScroll: true }), 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rating || rating < 1 || rating > 5) {
      setErr('Pick a star rating from 1 to 5 first.');
      return;
    }
    setErr('');
    setSaving(true);
    try {
      const res = await account.saveOrderFeedback(order.ref, { rating, comment });
      toast('Thank you! Your combined order review is saved.');
      const updated = res?.order || {
        ...order,
        orderReview: res?.orderReview || { rating, comment: comment.trim(), at: new Date().toISOString() }
      };
      setDrawerOpen(false);
      onOrderUpdated?.(updated);
    } catch (ex) {
      setErr(ex.message);
      setSaving(false);
    }
  };

  return {
    badge: (
      <div className="ac-card-rate">
        <span className="ac-review-tag">★ Rate &amp; review</span>
        <StarButtons selected={rating} extraClass="ac-stars-sm" onPick={pickStar} />
      </div>
    ),
    drawer: (
      <div className="ac-card-rev-box" hidden={!drawerOpen}>
        <form className="ac-card-rev-form" noValidate onSubmit={handleSubmit}>
          <div className="ac-field">
            <label htmlFor={`card-rev-${order.ref}`}>
              {rating ? (
                <>
                  {rating} of 5 star{rating > 1 ? 's' : ''} — add your review <small>(optional)</small>
                </>
              ) : (
                <>
                  Review <small>(optional)</small>
                </>
              )}
            </label>
            <textarea
              ref={commentRef}
              id={`card-rev-${order.ref}`}
              name="comment"
              maxLength={500}
              rows={2}
              placeholder="Write your review about this order…"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
          <p className="ac-form-err" role="alert" hidden={!err}>
            {err}
          </p>
          <div className="ac-card-rev-bar">
            <div className="ac-tabs" role="group" aria-label="Review option">
              <button
                className="ac-tab"
                type="button"
                aria-pressed="true"
                onClick={() => commentRef.current?.focus({ preventScroll: true })}
              >
                For all (Combined)
              </button>
              <button
                className="ac-tab"
                type="button"
                aria-pressed="false"
                onClick={() => {
                  requestSpecificReview(order.ref);
                  router.push(ROUTES.order(order.ref));
                }}
              >
                {specificLabel}
                {countSuffix} →
              </button>
            </div>
            <div className="ac-cancel-actions">
              <button className="ac-btn sm" type="submit" disabled={saving} aria-busy={saving || undefined}>
                {saving ? 'Saving…' : 'Submit review'}
              </button>
              <button
                className="ac-btn ghost sm"
                type="button"
                onClick={() => {
                  setRating(0);
                  setComment('');
                  setErr('');
                  setDrawerOpen(false);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </div>
    )
  };
}

function ReviewItemBlock({
  itemKey,
  heading,
  subtitle,
  existing,
  thumbId = '',
  withHead = true,
  withInlineStars = false,
  withStars = true,
  withTitle = true,
  cancelAction = 'edit',
  placeholder = 'Share your experience',
  submitLabel = 'Submit review',
  collapsed = false,
  forceEdit = false,
  onClearForced,
  onSave
}) {
  const [editing, setEditing] = useState(!existing && !collapsed);
  const [rating, setRating] = useState(existing?.rating || 0);
  const [title, setTitle] = useState(existing?.title || '');
  const [comment, setComment] = useState(existing?.comment || '');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const itemWrapRef = useRef(null);
  const titleRef = useRef(null);
  const commentRef = useRef(null);

  useEffect(() => {
    setRating(existing?.rating || 0);
    setTitle(existing?.title || '');
    setComment(existing?.comment || '');
    setEditing(!existing && !collapsed);
    setErr('');
    setSaving(false);
  }, [existing, collapsed]);

  useEffect(() => {
    if (!forceEdit) return;
    setEditing(true);
    setTimeout(() => {
      (titleRef.current || commentRef.current)?.focus({ preventScroll: true });
      itemWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 30);
  }, [forceEdit]);

  const when = existing?.updatedAt || existing?.createdAt || existing?.at;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rating || rating < 1 || rating > 5) {
      setErr('Pick a star rating from 1 to 5 first.');
      return;
    }
    setErr('');
    setSaving(true);
    try {
      await onSave({ rating, title, comment });
      onClearForced?.();
    } catch (ex) {
      setErr(ex.message);
      setSaving(false);
    }
  };

  return (
    <div className="ac-rev-item" ref={itemWrapRef}>
      {withHead && (
        <div className="ac-rev-head">
          <div className="ac-item">
            {thumbId ? <ProductThumb id={thumbId} /> : null}
            <p>
              <b>{heading}</b>
              <small>{existing ? `Reviewed ${dayDateTime(when)}` : subtitle}</small>
            </p>
          </div>
          {existing ? (
            !editing && (
              <button className="ac-btn ghost sm" type="button" onClick={() => setEditing(true)}>
                Edit review
              </button>
            )
          ) : withInlineStars ? (
            <StarButtons
              selected={rating}
              extraClass="ac-stars-sm"
              onPick={(v) => {
                setRating(v);
                setErr('');
                if (!editing) {
                  setEditing(true);
                  setTimeout(() => (titleRef.current || commentRef.current)?.focus({ preventScroll: true }), 0);
                }
              }}
            />
          ) : collapsed && !editing ? (
            <button className="ac-btn ghost sm" type="button" onClick={() => setEditing(true)}>
              Write review
            </button>
          ) : null}
        </div>
      )}

      {existing && !editing && (
        <div className="ac-rev-saved">
          <div className="ac-rev-saved-top">
            <span className="ac-rev-stars" aria-label={`${existing.rating} out of 5 stars`}>
              {starsText(existing.rating)}
            </span>
            {!withHead && (
              <button className="ac-btn ghost sm" type="button" onClick={() => setEditing(true)}>
                Edit review
              </button>
            )}
          </div>
          {existing.title && <b>{existing.title}</b>}
          {existing.comment && <p>{existing.comment}</p>}
        </div>
      )}

      <form className="ac-rev-form" hidden={!editing} noValidate onSubmit={handleSubmit}>
        {withStars && (
          <div className="ac-rev-rate-row">
            <span>Your rating</span>
            <StarButtons
              selected={rating}
              onPick={(v) => {
                setRating(v);
                setErr('');
              }}
            />
          </div>
        )}
        {withTitle && (
          <div className="ac-field">
            <label htmlFor={`rev-title-${itemKey}`}>
              Headline <small>(optional)</small>
            </label>
            <input
              ref={titleRef}
              id={`rev-title-${itemKey}`}
              name="title"
              maxLength={80}
              placeholder="e.g. Works well for daily wellness"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        )}
        <div className="ac-field">
          <label htmlFor={`rev-body-${itemKey}`}>
            Review <small>(optional)</small>
          </label>
          <textarea
            ref={commentRef}
            id={`rev-body-${itemKey}`}
            name="comment"
            maxLength={500}
            rows={3}
            placeholder={placeholder}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </div>
        <p className="ac-form-err" role="alert" hidden={!err}>
          {err}
        </p>
        <div className="ac-cancel-actions">
          <button className="ac-btn sm" type="submit" disabled={saving} aria-busy={saving || undefined}>
            {saving ? 'Saving…' : existing ? 'Update review' : submitLabel}
          </button>
          {(existing || collapsed || cancelAction === 'clear') && (
            <button
              className="ac-btn ghost sm"
              type="button"
              onClick={() => {
                setRating(existing?.rating || 0);
                setTitle(existing?.title || '');
                setComment(existing?.comment || '');
                setErr('');
                if (existing || collapsed) {
                  setEditing(false);
                  onClearForced?.();
                } else {
                  onClearForced?.('close');
                }
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

// Sidebar Rate & Review card + full modal composer (combined or per-product reviews).
const OrderReviewSection = forwardRef(function OrderReviewSection({ order, onOrderUpdated }, ref) {
  const allow = order.canReview ?? (order.status === 'paid' && order.deliveryStep === 'delivered');

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('combined'); // combined | individual
  const [focusedProductId, setFocusedProductId] = useState(null);

  const boxRef = useRef(null);
  const dlgRef = useRef(null);

  useEffect(() => {
    if (wantSpecificRef === order.ref) {
      wantSpecificRef = null;
      scrollPending = false;
      setMode('individual');
      setOpen(true);
    } else {
      setMode('combined');
      setOpen(false);
      setFocusedProductId(null);
    }
  }, [order.ref]);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  useImperativeHandle(ref, () => ({
    openProductReview(productId) {
      setMode('individual');
      setOpen(true);
      setFocusedProductId(productId);
      if (!productId) {
        boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }));

  if (!allow) return null;

  const items = order.items || [];
  const byProduct = new Map((order.reviews || []).map((r) => [r.productId, r]));
  const reviewedCount = items.filter((i) => byProduct.has(i.id)).length;
  const summaryParts = [];
  if (order.orderReview) summaryParts.push(`Combined ${order.orderReview.rating}★`);
  if (reviewedCount) summaryParts.push(`${reviewedCount}/${items.length} product${items.length > 1 ? 's' : ''} reviewed`);
  const hint = summaryParts.join(' · ') || 'Combined order review or individual products';
  const specificLabel = items.length === 1 ? 'Specific product' : 'Specific products';
  const specificCount = reviewedCount ? `${reviewedCount}/${items.length}` : items.length > 1 ? String(items.length) : '';

  return (
    <section className="ac-card ac-reviews-card" ref={boxRef}>
      <button className="ac-side-link-card" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <div className="ac-toggle-copy">
          <h2 className="ac-card-title ac-icon-head">
            {STAR_ICON} Rate &amp; Review
          </h2>
          <p className="ac-rev-intro">{hint}</p>
        </div>
        <span className="ac-side-chev" aria-hidden="true">
          {CHEVRON_RIGHT_SVG}
        </span>
      </button>

      <dialog
        ref={dlgRef}
        className="ac-dialog"
        aria-labelledby={`ac-rev-dlg-title-${order.ref}`}
        onClick={(e) => {
          if (e.target === dlgRef.current) setOpen(false);
        }}
        onClose={() => setOpen(false)}
      >
        <div className="ac-dialog-card">
          <header className="ac-dialog-head">
            <div>
              <h2 className="ac-card-title ac-icon-head" id={`ac-rev-dlg-title-${order.ref}`}>
                {STAR_ICON} Rate &amp; Review
              </h2>
              <p className="ac-rev-intro">{hint}</p>
            </div>
            <button className="ac-dialog-close" type="button" aria-label="Close" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>

          <div className="ac-dialog-body">
            <div className="ac-rev-composer">
              <div className="ac-tabs ac-rev-modes" role="tablist" aria-label="Review scope">
                <button
                  className="ac-tab"
                  type="button"
                  role="tab"
                  aria-selected={mode === 'combined'}
                  aria-pressed={mode === 'combined'}
                  onClick={() => setMode('combined')}
                >
                  For all (Combined){order.orderReview ? ' ✓' : ''}
                </button>
                <button
                  className="ac-tab"
                  type="button"
                  role="tab"
                  aria-selected={mode === 'individual'}
                  aria-pressed={mode === 'individual'}
                  onClick={() => setMode('individual')}
                >
                  {specificLabel}
                  {specificCount && <span> {specificCount}</span>}
                </button>
              </div>

              <div className="ac-rev-pane" hidden={mode !== 'combined'}>
                <div className="ac-rev-list">
                  <ReviewItemBlock
                    itemKey="__order__"
                    heading="Combined order review"
                    subtitle="One overall review for this order"
                    existing={order.orderReview}
                    withHead={false}
                    withStars
                    withTitle={false}
                    cancelAction={order.orderReview ? 'edit' : 'clear'}
                    placeholder="Share your feedback about this order"
                    submitLabel="Submit review"
                    onClearForced={(action) => {
                      if (action === 'close') setOpen(false);
                    }}
                    onSave={async ({ rating, comment }) => {
                      const res = await account.saveOrderFeedback(order.ref, { rating, comment });
                      toast('Thank you! Your combined order review is saved.');
                      await onOrderUpdated?.(res?.order || null);
                    }}
                  />
                </div>
              </div>

              <div className="ac-rev-pane" hidden={mode !== 'individual'}>
                <div className="ac-rev-list">
                  {items.map((i) => {
                    const existing = byProduct.get(i.id);
                    return (
                      <ReviewItemBlock
                        key={i.id}
                        itemKey={i.id}
                        heading={i.name}
                        subtitle="Delivered — tap a star to rate"
                        existing={existing}
                        thumbId={i.id}
                        withInlineStars={!existing}
                        withStars={Boolean(existing)}
                        withTitle
                        placeholder="Share how this product worked for you"
                        collapsed
                        forceEdit={focusedProductId === i.id}
                        onClearForced={() => setFocusedProductId(null)}
                        onSave={async ({ rating, title, comment }) => {
                          const res = await account.saveOrderReview(order.ref, {
                            productId: i.id,
                            rating,
                            title,
                            comment
                          });
                          toast('Thank you! Your product review is saved.');
                          await onOrderUpdated?.(res?.order || null);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </dialog>
    </section>
  );
});

export default OrderReviewSection;
