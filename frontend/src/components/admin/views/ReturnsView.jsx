'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ago,
  api,
  dateTime,
  formDialog,
  gatewayLabel,
  inr,
  num,
  plural,
  toast
} from '../../../features/admin/lib.js';
import { Badge, CopyButton, Empty, Loading, PageHead, Pager, Problem } from '../AdminUi.jsx';
import { WhatsAppLink } from './SupportView.jsx';

const TABS = [
  ['requested', 'Pending review'],
  ['approved', 'Approved'],
  ['shipped', 'Replacement shipped'],
  ['refund_due', 'Refund due'],
  ['completed', 'Completed'],
  ['rejected', 'Rejected'],
  ['cancelled', 'Cancelled'],
  ['all', 'All']
];

const TYPES = [
  ['all', 'All'],
  ['return', 'Returns'],
  ['replacement', 'Replacements']
];

const STATUS = {
  requested: ['Pending review', 'wait'],
  approved: ['Approved', 'info'],
  shipped: ['Replacement shipped', 'info'],
  completed: ['Completed', 'ok'],
  rejected: ['Rejected', 'bad'],
  cancelled: ['Cancelled', '']
};

const COURIERS = [
  'Delhivery',
  'Blue Dart',
  'DTDC',
  'India Post',
  'Ekart',
  'Xpressbees',
  'Shadowfax',
  'Ecom Express'
];

function ReturnStatusBadge({ req: r }) {
  const [label, tone] = STATUS[r.status] || [r.status, ''];
  return <Badge tone={tone}>{label}</Badge>;
}

function RetActionBtn({ label, run, onDone, tone = 'small' }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={`btn ${tone}`}
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const res = await run();
          if (res) onDone?.(res.request || res);
        } catch (err) {
          toast(err.message, { tone: 'bad' });
        } finally {
          setBusy(false);
        }
      }}
    >
      {label}
    </button>
  );
}

export function ReturnActions({ req: r, admin, onDone }) {
  const post = (action, body) => api(`/returns/${encodeURIComponent(r.reqRef || r.id)}/${action}`, body);
  const done = (updated) => onDone?.(updated);

  const isTestCard = String(r.paymentId || '').startsWith('pay_TEST');
  const payHint = isTestCard
    ? `Order paid via test card (${r.paymentId}). Record the refund reference below.`
    : r.paymentId
      ? `Refund ${inr(r.refundAmount)} in ${gatewayLabel(r.paymentGateway)} for payment ${r.paymentId}, then record it here.`
      : `Refund ${inr(r.refundAmount)} to the customer (${r.paymentMethod === 'card' ? 'Card' : 'UPI / bank'}) and record the reference here.`;

  return (
    <>
      {r.status === 'requested' && (
        <RetActionBtn
          label="Approve"
          tone="small primary"
          onDone={done}
          run={() =>
            formDialog({
              title: `Approve ${r.reqRef || r.id}?`,
              text:
                r.type === 'return'
                  ? `Approve return of ${plural(r.items.reduce((n, i) => n + i.qty, 0), 'item')} (${inr(r.refundAmount)} refundable).`
                  : `Approve replacement for ${r.orderRef}.`,
              fields: [
                ...(r.type === 'return'
                  ? [
                      {
                        name: 'restoreStock',
                        type: 'checkbox',
                        value: r.restoreStock,
                        label:
                          'Restore returned units back into sellable stock when completed (uncheck for damaged/defective/expired items)'
                      }
                    ]
                  : []),
                {
                  name: 'adminNote',
                  label: 'Internal note (optional)',
                  placeholder: 'e.g. Pickup arranged within 2 days (staff only)'
                }
              ],
              submit: 'Approve request',
              onSubmit: (v) => post('approve', v)
            })
          }
        />
      )}

      {r.status === 'approved' && r.type === 'return' && (
        <RetActionBtn
          label="Complete return"
          tone="small primary"
          onDone={done}
          run={() =>
            formDialog({
              title: `Complete return ${r.reqRef || r.id}`,
              text: `Confirm items were received back for ${r.orderRef}. The refund can be recorded after this.`,
              fields: [
                {
                  name: 'restoreStock',
                  type: 'checkbox',
                  value: r.restoreStock,
                  label: 'Add good returned units back into stock (tracked items only)'
                }
              ],
              submit: 'Mark completed',
              onSubmit: (v) => post('complete', v)
            })
          }
        />
      )}

      {r.type === 'replacement' && ['approved', 'shipped'].includes(r.status) && (
        <RetActionBtn
          label={r.status === 'shipped' ? 'Edit tracking' : 'Ship replacement…'}
          tone={r.status === 'shipped' ? 'small ghost' : 'small primary'}
          onDone={done}
          run={() =>
            formDialog({
              title: `${r.status === 'shipped' ? 'Update replacement tracking' : 'Ship replacement'} · ${r.reqRef || r.id}`,
              text: 'The customer sees the courier and tracking number on Order Details and Notifications.',
              fields: [
                { name: 'courier', label: 'Courier', value: r.courier || '', suggestions: COURIERS, required: true },
                { name: 'trackingNo', label: 'Tracking number (AWB)', value: r.trackingNo || '', required: true },
                ...(!r.stockUpdated
                  ? [
                      {
                        name: 'deductStock',
                        type: 'checkbox',
                        value: true,
                        label: 'Deduct replacement units from stock (tracked items only)'
                      }
                    ]
                  : []),
                { name: 'adminNote', label: 'Internal note (optional)', value: r.adminNote || '' }
              ],
              submit: r.status === 'shipped' ? 'Save tracking' : 'Ship replacement',
              onSubmit: (v) => post('ship', v)
            })
          }
        />
      )}

      {r.type === 'replacement' && r.status === 'shipped' && (
        <RetActionBtn
          label="Mark completed"
          tone="small"
          onDone={done}
          run={() =>
            formDialog({
              title: `Complete replacement ${r.reqRef || r.id}`,
              text: 'Mark this replacement as delivered / completed.',
              fields: [],
              submit: 'Mark completed',
              onSubmit: (v) => post('complete', v)
            })
          }
        />
      )}

      {r.refundDue &&
        (admin?.role === 'owner' ? (
          <RetActionBtn
            label={`Record refund (${inr(r.refundAmount)})`}
            tone="small primary"
            onDone={done}
            run={() =>
              formDialog({
                title: `Record refund · ${r.reqRef || r.id}`,
                text: payHint,
                fields: [
                  { name: 'note', label: 'Refund reference (optional)', placeholder: 'e.g. rfnd_… or bank reference' }
                ],
                submit: 'Record refund',
                onSubmit: (v) => post('refund', v)
              })
            }
          />
        ) : (
          <span className="faint small">Owner records refunds</span>
        ))}

      {['requested', 'approved'].includes(r.status) && !r.refundedAt && (
        <RetActionBtn
          label="Reject"
          tone="small ghost subtle-danger"
          onDone={done}
          run={() =>
            formDialog({
              title: `Reject ${r.reqRef || r.id}?`,
              text: 'Tell the customer why this request cannot be accepted.',
              fields: [
                {
                  name: 'reason',
                  label: 'Reason (required)',
                  placeholder: 'e.g. Product seal opened outside damaged claim'
                }
              ],
              submit: 'Reject request',
              danger: true,
              onSubmit: (v) => post('reject', v)
            })
          }
        />
      )}
    </>
  );
}

