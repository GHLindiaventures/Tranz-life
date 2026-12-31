'use client';
import { useEffect, useRef, useState } from 'react';
import { account } from '../../features/account/account-state.js';
import { dayDateTime } from '../../features/account/order-status.js';
import { SUPPORT_STATUS_LABELS, SUPPORT_TOPICS } from '../../utils/account.js';
import { HELP_SVG } from './AccountIcons.jsx';

const STATUS_TONE = { open: 'wait', replied: 'ok', resolved: 'done' };

function HelpStatusPill({ status }) {
  const tone = STATUS_TONE[status] || 'wait';
  const label = SUPPORT_STATUS_LABELS[status] || status;
  return (
    <span className={`ac-status-pill ${tone}`}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

// Per-order help banner & native modal dialog for raising and tracking support tickets.
export default function HelpSection({ order, onOrderUpdated }) {
  const tickets = order.supportTickets || [];
  const hasList = tickets.length > 0;
  const latest = tickets[0] || null;

  const [panelOpen, setPanelOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const dlgRef = useRef(null);
  const topicRef = useRef(null);
  const msgRef = useRef(null);

  useEffect(() => {
    setPanelOpen(false);
    setFormOpen(false);
    setTopic('');
    setMessage('');
    setErr('');
  }, [order.ref]);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (panelOpen && !dlg.open) dlg.showModal();
    else if (!panelOpen && dlg.open) dlg.close();
  }, [panelOpen]);

  const showForm = hasList ? formOpen : true;
  const intro = hasList
    ? 'Track replies from TranzLife Care or raise a new help request for this order.'
    : 'Ask our team about delivery, missing items, payment, or documents for this order.';

  const openFormModal = () => {
    setPanelOpen(true);
    setFormOpen(true);
    setErr('');
    setTimeout(() => topicRef.current?.focus(), 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = message.trim();
    setErr('');
    if (!topic) {
      setErr('Choose what you need help with.');
      topicRef.current?.focus();
      return;
    }
    if (cleaned.length < 8) {
      setErr('Tell us a little more about what happened (at least 8 characters).');
      msgRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const res = await account.requestOrderSupport(order.ref, { topic, message: cleaned });
      setPanelOpen(true);
      setFormOpen(false);
      setTopic('');
      setMessage('');
      await onOrderUpdated?.(res?.order || null);
    } catch (ex) {
      setErr(ex.message || 'Could not send your help request. Please try again.');
      if (ex.field === 'topic') topicRef.current?.focus();
      else msgRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`ac-card ac-help-order${hasList ? ' has-tickets' : ''}`}>
      <div className="ac-help-bar">
        <div className="ac-help-top">
          <div className="ac-help-summary">
            <span className="ac-help-title">
              {HELP_SVG} <b>Need help with this order?</b>
            </span>
            {hasList ? (
              <>
                <HelpStatusPill status={latest.status} />
                <span className="ac-help-meta">
                  {latest.ticketRef || latest.id} ·{' '}
                  {latest.adminReply ? 'Reply received' : `${tickets.length} request${tickets.length > 1 ? 's' : ''}`}
                </span>
              </>
            ) : (
              <span className="ac-help-meta">Delivery, items, payment or documents.</span>
            )}
          </div>
          <div className="ac-help-btns">
            {hasList && (
              <button
                className="ac-btn ghost sm"
                type="button"
                onClick={() => {
                  setPanelOpen(true);
                  setFormOpen(false);
                }}
              >
                View {tickets.length === 1 ? 'chat' : `${tickets.length} requests`}
              </button>
            )}
            <button className="ac-btn ghost sm ac-btn-outline-green" type="button" onClick={openFormModal}>
              {hasList ? 'New request' : 'Contact us'}
            </button>
          </div>
        </div>
      </div>

      <dialog
        ref={dlgRef}
        className="ac-dialog"
        aria-labelledby={`ac-help-dlg-title-${order.ref}`}
        onClick={(e) => {
          if (e.target === dlgRef.current) {
            setPanelOpen(false);
            setFormOpen(false);
          }
        }}
        onClose={() => {
          setPanelOpen(false);
          setFormOpen(false);
        }}
      >
        <div className="ac-dialog-card">
          <header className="ac-dialog-head">
            <div>
              <h2 className="ac-card-title ac-icon-head" id={`ac-help-dlg-title-${order.ref}`}>
                {HELP_SVG} Order help · {order.ref}
              </h2>
              <p className="ac-rev-intro">{intro}</p>
            </div>
            <button
              className="ac-dialog-close"
              type="button"
              aria-label="Close"
              onClick={() => {
                setPanelOpen(false);
                setFormOpen(false);
              }}
            >
              ×
            </button>
          </header>

          <div className="ac-dialog-body">
            {hasList && (
              <div className="ac-dialog-bar" hidden={showForm}>
                <button className="ac-btn ghost sm ac-btn-outline-green" type="button" onClick={openFormModal}>
                  + New help request
                </button>
              </div>
            )}

            <form className="ac-rev-form ac-ret-form" hidden={!showForm} noValidate onSubmit={handleSubmit}>
              <div className="ac-field">
                <label htmlFor={`acHelpTopic-${order.ref}`}>What do you need help with?</label>
                <select
                  ref={topicRef}
                  name="topic"
                  id={`acHelpTopic-${order.ref}`}
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                >
                  <option value="" disabled>
                    Choose a topic…
                  </option>
                  {SUPPORT_TOPICS.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ac-field">
                <label htmlFor={`acHelpMsg-${order.ref}`}>Tell us more</label>
                <textarea
                  ref={msgRef}
                  name="message"
                  id={`acHelpMsg-${order.ref}`}
                  rows={4}
                  maxLength={2000}
                  placeholder="Describe what happened with this order…"
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </div>

              <p className="ac-form-err" role="alert" hidden={!err}>
                {err}
              </p>

              <div className="ac-cancel-actions">
                <button className="ac-btn sm" type="submit" disabled={busy} aria-busy={busy || undefined}>
                  {busy ? 'Sending…' : 'Submit request'}
                </button>
                {hasList && (
                  <button
                    className="ac-btn ghost sm"
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setErr('');
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {hasList && (
              <div className="ac-ret-list">
                {tickets.map((t) => (
                  <article className="ac-ret-card ac-sup-card" key={t.id || t.ticketRef}>
                    <div className="ac-ret-card-top">
                      <div className="ac-order-id-wrap">
                        <b className="ac-order-id">{t.ticketRef || t.id}</b>
                        <span className="ac-tag">{t.topicLabel || t.topic}</span>
                        <small className="ac-order-time">Raised {dayDateTime(t.createdAt)}</small>
                      </div>
                      <HelpStatusPill status={t.status} />
                    </div>
                    <p className="ac-sup-msg">{t.customerMessage}</p>
                    {t.adminReply && (
                      <div className="ac-sup-reply">
                        <div className="ac-sup-reply-head">
                          <b>TranzLife Care</b>
                          {t.repliedAt && <small>{dayDateTime(t.repliedAt)}</small>}
                        </div>
                        <p>{t.adminReply}</p>
                      </div>
                    )}
                    {!t.adminReply && t.status === 'open' && (
                      <p className="ac-ret-meta">Waiting for our team to review and reply.</p>
                    )}
                    {!t.adminReply && t.status === 'resolved' && (
                      <p className="ac-ret-note ok">
                        Marked resolved{t.resolvedAt ? ` on ${dayDateTime(t.resolvedAt)}` : ''}.
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </dialog>
    </section>
  );
}
