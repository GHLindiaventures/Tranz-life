'use client';
import Link from 'next/link';
import { ROUTES } from '../../utils/routes.js';
import { useEffect, useRef, useState } from 'react';
import { putOrder, refresh, useAccountData } from '../../features/account/account-cache.js';
import { filterOrders, ORDER_FILTERS, periodOptions } from '../../features/account/order-filters.js';
import { dayDateTime } from '../../features/account/order-status.js';
import { buyAgain } from '../../features/cart/reorder.js';
import { inr } from '../../utils/format.js';
import { COPY_SVG, OrderChip, ProductThumb, SEARCH_ICON } from './AccountIcons.jsx';
import { toast } from '../ui/toast.js';
import { ShowMore, useShown } from './ShowMore.jsx';
import { useCardReview } from './ReviewDialogs.jsx';
import { AcHead, AcSkeleton, EmptyArt } from './AccountExtras.jsx';

const RET_BADGE = {
  requested: 'Return / replace requested',
  approved: 'Return / replace approved',
  shipped: 'Replacement shipped',
  completed: 'Return / replace completed',
  rejected: 'Return / replace closed',
  cancelled: 'Return / replace cancelled'
};

function ReturnBadgeTag({ o }) {
  const list = o.returns || [];
  if (!list.length) return null;
  const active = list.filter((r) => r.status !== 'cancelled');
  const shown = active.length ? active : list;
  if (shown.length > 1) {
    const refunded = shown.filter((r) => r.type === 'return' && Boolean(r.refundedAt)).length;
    const approved = shown.filter((r) => !r.refundedAt && r.status === 'approved').length;
    const requested = shown.filter((r) => !r.refundedAt && r.status === 'requested').length;
    const parts = [];
    if (refunded) parts.push(`${refunded} refunded`);
    if (approved) parts.push(`${approved} approved`);
    if (requested) parts.push(`${requested} requested`);
    const summary = parts.length ? parts.join(' · ') : `${shown.length} requests`;
    const allDone = refunded === shown.length || shown.every((r) => r.status === 'completed');
    return (
      <Link className={`ac-review-tag${allDone || approved ? ' done' : ''}`} href={ROUTES.order(o.ref)}>
        ↩ {shown.length} returns · {summary}
      </Link>
    );
  }
  const latest = shown[0];
  const text =
    latest.type === 'replacement'
      ? {
          requested: 'Replacement requested',
          approved: 'Replacement approved',
          shipped: 'Replacement shipped',
          completed: 'Replacement delivered',
          rejected: 'Replacement not approved',
          cancelled: 'Replacement cancelled'
        }[latest.status] || RET_BADGE[latest.status]
      : {
          requested: 'Return requested',
          approved: 'Return approved',
          completed: latest.refundedAt ? 'Refund credited' : 'Refund initiated',
          rejected: 'Return not approved',
          cancelled: 'Return cancelled'
        }[latest.status] || RET_BADGE[latest.status];
  const isDone = latest.status === 'completed' || latest.status === 'approved' || latest.status === 'shipped';
  return (
    <Link className={`ac-review-tag${isDone ? ' done' : ''}`} href={ROUTES.order(o.ref)}>
      ↩ {text}
    </Link>
  );
}

function SupportBadgeTag({ o }) {
  const latest = (o.supportTickets || [])[0];
  if (!latest) return null;
  const text =
    latest.status === 'resolved'
      ? 'Help resolved'
      : latest.status === 'replied'
        ? 'Support replied'
        : 'Support open';
  return (
    <Link className={`ac-review-tag${latest.status !== 'open' ? ' done' : ''}`} href={ROUTES.order(o.ref)}>
      ✉ {text}
    </Link>
  );
}

function OrderListCard({ o, onOrderUpdated }) {
  const [reordering, setReordering] = useState(false);
  const shown = o.items.slice(0, 2);
  const more = o.items.length - shown.length;
  const review = useCardReview(o, onOrderUpdated);
  const retTag = <ReturnBadgeTag o={o} />;
  const supTag = <SupportBadgeTag o={o} />;
  const hasBadges = Boolean(review.badge || (o.returns || []).length || (o.supportTickets || []).length);

  const handleBuyAgain = async () => {
    if (reordering) return;
    setReordering(true);
    try {
      await buyAgain(o.items);
    } finally {
      setReordering(false);
    }
  };

  return (
    <article className="ac-card ac-order">
      <Link className="ac-order-top" href={ROUTES.order(o.ref)}>
        <div className="ac-order-id-wrap">
          <span className="ac-order-k">Order ID</span>
          <b className="ac-order-id">{o.ref}</b>
          {/* copy sits inside the card link, so stop the click from opening the order */}
          <button
            className="ac-copy ac-copy-icon"
            type="button"
            aria-label="Copy order ID"
            title="Copy order ID"
            onClick={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                await navigator.clipboard.writeText(o.ref);
                toast('Order ID copied');
              } catch {
                toast(o.ref);
              }
            }}
          >
            {COPY_SVG}
          </button>
          <span className="ac-order-sep" aria-hidden="true">
            ·
          </span>
          <small className="ac-order-time">Placed {dayDateTime(o.createdAt)}</small>
        </div>
        <OrderChip order={o} />
      </Link>

      <div className="ac-order-body">
        <div className="ac-order-left">
          <Link className="ac-order-items" href={ROUTES.order(o.ref)}>
            {shown.map((i) => (
              <div className="ac-item" key={i.id}>
                <ProductThumb id={i.id} />
                <p>
                  <b>{i.name}</b>
                  <small>
                    Qty {i.qty} · {inr(i.total)}
                  </small>
                </p>
              </div>
            ))}
            {more > 0 && (
              <p className="ac-more">
                + {more} more item{more > 1 ? 's' : ''}
              </p>
            )}
          </Link>
          {hasBadges && (
            <div className="ac-order-badges">
              {review.badge}
              {retTag}
              {supTag}
            </div>
          )}
        </div>

        <div className="ac-order-total">
          <div className="ac-order-amt">
            <span>Total</span>
            <b>{inr(o.total)}</b>
          </div>
          <div className="ac-order-btns">
            <Link className="ac-btn ghost sm" href={ROUTES.order(o.ref)}>
              Details
            </Link>
            <button className="ac-btn sm" type="button" disabled={reordering} aria-busy={reordering || undefined} onClick={handleBuyAgain}>
              {reordering ? 'Opening…' : 'Buy again'}
            </button>
          </div>
        </div>
      </div>

      {review.drawer}
    </article>
  );
}

