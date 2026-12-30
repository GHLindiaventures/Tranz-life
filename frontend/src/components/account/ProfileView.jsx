'use client';
import { useEffect, useRef, useState } from 'react';
import { toast } from '../ui/toast.js';
import { account, loginLabel, setUser } from '../../features/account/account-state.js';
import { emailProblem } from '../../utils/email-check.js';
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
    setFieldErr({});
    setFormErr('');
    try {
      const sent = await account.sendEmailCode(targetEmail);
      setVerifySent(sent);
      setVerifyTarget(targetEmail);
    } catch (err) {
      setVerifyTarget(null);
      setVerifySent(null);
      applyServerError({ ...err, message: err.message, field: err.field || 'email' });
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
  // Save stays off until something differs from the saved profile, so no empty update calls
  const hasChanges =
    name.trim() !== (user?.name || '').trim() ||
    gender !== (user?.gender || '') ||
    email.trim().toLowerCase() !== (user?.email || '').toLowerCase();

  return (
    <>
      <h1 className="ac-h">Profile information</h1>
      <form className="ac-card ac-form" noValidate onSubmit={handleSubmit}>
        <div className="ac-field full">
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

        <fieldset className="ac-field full">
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

        <div className="ac-field full">
          <label htmlFor="pf-email">Email address</label>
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
          <small className="ac-ferr">{fieldErr.email || ''}</small>
          {!user?.email ? (
            <small className="ac-hint">We send your order updates here. We will email you a code to verify it.</small>
          ) : user.emailVerified ? (
            <span className="ac-verified" hidden={boxOpen}>
              <i aria-hidden="true">✓</i> Verified
            </span>
          ) : (
            <span className="ac-unverified" hidden={boxOpen}>
              Not verified{' '}
              <button type="button" className="ac-linkbtn" onClick={() => startVerify(user.email)}>
                Verify now
              </button>
            </span>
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

        <div className="ac-field full">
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
