'use client';
import { useEffect, useRef, useState } from 'react';
import { emailProblem, suggestEmail } from '../../utils/email-check.js';

const TOPICS = [
  'Product question',
  'Retail & distribution',
  'Corporate wellness',
  'Press'
];

// the three boxes beside the form: tapping one picks its topic in the form
const POINTS = [
  { title: 'Retail & distribution', text: 'Stock TranzLife in your pharmacy or wellness store.', topic: 'Retail & distribution', icon: 'M3 10h18M5 10v10h14V10M4 10l2-6h12l2 6M10 20v-5h4v5' },
  { title: 'Corporate wellness', text: 'Gift boxes and programmes for teams.', topic: 'Corporate wellness', icon: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-3-6-3-6 0M12 7c2-3 6-3 6 0' },
  { title: 'Product questions', text: 'Ingredients, dosage and allergens.', topic: 'Product question', icon: 'M5 19c8 0 14-6 14-14C11 5 5 11 5 19zM5 19l7-7' }
];

const HASH_TOPICS = {
  product: 'Product question',
  retail: 'Retail & distribution',
  corporate: 'Corporate wellness',
  press: 'Press'
};

function contactEndpoint() {
  const custom = process.env.NEXT_PUBLIC_CONTACT_ENDPOINT;
  if (custom) return custom;
  const api = String(process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
  if (!api) return '';
  return `${/\/api$/.test(api) ? api : `${api}/api`}/enquiries`;
}

const notConnectedMsg = (name) =>
  `Thanks, ${name}. Your message is ready for the TranzLife team. Connect this form to your inbox or CRM at launch.`;

// Home Contact section (#contact) with React validation, email typo suggestion, account prefill, and deep-link topic sync.
export default function ContactSection() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Product question');
  const [msg, setMsg] = useState('');
  const [hint, setHint] = useState({ message: '', suggestion: '' });
  const [status, setStatus] = useState({ text: '', warn: false, visible: false });
  const [sending, setSending] = useState(false);

  const emailRef = useRef(null);
  const typoSeenForRef = useRef('');
  const userRef = useRef(null);

  const applyPrefill = (forceName = false, forceEmail = false) => {
    const u = userRef.current;
    if (!u) return;
    if (u.name) setName((cur) => (forceName || !cur ? u.name : cur));
    const addr = u.email || u.loginEmail;
    if (addr) setEmail((cur) => (forceEmail || !cur ? addr : cur));
  };

  useEffect(() => {
    let active = true;

    import('../../features/account/account-state.js')
      .then(({ currentUser, ready, onUser }) => {
        if (!active) return;
        const syncUser = (u) => {
          userRef.current = u;
          applyPrefill(false, false);
        };
        const off = onUser(syncUser);
        ready.then(() => {
          if (active) syncUser(currentUser());
        });
        return off;
      })
      .catch(() => {});

    const syncTopicHash = () => {
      const m = /^#contact-([a-z]+)$/.exec(location.hash);
      if (m && HASH_TOPICS[m[1]]) setTopic(HASH_TOPICS[m[1]]);
    };
    syncTopicHash();
    window.addEventListener('hashchange', syncTopicHash);

    return () => {
      active = false;
      window.removeEventListener('hashchange', syncTopicHash);
    };
  }, []);

  const checkEmail = ({ submitting = false } = {}) => {
    const trimmed = email.trim();
    const problem = emailProblem(trimmed);
    if (problem) {
      setHint({ message: problem, suggestion: '' });
      return false;
    }
    const suggestion = suggestEmail(trimmed);
    if (suggestion && !(submitting && typoSeenForRef.current === trimmed)) {
      typoSeenForRef.current = trimmed;
      setHint({ message: 'Did you mean ', suggestion });
      return false;
    }
    setHint({ message: '', suggestion: '' });
    return true;
  };

  const resetFields = () => {
    const u = userRef.current;
    setName(u?.name || '');
    setEmail(u?.email || u?.loginEmail || '');
    setTopic('Product question');
    setMsg('');
    setHint({ message: '', suggestion: '' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMsg = msg.trim();

    if (!cleanName) {
      setStatus({ text: 'Please add your name.', warn: true, visible: true });
      return;
    }
    if (!checkEmail({ submitting: true })) {
      setStatus({ text: '', warn: false, visible: false });
      emailRef.current?.focus();
      return;
    }

    const endpoint = contactEndpoint();
    if (!endpoint) {
      setStatus({ text: notConnectedMsg(cleanName), warn: false, visible: true });
      resetFields();
      return;
    }

    setSending(true);
    setStatus({ text: 'Sending your message…', warn: false, visible: true });

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, email: cleanEmail, topic, msg: cleanMsg })
      });
      const data = await res.json().catch(() => null);
      if (data === null || res.status === 404 || res.status === 405) {
        setStatus({ text: notConnectedMsg(cleanName), warn: false, visible: true });
        resetFields();
        return;
      }
      if (!res.ok && data.field === 'email') {
        setHint({ message: data.error, suggestion: '' });
        setStatus({ text: '', warn: false, visible: false });
        emailRef.current?.focus();
        return;
      }
      if (!res.ok) {
        setStatus({
          text: data.error || 'Sorry, the message could not be sent. Please try again in a moment.',
          warn: true,
          visible: true
        });
        return;
      }
      setStatus({
        text: `Thanks, ${cleanName}. The TranzLife team endeavours to acknowledge enquiries within 48 hours.`,
        warn: false,
        visible: true
      });
      resetFields();
    } catch {
      setStatus({
        text: 'Sorry, the message could not be sent. Please try again in a moment.',
        warn: true,
        visible: true
      });
    } finally {
      setSending(false);
    }
  };

  const invalidEmail = Boolean(hint.message && !hint.suggestion);

  return (
    <section className="page" id="contact" data-theme="cream">
      <div className="band">
        <div className="wrap">
          <div className="contact-card">
            <div className="c-intro">
              <p className="eyebrow">Contact</p>
              <h2 className="h2 rv-words" style={{ marginTop: 14 }}>
                Let&apos;s talk <span className="lt">wellness.</span>
              </h2>
              <p className="sub" style={{ marginTop: 16 }}>
                Questions about ingredients, bulk orders or retail partnerships. The TranzLife team endeavours to
                acknowledge enquiries within 48 hours.
              </p>
              <p className="c-mail">
                Or write to us at <a href="mailto:info@tranzlife.in">info@tranzlife.in</a>
              </p>
              <div className="c-points">
                {POINTS.map((p) => (
                  <button
                    key={p.topic}
                    type="button"
                    className={topic === p.topic ? 'on' : undefined}
                    aria-pressed={topic === p.topic}
                    aria-controls="f-topic"
                    disabled={sending}
                    onClick={() => setTopic(p.topic)}
                  >
                    <span className="c-ic" aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d={p.icon} />
                      </svg>
                    </span>
                    <span className="c-txt">
                      <strong>{p.title}</strong>
                      <span>{p.text}</span>
                    </span>
                    <span className="c-tick" aria-hidden="true">
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2.5 6.2 5 8.5l4.5-5" />
                      </svg>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <form
              id="form"
              className={sending ? 'is-sending' : undefined}
              aria-busy={sending ? 'true' : 'false'}
              noValidate
              onSubmit={handleSubmit}
            >
              <div className="field">
                <label htmlFor="f-name">Name</label>
                <input
                  id="f-name"
                  name="name"
                  autoComplete="name"
                  required
                  placeholder="Your name"
                  value={name}
                  readOnly={sending}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="f-email">Email</label>
                <input
                  ref={emailRef}
                  id="f-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@company.com"
                  className={invalidEmail ? 'is-invalid' : undefined}
                  aria-describedby="f-email-hint"
                  aria-invalid={invalidEmail ? 'true' : 'false'}
                  value={email}
                  readOnly={sending}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (hint.message) setHint({ message: '', suggestion: '' });
                  }}
                  onBlur={() => {
                    if (email.trim()) checkEmail();
                  }}
                />
                <p className="field-hint" id="f-email-hint" aria-live="polite" hidden={!hint.message}>
                  {hint.message}
                  {hint.suggestion && (
                    <>
                      {' '}
                      <button
                        type="button"
                        onClick={() => {
                          setEmail(hint.suggestion);
                          setHint({ message: '', suggestion: '' });
                          emailRef.current?.focus();
                        }}
                      >
                        {hint.suggestion}
                      </button>
                      ?
                    </>
                  )}
                </p>
              </div>

              <div className="field full">
                <label htmlFor="f-topic">Topic</label>
                <select
                  id="f-topic"
                  name="topic"
                  value={topic}
                  disabled={sending}
                  onChange={(e) => setTopic(e.target.value)}
                >
                  {TOPICS.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="field full">
                <label htmlFor="f-msg">Message</label>
                <textarea
                  id="f-msg"
                  name="msg"
                  placeholder="How can we help?"
                  value={msg}
                  readOnly={sending}
                  onChange={(e) => setMsg(e.target.value)}
                />
              </div>

              <div className="field full">
                <button className="pill send" type="submit" disabled={sending}>
                  <i aria-hidden="true">↗</i>
                  <b>{sending ? 'Sending…' : 'Send message'}</b>
                </button>
              </div>

              <p
                className="form-ok"
                id="formOk"
                hidden={!status.visible}
                style={status.warn ? { color: 'var(--gold)' } : undefined}
              >
                {status.text}
              </p>
            </form>

            <p className="c-gst">
              GSTIN: <span>33AAMCT8943N1ZJ</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
