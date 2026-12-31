'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ago,
  api,
  date,
  dateTime,
  download,
  formDialog,
  gatewayLabel,
  inr,
  num,
  PAYMENT,
  plural,
  STEP,
  toast
} from '../../../features/admin/lib.js';
import {
  Badge,
  CopyButton,
  DataTable,
  DeliveryBadge,
  Empty,
  Loading,
  PageHead,
  Pager,
  PaymentBadge,
  Problem
} from '../AdminUi.jsx';
import { ReturnActions } from './ReturnsView.jsx';
import { SupportActions, SupportStatusBadge } from './SupportView.jsx';

const TABS = [
  ['all', 'All'],
  ['active', 'Active'],
  ['to_pack', 'To pack'],
  ['to_ship', 'To ship'],
  ['shipped', 'Shipped'],
  ['delivery_failed', 'Delivery failed'],
  ['delivered', 'Delivered'],
  ['cod', 'COD to collect'],
  ['cancelled', 'Cancelled'],
  ['refund_due', 'Refund due']
];

const BRAND = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  rupay: 'RuPay',
  amex: 'Amex',
  maestro: 'Maestro',
  diners: 'Diners Club'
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

const NEW_FOR_MS = 2 * 3600e3;

const EVENT = {
  placed: 'Order placed',
  utr_submitted: 'Payment proof submitted',
  utr_confirmed: 'Payment confirmed',
  utr_rejected: 'Payment rejected',
  paid: 'Payment confirmed',
  paid_twice: 'Paid a second time',
  cod_confirmed: 'Confirmed for cash on delivery',
  paid_after_cod: 'Paid online after choosing cash on delivery',
  paid_after_cancel: 'Paid after it was cancelled',
  packed: 'Packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  delivery_failed: 'Delivery failed, returned to us',
  courier_update: 'Courier update',
  cancelled: 'Cancelled',
  refunded: 'Refund recorded',
  return_requested: 'Return / replacement requested',
  return_approved: 'Return / replacement approved',
  return_rejected: 'Return / replacement rejected',
  return_cancelled: 'Return / replacement cancelled',
  replacement_shipped: 'Replacement shipped',
  return_completed: 'Return / replacement completed',
  return_refunded: 'Return refund recorded',
  support_opened: 'Support ticket opened',
  support_replied: 'Support reply sent',
  support_resolved: 'Support ticket resolved',
  support_reopened: 'Support ticket reopened',
  note: 'Note'
};

function payTypeLabel(p) {
  if (!p) return '';
  if (p.method === 'cod') return 'Cash on delivery';
  if (p.method === 'card') {
    const card = [BRAND[p.brand] || p.brand, p.last4 ? `•••• ${p.last4}` : ''].filter(Boolean).join(' ');
    return card ? `Card · ${card}` : 'Card';
  }
  return 'UPI';
}

function eventText(e) {
  const d = e.detail || {};
  switch (e.type) {
    case 'utr_submitted':
    case 'utr_confirmed':
      return d.utr ? `Reference ${d.utr}` : null;
    case 'utr_rejected':
      return d.reason || null;
    case 'cod_confirmed':
      return [d.total ? `${inr(d.total)} to collect` : null, d.shipping != null ? `delivery ${d.shipping ? inr(d.shipping) : 'free'}` : null, d.courier]
        .filter(Boolean).join(' · ') || null;
    case 'paid_after_cod':
      return `${gatewayLabel(d.via)} ${d.paymentId}: refund it from the ${gatewayLabel(d.via)} dashboard (the courier still collects on delivery)`;
    case 'paid': {
      if (d.via === 'cod') return `Cash collected on delivery${d.amount ? ` · ${inr(d.amount)}` : ''}`;
      const type = d.method === 'card' || d.via === 'test_card' ? 'Card' : 'UPI';
      const ref = d.paymentId || d.reference || null;
      return d.via === 'test_card'
        ? [d.last4 ? `Test card •••• ${d.last4}` : 'Test card', ref].filter(Boolean).join(' · ')
        : d.via === 'manual'
          ? [type, ref || 'Manual confirmation'].filter(Boolean).join(' · ')
          : [type, ref].filter(Boolean).join(' · ');
    }
    case 'paid_twice':
    case 'paid_after_cancel':
      return `${gatewayLabel(d.via)} ${d.paymentId}: refund it from the ${gatewayLabel(d.via)} dashboard`;
    case 'shipped':
      return d.trackingNo ? [d.courier, d.trackingNo, d.from ? `from ${d.from}` : null].filter(Boolean).join(' · ') : null;
    case 'courier_update':
      return d.status || null;
    case 'cancelled':
      return (d.reason || '') + (d.refundDue ? ' (refund due)' : '');
    case 'refunded':
      return [d.amount ? inr(d.amount) : null, d.note].filter(Boolean).join(' · ') || null;
    case 'return_requested':
      return `${d.reqRef} (${d.type}) · ${d.reasonLabel || d.reason}`;
    case 'return_approved':
      return [d.reqRef, d.note].filter(Boolean).join(' · ') || null;
    case 'return_rejected':
      return [d.reqRef, d.reason].filter(Boolean).join(' · ') || null;
    case 'return_cancelled':
      return d.reqRef || null;
    case 'replacement_shipped':
      return `${d.reqRef}: ${d.courier} · ${d.trackingNo}`;
    case 'return_completed':
      return d.reqRef || null;
    case 'return_refunded':
      return [d.reqRef, d.amount ? inr(d.amount) : null, d.note].filter(Boolean).join(' · ') || null;
    case 'support_opened':
      return [d.ticketRef, d.topicLabel || d.topic].filter(Boolean).join(' · ') || null;
    case 'support_replied':
    case 'support_resolved':
      return [d.ticketRef, d.reply].filter(Boolean).join(' · ') || null;
    case 'support_reopened':
      return d.ticketRef || null;
    default:
      return null;
  }
}

