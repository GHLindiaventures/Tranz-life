'use client';
import { useEffect, useRef, useState } from 'react';
import { STATES } from '../../data/shipping.js';
import { checkCustomer } from '../../utils/payment.js';

const ADDRESS_FIELDS = ['name', 'phone', 'address', 'city', 'state', 'pincode'];
const ALL_FIELDS = ['name', 'phone', 'email', 'address', 'city', 'pincode', 'state'];
const EMPTY_VALUES = { name: '', phone: '', email: '', address: '', city: '', pincode: '', state: '' };
const oneLine = (a) => `${a.address}${a.landmark ? `, near ${a.landmark}` : ''}`;
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

// the line under the PIN code: the delivery charge to it (CheckoutDialog asks the server as the PIN code is typed)
function quoteText(q) {
  if (!q || q.state === 'idle') return { text: '', bad: false };
  if (q.state === 'loading') return { text: 'Checking delivery to this PIN code…', bad: false };
  if (q.state === 'error') return { text: q.error, bad: true };
  const d = q.data;
  const when = d.days ? ` · arrives in about ${d.days} ${d.days === 1 ? 'day' : 'days'}` : '';
  return { text: `${d.free ? 'Free delivery' : `Delivery ${inr(d.shipping)}`}${when}`, bad: false };
}

