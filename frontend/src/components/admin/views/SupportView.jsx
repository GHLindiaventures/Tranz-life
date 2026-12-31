'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ago, api, dateTime, formDialog, inr, num, PAYMENT, plural, STEP, toast } from '../../../features/admin/lib.js';
import { Badge, CopyButton, Empty, Loading, PageHead, Pager, Problem } from '../AdminUi.jsx';

const TABS = [
  ['open', 'Needs reply'],
  ['replied', 'Replied'],
  ['resolved', 'Resolved'],
  ['all', 'All']
];

const STATUS = {
  open: ['Waiting for reply', 'wait'],
  replied: ['Replied', 'info'],
  resolved: ['Resolved', 'ok']
};

export function SupportStatusBadge({ status }) {
  const [label, tone] = STATUS[status] || [status || 'Open', 'wait'];
  return <Badge tone={tone}>{label}</Badge>;
}

export function WhatsAppLink({ ticket: t, ghost = true, plain = false, refText }) {
  const digits = String(t.customer?.phone || '')
    .replace(/\D/g, '')
    .slice(-10);
  if (!digits) return null;
  const labelRef = refText !== undefined ? refText : t.ticketRef ? `Support ticket ${t.ticketRef}` : '';
  const about = labelRef ? ` (${labelRef})` : '';
  const text = `Hi ${t.customer?.name || ''}, regarding your TranzLife order ${t.orderRef}${about}: `;
  return (
    <a
      className={plain ? undefined : `btn small${ghost ? ' ghost' : ''}`}
      href={`https://wa.me/91${digits}?text=${encodeURIComponent(text)}`}
      target="_blank"
      rel="noopener"
    >
      WhatsApp ↗
    </a>
  );
}

function ActionBtn({ label, run, onDone, okText = 'Saved.' }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn small"
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await run();
          toast(okText);
          await onDone();
        } catch (err) {
          toast(err.message, { tone: 'bad' });
          setBusy(false);
        }
      }}
    >
      {label}
    </button>
  );
}

export function SupportActions({ ticket: t, onDone, includeWhatsapp = true }) {
  return (
    <>
      <button
        className={`btn small${t.status === 'open' ? ' primary' : ''}`}
        type="button"
        onClick={async () => {
          const saved = await formDialog({
            title: `${t.adminReply ? 'Update reply' : 'Reply'} · ${t.ticketRef}`,
            text: `${t.topicLabel || t.topic} · Order ${t.orderRef}`,
            submit: t.adminReply ? 'Update reply' : 'Send reply',
            fields: [
              {
                name: 'reply',
                type: 'textarea',
                rows: 4,
                required: true,
                label: 'Reply to customer (shown in their Order Details & Notifications)',
                value: t.adminReply || '',
                placeholder: 'Write a clear update, tracking link, or resolution for the customer…'
              },
              {
                name: 'resolve',
                type: 'checkbox',
                label: 'Mark this support ticket as resolved',
                value: t.status === 'resolved'
              }
            ],
            onSubmit: (v) =>
              api(`/support/${encodeURIComponent(t.ticketRef)}/reply`, { reply: v.reply, resolve: Boolean(v.resolve) })
          });
          if (saved) {
            toast('Reply sent.');
            await onDone();
          }
        }}
      >
        {t.adminReply ? 'Update reply…' : 'Reply…'}
      </button>

      {t.status !== 'resolved' ? (
        <ActionBtn
          label="Mark resolved"
          run={() => api(`/support/${encodeURIComponent(t.ticketRef)}/status`, { status: 'resolved' })}
          onDone={onDone}
          okText="Ticket marked resolved."
        />
      ) : (
        <ActionBtn
          label="Reopen"
          run={() => api(`/support/${encodeURIComponent(t.ticketRef)}/status`, { status: 'open' })}
          onDone={onDone}
          okText="Ticket reopened."
        />
      )}

      {includeWhatsapp && <WhatsAppLink ticket={t} ghost />}
    </>
  );
}