function whatsappOrderUrl(o) {
  const first = o.customer.name.split(' ')[0];
  const text =
    (o.status === 'paid' || o.status === 'cod') && o.trackingNo
      ? `Hi ${first}, your TranzLife order ${o.ref} has shipped with ${o.courier}. Tracking number: ${o.trackingNo}.`
      : o.status === 'paid' || o.status === 'cod'
        ? `Hi ${first}, your TranzLife order ${o.ref} (${inr(o.total)}) is confirmed. Thank you!`
        : o.status === 'rejected'
          ? `Hi ${first}, we could not confirm your payment for TranzLife order ${o.ref}. Please reach out if you need help.`
          : `Hi ${first}, this is TranzLife about your order ${o.ref} (${inr(o.total)}).`;
  return `https://wa.me/91${o.customer.phone}?text=${encodeURIComponent(text)}`;
}

const COLUMNS = [
  {
    title: 'Order',
    cell: (o) => (
      <>
        <AdminLink className="link mono" href={`#/orders/${o.ref}`}>
          {o.ref}
        </AdminLink>
        {Date.now() - new Date(o.createdAt) < NEW_FOR_MS && (
          <>
            {' '}
            <Badge tone="new">New</Badge>
          </>
        )}
      </>
    )
  },
  {
    title: 'Placed',
    class: 'hide-narrow nowrap',
    cell: (o) => (
      <>
        {dateTime(o.createdAt)}
        {Date.now() - new Date(o.createdAt) < 864e5 && <span className="sub">{ago(o.createdAt)}</span>}
      </>
    )
  },
  {
    title: 'Customer',
    cell: (o) => (
      <>
        {o.customer.name}
        <span className="sub">+91 {o.customer.phone}</span>
      </>
    )
  },
  { title: 'Items', class: 'hide-narrow right', cell: (o) => num(o.items.reduce((n, i) => n + i.qty, 0)) },
  { title: 'Total', class: 'right num', cell: (o) => inr(o.total) },
  {
    title: 'Payment',
    cell: (o) => (
      <>
        <PaymentBadge order={o} />
        {o.cod ? (
          <span className="sub">Cash on delivery</span>
        ) : (
          o.payment?.method && <span className="sub">{o.payment.method === 'card' ? 'Card' : 'UPI'}</span>
        )}
      </>
    )
  },
  {
    title: 'Delivery',
    cell: (o) => (
      <>
        <DeliveryBadge order={o} />
        {o.status !== 'paid' && o.status !== 'cod' && !(o.status === 'cancelled' && o.refundDue) && <span className="faint">—</span>}
      </>
    )
  }
];

function ordersQuery(st) {
  const p = new URLSearchParams();
  for (const k of ['status', 'q', 'from', 'to']) {
    if (st[k] && !(k === 'status' && st[k] === 'all')) p.set(k, st[k]);
  }
  if (st.page > 1) p.set('page', st.page);
  return p.toString();
}

