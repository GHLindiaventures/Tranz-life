'use client';
import Link from 'next/link';
import { ROUTES } from '../../utils/routes.js';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { toast } from '../ui/toast.js';
import { account } from '../../features/account/account-state.js';
import { dayDateTime, dayTime } from '../../features/account/order-status.js';
import { calcReturnRefund, RETURN_REASONS } from '../../utils/account.js';
import { inr } from '../../utils/format.js';
import { COPY_SM_SVG, ProductThumb, RETURN_CHECK_SVG, RETURN_SVG } from './AccountIcons.jsx';

const FILLER = new Set([
  'completed',
  'complete',
  'done',
  'ok',
  'okay',
  'approved',
  'refunded',
  'refund',
  'returned',
  'yes',
  'na',
  'n/a',
  '-',
  '.'
]);

const canCancelReturn = (r) => ['requested', 'approved'].includes(r.status) && !r.refundedAt;

const meaningful = (text) => {
  const t = String(text || '').trim();
  return t && !FILLER.has(t.toLowerCase()) ? t : '';
};

export function returnTotals(o) {
  const list = (o.returns || []).filter((r) => r.type === 'return' && !['rejected', 'cancelled'].includes(r.status));
  const sum = (rows) => rows.reduce((s, r) => s + Number(r.refundAmount || 0), 0);
  return {
    refunded: sum(list.filter((r) => Boolean(r.refundedAt))),
    processing: sum(list.filter((r) => !r.refundedAt && r.status === 'completed')),
    approved: sum(list.filter((r) => !r.refundedAt && r.status === 'approved')),
    requested: sum(list.filter((r) => !r.refundedAt && r.status === 'requested'))
  };
}

export function itemReturnBadgeMeta(r) {
  if (r.type === 'replacement') {
    const map = {
      completed: ['done', '↻ Replaced'],
      shipped: ['ok', '↻ Replacement shipped'],
      approved: ['ok', '↻ Replacement approved'],
      requested: ['wait', '↻ Replacement requested'],
      cancelled: ['', '↻ Replacement cancelled'],
      rejected: ['bad', '↻ Replacement not approved']
    };
    return map[r.status] || ['ok', '↻ Replacement'];
  }
  if (r.refundedAt) return ['done', `↩ Refunded ${inr(r.refundAmount)}`];
  if (r.status === 'completed') return ['wait', `↩ Returned · Refund of ${inr(r.refundAmount)} initiated`];
  if (r.status === 'approved') return ['wait', '↩ Return approved · Item to be picked up'];
  if (r.status === 'requested') return ['wait', '↩ Return requested'];
  if (r.status === 'cancelled') return ['', '↩ Return cancelled'];
  return ['bad', '↩ Return not approved'];
}

function returnSteps(r) {
  if (r.status === 'rejected' || r.status === 'cancelled') {
    return [
      {
        label: r.type === 'replacement' ? 'Replacement requested' : 'Return requested',
        done: true,
        bad: false,
        current: false,
        at: r.createdAt
      },
      {
        label: r.status === 'cancelled' ? 'Cancelled by you' : 'Not approved',
        done: false,
        bad: true,
        current: true,
        at: r.decidedAt || r.updatedAt
      }
    ];
  }
  if (r.type === 'replacement') {
    const steps = [
      { label: 'Requested', done: true, at: r.createdAt },
      { label: 'Approved', done: ['approved', 'shipped', 'completed'].includes(r.status), at: r.decidedAt },
      { label: 'Shipped', done: ['shipped', 'completed'].includes(r.status), at: r.shippedAt },
      { label: 'Delivered', done: r.status === 'completed', at: r.completedAt }
    ];
    const currentIdx = r.status === 'completed' ? 3 : r.status === 'shipped' ? 2 : r.status === 'approved' ? 1 : 0;
    return steps.map((s, i) => ({ ...s, bad: false, current: i === currentIdx }));
  }
  const steps = [
    { label: 'Return requested', done: true, at: r.createdAt },
    { label: 'Approved', done: r.status !== 'requested', at: r.decidedAt },
    { label: 'Returned', done: r.status === 'completed' || Boolean(r.completedAt), at: r.completedAt },
    { label: 'Refund completed', done: Boolean(r.refundedAt), at: r.refundedAt }
  ];
  const currentIdx = r.refundedAt ? 3 : r.status === 'completed' ? 2 : r.status === 'approved' ? 1 : 0;
  return steps.map((s, i) => ({ ...s, bad: false, current: i === currentIdx }));
}