// Step 1 of checkout: customer identity strip, saved addresses picker, and delivery form. onPincode(pin) on every change
// of the PIN code (typed or from a saved address); quote: what the delivery to it costs ({ state, data, error }).
export default function DeliveryStep({ hidden, sessionId, formError, onClearError, onSubmitCustomer, onPincode, quote }) {
  const [values, setValues] = useState(EMPTY_VALUES);
  const [fieldErrors, setFieldErrors] = useState({});
  const [pickedAddr, setPickedAddr] = useState(null);
  const [userState, setUserState] = useState({ user: null, mode: null, loginLabel: '' });

  const formRef = useRef(null);
  const headingRef = useRef(null);
  const valuesRef = useRef(values);
  valuesRef.current = values;

  // Dynamically load account helpers inside useEffect so SSR never fetches/binds window globals.
  useEffect(() => {
    let active = true;
    let unsub = null;

    import('../../features/account/account-state.js').then(({ loginLabel, loginMode, onUser }) => {
      if (!active) return;
      unsub = onUser((u) => {
        if (!active) return;
        const mode = loginMode();
        setUserState({ user: u, mode, loginLabel: u ? loginLabel(u) : '' });

        if (!u) {
          setPickedAddr(null);
          return;
        }
        const cur = valuesRef.current;
        const isAddrEmpty = ADDRESS_FIELDS.every((k) => !String(cur[k] || '').trim());
        if (!isAddrEmpty) return;

        const def = u.addresses?.find((a) => a.isDefault) || u.addresses?.[0];
        if (def) {
          setPickedAddr(def.id);
          setValues((prev) => ({
            ...prev,
            name: def.name || '',
            phone: def.phone || '',
            address: oneLine(def),
            city: def.city || '',
            state: def.state || '',
            pincode: def.pincode || '',
            email: !prev.email && u.email ? u.email : prev.email
          }));
          setFieldErrors({});
        } else {
          setValues((prev) => ({
            ...prev,
            name: prev.name || u.name || '',
            phone: prev.phone || u.phone || '',
            email: prev.email || u.email || ''
          }));
        }
      });
    });

    return () => {
      active = false;
      if (typeof unsub === 'function') unsub();
    };
  }, [sessionId]);

  useEffect(() => {
    setFieldErrors({});
  }, [sessionId]);

  useEffect(() => {
    onPincode?.(String(values.pincode || '').replace(/\s+/g, ''));
  }, [values.pincode, onPincode]);

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => (prev[name] ? { ...prev, [name]: '' } : prev));
    if (formError) onClearError();
  };

  const handleSelectAddress = (id) => {
    const user = userState.user;
    if (!id) {
      setPickedAddr('');
      setValues((prev) => ({ ...prev, name: '', phone: '', address: '', city: '', state: '', pincode: '' }));
      setFieldErrors({});
      setTimeout(() => document.getElementById('co-name')?.focus(), 0);
      return;
    }
    const a = user?.addresses?.find((x) => x.id === id);
    if (!a) return;
    setPickedAddr(a.id);
    setValues((prev) => ({
      ...prev,
      name: a.name || '',
      phone: a.phone || '',
      address: oneLine(a),
      city: a.city || '',
      state: a.state || '',
      pincode: a.pincode || '',
      email: !prev.email && user.email ? user.email : prev.email
    }));
    setFieldErrors({});
  };

  const handleLoginClick = async () => {
    const { openLogin } = await import('../../features/account/login-dialog.js');
    openLogin({ reason: 'Log in to use your saved addresses and keep this order in My Orders.' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const { currentUser } = await import('../../features/account/account-state.js');
    if (!currentUser()) {
      onSubmitCustomer({ error: 'Please log in to place your order (the Log in link above).' });
      return;
    }
    const checked = checkCustomer(values);
    if (checked.errors) {
      setFieldErrors(checked.errors);
      const firstKey = Object.keys(checked.errors)[0];
      onSubmitCustomer({ error: 'Please check the highlighted details.' });
      document.getElementById(`co-${firstKey}`)?.focus();
      return;
    }
    setFieldErrors({});
    onSubmitCustomer({ customer: checked.customer });
  };

  const pinNote = quoteText(quote);
  const renderField = (id, label, { type = 'text', auto = 'on', ph = '', full = false, mode = '' } = {}) => {
    const err = fieldErrors[id] || '';
    return (
      <div className={`field${full ? ' full' : ''}`}>
        <label htmlFor={`co-${id}`}>{label}</label>
        <input
          id={`co-${id}`}
          name={id}
          type={type}
          autoComplete={auto}
          placeholder={ph}
          inputMode={mode || undefined}
          aria-describedby={`co-${id}-err`}
          aria-invalid={err ? 'true' : 'false'}
          value={values[id]}
          onChange={(e) => setField(id, e.target.value)}
        />
        <small className="co-ferr" id={`co-${id}-err`}>
          {err}
        </small>
        {id === 'pincode' && !err && pinNote.text && (
          <small className={`co-pinq${pinNote.bad ? ' bad' : ''}`} role="status">
            {pinNote.text}
          </small>
        )}
      </div>
    );
  };

  const { user, mode, loginLabel } = userState;
  const savedAddresses = user?.addresses || [];

  return (
    <form className="co-view co-details" ref={formRef} data-view="details" hidden={hidden} noValidate onSubmit={handleSubmit}>
      <h4 className="co-h" ref={headingRef} tabIndex={-1}>
        Where should we deliver?
      </h4>

      <div className="co-acct" data-co-acct hidden={!user && !mode}>
        {user ? (
          <span>
            Logged in as <b>{user.name || loginLabel}</b>. This order will be in My Orders.
          </span>
        ) : (
          <>
            <span>Please log in to place your order. It is saved in your account and delivered to your address.</span>
            <button className="co-link" type="button" onClick={handleLoginClick}>
              Log in
            </button>
          </>
        )}
      </div>

      <fieldset className="co-saved" data-co-saved hidden={!savedAddresses.length}>
        {savedAddresses.length > 0 && (
          <>
            <legend>Deliver to</legend>
            {savedAddresses.map((a) => (
              <label key={a.id}>
                <input
                  type="radio"
                  name="savedAddress"
                  value={a.id}
                  checked={pickedAddr === a.id}
                  onChange={() => handleSelectAddress(a.id)}
                />
                <span>
                  <b>
                    {a.name} · {a.label === 'work' ? 'Work' : 'Home'}
                    {a.isDefault ? ' · Default' : ''}
                  </b>
                  {oneLine(a)}, {a.city} {a.pincode}
                </span>
              </label>
            ))}
            <label>
              <input
                type="radio"
                name="savedAddress"
                value=""
                checked={pickedAddr === ''}
                onChange={() => handleSelectAddress('')}
              />
              <span>
                <b>A new address</b>Type it below
              </span>
            </label>
          </>
        )}
      </fieldset>

      <div className="co-grid">
        {renderField('name', 'Full name', { auto: 'name', ph: 'Your name', full: true })}
        {renderField('phone', 'Mobile number', { type: 'tel', auto: 'tel-national', ph: '98765 43210', mode: 'tel' })}
        {renderField('email', 'Email', { type: 'email', auto: 'email', ph: 'you@example.com' })}
        {renderField('address', 'Address', { auto: 'street-address', ph: 'House no., street, area', full: true })}
        {renderField('city', 'Town or city', { auto: 'address-level2', ph: 'City' })}
        {renderField('pincode', 'PIN code', { auto: 'postal-code', ph: '560001', mode: 'numeric' })}
        <div className="field full">
          <label htmlFor="co-state">State</label>
          <select
            id="co-state"
            name="state"
            autoComplete="address-level1"
            aria-describedby="co-state-err"
            aria-invalid={fieldErrors.state ? 'true' : 'false'}
            value={values.state}
            onChange={(e) => setField('state', e.target.value)}
          >
            <option value="">Choose your state</option>
            {STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <small className="co-ferr" id="co-state-err">
            {fieldErrors.state || ''}
          </small>
        </div>
      </div>

      <p className="co-err" role="alert" hidden={!formError}>
        {formError}
      </p>
      <button className="btn-cream co-cta" type="submit">
        <span>Continue to payment</span>
        <i aria-hidden="true">→</i>
      </button>
    </form>
  );
}

export { ALL_FIELDS };
