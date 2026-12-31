'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ago, api, dateTime, num, plural, shortName } from '../../../features/admin/lib.js';
import { Badge, Empty, Loading, PageHead, Pager, Problem } from '../AdminUi.jsx';

const TABS = [
  ['all', 'All'],
  ['product', 'Product reviews'],
  ['order', 'Order feedback']
];
const RATINGS = [
  [0, 'All ★'],
  [5, '5★'],
  [4, '4★'],
  [3, '3★'],
  [2, '2★'],
  [1, '1★']
];
const stars = (n) => `${'★'.repeat(n)}${'☆'.repeat(5 - n)}`;

export default function ReviewsView({ params }) {
  const [kind, setKind] = useState(params.get('kind') || 'all');
  const [rating, setRating] = useState(Number(params.get('rating')) || 0);
  const [product, setProduct] = useState(params.get('product') || '');
  const [searchInput, setSearchInput] = useState(params.get('q') || '');
  const [queryQ, setQueryQ] = useState(params.get('q') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);

  const [products, setProducts] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const pageRef = useRef(null);
  const searchRef = useRef(null);
  const typingRef = useRef(0);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    api('/products')
      .then((r) => setProducts(r.products || []))
      .catch(() => {});
  }, []);

  const load = useCallback(async (k, rVal, prod, qVal, pVal) => {
    const seq = ++reqSeqRef.current;
    const qs = new URLSearchParams({
      ...(k !== 'all' ? { kind: k } : {}),
      ...(rVal ? { rating: rVal } : {}),
      ...(prod ? { product: prod } : {}),
      ...(qVal ? { q: qVal } : {}),
      ...(pVal > 1 ? { page: pVal } : {})
    }).toString();
    adminReplaceUrl(`#/reviews${qs ? `?${qs}` : ''}`);
    setError(null);
    try {
      const res = await api(`/reviews${qs ? `?${qs}` : ''}`);
      if (seq === reqSeqRef.current) setData(res);
    } catch (err) {
      if (seq === reqSeqRef.current) setError(err);
    }
  }, []);

  useEffect(() => {
    load(kind, rating, product, queryQ, page);
  }, [kind, rating, product, queryQ, page, load]);

  useEffect(() => () => clearTimeout(typingRef.current), []);

  return (
    <div className="page" ref={pageRef}>
      <PageHead title="Reviews" sub="Verified product reviews and order feedback submitted by customers." />

      <div className="stats">
        {data && (
          <>
            <div className="stat">
              <span className="stat-label">Average rating</span>
              <span className="stat-value">{data.counts.all ? `${data.average}★` : '—'}</span>
              <span className="stat-sub">{plural(data.counts.all, 'review')}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Product reviews</span>
              <span className="stat-value">{num(data.counts.product)}</span>
              <span className="stat-sub">verified purchases</span>
            </div>
            <div className="stat">
              <span className="stat-label">Order feedback</span>
              <span className="stat-value">{num(data.counts.order)}</span>
              <span className="stat-sub">delivery ratings</span>
            </div>
          </>
        )}
      </div>

      <div className="section">
        <nav className="tabs" aria-label="Review type">
          {TABS.map(([k, label]) => (
            <AdminLink
              key={k}
              href={`#/reviews${k === 'all' ? '' : `?kind=${k}`}`}
              aria-current={kind === k ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                setKind(k);
                if (k === 'order') setProduct('');
                setPage(1);
              }}
            >
              {label}
              {data && <em>{num(data.counts[k] || 0)}</em>}
            </AdminLink>
          ))}
        </nav>

        <div className="inbox-bar">
          <div className="inbox-filters">
            <div className="segmented" role="group" aria-label="Rating filter">
              {RATINGS.map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={rating === val}
                  onClick={() => {
                    setRating(val);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              className="inbox-select"
              aria-label="Filter by product"
              value={product}
              onChange={(e) => {
                const next = e.target.value;
                setProduct(next);
                if (next && kind === 'order') setKind('all');
                setPage(1);
              }}
            >
              <option value="">All products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {shortName(p.name)}
                </option>
              ))}
            </select>
          </div>

          <div className="inbox-search">
            <input
              ref={searchRef}
              type="search"
              placeholder="Search product, customer, order ID or text…"
              aria-label="Search reviews"
              value={searchInput}
              onChange={(e) => {
                const val = e.target.value;
                setSearchInput(val);
                clearTimeout(typingRef.current);
                if (!val.trim()) {
                  setQueryQ('');
                  setPage(1);
                } else {
                  typingRef.current = setTimeout(() => {
                    setQueryQ(val.trim());
                    setPage(1);
                  }, 300);
                }
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return; // search straight away on Enter, without the typing delay
                clearTimeout(typingRef.current);
                setQueryQ(e.currentTarget.value.trim());
                setPage(1);
              }}
            />
            <button
              className="btn small ghost"
              type="button"
              hidden={!searchInput}
              onClick={() => {
                clearTimeout(typingRef.current);
                setSearchInput('');
                setQueryQ('');
                setPage(1);
                searchRef.current?.focus();
              }}
            >
              Clear
            </button>
          </div>
        </div>

        <div className="stack">
          {error ? (
            <Problem err={error} />
          ) : !data ? (
            <Loading kind="cards" text="Loading reviews…" />
          ) : (
            <>
              {data.reviews.length ? (
                data.reviews.map((r, idx) => {
                  const isProduct = r.kind === 'product';
                  return (
                    <article className="card q-card" key={r.id || idx}>
                      <header className="q-head">
                        <div className="q-head-l">
                          <span className={`q-kind${isProduct ? '' : ' info'}`}>
                            {isProduct ? 'Product' : 'Order'}
                          </span>
                          {isProduct && r.productSlug ? (
                            <AdminLink
                              className="q-title"
                              href={`#/products/${r.productSlug}`}
                              style={{ textDecoration: 'none' }}
                            >
                              {r.productName || r.productSlug}
                            </AdminLink>
                          ) : (
                            <strong className="q-title">Overall order feedback</strong>
                          )}
                        </div>
                        <div className="q-head-r">
                          <span className="q-stars" title={`${r.rating} out of 5`}>
                            {stars(r.rating)}
                          </span>
                          <Badge tone={r.rating >= 4 ? 'ok' : r.rating === 3 ? 'wait' : 'bad'}>
                            {r.rating}/5
                          </Badge>
                          <span className="faint small" title={dateTime(r.at)}>
                            {ago(r.at)}
                          </span>
                        </div>
                      </header>

                      <div className="q-grid">
                        <div className="q-body">
                          {r.title && (
                            <p className="q-item-line">
                              <b>{r.title}</b>
                            </p>
                          )}
                          {r.comment ? (
                            <p className="q-msg">{r.comment}</p>
                          ) : (
                            <p className="faint small">Rating submitted with no written comment.</p>
                          )}
                        </div>
                        <div className="q-meta">
                          <div className="q-kv">
                            <small>Customer</small>
                            <div className="q-kv-line">
                              {r.customerId ? (
                                <AdminLink href={`#/customers/${r.customerId}`}>{r.customerName}</AdminLink>
                              ) : (
                                <b>{r.customerName}</b>
                              )}
                            </div>
                            {r.customerPhone && <span className="q-kv-sub">+91 {r.customerPhone}</span>}
                          </div>
                          <div className="q-kv">
                            <small>Order</small>
                            <div className="q-kv-line">
                              <AdminLink className="mono" href={`#/orders/${r.orderRef}`}>
                                {r.orderRef}
                              </AdminLink>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              ) : (
                <Empty
                  text={
                    queryQ || rating || product ? 'No reviews match this filter.' : 'No customer reviews yet.'
                  }
                />
              )}

              {data.total > 0 && (
                <div className="inbox-foot">
                  <span className="faint small">{plural(data.total, 'review')}</span>
                  <Pager
                    page={data.page}
                    pages={data.pages}
                    go={(p) => {
                      setPage(p);
                      pageRef.current?.scrollIntoView();
                    }}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