export function ReturnDetailBody({ orderRefCode, req: r, onCopy, onOrderUpdated }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelErr, setCancelErr] = useState('');

  const steps = returnSteps(r);
  const refCode = meaningful(r.refundRef);
  const reqId = r.reqRef || r.id;
  const reqKind = r.type === 'replacement' ? 'replacement' : 'return';

  const doCancelReturn = async () => {
    if (cancelling) return;
    setCancelErr('');
    setCancelling(true);
    try {
      const res = await account.cancelOrderReturn(orderRefCode, reqId);
      const kind = res?.request?.type === 'replacement' ? 'Replacement' : 'Return';
      toast(`${kind} request cancelled.`);
      await onOrderUpdated?.(res?.order || null);
    } catch (ex) {
      setCancelErr(ex.message);
      setCancelling(false);
    }
  };

  return (
    <>
      <ol className={`ac-track ac-ret-track steps-${steps.length}`} aria-label="Return progress">
        {steps.map((s, idx) => (
          <li
            key={idx}
            className={`${s.done ? 'done' : s.bad ? 'bad' : ''}${s.current ? ' current' : ''}`}
          >
            <i aria-hidden="true">{s.done ? RETURN_CHECK_SVG : s.bad ? '×' : ''}</i>
            <b>{s.label}</b>
            <small>{dayTime(s.at)}</small>
          </li>
        ))}
      </ol>

      <p className="ac-ret-meta">
        <b>Reason:</b> {r.reasonLabel || r.reason}
        {r.customerNote ? ` — ${r.customerNote}` : ''}
      </p>

      {r.status === 'rejected' && r.adminNote && (
        <p className="ac-ret-note bad">
          <b>Not approved:</b> {r.adminNote}
        </p>
      )}

      {r.type === 'replacement' && r.trackingNo && (
        <div className="ac-ship">
          <span className="ac-ship-copy">
            Replacement shipped via <b>{r.courier}</b> · <b>{r.trackingNo}</b>
          </span>
          <button
            className="ac-copy"
            type="button"
            aria-label="Copy replacement tracking"
            onClick={() => onCopy(r.trackingNo, 'Tracking copied')}
          >
            {COPY_SM_SVG} Copy
          </button>
        </div>
      )}

      {r.type === 'return' && !['rejected', 'cancelled'].includes(r.status) && (
        r.refundedAt ? (
          <p className="ac-ret-note ok">
            Refund of <b>{inr(r.refundAmount)}</b> credited to your original payment method on{' '}
            {dayDateTime(r.refundedAt)}.{refCode ? ` Refund reference: ${refCode}.` : ''}
          </p>
        ) : r.status === 'completed' ? (
          <p className="ac-ret-note">
            We received the item. Refund of <b>{inr(r.refundAmount)}</b> is initiated within 3–5 business days after
            approval to your original payment method (bank credit depends on your payment provider).
          </p>
        ) : r.status === 'approved' ? (
          <p className="ac-ret-note">
            Your return is approved. Refund of <b>{inr(r.refundAmount)}</b> is initiated within 3–5 business days after
            we receive and verify the item.
          </p>
        ) : (
          <p className="ac-ret-note">
            Refund amount: <b>{inr(r.refundAmount)}</b>, initiated within 3–5 business days after return approval and
            item verification.
          </p>
        )
      )}

      {canCancelReturn(r) && (
        <div className="ac-ret-cancel-wrap">
          {!confirmOpen ? (
            <button
              className="ac-btn danger-ghost sm"
              type="button"
              onClick={() => {
                setConfirmOpen(true);
                setCancelErr('');
              }}
            >
              Cancel {reqKind} request
            </button>
          ) : (
            <div className="ac-ret-cancel-confirm">
              <span>Cancel this {reqKind} request?</span>
              <div className="ac-cancel-actions">
                <button className="ac-btn danger sm" type="button" disabled={cancelling} aria-busy={cancelling || undefined} onClick={doCancelReturn}>
                  {cancelling ? 'Cancelling…' : 'Yes, cancel'}
                </button>
                <button
                  className="ac-btn ghost sm"
                  type="button"
                  onClick={() => {
                    setConfirmOpen(false);
                    setCancelErr('');
                  }}
                >
                  Keep request
                </button>
              </div>
            </div>
          )}
          <p className="ac-form-err" role="alert" hidden={!cancelErr}>
            {cancelErr}
          </p>
        </div>
      )}
    </>
  );
}

