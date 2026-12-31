'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AcHead } from './AccountExtras.jsx';
import { ROUTES } from '../../utils/routes.js';
import { contactEndpoint } from '../../utils/contact-endpoint.js';
import { emailProblem } from '../../utils/email-check.js';

const PHONE = '9150394443';
const EMAIL = 'info@tranzlife.in';

const TOPICS = ['Order or delivery', 'Payment or refund', 'Product question', 'Something else'];

const WAYS = [
  {
    key: 'call',
    title: 'Call us',
    value: `+91 ${PHONE}`,
    href: `tel:+91${PHONE}`,
    icon: (
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
    )
  },
  {
    key: 'whatsapp',
    title: 'WhatsApp',
    value: 'Chat with us',
    href: `https://wa.me/91${PHONE}`,
    external: true,
    icon: (
      <>
        <path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3 3z" />
        <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z" />
      </>
    )
  },
  {
    key: 'email',
    title: 'Email',
    value: EMAIL,
    href: `mailto:${EMAIL}`,
    icon: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
      </>
    )
  }
];

// Account "Contact us" page: call / WhatsApp / email, a pointer to order help, and a message form prefilled from the account.
export default function ContactView({ user }) {
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || user?.loginEmail || '');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [msg, setMsg] = useState('');
  const [fieldErr, setFieldErr] = useState({});
  const [status, setStatus] = useState({ text: '', warn: false });
  const [busy, setBusy] = useState(false);

  // fill in the name and email once the account has loaded, without overwriting what was typed
  useEffect(() => {
    if (user?.name) setName((cur) => cur || user.name);
    const addr = user?.email || user?.loginEmail;
    if (addr) setEmail((cur) => cur || addr);
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMsg = msg.trim();
    setFieldErr({});
    setStatus({ text: '', warn: false });

    if (!cleanName) return setFieldErr({ name: 'Please add your name.' });
    const problem = emailProblem(cleanEmail);
    if (problem) return setFieldErr({ email: problem });
    if (!cleanMsg) return setFieldErr({ msg: 'Please write your message.' });

    const endpoint = contactEndpoint();
    if (!endpoint) {
      setStatus({ text: `Messages can't be sent right now. Please call or email us at ${EMAIL}.`, warn: true });
      return;
    }

    // the account's phone goes with the message so the team can call back
    const phoneLine = user?.phone ? `\n\nAccount phone: +91 ${user.phone}` : '';

    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, email: cleanEmail, topic, msg: cleanMsg + phoneLine })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok && data?.field && ['name', 'email'].includes(data.field)) {
        setFieldErr({ [data.field]: data.error });
        return;
      }
      if (!res.ok || data === null) {
        setStatus({ text: data?.error || 'Sorry, the message could not be sent. Please try again in a moment.', warn: true });
        return;
      }
      setStatus({ text: `Thanks, ${cleanName}. We aim to reply within 48 hours.`, warn: false });
      setMsg('');
    } catch {
      setStatus({ text: 'Sorry, the message could not be sent. Please try again in a moment.', warn: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AcHead icon="contact" title="Contact us" sub="We are here to help with orders and products." />

      <div className="ac-ways">
        {WAYS.map((w) => (
          <a
            key={w.key}
            className={`ac-card ac-way ${w.key}`}
            href={w.href}
            {...(w.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            <span className="ac-way-ic" aria-hidden="true">
              <svg viewBox="0 0 24 24">{w.icon}</svg>
            </span>
            <span className="ac-way-copy">
              <b>{w.title}</b>
              <small>{w.value}</small>
            </span>
          </a>
        ))}
      </div>

      <section className="ac-card ac-help-box">
        <div>
          <h2 className="ac-card-title">Problem with an order?</h2>
          <p>Open it in My Orders and tap Get help. Our team replies there, and you can follow it.</p>
        </div>
        <Link className="ac-btn sm" href={ROUTES.orders}>
          Go to My Orders
        </Link>
      </section>

      <form className="ac-card ac-form ac-contact-form" noValidate onSubmit={handleSubmit}>
        <h2 className="ac-card-title">Send us a message</h2>
        <div className="ac-grid">
          <div className="ac-field">
            <label htmlFor="ct-name">Your name</label>
            <input
              id="ct-name"
              autoComplete="name"
              maxLength={80}
              aria-invalid={fieldErr.name ? 'true' : undefined}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <small className="ac-ferr">{fieldErr.name || ''}</small>
          </div>
          <div className="ac-field">
            <label htmlFor="ct-email">Email for our reply</label>
            <input
              id="ct-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              aria-invalid={fieldErr.email ? 'true' : undefined}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <small className="ac-ferr">{fieldErr.email || ''}</small>
          </div>
          <div className="ac-field full">
            <label htmlFor="ct-topic">Topic</label>
            <select id="ct-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
              {TOPICS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="ac-field full">
            <label htmlFor="ct-msg">Message</label>
            <textarea
              id="ct-msg"
              rows={5}
              maxLength={1800}
              placeholder="How can we help?"
              aria-invalid={fieldErr.msg ? 'true' : undefined}
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
            />
            <small className="ac-ferr">{fieldErr.msg || ''}</small>
          </div>
        </div>

        {status.text && (
          <p className={status.warn ? 'ac-form-err' : 'ac-form-ok'} role="status">
            {status.text}
          </p>
        )}

        <button className="ac-btn" type="submit" disabled={busy || !msg.trim()} aria-busy={busy || undefined}>
          {busy ? 'Sending…' : 'Send message'}
        </button>
      </form>
    </>
  );
}
