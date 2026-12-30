'use client';
import SiteLink from '../ui/SiteLink.jsx';
import { useRef, useState } from 'react';
import { sendEscalation } from '../../features/chat/chat-helpers.js';

const DEFAULT_CONTACT = {
  phone: '9150394442',
  email: 'info@tranzlife.in'
};

const GENERIC_PREFILL_RE = /^(?:contact\s+support|contact\s+us|contact\s*(?:&|and)\s*grievance|contact\s+(?:details|info)|customer\s+care(?:\s+number)?|grievance|phone\s+number|contact\s+number|email\s+address|support\s+email|request\s+(?:a\s+)?callback|send\s+to\s+support|talk\s+to\s+(?:human|support|team))\??$/i;

const EMAIL_TOPICS = [
  { id: 'order', label: 'Order & delivery', topicLabel: 'Order & Delivery Help', template: 'Hi team, I need help with my order / delivery.' },
  { id: 'refund', label: 'Returns & refund', topicLabel: 'Returns & Refund Query', template: 'Hi team, I need help with a return or refund.' },
  { id: 'product', label: 'Product question', topicLabel: 'Product Enquiry', template: 'Hi team, I have a question about TranzLife products.' },
  { id: 'bulk', label: 'Bulk / retail', topicLabel: 'Bulk / Retail Enquiry', template: 'Hi team, I am interested in bulk / retail pricing.' },
  { id: 'other', label: 'Other', topicLabel: 'Website Chat Email', template: '' }
];

function OptionIcon({ kind }) {
  if (kind === 'call') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
      </svg>
    );
  }
  if (kind === 'email') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function ContactIdentityFields({
  hasOrders,
  recentOrderRefs,
  orderRef,
  onOrderChange,
  orderEmptyLabel,
  linked,
  name,
  onNameChange,
  email,
  onEmailChange,
  emailPlaceholder
}) {
  return (
    <>
      {hasOrders ? (
        <select
          className="tl-chat-support-in"
          aria-label="Link to order (optional)"
          value={orderRef}
          onChange={e => onOrderChange(e.target.value)}
        >
          <option value="">{orderEmptyLabel}</option>
          {recentOrderRefs.map(o => (
            <option key={o.ref} value={o.ref}>
              {`Order ${o.ref} (${String(o.deliveryStep || o.status || '').replace(/_/g, ' ')})`}
            </option>
          ))}
        </select>
      ) : null}

      <div className="tl-chat-support-row" hidden={linked}>
        <input
          type="text"
          className="tl-chat-support-in"
          placeholder="Your name"
          required={!linked}
          maxLength={80}
          value={name}
          onChange={e => onNameChange(e.target.value)}
        />
        <input
          type="email"
          className="tl-chat-support-in"
          placeholder={emailPlaceholder}
          required={!linked}
          maxLength={120}
          value={email}
          onChange={e => onEmailChange(e.target.value)}
        />
      </div>
    </>
  );
}