export default function ReturnsView({ admin, params, onChange }) {
  const [status, setStatus] = useState(params.get('status') || 'requested');
  const [type, setType] = useState(params.get('type') || 'all');
  const [searchInput, setSearchInput] = useState(params.get('q') || '');
  const [queryQ, setQueryQ] = useState(params.get('q') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const pageRef = useRef(null);
  const searchRef = useRef(null);
  const typingRef = useRef(0);
  const reqSeqRef = useRef(0);

  const load = useCallback(async (s, t, q, p) => {
    const seq = ++reqSeqRef.current;
    const qs = new URLSearchParams({
      status: s,
      ...(t !== 'all' ? { type: t } : {}),
      ...(q ? { q } : {}),
      ...(p > 1 ? { page: p } : {})
    }).toString();
    adminReplaceUrl(`#/returns?${qs}`);
    setError(null);
    try {
      const res = await api(`/returns?${qs}`);
      if (seq === reqSeqRef.current) setData(res);
    } catch (err) {
      if (seq === reqSeqRef.current) setError(err);
    }
  }, []);

  useEffect(() => {
    load(status, type, queryQ, page);
  }, [status, type, queryQ, page, load]);

  useEffect(() => () => clearTimeout(typingRef.current), []);

  const reload = () => {
    toast('Updated.');
    onChange?.();
    load(status, type, queryQ, page);
  };

  return (
    <div className="page" ref={pageRef}>
      <PageHead
        title="Returns & Replacements"
        sub="Customer requests, made within 48 hours of delivery (opened consumables do not qualify for change-of-mind returns)."
      />

      <nav className="tabs" aria-label="Return status">
        {TABS.map(([k, label]) => (
          <AdminLink
            key={k}
            href={`#/returns?status=${k}`}
            aria-current={k === status ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              setStatus(k);
              setPage(1);
            }}
          >
            {label}
            {data && <em>{num(data.counts[k] || 0)}</em>}
          </AdminLink>
        ))}
      </nav>

      <div className="inbox-bar">
        <div className="segmented" role="group" aria-label="Type">
          {TYPES.map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={type === k}
              onClick={() => {
                setType(k);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="inbox-search">
          <input
            ref={searchRef}
            type="search"
            placeholder="Search request, order, customer or item…"
            aria-label="Search returns and replacements"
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
          <Loading kind="cards" text="Loading return requests…" />
        ) : (
          <>
            {data.returns.length ? (
              data.returns.map((r) => {
                const c = r.customer;
                const refText = `${r.type === 'replacement' ? 'Replacement' : 'Return'} ${r.reqRef}`;
                const itemSummary = r.items.map((i) => `${num(i.qty)} × ${i.name}`).join(', ');
                const returnNote =
                  r.type === 'return'
                    ? r.refundedAt
                      ? `Refunded ${inr(r.refundAmount)} on ${dateTime(r.refundedAt)}${r.refundRef ? ` (${r.refundRef})` : ''}`
                      : !['rejected', 'cancelled'].includes(r.status) && r.stockUpdated
                        ? 'Stock restored'
                        : ''
                    : '';

                return (
                  <article
                    key={r.reqRef || r.id}
                    className={`card q-card${r.status === 'requested' ? ' is-open' : r.status === 'rejected' ? ' is-muted' : ''}`}
                  >
                    <header className="q-head">
                      <div className="q-head-l">
                        <span className={`q-kind${r.type === 'replacement' ? ' info' : ''}`}>
                          {r.type === 'replacement' ? 'Replacement' : 'Return'}
                        </span>
                        <strong className="q-title">{r.reasonLabel || 'Return / Replacement'}</strong>
                        <span className="mono q-ref">{r.reqRef}</span>
                        <CopyButton value={r.reqRef} />
                      </div>
                      <div className="q-head-r">
                        {r.refundDue && <Badge tone="bad">Refund due {inr(r.refundAmount)}</Badge>}
                        <ReturnStatusBadge req={r} />
                        <span className="faint small" title={dateTime(r.createdAt)}>
                          {ago(r.createdAt)}
                        </span>
                      </div>
                    </header>

                    <div className="q-grid">
                      <div className="q-body">
                        <p className="q-item-line">
                          <b>{itemSummary}</b>
                          {returnNote ? ` · ${returnNote}` : ''}
                        </p>
                        {r.customerNote ? (
                          <p className="q-msg">{r.customerNote}</p>
                        ) : (
                          <p className="faint small">No additional note from customer.</p>
                        )}
                        {r.type === 'replacement' && (r.trackingNo || r.stockUpdated) && (
                          <p className="q-item-line">
                            {r.trackingNo && (
                              <>
                                Shipped via {r.courier} · <span className="mono">{r.trackingNo}</span>{' '}
                                <CopyButton value={r.trackingNo} />
                              </>
                            )}
                            {r.trackingNo && r.stockUpdated ? ' · ' : ''}
                            {r.stockUpdated ? 'Stock deducted' : ''}
                          </p>
                        )}
                        {r.adminNote && (
                          <div className="q-reply">
                            <div className="q-reply-head">
                              <b>Team note{r.decidedBy ? ` · ${r.decidedBy}` : ''}</b>
                            </div>
                            <p>{r.adminNote}</p>
                          </div>
                        )}
                      </div>

                      <div className="q-meta">
                        {c && (
                          <div className="q-kv">
                            <small>Customer</small>
                            <div className="q-kv-line">
                              {r.customerId ? (
                                <AdminLink href={`#/customers/${r.customerId}`}>{c.name || 'Customer'}</AdminLink>
                              ) : (
                                <b>{c.name || 'Customer'}</b>
                              )}
                            </div>
                            {c.phone && <span className="q-kv-sub">+91 {c.phone}</span>}
                          </div>
                        )}
                        <div className="q-kv">
                          <small>Order</small>
                          <div className="q-kv-line">
                            <AdminLink className="mono" href={`#/orders/${r.orderRef}`}>
                              {r.orderRef}
                            </AdminLink>
                            {r.type === 'return' && !['rejected', 'cancelled'].includes(r.status) && (
                              <span> · {inr(r.refundAmount)}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <footer className="q-foot">
                      <div className="q-acts">
                        <ReturnActions req={r} admin={admin} onDone={reload} />
                      </div>
                      <div className="q-links">
                        <WhatsAppLink ticket={r} plain refText={refText} />
                        <AdminLink href={`#/orders/${r.orderRef}`}>Open order →</AdminLink>
                      </div>
                    </footer>
                  </article>
                );
              })
            ) : (
              <Empty
                text={queryQ ? 'No return or replacement requests match this search.' : 'Nothing here right now.'}
              />
            )}

            {data.total > 0 && (
              <div className="inbox-foot">
                <span className="faint small">{plural(data.total, 'request')}</span>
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
  );
}
