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

  const [step, setStep] = useState('start'); // start | code | name | mail
  const [method, setMethod] = useState('phone');
  const [supportsEmailLogin, setSupportsEmailLogin] = useState(false);

  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [contactEmailInput, setContactEmailInput] = useState('');

  const [loginTarget, setLoginTarget] = useState(null); // { phone } | { email }
  const [sentToDisplay, setSentToDisplay] = useState('');
  const [testCode, setTestCode] = useState('');
  const [countdown, setCountdown] = useState(0);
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
    cancelAnimationFrame(rafRef.current);

    setSupportsEmailLogin(emailLogin());
    setPhoneInput('');
    setEmailInput('');
    setCodeInput('');
    setNameInput('');
    setContactEmailInput('');
    setLoginTarget(null);
    setSentToDisplay('');
    setTestCode('');
    setCountdown(0);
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
    setBusy(true);
    setError('');
    try {
      const ask = overrideLogin ?? loginTarget ?? (method === 'email' ? { email: emailInput } : { phone: phoneInput });
      const r = await account.requestCode(ask);
      const nextTarget = r.kind === 'email' ? { email: r.to } : { phone: r.to };
      setLoginTarget(nextTarget);
      setSentToDisplay(r.kind === 'email' ? r.to : spaced(r.to));
      setTestCode(r.testCode || '');
      setCodeInput('');
      setStep('code');
      setCountdown(r.resendIn || 30);
      focusStepInput('code');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (e, overrideCode = null) => {
    e?.preventDefault();
    if (busy) return;
    const val = overrideCode ?? codeInput;
    if (val.length < 6) {
      setError('Enter all 6 digits of the code.');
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
              <div className="lg-phone">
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
              Request code
            </button>
          </form>

          <form className="lg-step" data-step="code" hidden={step !== 'code'} noValidate onSubmit={(e) => verifyCode(e)}>
            <p className="lg-sent">
              Enter the code sent to <b>{sentToDisplay}</b>{' '}
              <button
                type="button"
                className="lg-link"
                onClick={() => {
                  setLoginTarget(null);
                  setStep('start');
                  setError('');
                  focusStepInput('start', method);
                }}
              >
                Change
              </button>
            </p>
            <label className="sr" htmlFor="lg-code">
              6-digit code
            </label>
            <input
              ref={codeRef}
              id="lg-code"
              className="lg-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="······"
              value={codeInput}
              onChange={(e) => {
                const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                setCodeInput(next);
                if (next.length === 6) verifyCode(null, next);
              }}
            />
            <p className="lg-test" hidden={!testCode}>
              {testCode && (
                <>
                  <b>Test mode</b> No {loginTarget?.email ? 'email' : 'SMS'} is sent. Your code is{' '}
                  <code>{testCode}</code>
                </>
              )}
            </p>
            <button className={`lg-cta${busy ? ' busy' : ''}`} type="submit" disabled={busy}>
              Verify
            </button>
            <p className="lg-resend">
              <span>{countdown > 0 ? `Resend code in 0:${String(countdown).padStart(2, '0')}` : "Didn't get it? "}</span>
              <button type="button" className="lg-link" hidden={countdown > 0} onClick={() => requestCode(null)}>
                Resend code
              </button>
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
              Continue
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
