'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ago, api, dateTime, gatewayLabel, inr, plural } from '../../../features/admin/lib.js';
import { AdminIcon, Badge, Empty, Loading, PageHead, Pager, Problem } from '../AdminUi.jsx';

const TABS = [
  ['', 'All'],
  ['order', 'Orders'],
  ['return', 'Returns'],
  ['support', 'Support'],
  ['enquiry', 'Enquiries'],
  ['review', 'Reviews']
];

const join = (...parts) => parts.filter(Boolean).join(' · ');

// what each notification says: [title, tone, the line under it]
function describe(n) {
  const d = n.detail;
  const refund = `refund ${d.paymentId || 'it'} from the ${gatewayLabel(d.via)} dashboard`;
  switch (n.type) {
    case 'paid':
      return d.via === 'cod'
        ? ['Cash collected on delivery', 'ok', join(n.name, inr(d.amount || n.total))]
        : ['New order, paid', 'ok', join(n.name, inr(n.total))];
    case 'cod_confirmed':
      return ['New order, cash on delivery', 'ok', join(n.name, `${inr(n.total)} to collect`)];
    case 'utr_submitted':
      return ['Payment proof sent', 'wait', join(n.name, inr(n.total), d.utr && `reference ${d.utr}`)];
    case 'paid_twice':
      return ['Paid a second time', 'bad', join(n.name, refund)];
    case 'paid_after_cod':
      return ['Paid online after choosing cash on delivery', 'bad', join(n.name, refund)];
    case 'paid_after_cancel':
      return ['Paid after it was cancelled', 'bad', join(n.name, refund)];
    case 'cancelled':
      return ['Order cancelled', 'bad', join(n.name, d.reason, d.refundDue && 'refund due')];
    case 'delivered':
      return ['Order delivered', 'ok', n.name];
    case 'delivery_failed':
      return ['Delivery failed', 'bad', join(n.name, d.reason)];
    case 'return_requested':
      return [d.type === 'replacement' ? 'Replacement requested' : 'Return requested', 'wait', join(n.name, d.reqRef, d.reasonLabel || d.reason)];
    case 'return_cancelled':
      return ['Return request withdrawn', 'info', join(n.name, d.reqRef)];
    case 'support_opened':
      return ['New support ticket', 'wait', join(n.name, d.ticketRef, d.topicLabel || d.topic)];
    case 'support_reopened':
      return ['Support ticket reopened', 'wait', join(n.name, d.ticketRef)];
    case 'enquiry':
      return ['New enquiry', 'info', join(n.name, d.topic, d.message)];
    case 'review':
      return [`New ${d.rating}★ review`, d.rating <= 2 ? 'bad' : 'info', join(n.name, d.product, d.title || d.comment)];
    default:
      return [n.type, '', n.name];
  }
}

function linkOf(n) {
  if (n.kind === 'return') return '#/returns?status=all';
  if (n.kind === 'support') return `#/support?status=all&q=${encodeURIComponent(n.detail.ticketRef || n.ref)}`;
  if (n.kind === 'enquiry') return '#/enquiries?status=all';
  if (n.kind === 'review') return '#/reviews';
  return `#/orders/${n.ref}`;
}

// icons: the menu's icon of the page each kind opens. seenAt: when this page was last open; newer ones are marked New.
export default function NotificationsView({ params, icons, seenAt, onSeen, reloadSignal = 0 }) {
  const [kind, setKind] = useState(params.get('kind') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const seqRef = useRef(0);
  const [newSince] = useState(seenAt);   // stays put while the page is open, so the New marks do not vanish at once

  const load = useCallback(async (toKind, toPage) => {
    const seq = ++seqRef.current;
    const qs = new URLSearchParams({ ...(toKind ? { kind: toKind } : {}), ...(toPage > 1 ? { page: toPage } : {}) }).toString();
    adminReplaceUrl(`#/notifications${qs ? `?${qs}` : ''}`);
    setError(null);
    try {
      const d = await api(`/notifications${qs ? `?${qs}` : ''}`);
      if (seq !== seqRef.current) return;
      setData(d);
      // a filtered or older page does not show everything that is new
      if (!toKind && toPage === 1) onSeen(d.now);
    } catch (err) {
      if (seq === seqRef.current) setError(err);
    }
  }, [onSeen]);

  useEffect(() => {
    load(kind, page);
  }, [kind, page, reloadSignal, load]);

  // the next page starts from its first notification, not from where the buttons were
  const goPage = (p) => {
    setPage(p);
    window.scrollTo({ top: 0 });
  };

  const first = data ? (data.page - 1) * data.pageSize + 1 : 0;

  return (
    <div className="page">
      <PageHead title="Notifications" sub="New orders, cancellations, returns, support, enquiries and reviews, newest first." />

      <nav className="tabs" aria-label="Kind of notification">
        {TABS.map(([key, label]) => (
          <AdminLink
            key={key}
            href={`#/notifications${key ? `?kind=${key}` : ''}`}
            aria-current={key === kind ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              setKind(key);
              setPage(1);
            }}
          >
            {label}
          </AdminLink>
        ))}
      </nav>

      {error ? (
        <Problem err={error} />
      ) : !data ? (
        <Loading kind="list" />
      ) : (
        <>
          {data.rows.length ? (
            <section className="card flush notif-list">
              {data.rows.map((n) => {
                const [title, tone, text] = describe(n);
                return (
                  <AdminLink key={n.id} className="notif" href={linkOf(n)}>
                    <span className={`notif-ico ${tone}`}>
                      <AdminIcon path={icons[n.kind]} />
                    </span>
                    <span className="notif-text">
                      <b>
                        {title}
                        {newSince && new Date(n.at) > new Date(newSince) && <Badge tone="new">New</Badge>}
                      </b>
                      <small>{text}</small>
                    </span>
                    <span className="notif-when" title={dateTime(n.at)}>
                      {ago(n.at)}
                      {n.ref && <small className="mono">{n.ref}</small>}
                    </span>
                  </AdminLink>
                );
              })}
            </section>
          ) : (
            <Empty text="No notifications here yet." />
          )}
          {data.rows.length > 0 && (
            <p className="pager faint">
              {data.pages > 1
                ? `Showing ${first}–${first + data.rows.length - 1} of ${plural(data.total, 'notification')}`
                : plural(data.total, 'notification')}
            </p>
          )}
          <Pager page={page} pages={data.pages} go={goPage} />
        </>
      )}
    </div>
  );
}
