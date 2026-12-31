'use client';
import { useEffect, useRef, useState } from 'react';
import { toast } from '../ui/toast.js';
import { account, loginLabel, setUser } from '../../features/account/account-state.js';
import { emailProblem } from '../../utils/email-check.js';
import { AcHead } from './AccountExtras.jsx';
import EmailVerifyBox from './EmailVerifyBox.jsx';

// Profile information view: full name, gender, contact email + verification box, and read-only login ID.
export default function ProfileView({ user }) {
  const [name, setName] = useState(user?.name || '');
  const [gender, setGender] = useState(user?.gender || '');
  const [email, setEmail] = useState(user?.email || '');
  const [verifyTarget, setVerifyTarget] = useState(null); // string email currently verifying
  const [verifySent, setVerifySent] = useState(null);
  const [fieldErr, setFieldErr] = useState({});
  const [formErr, setFormErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false); // a code is being emailed

  const sendingRef = useRef(false);
  const nameRef = useRef(null);
  const emailRef = useRef(null);

  useEffect(() => {
    setName(user?.name || '');
    setGender(user?.gender || '');
    setEmail(user?.email || '');
  }, [user]);

  const applyServerError = (err) => {
    const field = err?.field;
    if (field && ['name', 'gender', 'email'].includes(field)) {
      setFieldErr({ [field]: err.message });
      setFormErr('');
      if (field === 'name') nameRef.current?.focus();
      if (field === 'email') emailRef.current?.focus();
    } else {
      setFieldErr({});
      setFormErr(err?.message || 'Could not save profile.');
    }
  };

  const startVerify = async (targetEmail) => {
    if (sendingRef.current) return; // a second click must not ask for a second code
    sendingRef.current = true;
    setSending(true);
    setFieldErr({});
    setFormErr('');
    try {
      const sent = await account.sendEmailCode(targetEmail);
      setVerifySent(sent);
      setVerifyTarget(targetEmail);
    } catch (err) {
      // "Please wait N seconds" means a code was emailed moments ago and still works: open the box to enter it
      const wait = /wait (\d+) seconds/i.exec(err.message || '');
      if (wait) {
        setVerifySent({ to: targetEmail, resendIn: Number(wait[1]) });
        setVerifyTarget(targetEmail);
        return;
      }
      setVerifyTarget(null);
      setVerifySent(null);
      applyServerError({ ...err, message: err.message, field: err.field || 'email' });
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    const saved = user?.email || '';
    const changed = cleaned && cleaned !== saved;
    setFieldErr({});
    setFormErr('');
    if (changed) {
      const problem = emailProblem(cleaned);
      if (problem) {
        setFieldErr({ email: problem });
        emailRef.current?.focus();
        return;
      }
    }
    setBusy(true);
    try {
      setUser(await account.saveProfile({ name, gender, email: changed ? saved : cleaned }));
      if (!changed) {
        toast('Profile saved');
        return;
      }
      toast('Profile saved. Now verify your new email.');
      await startVerify(cleaned);
    } catch (err) {
      applyServerError(err);
    } finally {
      setBusy(false);
    }
  };

  const boxOpen = Boolean(verifyTarget && verifySent);
  // the saved address is in the field, so its status (Verified, or a Verify button) belongs next to it
  const savedShown = Boolean(user?.email) && email.trim().toLowerCase() === user.email.toLowerCase();
  // Save stays off until something differs from the saved profile, so no empty update calls
  const hasChanges =
    name.trim() !== (user?.name || '').trim() ||
    gender !== (user?.gender || '') ||
    email.trim().toLowerCase() !== (user?.email || '').toLowerCase();

  return (
    <>
      <AcHead icon="profile" title="Profile information" sub="Your name, email and login details." />
      <form className="ac-card ac-form ac-profile" noValidate onSubmit={handleSubmit}>
        <div className="ac-field">
          <label htmlFor="pf-name">Full name</label>
          <input
            ref={nameRef}
            id="pf-name"
            name="name"
            autoComplete="name"
            maxLength={80}
            aria-invalid={fieldErr.name ? 'true' : undefined}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <small className="ac-ferr">{fieldErr.name || ''}</small>
        </div>

        <fieldset className="ac-field">
          <legend>Gender</legend>
          <div className="ac-radios">
            {[
              ['female', 'Female'],
              ['male', 'Male'],
              ['', 'Prefer not to say']
            ].map(([val, label]) => (
              <label className="ac-radio" key={label}>
                <input
                  type="radio"
                  name="gender"
                  value={val}
                  checked={gender === val}
                  onChange={() => setGender(val)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="ac-field">
          <label htmlFor="pf-email">Email address</label>
          <div className="ac-mail">
            <input
              ref={emailRef}
              id="pf-email"
              name="email"
              type="email"
              autoComplete="email"
              maxLength={120}
              placeholder="you@example.com"
              aria-invalid={fieldErr.email ? 'true' : undefined}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (verifyTarget) {
                  setVerifyTarget(null);
                  setVerifySent(null);
                }
              }}
            />
            {savedShown && !boxOpen && (user.emailVerified ? (
              <span className="ac-verified">
                <i aria-hidden="true">✓</i> Verified
              </span>
            ) : (
              <button
                type="button"
                className="ac-mail-verify"
                disabled={sending}
                aria-busy={sending || undefined}
                onClick={() => startVerify(user.email)}
              >
                {sending ? 'Sending code…' : 'Verify'}
              </button>
            ))}
          </div>
          <small className="ac-ferr">{fieldErr.email || ''}</small>
          {!boxOpen && !savedShown && (
            <small className="ac-hint">We send your order updates here. Save, and we will email you a code to verify it.</small>
          )}
          {!boxOpen && savedShown && !user.emailVerified && (
            <small className="ac-hint ac-mail-todo">Verify your email to receive order updates.</small>
          )}
        </div>

        <div className="ac-verify full" hidden={!boxOpen}>
          {boxOpen && (
            <EmailVerifyBox
              email={verifyTarget}
              initialSent={verifySent}
              onVerified={() => {
                setVerifyTarget(null);
                setVerifySent(null);
                toast('Email verified');
              }}
              onChange={() => {
                setVerifyTarget(null);
                setVerifySent(null);
                emailRef.current?.focus();
              }}
            />
          )}
        </div>

        <div className="ac-field">
          <label htmlFor="pf-login">You log in with</label>
          <input id="pf-login" value={loginLabel(user)} readOnly />
          <small className="ac-hint">
            Your {user?.phone ? 'mobile number' : 'email address'}: we send your login code here.
          </small>
        </div>

        {formErr && (
          <p className="ac-form-err" role="alert">
            {formErr}
          </p>
        )}

        <button
          className="ac-btn"
          type="submit"
          hidden={boxOpen}
          disabled={busy || !hasChanges}
          aria-busy={busy || undefined}
        >
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </>
  );
}