export default function ChatSupportCard({ offer, onSent }) {
  const initialTab = offer?.step === 'menu'
    ? ''
    : offer?.step === 'call'
      ? 'call'
      : offer?.step === 'email'
        ? 'email'
        : offer?.step === 'form' || (offer?.kind && offer.kind !== 'callback' && offer.kind !== 'grievance')
          ? 'form'
          : '';

  const rawPrefill = String(offer?.prefillMessage || '').trim();
  const safePrefill = GENERIC_PREFILL_RE.test(rawPrefill) ? '' : rawPrefill;

  const hasOrders = Boolean(offer?.signedIn && Array.isArray(offer.recentOrderRefs) && offer.recentOrderRefs.length);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [emailTopicId, setEmailTopicId] = useState(safePrefill ? 'other' : '');
  const [orderRef, setOrderRef] = useState('');
  const [name, setName] = useState(offer?.customerName || '');
  const [email, setEmail] = useState(offer?.customerEmail || '');
  const [phone, setPhone] = useState(offer?.customerPhone || '');
  const [message, setMessage] = useState(safePrefill);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedText, setSubmittedText] = useState(offer?.submittedText || '');
  const panelRef = useRef(null);

  if (!offer || typeof offer !== 'object') return null;

  const contact = { ...DEFAULT_CONTACT, ...(offer.contact || {}) };
  const linked = Boolean(orderRef);
  const selectedTopic = EMAIL_TOPICS.find(t => t.id === emailTopicId) || null;
  const isCallbackPreset = offer?.kind === 'callback' || offer?.kind === 'grievance';

  function selectTab(tab) {
    setError('');
    setActiveTab(prev => {
      const next = prev === tab ? '' : tab;
      if (next) {
        requestAnimationFrame(() => {
          panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
      }
      return next;
    });
  }

  function handleSelectEmailTopic(topic) {
    setError('');
    const prevTopic = EMAIL_TOPICS.find(t => t.id === emailTopicId);
    setEmailTopicId(topic.id);
    // Replace message only if untouched or still matching a previous quick preset template
    if (!message.trim() || (prevTopic && prevTopic.template === message.trim())) {
      setMessage(topic.template);
    }
    requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  async function handleSubmit(e, mode) {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const cleanMsg = message.trim();
    if (mode === 'email' && !emailTopicId) {
      setError('Pick a topic above or choose Other to write your message.');
      return;
    }
    if (cleanMsg.length < 8) {
      setError('Please write a brief message (at least 8 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const topicLabel = mode === 'email'
        ? (selectedTopic?.topicLabel || 'Website Chat Email')
        : (offer.topicLabel || 'Chat Callback Request');
      const out = await sendEscalation({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        orderRef,
        kind: offer.kind || 'callback',
        topicLabel,
        message: cleanMsg
      });
      const text = out.kind === 'support'
        ? `✓ Support ticket ${out.ticketRef} opened for order ${out.orderRef}. Follow replies inside My Orders.`
        : mode === 'email'
          ? `✓ Email sent to TranzLife Care (${contact.email}). A confirmation receipt has been sent to your email.`
          : '✓ Callback request sent to TranzLife Care. Our team will reach out shortly.';
      setSubmittedText(text);
      onSent?.(text);
    } catch (err) {
      setError(err?.message || 'Couldn’t send right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedText) {
    return (
      <div className="tl-chat-support">
        <div className="tl-chat-support-head">
          <b>{offer.title || 'Contact TranzLife Care'}</b>
          <span className="tl-chat-support-pill">Sent</span>
        </div>
        <p className="tl-chat-support-ok">{submittedText}</p>
      </div>
    );
  }

  const options = [
    { id: 'call', label: 'Call us', sub: 'Talk to our team now' },
    { id: 'email', label: 'Email us', sub: `Write to ${contact.email} from here` },
    { id: 'form', label: 'Request a callback', sub: 'We’ll call or reply to you' }
  ];

  return (
    <div className="tl-chat-support">
      <div className="tl-chat-support-head">
        <b>{isCallbackPreset ? 'Contact TranzLife Care' : (offer.title || 'Contact TranzLife Care')}</b>
        <span className="tl-chat-support-pill">
          {activeTab ? 'Selected' : 'Choose one'}
        </span>
      </div>

      <div className="tl-chat-menu">
        {options.map(opt => {
          const open = activeTab === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              className={`tl-chat-opt${open ? ' is-active' : ''}`}
              aria-expanded={open ? 'true' : 'false'}
              onClick={() => selectTab(opt.id)}
            >
              <span className="tl-chat-opt-ic" aria-hidden="true">
                <OptionIcon kind={opt.id} />
              </span>
              <span className="tl-chat-opt-copy">
                <b>{opt.label}</b>
                <small>{opt.sub}</small>
              </span>
              <span className="tl-chat-opt-go" aria-hidden="true">{open ? '⌄' : '›'}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'call' ? (
        <div ref={panelRef} className="tl-chat-support-panel">
          <dl className="tl-chat-detail">
            <div>
              <dt>Customer Care</dt>
              <dd>{contact.phone}</dd>
            </div>
          </dl>
          <div className="tl-chat-support-acts">
            <SiteLink href={`tel:+91${contact.phone}`} className="tl-chat-support-btn tl-chat-support-linkbtn">
              Call now
            </SiteLink>
            <button
              type="button"
              className="tl-chat-support-subbtn"
              onClick={() => setActiveTab('form')}
            >
              Prefer we call you? Request a callback
            </button>
          </div>
        </div>
      ) : null}

      {activeTab === 'email' ? (
        <form ref={panelRef} className="tl-chat-support-panel" onSubmit={e => handleSubmit(e, 'email')}>
          <div className="tl-chat-topic-head">
            <span>Select a topic or pick Other to send mail to <b>{contact.email}</b></span>
          </div>
          <div className="tl-chat-topics">
            {EMAIL_TOPICS.map(topic => (
              <button
                key={topic.id}
                type="button"
                className={`tl-chat-topic${emailTopicId === topic.id ? ' is-selected' : ''}`}
                aria-pressed={emailTopicId === topic.id ? 'true' : 'false'}
                onClick={() => handleSelectEmailTopic(topic)}
              >
                {topic.label}
              </button>
            ))}
          </div>

          {emailTopicId ? (
            <>
              <ContactIdentityFields
                hasOrders={hasOrders}
                recentOrderRefs={offer.recentOrderRefs}
                orderRef={orderRef}
                onOrderChange={setOrderRef}
                orderEmptyLabel="General email enquiry"
                linked={linked}
                name={name}
                onNameChange={setName}
                email={email}
                onEmailChange={setEmail}
                emailPlaceholder="Your email"
              />

              <textarea
                className="tl-chat-support-in tl-chat-support-msg"
                rows={2}
                required
                maxLength={1500}
                placeholder={emailTopicId === 'other'
                  ? `Write your message to ${contact.email}…`
                  : 'Edit message or add your order details…'}
                value={message}
                onChange={e => setMessage(e.target.value)}
              />

              <small className="tl-chat-support-err" hidden={!error}>{error}</small>

              <button type="submit" className="tl-chat-support-btn" disabled={submitting}>
                {submitting ? 'Sending email…' : 'Send email'}
              </button>
            </>
          ) : null}

          <div className="tl-chat-support-alt">
            <a href={`mailto:${contact.email}`}>Open email app</a>
            <span aria-hidden="true">·</span>
            <SiteLink href="/#contact" target="_blank" rel="noopener">Open contact form</SiteLink>
          </div>
        </form>
      ) : null}

      {activeTab === 'form' ? (
        <form ref={panelRef} className="tl-chat-support-panel" onSubmit={e => handleSubmit(e, 'callback')}>
          <ContactIdentityFields
            hasOrders={hasOrders}
            recentOrderRefs={offer.recentOrderRefs}
            orderRef={orderRef}
            onOrderChange={setOrderRef}
            orderEmptyLabel="General enquiry / callback"
            linked={linked}
            name={name}
            onNameChange={setName}
            email={email}
            onEmailChange={setEmail}
            emailPlaceholder="Email address"
          />

          <input
            type="tel"
            className="tl-chat-support-in"
            placeholder="Phone number for callback"
            required={!linked}
            maxLength={20}
            value={phone}
            onChange={e => setPhone(e.target.value)}
          />

          <textarea
            className="tl-chat-support-in tl-chat-support-msg"
            rows={2}
            required
            maxLength={1500}
            placeholder="Brief details so our team can help…"
            value={message}
            onChange={e => setMessage(e.target.value)}
          />

          <small className="tl-chat-support-err" hidden={!error}>{error}</small>

          <button type="submit" className="tl-chat-support-btn" disabled={submitting}>
            {submitting
              ? 'Sending…'
              : (linked ? 'Get help with this order' : 'Request a callback')}
          </button>
        </form>
      ) : null}
    </div>
  );
}