// Searchable, filterable order history list.
export default function OrdersListView() {
  const { data: orders, error } = useAccountData('orders');
  const [filters, applyFilters] = useState({ q: '', status: 'all', period: 'all' });
  const { shown, more, reset } = useShown('orders');
  // another search or filter starts again from the first ten
  const setFilters = (next) => {
    reset();
    applyFilters(next);
  };

  const searchRef = useRef(null);

  useEffect(() => {
    refresh('orders', 10e3);
  }, []);

  const resetFilters = () => setFilters({ q: '', status: 'all', period: 'all' });

  if (error) {
    return (
      <>
        <AcHead icon="orders" title="My Orders" sub="Track deliveries, return items or buy again." />
        <div className="ac-card ac-empty">
          <p>{error}</p>
          <button className="ac-btn ghost" type="button" onClick={() => refresh('orders')}>
            Try again
          </button>
        </div>
      </>
    );
  }

  if (!orders) {
    return (
      <>
        <AcHead icon="orders" title="My Orders" sub="Track deliveries, return items or buy again." />
        <AcSkeleton kind="orders" rows={3} label="Loading your orders…" />
      </>
    );
  }

  if (!orders.length) {
    return (
      <>
        <AcHead icon="orders" title="My Orders" sub="Track deliveries, return items or buy again." />
        <div className="ac-card ac-empty">
          <EmptyArt />
          <h2>No orders yet</h2>
          <p>When you order while logged in, it shows up here with its delivery steps.</p>
          <Link className="ac-btn" href="/#shop">
            Shop now
          </Link>
        </div>
      </>
    );
  }

  const periods = periodOptions(orders);
  const safePeriod = periods.some((p) => p.key === filters.period) ? filters.period : 'all';
  const safeStatus = ORDER_FILTERS.some((f) => f.key === filters.status) ? filters.status : 'all';
  const { filtered, counts, total } = filterOrders(orders, {
    q: filters.q,
    status: safeStatus,
    period: safePeriod
  });
  const isFiltered = Boolean(filters.q.trim() || safeStatus !== 'all' || safePeriod !== 'all');

  return (
    <>
      <AcHead icon="orders" title="My Orders" sub="Track deliveries, return items or buy again." />

      <div className="ac-toolbar">
        <div className="ac-search-row">
          <div className="ac-search">
            {SEARCH_ICON}
            <input
              ref={searchRef}
              type="text"
              inputMode="search"
              autoComplete="off"
              placeholder="Search by order ID, product name or city…"
              aria-label="Search orders"
              value={filters.q}
              onChange={(e) => setFilters((prev) => ({ ...prev, q: e.target.value }))}
            />
            <button
              className="ac-search-clear"
              type="button"
              aria-label="Clear search"
              hidden={!filters.q}
              onClick={() => {
                setFilters((prev) => ({ ...prev, q: '' }));
                searchRef.current?.focus();
              }}
            >
              ×
            </button>
          </div>

          {/* phones only: the status buttons below as a dropdown, so both filters fit in one row */}
          <select
            className="ac-period ac-status-pick"
            aria-label="Order status"
            value={safeStatus}
            onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
          >
            {ORDER_FILTERS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label} ({counts[f.key] || 0})
              </option>
            ))}
          </select>

          <select
            className="ac-period"
            aria-label="Order time"
            value={safePeriod}
            onChange={(e) => setFilters((prev) => ({ ...prev, period: e.target.value }))}
          >
            {periods.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="ac-tabs ac-status-tabs" role="group" aria-label="Order status">
          {ORDER_FILTERS.map((f) => {
            const count = counts[f.key] || 0;
            const active = safeStatus === f.key;
            return (
              <button
                key={f.key}
                className={`ac-tab${!count ? ' empty' : ''}`}
                type="button"
                aria-pressed={active}
                onClick={() => setFilters((prev) => ({ ...prev, status: f.key }))}
              >
                {f.label} <span>({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="ac-filter-meta" hidden={!isFiltered}>
        <span>
          Found {filtered.length} of {total} order{total === 1 ? '' : 's'}
        </span>
        <button className="ac-link" type="button" onClick={resetFilters}>
          Reset filters
        </button>
      </div>

      <div className="ac-list">
        {filtered.length ? (
          filtered.slice(0, shown).map((o) => <OrderListCard key={o.ref} o={o} onOrderUpdated={putOrder} />)
        ) : (
          <div className="ac-card ac-empty">
            <h2>No matching orders</h2>
            <p>Try clearing your search or choosing another status or time filter.</p>
            <button className="ac-btn ghost sm" type="button" onClick={resetFilters}>
              Show all orders
            </button>
          </div>
        )}
      </div>
      <ShowMore shown={shown} total={filtered.length} onMore={more} what="orders" />
    </>
  );
}
