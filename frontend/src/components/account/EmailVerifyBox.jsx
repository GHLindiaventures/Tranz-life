'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { account, setUser } from '../../features/account/account-state.js';

// Shared 6-digit email verification code widget used by LoginDialog and ProfileView.
export default function EmailVerifyBox({
  email,
  initialSent = null,
  onSent,
  onSendError,
  onVerified,
  onChange,
  changeLabel = 'Change email',
  extraLabel = '',
  onExtra
}) {
  const inputId = useId();
  const titleId = `${inputId}-title`;
  const errId = `${inputId}-err`;

  const [sent, setSent] = useState(initialSent);
  const [code, setCode] = useState('');
  const [leftSec, setLeftSec] = useState(initialSent?.resendIn || 30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const inputRef = useRef(null);
  const sentRef = useRef(sent);
  sentRef.current = sent;

  const startCountdown = useCallback((seconds) => {
    setLeftSec(Math.max(0, Number(seconds) || 0));
  }, []);

  // Send initial email code if caller did not pass an already-sent response.
  useEffect(() => {
    if (initialSent) {
      setSent(initialSent);
      startCountdown(initialSent.resendIn || 30);
      setTimeout(() => inputRef.current?.focus(), 30);
      return;
    }
    let active = true;
    account
      .sendEmailCode(email)
      .then((res) => {
        if (!active) return;
        setSent(res);
        startCountdown(res.resendIn || 30);
        onSent?.(res);
        setTimeout(() => inputRef.current?.focus(), 30);
      })
      .catch((err) => {
        if (!active) return;
        onSendError?.(err);
      });
    return () => {
      active = false;
    };
  }, [email, initialSent, onSendError, onSent, startCountdown]);

  useEffect(() => {
    if (!sent || leftSec <= 0) return;
    const t = setInterval(() => {
      setLeftSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [sent, leftSec]);

  const verify = async (overrideCode) => {
    const val = overrideCode ?? code;
    if (busy || !sentRef.current) return;
    if (val.length < 6) {
      setError('Enter all 6 digits of the code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const user = setUser(await account.verifyEmail(sentRef.current.to, val));
      onVerified?.(user);
    } catch (err) {
      setError(err.message);
      setCode('');
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy || !sentRef.current) return;
    setBusy(true);
    setError('');
    try {
      const next = await account.sendEmailCode(sentRef.current.to);
      setSent(next);
      setCode('');
      startCountdown(next.resendIn || 30);
      inputRef.current?.focus();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!sent) return null;

  return (
    <div className="ev" role="group" aria-labelledby={titleId}>
      <p className="ev-title" id={titleId}>
        Verify your email
      </p>
      <p className="ev-sent">
        We sent a 6-digit code to <b>{sent.to}</b>.{' '}
        <button type="button" className="ev-link" onClick={onChange}>
          {changeLabel}
        </button>
      </p>
      <label className="sr" htmlFor={inputId}>
        6-digit code
      </label>
      <input
        ref={inputRef}
        id={inputId}
        className="ev-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="······"
        aria-describedby={errId}
        aria-invalid={error ? 'true' : undefined}
        value={code}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(next);
          if (next.length === 6) verify(next);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            verify();
          }
        }}
      />
      <p className="ev-test" hidden={!sent.testCode}>
        {sent.testCode && (
          <>
            <b>Test mode</b> No email is sent. Your code is <code>{sent.testCode}</code>
          </>
        )}
      </p>
      <p className="ev-err" id={errId} role="alert" hidden={!error}>
        {error}
      </p>
      <button type="button" className="ev-btn" disabled={busy} onClick={() => verify()}>
        Verify email
      </button>
      <p className="ev-resend">
        <span>{leftSec > 0 ? `Resend code in 0:${String(leftSec).padStart(2, '0')}` : "Didn't get it? "}</span>
        <button type="button" className="ev-link" hidden={leftSec > 0} onClick={resend}>
          Resend code
        </button>
      </p>
      {extraLabel && (
        <button type="button" className="ev-link ev-extra" onClick={onExtra}>
          {extraLabel}
        </button>
      )}
      <p className="ev-fine">Can&apos;t find it? Check your spam or promotions folder. The code is valid for 10 minutes.</p>
    </div>
  );
}