// Modal dialog for filing a new return / replacement request against eligible delivered items.
const ReturnModal = forwardRef(function ReturnModal({ order, onOrderUpdated }, ref) {
  const [open, setOpen] = useState(false);
  const [reqType, setReqType] = useState('return');
  const [selected, setSelected] = useState({}); // id -> { checked, qty }
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const dlgRef = useRef(null);
  const reasonRef = useRef(null);

  const returnable = (order.returnableItems || []).filter((i) => i.remainingQty > 0);
  const canReturn = Boolean(order.canReturn && returnable.length);

  const resetForm = (preselectId = null) => {
    const autoCheck = !preselectId && returnable.length === 1;
    const next = {};
    for (const i of returnable) {
      next[i.id] = { checked: preselectId ? i.id === preselectId : autoCheck, qty: 1 };
    }
    setSelected(next);
    setReqType('return');
    setReason('');
    setNote('');
    setErr('');
    setBusy(false);
  };

  useEffect(() => {
    setOpen(false);
  }, [order.ref]);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  useImperativeHandle(ref, () => ({
    openForItem(productId = null) {
      resetForm(productId);
      setOpen(true);
    }
  }));

  const pickedItems = returnable
    .filter((i) => selected[i.id]?.checked)
    .map((i) => ({ id: i.id, productId: i.id, name: i.name, price: i.price, qty: Number(selected[i.id]?.qty || 1) }));

  const estRefund =
    reqType === 'return' && pickedItems.length > 0
      ? calcReturnRefund({ order, requestedItems: pickedItems, existingReturns: order.returns || [] })
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!pickedItems.length) {
      setErr('Select at least one item to return or replace.');
      return;
    }
    if (!reason) {
      setErr('Choose a reason for your request.');
      reasonRef.current?.focus();
      return;
    }
    setErr('');
    setBusy(true);
    try {
      const res = await account.requestOrderReturn(order.ref, {
        type: reqType,
        reason,
        note,
        items: pickedItems.map(({ productId, qty }) => ({ productId, qty }))
      });
      setOpen(false);
      toast(reqType === 'replacement' ? 'Replacement request submitted.' : 'Return request submitted.');
      await onOrderUpdated?.(res?.order || null);
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };

  return (
    <div>
      <dialog
        ref={dlgRef}
        className="ac-dialog"
        aria-labelledby={`ac-ret-dlg-title-${order.ref}`}
        onClick={(e) => {
          if (e.target === dlgRef.current) setOpen(false);
        }}
        onClose={() => setOpen(false)}
      >
        <div className="ac-dialog-card">
          <header className="ac-dialog-head">
            <div>
              <h2 className="ac-card-title ac-icon-head" id={`ac-ret-dlg-title-${order.ref}`}>
                {RETURN_SVG} Request Return or Replacement
              </h2>
              <p className="ac-rev-intro">
                {canReturn ? `Eligible until ${dayDateTime(order.returnDeadline)} (48 hours from delivery).` : ''}
              </p>
            </div>
            <button className="ac-dialog-close" type="button" aria-label="Close" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>

          <div className="ac-dialog-body">
            {canReturn && (
              <form className="ac-rev-form ac-ret-form" noValidate onSubmit={handleSubmit}>
                <div className="ac-field">
                  <label>What would you like to do?</label>
                  <div className="ac-tabs" role="radiogroup" aria-label="Request type">
                    <button
                      className="ac-tab"
                      type="button"
                      role="radio"
                      aria-checked={reqType === 'return'}
                      aria-pressed={reqType === 'return'}
                      onClick={() => setReqType('return')}
                    >
                      Return &amp; refund
                    </button>
                    <button
                      className="ac-tab"
                      type="button"
                      role="radio"
                      aria-checked={reqType === 'replacement'}
                      aria-pressed={reqType === 'replacement'}
                      onClick={() => setReqType('replacement')}
                    >
                      Replacement
                    </button>
                  </div>
                </div>

                <div className="ac-field">
                  <label>Select items &amp; quantities</label>
                  <div className="ac-ret-picklist">
                    {returnable.map((i) => {
                      const entry = selected[i.id] || { checked: false, qty: 1 };
                      return (
                        <label className="ac-ret-pick" key={i.id}>
                          <input
                            type="checkbox"
                            name="pick"
                            checked={entry.checked}
                            onChange={(e) => {
                              setSelected((prev) => ({
                                ...prev,
                                [i.id]: { checked: e.target.checked, qty: prev[i.id]?.qty || 1 }
                              }));
                              setErr('');
                            }}
                          />
                          <ProductThumb id={i.id} />
                          <span className="ac-ret-pick-info">
                            <b>{i.name}</b>
                            <small>
                              {inr(i.price)} each · Up to {i.remainingQty}
                            </small>
                          </span>
                          <select
                            className="ac-ret-qty"
                            aria-label={`Quantity for ${i.name}`}
                            value={entry.qty}
                            onChange={(e) => {
                              const qty = Number(e.target.value);
                              setSelected((prev) => ({ ...prev, [i.id]: { checked: true, qty } }));
                              setErr('');
                            }}
                          >
                            {Array.from({ length: i.remainingQty }, (_, idx) => (
                              <option key={idx + 1} value={idx + 1}>
                                {idx + 1}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="ac-field">
                  <label htmlFor="ret-reason">Reason</label>
                  <select
                    ref={reasonRef}
                    id="ret-reason"
                    name="reason"
                    required
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setErr('');
                    }}
                  >
                    <option value="">Choose a reason</option>
                    {RETURN_REASONS.map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ac-field">
                  <label htmlFor="ret-note">
                    Details <small>(optional)</small>
                  </label>
                  <textarea
                    id="ret-note"
                    name="note"
                    maxLength={500}
                    rows={3}
                    placeholder="Tell us what went wrong with the item(s)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>

                <p className="ac-ret-meta">
                  Return and replacement requests must be made within <b>48 hours</b> of delivery. Opened, used, or
                  tampered consumables do not qualify for change-of-mind returns. Please email photos/supporting evidence
                  to <a href="mailto:info@tranzlife.in">info@tranzlife.in</a> with your order ID. See{' '}
                  <Link href={ROUTES.policy('shipping')} target="_blank" rel="noopener">
                    Shipping
                  </Link>{' '}
                  &amp;{' '}
                  <Link href={ROUTES.policy('refunds')} target="_blank" rel="noopener">
                    Cancellation &amp; Refunds
                  </Link>
                  .
                </p>

                <p className="ac-ret-est" hidden={estRefund === null}>
                  {estRefund !== null && (
                    <>
                      Estimated refund after the item is returned: <b>{inr(estRefund)}</b>
                      <br />
                      <small>Refund covers the item price only. Delivery charges are not refunded.</small>
                    </>
                  )}
                </p>

                <p className="ac-form-err" role="alert" hidden={!err}>
                  {err}
                </p>

                <div className="ac-cancel-actions">
                  <button className="ac-btn sm" type="submit" disabled={busy} aria-busy={busy || undefined}>
                    {busy ? 'Submitting…' : 'Submit request'}
                  </button>
                  <button
                    className="ac-btn ghost sm"
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setErr('');
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
});

export default ReturnModal;
