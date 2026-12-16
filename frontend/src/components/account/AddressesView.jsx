'use client';
import { useEffect, useRef, useState } from 'react';
import { toast } from '../ui/toast.js';
import { STATES } from '../../data/shipping.js';
import { account, setUser } from '../../features/account/account-state.js';

const EMPTY_FORM = {
  name: '',
  phone: '',
  address: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  label: 'home'
};

function AddressForm({ initial, editId, onCancel, onSaved }) {
  const [values, setValues] = useState(() => ({ ...EMPTY_FORM, ...initial }));
  const [fieldErr, setFieldErr] = useState({});
  const [formErr, setFormErr] = useState('');
  const [busy, setBusy] = useState(false);

  const firstInputRef = useRef(null);
  const refs = useRef({});

  useEffect(() => {
    setValues({ ...EMPTY_FORM, ...initial });
    setFieldErr({});
    setFormErr('');
    setTimeout(() => firstInputRef.current?.focus(), 0);
  }, [initial, editId]);

  const setField = (k, v) => setValues((prev) => ({ ...prev, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErr({});
    setFormErr('');
    setBusy(true);
    try {
      const updated = await (editId ? account.editAddress(editId, values) : account.addAddress(values));
      setUser(updated);
      toast(editId ? 'Address updated' : 'Address saved');
      onSaved();
    } catch (err) {
      if (err?.field && ['name', 'phone', 'pincode', 'state', 'address', 'city', 'landmark'].includes(err.field)) {
        setFieldErr({ [err.field]: err.message });
        refs.current[err.field]?.focus();
      } else {
        setFormErr(err.message);
      }
      setBusy(false);
    }
  };

  const renderInput = (name, label, opts = {}) => {
    const err = fieldErr[name] || '';
    return (
      <div className={`ac-field${opts.full ? ' full' : ''}`}>
        <label htmlFor={`ad-${name}`}>{label}</label>
        <input
          ref={(el) => {
            refs.current[name] = el;
            if (name === 'name') firstInputRef.current = el;
          }}
          id={`ad-${name}`}
          name={name}
          type={opts.type || 'text'}
          inputMode={opts.inputMode}
          autoComplete={opts.autoComplete}
          maxLength={opts.maxLength}
          aria-invalid={err ? 'true' : undefined}
          value={values[name]}
          onChange={(e) => setField(name, e.target.value)}
        />
        <small className="ac-ferr">{err}</small>
      </div>
    );
  };

  return (
    <form className="ac-card ac-form ac-addr-form" noValidate onSubmit={handleSubmit}>
      <h2 className="ac-sub">{editId ? 'Edit address' : 'Add a new address'}</h2>
      <div className="ac-grid">
        {renderInput('name', 'Full name', { autoComplete: 'name', maxLength: 80 })}
        {renderInput('phone', '10-digit mobile number', {
          type: 'tel',
          inputMode: 'numeric',
          autoComplete: 'tel-national',
          maxLength: 14
        })}
        {renderInput('pincode', 'PIN code', {
          inputMode: 'numeric',
          autoComplete: 'postal-code',
          maxLength: 6
        })}
        <div className="ac-field">
          <label htmlFor="ad-state">State</label>
          <select
            ref={(el) => {
              refs.current.state = el;
            }}
            id="ad-state"
            name="state"
            autoComplete="address-level1"
            aria-invalid={fieldErr.state ? 'true' : undefined}
            value={values.state}
            onChange={(e) => setField('state', e.target.value)}
          >
            <option value="">Choose the state</option>
            {STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <small className="ac-ferr">{fieldErr.state || ''}</small>
        </div>
        {renderInput('address', 'Address (house no., street, area)', {
          autoComplete: 'street-address',
          maxLength: 200,
          full: true
        })}
        {renderInput('city', 'City / town', { autoComplete: 'address-level2', maxLength: 60 })}
        {renderInput('landmark', 'Landmark (optional)', { maxLength: 80 })}
      </div>

      <fieldset className="ac-field full">
        <legend>Address type</legend>
        <div className="ac-radios">
          {[
            ['home', 'Home'],
            ['work', 'Work']
          ].map(([val, text]) => (
            <label className="ac-radio" key={val}>
              <input
                type="radio"
                name="label"
                value={val}
                checked={values.label === val}
                onChange={() => setField('label', val)}
              />
              <span>{text}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {formErr && (
        <p className="ac-form-err" role="alert">
          {formErr}
        </p>
      )}

      <div className="ac-actions">
        <button className="ac-btn" type="submit" disabled={busy}>
          Save
        </button>
        <button className="ac-btn ghost" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// Address book view: up to 10 saved addresses with add, edit, delete, and set-default actions.
export default function AddressesView({ user }) {
  const [formFor, setFormFor] = useState(null); // null | 'new' | addressId

  const list = user?.addresses || [];
  const editingId = formFor && formFor !== 'new' ? formFor : null;

  const runChange = async (action, doneMessage) => {
    try {
      setUser(await action());
      toast(doneMessage);
      setFormFor(null);
    } catch (err) {
      toast(err.message);
    }
  };

  return (
    <>
      <h1 className="ac-h">Manage addresses</h1>
      {formFor === 'new' ? (
        <AddressForm initial={EMPTY_FORM} editId="" onCancel={() => setFormFor(null)} onSaved={() => setFormFor(null)} />
      ) : (
        <button className="ac-card ac-add" type="button" onClick={() => setFormFor('new')}>
          + Add a new address
        </button>
      )}

      <div className="ac-list">
        {list.map((a) =>
          a.id === editingId ? (
            <AddressForm
              key={a.id}
              initial={a}
              editId={a.id}
              onCancel={() => setFormFor(null)}
              onSaved={() => setFormFor(null)}
            />
          ) : (
            <article className="ac-card ac-address" key={a.id}>
              <p className="ac-tags">
                <span className="ac-tag">{a.label === 'work' ? 'Work' : 'Home'}</span>
                {a.isDefault && <span className="ac-tag def">Default</span>}
              </p>
              <p className="ac-addr">
                <b>
                  {a.name} <span>+91 {a.phone}</span>
                </b>
                {a.address}
                {a.landmark ? `, near ${a.landmark}` : ''}
                <br />
                {a.city}, {a.state} {a.pincode}
              </p>
              <p className="ac-actions">
                <button className="ac-link" type="button" onClick={() => setFormFor(a.id)}>
                  Edit
                </button>
                {!a.isDefault && (
                  <button
                    className="ac-link"
                    type="button"
                    onClick={() => runChange(() => account.makeDefault(a.id), 'Default address changed')}
                  >
                    Make default
                  </button>
                )}
                <button
                  className="ac-link bad"
                  type="button"
                  onClick={() => {
                    if (confirm('Delete this address?')) {
                      runChange(() => account.deleteAddress(a.id), 'Address deleted');
                    }
                  }}
                >
                  Delete
                </button>
              </p>
            </article>
          )
        )}
      </div>

      {!list.length && formFor !== 'new' && (
        <p className="ac-loading">No saved addresses yet. Addresses you deliver to while logged in are saved here too.</p>
      )}
    </>
  );
}
