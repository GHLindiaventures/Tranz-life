'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { state } from '../../site/state.js';
import { toast } from '../ui/toast.js';
import { account, emailLogin, setUser } from '../../features/account/account-state.js';
import {
  getLoginServerSnapshot,
  getLoginSnapshot,
  resolveLoginPrompt,
  subscribeLogin
} from '../../features/account/login-dialog.js';
import { emailProblem } from '../../utils/email-check.js';
import { normalisePhone, validEmail } from '../../utils/payment.js';
import { reduce } from '../../utils/media.js';
import EmailVerifyBox from './EmailVerifyBox.jsx';

const DEFAULT_REASON = 'Get to your orders, saved addresses and a faster checkout.';
const HELP = {
  phone: "We'll text you a 6-digit code. New here? The same code creates your account.",
  email: "We'll email you a 6-digit code. New here? The same code creates your account."
};
const spaced = (phone) => `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;

// Passwordless OTP login modal (SMS or email -> 6-digit verification -> name & optional email verify).
export default function LoginDialog() {
  const snap = useSyncExternalStore(subscribeLogin, getLoginSnapshot, getLoginServerSnapshot);

  const [mountHidden, setMountHidden] = useState(true);
  const [openClass, setOpenClass] = useState(false);

  const [step, setStep] = useState('start'); // start | sending | code | name | mail
  const [method, setMethod] = useState('phone');
  const [supportsEmailLogin, setSupportsEmailLogin] = useState(false);

  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [contactEmailInput, setContactEmailInput] = useState('');

  const [loginTarget, setLoginTarget] = useState(null); // { phone } | { email }
  const [sentToDisplay, setSentToDisplay] = useState('');
  const [dispatchKind, setDispatchKind] = useState('phone');
  const [dispatchPhase, setDispatchPhase] = useState('sending'); // sending | delivered
  const [testCode, setTestCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [otpRun, setOtpRun] = useState(0);
  const [otpShake, setOtpShake] = useState(0);
  const [authedUser, setAuthedUser] = useState(null);
  const [mailSent, setMailSent] = useState(null);
  const [pendingMail, setPendingMail] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const boxRef = useRef(null);
  const phoneRef = useRef(null);
  const mailLoginRef = useRef(null);
  const codeRef = useRef(null);
  const nameRef = useRef(null);
  const contactEmailRef = useRef(null);
  const lastFocusRef = useRef(null);
  const closeTimerRef = useRef(0);
  const dispatchTimerRef = useRef(0);
  const dispatchSeqRef = useRef(0);
  const rafRef = useRef(0);

  const focusStepInput = useCallback(
    (targetStep, targetMethod = method) => {
      setTimeout(() => {
        if (targetStep === 'start') {
          (targetMethod === 'phone' ? phoneRef.current : mailLoginRef.current)?.focus();
        } else if (targetStep === 'code') {
          codeRef.current?.focus();
        } else if (targetStep === 'name') {
          nameRef.current?.focus();
        }
      }, 30);
    },
    [method]
  );

  // Handle opening when openLogin() starts a session.
  useEffect(() => {
    if (!snap.isOpen) return;

    clearTimeout(closeTimerRef.current);
    clearTimeout(dispatchTimerRef.current);
    dispatchSeqRef.current += 1;
    cancelAnimationFrame(rafRef.current);

    setSupportsEmailLogin(emailLogin());
    setPhoneInput('');
    setEmailInput('');
    setCodeInput('');
    setNameInput('');
    setContactEmailInput('');
    setLoginTarget(null);
    setSentToDisplay('');
    setDispatchKind('phone');
    setDispatchPhase('sending');
    setTestCode('');
    setCountdown(0);
    setOtpRun(0);
    setOtpShake(0);
    setAuthedUser(null);
    setMailSent(null);
    setPendingMail('');
    setError('');
    setBusy(false);
    setMethod('phone');
    setStep('start');

    lastFocusRef.current = document.activeElement;
    setMountHidden(false);
    document.documentElement.classList.add('lg-open');
    rafRef.current = requestAnimationFrame(() => setOpenClass(true));
    state.lenis?.stop();
    focusStepInput('start', 'phone');

    return () => {
      clearTimeout(closeTimerRef.current);
      clearTimeout(dispatchTimerRef.current);
      dispatchSeqRef.current += 1;
      cancelAnimationFrame(rafRef.current);
    };
  }, [snap.isOpen, snap.sessionId, focusStepInput]);

  // Countdown tick for SMS / login email OTP resend.
  useEffect(() => {
    if (!snap.isOpen || countdown <= 0) return;
    const t = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [snap.isOpen, countdown]);

  const closeDialog = useCallback(
    (result = null) => {
      if (mountHidden && !snap.isOpen) return;
      clearTimeout(dispatchTimerRef.current);
      dispatchSeqRef.current += 1;
      setOpenClass(false);
      document.documentElement.classList.remove('lg-open');
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => setMountHidden(true), 300);
      state.lenis?.start();
      if (lastFocusRef.current && document.contains(lastFocusRef.current)) {
        lastFocusRef.current.focus();
      }
      resolveLoginPrompt(result);
      if (result) document.dispatchEvent(new CustomEvent('tl:login-done'));
    },
    [mountHidden, snap.isOpen]
  );

  const finish = useCallback(
    (message, userObj) => {
      if (message) toast(message);
      closeDialog(userObj);
    },
    [closeDialog]
  );

  const switchMethod = (next) => {
    setMethod(next);
    setError('');
    focusStepInput('start', next);
  };

  const requestCode = async (e, overrideLogin = null) => {
    e?.preventDefault();
    if (busy) return;
    const returnStep = step === 'code' ? 'code' : 'start';
    const ask = overrideLogin ?? loginTarget ?? (method === 'email' ? { email: emailInput } : { phone: phoneInput });
    let targetKind = 'phone';
    let targetDisplay = '';
    if (ask.email != null) {
      const cleanEmail = String(ask.email).trim().toLowerCase();
      if (!validEmail(cleanEmail)) {
        setError('Enter a valid email address, like you@example.com.');
        mailLoginRef.current?.focus();
        return;
      }
      targetKind = 'email';
      targetDisplay = cleanEmail;
    } else {
      const cleanPhone = normalisePhone(ask.phone);
      if (!cleanPhone) {
        setError('Enter a 10-digit Indian mobile number.');
        phoneRef.current?.focus();
        return;
      }
      targetKind = 'phone';
      targetDisplay = spaced(cleanPhone);
    }

    const seq = ++dispatchSeqRef.current;
    clearTimeout(dispatchTimerRef.current);
    setBusy(true);
    setError('');
    setSentToDisplay(targetDisplay);
    setDispatchKind(targetKind);
    setDispatchPhase('sending');
    setStep('sending');
    try {
      const [r] = await Promise.all([
        account.requestCode(ask),
        new Promise((resolve) => {
          dispatchTimerRef.current = setTimeout(resolve, reduce ? 0 : 920);
        })
      ]);
      if (dispatchSeqRef.current !== seq) return;

      const nextTarget = r.kind === 'email' ? { email: r.to } : { phone: r.to };
      setLoginTarget(nextTarget);
      setSentToDisplay(r.kind === 'email' ? r.to : spaced(r.to));
      setTestCode(r.testCode || '');
      setCodeInput('');
      setCountdown(r.resendIn || 30);

      if (!reduce) {
        setDispatchPhase('delivered');
        await new Promise((resolve) => {
          dispatchTimerRef.current = setTimeout(resolve, 580);
        });
        if (dispatchSeqRef.current !== seq) return;
      }

      setStep('code');
      setOtpRun((n) => n + 1);
      setOtpShake(0);
      focusStepInput('code');
    } catch (err) {
      if (dispatchSeqRef.current !== seq) return;
      clearTimeout(dispatchTimerRef.current);
      setStep(returnStep);
      setError(err.message);
      if (returnStep === 'start') focusStepInput('start', targetKind);
      else codeRef.current?.focus();
    } finally {
      if (dispatchSeqRef.current === seq) setBusy(false);
    }
  };

  const verifyCode = async (e, overrideCode = null) => {
    e?.preventDefault();
    if (busy) return;
    const val = overrideCode ?? codeInput;
    if (val.length < 6) {
      setError('Enter all 6 digits of the code.');
      setOtpShake((n) => n + 1);
      codeRef.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await account.verifyCode(loginTarget, val);
      const u = setUser(r.user);
      setAuthedUser(u);
      if (u.name) {
        finish(`Welcome back, ${u.name.split(' ')[0]}`, u);
        return;
      }
      setStep('name');
      focusStepInput('name');
    } catch (err) {
      setError(err.message);
      setOtpShake((n) => n + 1);
      setCodeInput('');
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const saveName = async (e) => {
    e.preventDefault();
    if (busy || !authedUser) return;
    const email = authedUser.loginEmail ? '' : contactEmailInput.trim().toLowerCase();
    const prob = email && emailProblem(email);
    if (prob) {
      setError(prob);
      contactEmailRef.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const u = setUser(
        await account.saveProfile({ name: nameInput, email: authedUser.email, gender: authedUser.gender })
      );
      setAuthedUser(u);
      const welcome = `Welcome, ${u.name.split(' ')[0]}`;
      if (!email || (email === u.email && u.emailVerified)) {
        finish(welcome, u);
        return;
      }
      const sent = await account.sendEmailCode(email);
      setPendingMail(email);
      setMailSent(sent);
      setStep('mail');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      closeDialog(null);
      return;
    }
    if (e.key !== 'Tab' || !boxRef.current) return;
    const items = Array.from(boxRef.current.querySelectorAll('button, input')).filter(
      (el) => !el.disabled && el.offsetParent
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      ref={boxRef}
      className={`lg${openClass ? ' open' : ''}`}
      hidden={mountHidden}
      onKeyDown={handleKeyDown}
    >
      <div className="lg-scrim" onClick={() => closeDialog(null)} />
      <div className="lg-panel" role="dialog" aria-modal="true" aria-labelledby="lgTitle" data-lenis-prevent>
        <button className="lg-x" type="button" aria-label="Close login" onClick={() => closeDialog(null)}>
          ×
        </button>

        <aside className="lg-side">
          <h3 id="lgTitle">Login</h3>
          <p>{snap.reason || DEFAULT_REASON}</p>
          <ul className="lg-perks">
            <li>Track every order, step by step</li>
            <li>Saved delivery addresses</li>
            <li>{supportsEmailLogin ? 'No password: a code by SMS or email' : 'No password: a code by SMS'}</li>
          </ul>
        </aside>

        <div className="lg-main">
          <form className="lg-step" data-step="start" hidden={step !== 'start'} noValidate onSubmit={(e) => requestCode(e)}>
            <div className="lg-by" data-by="phone" hidden={method !== 'phone'}>
              <label className="lg-label" htmlFor="lg-phone">
                Mobile number
              </label>
              <div className={`lg-phone${busy ? ' is-busy' : ''}`}>
                <span aria-hidden="true">+91</span>
                <input
                  ref={phoneRef}
                  id="lg-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={14}
                  placeholder="98765 43210"
                  aria-describedby="lg-help"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                />
              </div>
            </div>

            <div className="lg-by" data-by="email" hidden={method !== 'email'}>
              <label className="lg-label" htmlFor="lg-mail">
                Email address
              </label>
              <input
                ref={mailLoginRef}
                id="lg-mail"
                className="lg-input"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={120}
                placeholder="you@example.com"
                aria-describedby="lg-help"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
              />
            </div>

            <button
              className="lg-switch"
              type="button"
              hidden={!supportsEmailLogin}
              onClick={() => switchMethod(method === 'phone' ? 'email' : 'phone')}
            >
              {method === 'phone' ? 'Use email instead' : 'Use mobile number instead'}
            </button>
            <p className="lg-fine" id="lg-help">
              {HELP[method]}
            </p>
            <button className={`lg-cta${busy ? ' busy' : ''}`} type="submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="lg-spin" aria-hidden="true" />
                  Sending code…
                </>
              ) : (
                'Request code'
              )}
            </button>
          </form>

          <div
            className={`lg-step lg-dispatch${dispatchPhase === 'delivered' ? ' is-delivered' : ''}`}
            data-step="sending"
            hidden={step !== 'sending'}
            aria-live="polite"
          >
            <div className="lg-dispatch-stage" aria-hidden="true">
              <svg className="lg-dispatch-svg" viewBox="0 0 240 124">
                {/* Sending ripple behind TranzLife origin node */}
                <circle className="lg-dp-origin-halo" cx="44" cy="64" r="18" />
                <circle className="lg-dp-origin" cx="44" cy="64" r="12" />
                <path className="lg-dp-leaf" d="M40.5 68.5c4.5-.5 8-3.8 8.2-9-4.8.4-8.1 3.7-8.2 9Z" />

                {/* Curved arc route from TranzLife node to phone */}
                <path className="lg-dp-route-bg" d="M58 58 Q120 14 180 54" />
                <path className="lg-dp-route" d="M58 58 Q120 14 180 54" />

                {/* Receiver phone + live signal rings */}
                <circle className="lg-dp-ring lg-dp-ring-1" cx="192" cy="64" r="24" />
                <circle className="lg-dp-ring lg-dp-ring-2" cx="192" cy="64" r="34" />
                <rect className="lg-dp-phone" x="174" y="34" width="36" height="60" rx="8" />
                <rect className="lg-dp-screen" x="178" y="42" width="28" height="44" rx="4" />
                <line className="lg-dp-speaker" x1="188" y1="38" x2="196" y2="38" />

                {/* Delivered burst & checkmark inside phone screen */}
                <circle className="lg-dp-burst" cx="192" cy="64" r="18" pathLength={1} />
                <circle className="lg-dp-done-bg" cx="192" cy="64" r="11" />
                <path className="lg-dp-done-check" d="m187.2 64.2 3.2 3.2 6.4-6.8" pathLength={1} />

                {/* Flying SMS/email envelope along route */}
                <g className="lg-dp-fly">
                  <rect x="-15" y="-10" width="30" height="20" rx="5" className="lg-dp-env" />
                  <path d="M-12 -6 0 3 12 -6" className="lg-dp-env-flap" />
                  <circle cx="14" cy="-9" r="3" className="lg-dp-spark" />
                </g>

                {/* Accent sparkles along the route */}
                <circle className="lg-dp-sp lg-dp-sp1" cx="98" cy="27" r="2.2" />
                <circle className="lg-dp-sp lg-dp-sp2" cx="142" cy="26" r="1.8" />
                <circle className="lg-dp-sp lg-dp-sp3" cx="164" cy="40" r="2.4" />
              </svg>
            </div>
            <p className="lg-dispatch-title">
              {dispatchPhase === 'delivered'
                ? 'Code sent!'
                : dispatchKind === 'email'
                  ? 'Sending 6-digit code by email…'
                  : 'Sending 6-digit SMS code…'}
            </p>
            <p className="lg-dispatch-sub">
              {dispatchPhase === 'delivered'
                ? `Delivered to ${sentToDisplay}`
                : `To ${sentToDisplay}`}
            </p>
            <div className="lg-dispatch-bar" aria-hidden="true">
              <i />
            </div>
          </div>

          <form
            key={otpRun}
            className="lg-step lg-step-otp"
            data-step="code"
            hidden={step !== 'code'}
            noValidate
            onSubmit={(e) => verifyCode(e)}
          >
            <div className="lg-otp-status" aria-hidden="true">
              <span className="lg-otp-check">
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" pathLength={1} />
                  <path d="m7.5 12.2 3.1 3.1 5.9-6.2" pathLength={1} />
                </svg>
              </span>
              <span>
                {otpRun > 1
                  ? 'New 6-digit code sent'
                  : loginTarget?.email
                    ? '6-digit code emailed'
                    : '6-digit SMS code sent'}
              </span>
            </div>
            <p className="lg-sent">
              Enter the code sent to <b>{sentToDisplay}</b>{' '}
              <button
                type="button"
                className="lg-link"
                onClick={() => {
                  setLoginTarget(null);
                  setStep('start');
                  setError('');
                  setOtpShake(0);
                  focusStepInput('start', method);
                }}
              >
                Change
              </button>
            </p>
            <label className="sr" htmlFor="lg-code">
              6-digit code
            </label>
            <div
              key={otpShake}
              className={`lg-otp${busy ? ' is-busy' : ''}${otpShake > 0 && error ? ' is-error' : ''}`}
              onClick={() => codeRef.current?.focus()}
            >
              <input
                ref={codeRef}
                id="lg-code"
                className="lg-code-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                readOnly={busy}
                value={codeInput}
                onFocus={(e) => {
                  const len = e.target.value.length;
                  try {
                    e.target.setSelectionRange(len, len);
                  } catch {}
                }}
                onChange={(e) => {
                  if (busy) return;
                  const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setCodeInput(next);
                  if (error) setError('');
                  if (next.length === 6) verifyCode(null, next);
                }}
              />
              <div className="lg-otp-slots" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => {
                  const ch = codeInput[i] || '';
                  const isActive = !ch && i === Math.min(codeInput.length, 5);
                  return (
                    <span
                      key={i}
                      className={`lg-otp-cell${ch ? ' is-filled' : ''}${isActive ? ' is-active' : ''}`}
                      style={{ '--i': i }}
                    >
                      {ch ? <b key={`${i}:${ch}`}>{ch}</b> : isActive ? <i className="lg-otp-caret" /> : <em />}
                    </span>
                  );
                })}
              </div>
            </div>
            <p className="lg-test" hidden={!testCode}>
              {testCode && (
                <>
                  <b>Test mode</b> No {loginTarget?.email ? 'email' : 'SMS'} is sent. Your code is{' '}
                  <code>{testCode}</code>
                </>
              )}
            </p>
            <button className={`lg-cta${busy ? ' busy' : ''}`} type="submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="lg-spin" aria-hidden="true" />
                  Verifying…
                </>
              ) : (
                'Verify'
              )}
            </button>
            <p className="lg-resend">
              <span hidden={countdown <= 0}>
                <span className="lg-pulse-dot" aria-hidden="true" />
                Resend code in 0:{String(countdown).padStart(2, '0')}
              </span>
              {countdown <= 0 ? (
                <span className="lg-resend-ready">
                  Didn&apos;t get it?{' '}
                  <button type="button" className="lg-link" onClick={() => requestCode(null)}>
                    Resend code
                  </button>
                </span>
              ) : null}
            </p>
          </form>

          <form className="lg-step" data-step="name" hidden={step !== 'name'} noValidate onSubmit={saveName}>
            <p className="lg-hi">Welcome to TranzLife!</p>
            <label className="lg-label" htmlFor="lg-name">
              What should we call you?
            </label>
            <input
              ref={nameRef}
              id="lg-name"
              className="lg-input"
              autoComplete="name"
              maxLength={80}
              placeholder="Your full name"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />
            <div className="lg-by" hidden={Boolean(authedUser?.loginEmail)}>
              <label className="lg-label" htmlFor="lg-email">
                Email <small>(optional, for order updates)</small>
              </label>
              <input
                ref={contactEmailRef}
                id="lg-email"
                className="lg-input"
                type="email"
                autoComplete="email"
                maxLength={120}
                placeholder="you@example.com"
                aria-describedby="lg-email-help"
                value={contactEmailInput}
                onChange={(e) => setContactEmailInput(e.target.value)}
              />
              <p className="lg-fine" id="lg-email-help">
                We&apos;ll email you a code to verify it.
              </p>
            </div>
            <button className={`lg-cta${busy ? ' busy' : ''}`} type="submit" disabled={busy}>
              {busy ? (
                <>
                  <span className="lg-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : (
                'Continue'
              )}
            </button>
            <button
              className="lg-link lg-skip"
              type="button"
              onClick={() => finish('', authedUser)}
            >
              Skip for now
            </button>
          </form>

          <div className="lg-step" data-step="mail" hidden={step !== 'mail'}>
            {step === 'mail' && authedUser && mailSent && (
              <EmailVerifyBox
                email={pendingMail}
                initialSent={mailSent}
                changeLabel="Change"
                onVerified={(u) => {
                  setAuthedUser(u);
                  finish(`Welcome, ${u.name.split(' ')[0]}. Your email is verified.`, u);
                }}
                onChange={() => {
                  setMailSent(null);
                  setStep('name');
                  setError('');
                  focusStepInput('name');
                }}
                extraLabel="Skip for now"
                onExtra={() => {
                  setMailSent(null);
                  finish(`Welcome, ${authedUser.name.split(' ')[0]}`, authedUser);
                }}
              />
            )}
          </div>

          <p className="lg-err" role="alert" hidden={!error}>
            {error}
          </p>
        </div>
      </div>
    </div>
  );
}