export function OrdersListView({ params, admin, go, refreshCounts, reloadSignal = 0 }) {
  const [status, setStatus] = useState(params.get('status') || 'all');
  const [searchInput, setSearchInput] = useState(params.get('q') || '');
  const [qVal, setQVal] = useState(params.get('q') || '');
  const [from, setFrom] = useState(params.get('from') || '');
  const [to, setTo] = useState(params.get('to') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const pageRef = useRef(null);
  const typingRef = useRef(0);
  const reqSeqRef = useRef(0);

  const load = useCallback(
    async (st) => {
      const seq = ++reqSeqRef.current;
      const qs = ordersQuery(st);
      adminReplaceUrl(`#/orders${qs ? `?${qs}` : ''}`);
      setError(null);
      try {
        const res = await api(`/orders?${qs}`);
        if (seq !== reqSeqRef.current) return;
        setData(res);
        refreshCounts(res.counts);
      } catch (err) {
        if (seq === reqSeqRef.current) setError(err);
      }
    },
    [refreshCounts]
  );

  useEffect(() => {
    load({ status, q: qVal, from, to, page });
  }, [status, qVal, from, to, page, reloadSignal, load]);

  useEffect(() => () => clearTimeout(typingRef.current), []);

  const filtered = Boolean(qVal || from || to);

  return (
    <div className="page" ref={pageRef}>
      <PageHead
        title="Orders"
        sub="Every order placed on the website, newest first."
        actions={
          admin.role === 'owner' ? (
            <button
              className="btn"
              type="button"
              onClick={async () => {
                try {
                  await download(`/orders/export?${ordersQuery({ status, q: qVal, from, to, page: 1 })}`);
                } catch (err) {
                  toast(err.message, { tone: 'bad' });
                }
              }}
            >
              Export CSV
            </button>
          ) : null
        }
      />

      <nav className="tabs" aria-label="Order status">
        {TABS.map(([key, label]) => (
          <AdminLink
            key={key}
            href={`#/orders?${ordersQuery({ status: key, q: qVal, from, to, page: 1 })}`}
            aria-current={key === status ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              setStatus(key);
              setPage(1);
            }}
          >
            {label}
            {data && key !== 'all' && <em>{num(data.counts[key] || 0)}</em>}
          </AdminLink>
        ))}
      </nav>

      <div className="filters">
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            placeholder="Order number, name, phone or email"
            value={searchInput}
            onChange={(e) => {
              const val = e.target.value;
              setSearchInput(val);
              clearTimeout(typingRef.current);
              typingRef.current = setTimeout(() => {
                setQVal(val.trim());
                setPage(1);
              }, 350);
            }}
          />
        </label>
        <label className="field date">
          <span>From</span>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="field date">
          <span>To</span>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <button
          className="btn ghost"
          type="button"
          onClick={() => {
            clearTimeout(typingRef.current);
            setSearchInput('');
            setQVal('');
            setFrom('');
            setTo('');
            setPage(1);
          }}
        >
          Clear
        </button>
      </div>

      {error ? (
        <Problem err={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {data.orders.length ? (
            <DataTable
              columns={COLUMNS}
              rows={data.orders}
              rowKey={(o) => o.ref}
              onRow={(o) => go(`#/orders/${o.ref}`)}
            />
          ) : (
            <Empty text={filtered ? 'No orders match this search.' : 'No orders here.'} />
          )}
          <p className="pager faint">{data.total ? plural(data.total, 'order') : null}</p>
          <Pager
            page={page}
            pages={data.pages}
            go={(p) => {
              setPage(p);
              pageRef.current?.scrollIntoView();
            }}
          />
        </>
      )}
    </div>
  );
}

function StepBtn({ label, run, after, tone = '' }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={`btn ${tone}`}
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const updated = await run();
          if (updated) after(updated);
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

function NextStepCard({ order: o, admin, onDone }) {
  const post = (path, body) => api(`/orders/${o.ref}/${path}`, body);

  const cancelBtn = (
    <StepBtn
      label="Cancel order"
      tone="danger"
      after={onDone}
      run={() =>
        formDialog({
          title: `Cancel ${o.ref}?`,
          text:
            o.status === 'paid'
              ? `It is paid: its items go back into stock, and you then refund ${inr(o.total)} to the customer.`
              : o.status === 'cod'
                ? 'Cash on delivery: its items go back into stock. Nothing was paid, so there is nothing to refund.'
                : 'The customer sees the reason in My Orders.',
          fields: [{ name: 'reason', label: 'Reason (the customer sees it)', value: 'Cancelled at your request.' }],
          submit: 'Cancel order',
          danger: true,
          onSubmit: (v) => post('cancel', v)
        })
      }
    />
  );

  const moveBtn = (step, tone = 'primary') => (
    <StepBtn label={`Mark ${STEP[step].toLowerCase()}`} tone={tone} after={onDone} run={() => post('delivery', { step })} />
  );

  const shipBtn = (label, tone = 'primary') => (
    <StepBtn
      label={label}
      tone={tone}
      after={onDone}
      run={() =>
        formDialog({
          title: `Ship ${o.ref}`,
          text: 'The customer sees the courier and tracking number in My Orders.',
          fields: [
            { name: 'courier', label: 'Courier', value: o.courier || '', suggestions: COURIERS, required: true },
            { name: 'trackingNo', label: 'Tracking number (AWB)', value: o.trackingNo || '', required: true }
          ],
          submit: 'Save and mark shipped',
          onSubmit: (v) => post('ship', v)
        })
      }
    />
  );

  // Shiprocket (when set up on the server): books the courier, fills in the courier and AWB, emails the customer
  const bookBtn = (label, tone = 'primary') =>
    o.courierBooking ? (
      <StepBtn
        label={label}
        tone={tone}
        after={onDone}
        run={() =>
          formDialog({
            title: `Book a courier for ${o.ref}?`,
            text: 'Shiprocket picks the courier, gives the tracking number (AWB) and books the pickup. The customer is emailed. Then print the label and stick it on the parcel.',
            fields: [],
            submit: 'Book courier',
            onSubmit: () => post('book-courier', {})
          })
        }
      />
    ) : null;

  const labelBtn =
    o.courierBooking && o.shipment?.booked ? (
      <StepBtn
        label="Print label"
        tone="ghost"
        after={onDone}
        run={async () => {
          const tab = window.open('', '_blank');
          try {
            const { url } = await api(`/orders/${o.ref}/label`);
            if (tab) tab.location.href = url;
            else window.location.href = url;
          } catch (err) {
            tab?.close();
            throw err;
          }
          return null;
        }}
      />
    ) : null;

  const failedBtn = (
    <StepBtn
      label="Delivery failed…"
      tone="danger"
      after={onDone}
      run={() =>
        formDialog({
          title: `Delivery failed for ${o.ref}?`,
          text: 'The courier could not deliver and is returning the parcel. The customer is told we will contact them to arrange redelivery or a refund.',
          fields: [
            {
              name: 'reason',
              label: 'Reason (the customer sees it)',
              value: '',
              placeholder: 'e.g. customer not reachable, address not found',
              required: true
            }
          ],
          submit: 'Mark delivery failed',
          danger: true,
          onSubmit: (v) => post('delivery-failed', v)
        })
      }
    />
  );

  const wrap = (tone, text, buttons = null) => (
    <section className={`card next-step ${tone}`}>
      <h2>Next step</h2>
      <p>{text}</p>
      {buttons ? <div className="actions">{buttons}</div> : null}
    </section>
  );

  if (o.status === 'awaiting_payment') {
    return wrap(
      'wait',
      `Waiting for payment of ${inr(o.total)}. Online payments (Razorpay or Cashfree) confirm by themselves.`,
      cancelBtn
    );
  }
  if (o.status === 'cancelled') {
    if (o.refund) {
      return wrap(
        '',
        `Cancelled ${dateTime(o.cancelledAt)}: “${o.cancelReason}”. Refunded ${dateTime(o.refund.at)}${o.refund.note ? ` (${o.refund.note})` : ''}.`
      );
    }
    if (!o.refundDue) return wrap('', `Cancelled ${dateTime(o.cancelledAt)}: “${o.cancelReason}”.`);

    const isTestCard = o.payment?.via === 'test_card' || String(o.payment?.id || '').startsWith('pay_TEST');
    const byGateway = !isTestCard && o.payment?.id && o.payment?.via !== 'manual';
    const how = byGateway
      ? `Refund it in the ${gatewayLabel(o.payment.gateway)} dashboard (find payment ${o.payment.id} under Transactions, then Refund).`
      : isTestCard
        ? 'Paid via test card mode (no real money moved). Record the refund below to clear it.'
        : `Send ${inr(o.total)} back to the customer’s ${o.payment?.method === 'card' ? 'Card' : 'UPI'} / bank account, then record the refund below.`;

    return wrap(
      'bad',
      `Cancelled ${dateTime(o.cancelledAt)}: “${o.cancelReason}”. ${inr(o.total)} must go back to the customer. ${how}`,
      admin.role === 'owner' ? (
        <StepBtn
          label="Record refund"
          tone="primary"
          after={onDone}
          run={() =>
            formDialog({
              title: 'Record the refund',
              text: `${inr(o.total)} went back to ${o.customer.name}.`,
              fields: [{ name: 'note', label: 'Refund reference (optional)', placeholder: 'e.g. rfnd_… or bank reference' }],
              submit: 'Record refund',
              onSubmit: (v) => post('refund', v)
            })
          }
        />
      ) : (
        <span className="faint">An owner records refunds.</span>
      )
    );
  }

  if (!o.deliveryStep) {
    return wrap(
      '',
      `${o.status === 'cod' ? `Cash on delivery: the courier collects ${inr(o.total)}.` : 'Paid.'} Pack the order next${o.parcel?.pickup ? ` at the ${o.parcel.pickup} warehouse` : ''}.${o.shipment?.error ? ` Courier booking failed: ${o.shipment.error}` : ''}`,
      <>
        {bookBtn('Book courier')}
        {moveBtn('packed', o.courierBooking ? '' : 'primary')}
        {shipBtn('Ship…', '')}
        {cancelBtn}
      </>
    );
  }
  if (o.deliveryStep === 'packed') {
    return wrap(
      '',
      `Packed. Ship it next and add the tracking number.${o.shipment?.error ? ` Courier booking failed: ${o.shipment.error}` : ''}`,
      <>
        {bookBtn('Book courier')}
        {shipBtn('Ship…', o.courierBooking ? '' : 'primary')}
        {cancelBtn}
      </>
    );
  }
  if (o.deliveryStep === 'shipped') {
    return wrap(
      '',
      `Shipped${o.trackingNo ? ` with ${o.courier}, tracking number ${o.trackingNo}` : ''}.${o.status === 'cod' ? ` Cash on delivery: the courier collects ${inr(o.total)}; marking it delivered marks it paid.` : ''}`,
      <>
        {labelBtn}
        {moveBtn('out_for_delivery')}
        {moveBtn('delivered', '')}
        {shipBtn(o.trackingNo ? 'Edit tracking' : 'Add tracking', 'ghost')}
        {failedBtn}
      </>
    );
  }
  if (o.deliveryStep === 'out_for_delivery') {
    return wrap(
      '',
      'Out for delivery.',
      <>
        {moveBtn('delivered')}
        {failedBtn}
      </>
    );
  }
  if (o.deliveryStep === 'returned') {
    return wrap(
      'bad',
      `Delivery failed${o.deliveryFailedReason ? `: “${o.deliveryFailedReason}”` : ''}. The parcel is being returned to us. Contact the customer, then ship it again with the new tracking number, or cancel it${o.status === 'paid' ? ` and refund ${inr(o.total)}` : ''}.`,
      <>
        {bookBtn('Book courier again')}
        {shipBtn('Ship again…', o.courierBooking ? '' : 'primary')}
        {cancelBtn}
      </>
    );
  }

  const deliveredAt = [...(o.history || [])].reverse().find((e) => e.type === 'delivered')?.at;
  if (o.returnRefundDue > 0) {
    const dueReturns = (o.returns || []).filter((r) => r.refundDue);
    const refs = dueReturns.map((r) => r.reqRef).join(', ');
    return wrap(
      'bad',
      `Delivered ${dateTime(deliveredAt)}. Approved return ${refs ? `(${refs}) ` : ''}requires a ${inr(o.returnRefundDue)} refund — record it in the Returns & replacements section below or on Returns.`,
      <AdminLink className="btn primary" href="#/returns?status=refund_due">
        Open Returns →
      </AdminLink>
    );
  }
  return wrap('', `Delivered ${dateTime(deliveredAt)}.`);
}

function HistoryCard({ order: o, onUpdated }) {
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setBusy(true);
    try {
      const updated = await api(`/orders/${o.ref}/notes`, { text: noteText });
      setNoteText('');
      onUpdated(updated);
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>History</h2>
        <span className="faint small">{plural(o.history.length, 'event')}</span>
      </div>
      <ol className="history history-scroll">
        {o.history.map((e, idx) => (
          <li key={idx} className={e.type === 'note' ? 'note' : undefined}>
            <b>{EVENT[e.type] || e.type}</b>
            <span className="when">{`${dateTime(e.at)}${e.by ? ` · ${e.by}` : ''}`}</span>
            {e.type === 'note' ? (
              <p className="text">{e.detail.text}</p>
            ) : eventText(e) ? (
              <span className="sub">{eventText(e)}</span>
            ) : null}
          </li>
        ))}
      </ol>
      <form className="note-form" onSubmit={submit}>
        <textarea
          rows={2}
          placeholder="A note for the team (customers never see it)"
          aria-label="Note"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
        />
        <button className="btn" type="submit" disabled={busy}>
          Add note
        </button>
      </form>
    </section>
  );
}

export function OrderDetailView({ refCode, admin, refreshCounts, onChange }) {
  const [o, setO] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api(`/orders/${encodeURIComponent(refCode)}`);
      setO(res);
    } catch (err) {
      setError(err);
    }
  }, [refCode]);

  useEffect(() => {
    load();
  }, [load]);

  const applyUpdate = (updated) => {
    setO((prev) => ({ ...prev, ...updated }));
    toast('Saved.');
    refreshCounts();
  };

  const reloadFresh = async () => {
    try {
      const fresh = await api(`/orders/${encodeURIComponent(refCode)}`);
      setO(fresh);
      toast('Saved.');
      refreshCounts();
      onChange?.();
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    }
  };

  const printInvoice = () => {
    document.body.classList.add('printing');
    window.addEventListener('afterprint', () => document.body.classList.remove('printing'), { once: true });
    window.print();
  };

  if (error) {
    return (
      <div className="page">
        <AdminLink className="back" href="#/orders">
          ← Orders
        </AdminLink>
        <Problem err={error} />
      </div>
    );
  }
  if (!o) {
    return (
      <div className="page">
        <AdminLink className="back" href="#/orders">
          ← Orders
        </AdminLink>
        <Loading kind="detail" text="Loading the order…" />
      </div>
    );
  }

  const c = o.customer;
  const pay = o.payment;
  const payRef = pay?.id || pay?.reference || '';
  const reviews = o.reviews || [];
  const itemBySlug = new Map((o.items || []).map((i) => [i.id, i.name]));
  const stars = (n) => `${'★'.repeat(n)}${'☆'.repeat(5 - n)}`;
  const returnsList = o.returns || [];
  const supportList = o.supportTickets || [];
  const retTone = { requested: 'wait', approved: 'info', shipped: 'info', completed: 'ok', rejected: 'bad', cancelled: '' };
  const retLabel = {
    requested: 'Pending review',
    approved: 'Approved',
    shipped: 'Replacement shipped',
    completed: 'Completed',
    rejected: 'Rejected',
    cancelled: 'Cancelled'
  };

  return (
    <div className="page">
      <AdminLink className="back" href="#/orders">
        ← Orders
      </AdminLink>
      <PageHead
        title={
          <>
            <span className="mono">{o.ref}</span> <CopyButton value={o.ref} />
          </>
        }
        sub={
          <>
            {`Placed ${dateTime(o.createdAt)} · `}
            <PaymentBadge order={o} /> <DeliveryBadge order={o} />
          </>
        }
        actions={
          <button className="btn" type="button" onClick={printInvoice}>
            Print invoice
          </button>
        }
      />

      <div className="detail">
        <div className="stack">
          <NextStepCard order={o} admin={admin} onDone={applyUpdate} />

          {returnsList.length > 0 && (
            <section className="card">
              <div className="card-head">
                <h2>Returns &amp; replacements</h2>
                <AdminLink className="link small" href="#/returns?status=all">
                  Open Returns →
                </AdminLink>
              </div>
              <div className="stack">
                {returnsList.map((r) => (
                  <div className="note" key={r.reqRef || r.id}>
                    <p>
                      <b className="mono">{r.reqRef}</b> ·{' '}
                      <Badge tone={r.type === 'replacement' ? 'info' : ''}>
                        {r.type === 'replacement' ? 'Replacement' : 'Return'}
                      </Badge>{' '}
                      <Badge tone={retTone[r.status] || ''}>{retLabel[r.status] || r.status}</Badge>{' '}
                      {r.refundDue && <Badge tone="bad">Refund due {inr(r.refundAmount)}</Badge>}
                    </p>
                    <p className="small">
                      {r.items.map((i) => `${num(i.qty)} × ${i.name}`).join(', ')}
                      {` · Reason: ${r.reasonLabel || r.reason}${r.customerNote ? ` — “${r.customerNote}”` : ''}`}
                    </p>
                    {r.trackingNo && (
                      <p className="small">
                        Replacement tracking: {r.courier} · <span className="mono">{r.trackingNo}</span>
                      </p>
                    )}
                    {r.refundedAt && (
                      <p className="small">
                        Refunded {inr(r.refundAmount)} on {dateTime(r.refundedAt)}
                        {r.refundRef ? ` (${r.refundRef})` : ''}
                      </p>
                    )}
                    {r.adminNote && <p className="faint small">Note: {r.adminNote}</p>}
                    <div className="actions" style={{ marginTop: 8 }}>
                      <ReturnActions
                        req={{ ...r, paymentId: o.payment?.id, orderUtr: o.utr }}
                        admin={admin}
                        onDone={reloadFresh}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {supportList.length > 0 && (
            <section className="card">
              <div className="card-head">
                <h2>Order support ({supportList.length})</h2>
                <AdminLink className="link small" href={`#/support?status=all&q=${encodeURIComponent(o.ref)}`}>
                  Open Support →
                </AdminLink>
              </div>
              <div className="stack">
                {supportList.map((t) => (
                  <div className="note" style={{ marginBottom: 0 }} key={t.ticketRef || t.id}>
                    <div className="enquiry-card-top">
                      <div className="ticket-title-row">
                        <strong>{t.topicLabel || t.topic}</strong>
                        <span className="mono ticket-id">{t.ticketRef}</span>
                        <SupportStatusBadge status={t.status} />
                      </div>
                      <span className="faint small" title={dateTime(t.createdAt)}>
                        {ago(t.createdAt)}
                      </span>
                    </div>
                    <p className="enquiry-inline-msg">{t.customerMessage}</p>
                    {t.adminReply && (
                      <div className="support-reply">
                        <div className="support-reply-head">
                          <b>TranzLife Care · {t.repliedBy || 'Staff'}</b>
                          {t.repliedAt && <small className="faint">{dateTime(t.repliedAt)}</small>}
                        </div>
                        <p>{t.adminReply}</p>
                      </div>
                    )}
                    <div className="actions" style={{ marginTop: 10 }}>
                      <SupportActions ticket={{ ...t, customer: o.customer }} onDone={reloadFresh} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card">
            <h2>{plural(o.items.reduce((n, i) => n + i.qty, 0), 'item')}</h2>
            <table className="lines">
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <b>{i.name}</b>
                      <span className="sub">
                        {num(i.qty)} × {inr(i.price)}
                      </span>
                    </td>
                    <td className="right num">{inr(i.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="totals num">
              <div>
                <span>Items</span>
                <span>{inr(o.subtotal)}</span>
              </div>
              <div>
                <span>Delivery</span>
                <span>{o.shipping ? inr(o.shipping) : 'Free'}</span>
              </div>
              <div className="grand">
                <span>Total</span>
                <span>{inr(o.total)}</span>
              </div>
            </div>
          </section>

          <HistoryCard order={o} onUpdated={applyUpdate} />
        </div>

        <div className="stack">
          <section className="card">
            <h2>Customer</h2>
            <dl className="kv">
              <dt>Name</dt>
              <dd>{c.name}</dd>
              <dt>Mobile</dt>
              <dd>
                <a href={`tel:+91${c.phone}`}>+91 {c.phone}</a>
              </dd>
              <dt>Email</dt>
              <dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</dd>
              <dt>Account</dt>
              <dd>
                {o.customerId ? (
                  <AdminLink className="link" href={`#/customers/${o.customerId}`}>
                    {o.account ? `${plural(o.account.orders, 'order')} · ${inr(o.account.spent)} paid` : 'Open'}
                  </AdminLink>
                ) : (
                  'Guest order'
                )}
              </dd>
            </dl>
            <p>
              <a className="btn small" href={whatsappOrderUrl(o)} target="_blank" rel="noopener noreferrer">
                WhatsApp {c.name.split(' ')[0]} ↗
              </a>
            </p>
          </section>

          <section className="card">
            <h2>Delivery address</h2>
            <p className="muted">
              {c.name}
              <br />
              {c.address}
              <br />
              {c.city}, {c.state} {c.pincode}
              <br />+91 {c.phone}
            </p>
          </section>

          {o.trackingNo && (
            <section className="card">
              <h2>Shipment</h2>
              <dl className="kv">
                <dt>Courier</dt>
                <dd>{o.courier}</dd>
                <dt>Tracking</dt>
                <dd>
                  <span className="mono">{o.trackingNo}</span> <CopyButton value={o.trackingNo} />
                </dd>
              </dl>
            </section>
          )}

          <section className="card">
            <h2>Payment</h2>
            <dl className="kv">
              <dt>Status</dt>
              <dd>
                <PaymentBadge order={o} />
              </dd>
              {pay && (
                <>
                  <dt>Type</dt>
                  <dd>
                    {`${payTypeLabel(pay)}${
                      pay.via === 'test_card' || String(pay.id || '').startsWith('pay_TEST')
                        ? ' (Test)'
                        : pay.via === 'manual'
                          ? ' (Manual)'
                          : ` (${gatewayLabel(pay.gateway)})`
                    }`}
                  </dd>
                  {(pay.id || pay.reference) && (
                    <>
                      <dt>Payment ID</dt>
                      <dd>
                        <span className="mono">{pay.id || pay.reference}</span>{' '}
                        <CopyButton value={pay.id || pay.reference} />
                      </dd>
                    </>
                  )}
                  {pay.vpa && (
                    <>
                      <dt>From</dt>
                      <dd>{pay.vpa}</dd>
                    </>
                  )}
                </>
              )}
              {o.paidAt && (
                <>
                  <dt>Paid</dt>
                  <dd>{dateTime(o.paidAt)}</dd>
                </>
              )}
            </dl>
            {o.extraPayments.length > 0 && (
              <p className="note bad">
                {`Paid twice: ${o.extraPayments.map((p) => `${gatewayLabel(p.gateway)} payment ${p.id}`).join(', ')} paid ${inr(o.total)} again. Refund it from that gateway's dashboard.`}
              </p>
            )}
          </section>

          {(o.orderReview || reviews.length > 0) && (
            <section className="card">
              <h2>Customer reviews</h2>
              <div className="stack" style={{ gap: 12 }}>
                {o.orderReview && (
                  <div>
                    <p>
                      <b className="q-stars">{stars(o.orderReview.rating)}</b>{' '}
                      <small>Overall order ({o.orderReview.rating}/5)</small>
                      <span className="sub">{dateTime(o.orderReview.at)}</span>
                    </p>
                    {o.orderReview.comment && <p className="muted">{o.orderReview.comment}</p>}
                  </div>
                )}
                {reviews.map((r, idx) => (
                  <div
                    key={r.productId || idx}
                    style={o.orderReview || idx > 0 ? { paddingTop: 10, borderTop: '1px solid var(--line)' } : undefined}
                  >
                    <p>
                      <b>{itemBySlug.get(r.productId) || r.productId}</b>
                    </p>
                    <p>
                      <b className="q-stars">{stars(r.rating)}</b>{' '}
                      <small>
                        {r.rating}/5 · {dateTime(r.updatedAt || r.createdAt)}
                      </small>
                    </p>
                    {r.title && (
                      <p>
                        <b>{r.title}</b>
                      </p>
                    )}
                    {r.comment && <p className="muted">{r.comment}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Printable tax invoice / packing slip (visible on print via body.printing rule) */}
      <section className="invoice">
        <div className="inv-head">
          <div>
            <h1>TranzLife Biosciences</h1>
            <p>Tax invoice / packing slip</p>
          </div>
          <div>
            <p>
              <b>Order {o.ref}</b>
            </p>
            <p>Placed {date(o.createdAt)}</p>
            {o.paidAt && <p>Paid {date(o.paidAt)}</p>}
          </div>
        </div>

        <div className="inv-parties">
          <div>
            <b>Ship to</b>
            <p>
              {c.name}
              <br />
              {c.address}
              <br />
              {c.city}, {c.state} {c.pincode}
              <br />+91 {c.phone}
            </p>
          </div>
          <div>
            <b>Payment</b>
            <p>
              {PAYMENT[o.status]?.label || o.status}
              {o.payment && (
                <>
                  <br />
                  {payTypeLabel(o.payment)}
                </>
              )}
              {payRef && (
                <>
                  <br />
                  {payRef}
                </>
              )}
            </p>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th className="right">Qty</th>
              <th className="right">Price</th>
              <th className="right">Total</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id}>
                <td>{i.name}</td>
                <td className="right">{num(i.qty)}</td>
                <td className="right">{inr(i.price)}</td>
                <td className="right">{inr(i.total)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={3} className="right">
                Delivery
              </td>
              <td className="right">{o.shipping ? inr(o.shipping) : 'Free'}</td>
            </tr>
            <tr>
              <td colSpan={3} className="right">
                <b>Total (prices include taxes)</b>
              </td>
              <td className="right">
                <b>{inr(o.total)}</b>
              </td>
            </tr>
          </tbody>
        </table>
        <p>Thank you for shopping with TranzLife.</p>
      </section>
    </div>
  );
}