export default function SupportView({ params, alerts, onChange }) {
  const [status, setStatus] = useState(params.get('status') || 'open');
  const [searchInput, setSearchInput] = useState(params.get('q') || '');
  const [queryQ, setQueryQ] = useState(params.get('q') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const pageRef = useRef(null);
  const searchRef = useRef(null);
  const typingRef = useRef(0);
  const reqSeqRef = useRef(0);

  const qs = useCallback(
    (next = {}) => {
      const s = next.status ?? status;
      const q = next.q ?? queryQ;
      const n = next.page ?? page;
      return new URLSearchParams({
        status: s,
        ...(q ? { q } : {}),
        ...(n > 1 ? { page: n } : {})
      }).toString();
    },
    [status, queryQ, page]
  );

  const load = useCallback(async (s, q, p) => {
    const seq = ++reqSeqRef.current;
    const queryStr = new URLSearchParams({
      status: s,
      ...(q ? { q } : {}),
      ...(p > 1 ? { page: p } : {})
    }).toString();
    adminReplaceUrl(`#/support${queryStr ? `?${queryStr}` : ''}`);
    setError(null);
    try {
      const res = await api(`/support?${queryStr}`);
      if (seq === reqSeqRef.current) setData(res);
    } catch (err) {
      if (seq === reqSeqRef.current) setError(err);
    }
  }, []);

  useEffect(() => {
    load(status, queryQ, page);
  }, [status, queryQ, page, load]);

  useEffect(() => () => clearTimeout(typingRef.current), []);

  const refresh = async () => {
    await load(status, queryQ, page);
    alerts?.();
    onChange?.();
  };

  return (
    <div className="page" ref={pageRef}>
      <PageHead title="Order Support" sub="Help requests submitted by customers from My Orders." />

      <div className="inbox-bar">
        <nav className="tabs" aria-label="Support status">
          {TABS.map(([k, label]) => (
            <AdminLink
              key={k}
              href={`#/support?${qs({ status: k, page: 1 })}`}
              aria-current={status === k ? 'page' : undefined}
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

        <div className="inbox-search">
          <input
            ref={searchRef}
            type="search"
            placeholder="Search ticket, order, customer…"
            aria-label="Search support tickets"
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
          <Loading kind="cards" text="Loading support tickets…" />
        ) : (
          <>
            {data.tickets.length ? (
              data.tickets.map((t) => {
                const cust = t.customer || {};
                const stageText =
                  t.orderStatus === 'paid' && t.deliveryStep
                    ? STEP[t.deliveryStep] || t.deliveryStep
                    : t.orderStatus
                      ? PAYMENT[t.orderStatus]?.label || t.orderStatus
                      : '';
                const replyMeta = t.resolvedAt
                  ? `Resolved · ${dateTime(t.resolvedAt)}`
                  : t.repliedAt
                    ? dateTime(t.repliedAt)
                    : '';
                const contactLine = [cust.phone ? `+91 ${cust.phone}` : '', cust.email || ''].filter(Boolean).join(' · ');

                return (
                  <article className={`card q-card${t.status === 'open' ? ' is-open' : ''}`} key={t.ticketRef || t.id}>
                    <header className="q-head">
                      <div className="q-head-l">
                        <strong className="q-title">{t.topicLabel || t.topic}</strong>
                        <span className="mono q-ref">{t.ticketRef}</span>
                        <CopyButton value={t.ticketRef} />
                      </div>
                      <div className="q-head-r">
                        <SupportStatusBadge status={t.status} />
                        <span className="faint small" title={dateTime(t.createdAt)}>
                          {ago(t.createdAt)}
                        </span>
                      </div>
                    </header>

                    <div className="q-grid">
                      <div className="q-body">
                        {t.customerMessage ? (
                          <p className="q-msg">{t.customerMessage}</p>
                        ) : (
                          <p className="faint small">No message body.</p>
                        )}
                        {t.adminReply ? (
                          <div className="q-reply">
                            <div className="q-reply-head">
                              <b>TranzLife Care · {t.repliedBy || 'Staff'}</b>
                              {replyMeta && <span>{replyMeta}</span>}
                            </div>
                            <p>{t.adminReply}</p>
                          </div>
                        ) : t.resolvedAt ? (
                          <p className="q-item-line">Resolved · {dateTime(t.resolvedAt)}</p>
                        ) : null}
                      </div>

                      <div className="q-meta">
                        <div className="q-kv">
                          <small>Customer</small>
                          <div className="q-kv-line">
                            {t.customerId ? (
                              <AdminLink href={`#/customers/${t.customerId}`}>{cust.name || 'Customer'}</AdminLink>
                            ) : (
                              <b>{cust.name || 'Customer'}</b>
                            )}
                          </div>
                          {contactLine && <span className="q-kv-sub">{contactLine}</span>}
                        </div>
                        <div className="q-kv">
                          <small>Order</small>
                          <div className="q-kv-line">
                            <AdminLink className="mono" href={`#/orders/${t.orderRef}`}>
                              {t.orderRef}
                            </AdminLink>
                            {t.orderTotal ? <span> · {inr(t.orderTotal)}</span> : null}
                          </div>
                          {stageText && <span className="q-kv-sub">{stageText}</span>}
                        </div>
                      </div>
                    </div>

                    <footer className="q-foot">
                      <div className="q-acts">
                        <SupportActions ticket={t} onDone={refresh} includeWhatsapp={false} />
                      </div>
                      <div className="q-links">
                        <WhatsAppLink ticket={t} plain />
                        <AdminLink href={`#/orders/${t.orderRef}`}>Open order →</AdminLink>
                      </div>
                    </footer>
                  </article>
                );
              })
            ) : (
              <Empty
                text={
                  queryQ
                    ? 'No support tickets match this search.'
                    : status === 'open'
                      ? 'Nothing waiting for reply.'
                      : 'No support tickets here.'
                }
              />
            )}

            {data.total > 0 && (
              <div className="inbox-foot">
                <span className="faint small">{plural(data.total, 'ticket')}</span>
                <Pager
                  page={data.page}
                  pages={data.pages}
                  go={(n) => {
                    setPage(n);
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
