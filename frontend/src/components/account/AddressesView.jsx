'use client';
import { useEffect, useRef, useState } from 'react';
import { toast } from '../ui/toast.js';
import { STATES } from '../../data/shipping.js';
import { account, setUser } from '../../features/account/account-state.js';
import { AcHead, EmptyArt } from './AccountExtras.jsx';

const PEN_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
  </svg>
);

const BIN_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 6h18" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

const HOME_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z" />
  </svg>
);

const WORK_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="7.5" width="18" height="12" rx="2" />
    <path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3 12.5h18" />
  </svg>
);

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

  // Save stays off until something differs from the saved address, so no empty update calls
  const start = { ...EMPTY_FORM, ...initial };
  const changed = Object.keys(EMPTY_FORM).some(
    (k) => String(values[k] ?? '').trim() !== String(start[k] ?? '').trim()
  );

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
        <button className="ac-btn" type="submit" disabled={busy || !changed} aria-busy={busy || undefined}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button className="ac-btn ghost" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// Our own delete confirmation pop-up (replaces the browser's confirm box)
function DeleteAddressDialog({ address, onClose }) {
  const dlgRef = useRef(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (address && !dlg.open) {
      setBusy(false);
      dlg.showModal();
    } else if (!address && dlg.open) dlg.close();
  }, [address]);

  const remove = async () => {
    setBusy(true);
    try {
      setUser(await account.deleteAddress(address.id));
      toast('Address deleted');
      onClose();
    } catch (err) {
      toast(err.message);
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dlgRef}
      className="ac-dialog ac-confirm"
      aria-labelledby="ac-del-title"
      onClose={onClose}
      onCancel={(e) => busy && e.preventDefault()}
      onClick={(e) => e.target === dlgRef.current && !busy && onClose()}
    >
      {address && (
        <div className="ac-confirm-card">
          <h2 className="ac-card-title" id="ac-del-title">
            Delete this address?
          </h2>
          <p className="ac-confirm-addr">
            <b>{address.name}</b>
            {[address.address, address.city].map((v) => String(v || '').trim().replace(/,+$/, '')).filter(Boolean).join(', ')}, {address.state} {address.pincode}
          </p>
          <div className="ac-confirm-bar">
            <button className="ac-btn ghost" type="button" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="ac-btn danger" type="button" onClick={remove} disabled={busy} aria-busy={busy || undefined}>
              {busy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

// Address book view: up to 10 saved addresses with add, edit, delete, and set-default actions.
export default function AddressesView({ user }) {
  const [formFor, setFormFor] = useState(null); // null | 'new' | addressId
  const [toDelete, setToDelete] = useState(null); // address waiting for delete confirmation

  const list = user?.addresses || [];
  const editingId = formFor && formFor !== 'new' ? formFor : null;

  const [defaulting, setDefaulting] = useState(null);   // the address being made the default, while it saves
  const runChange = async (action, doneMessage) => {
    try {
      setUser(await action());
      toast(doneMessage);
      setFormFor(null);
    } catch (err) {
      toast(err.message);
    }
  };
  const makeDefault = async id => {
    if (defaulting) return;
    setDefaulting(id);
    try { await runChange(() => account.makeDefault(id), 'Default address changed'); }
    finally { setDefaulting(null); }
  };

  return (
    <>
      {/* heading and the add button share one line */}
      <AcHead icon="addresses" title="Manage addresses" sub="The places we deliver your orders to.">
        {formFor !== 'new' && (
          <button className="ac-btn sm" type="button" onClick={() => setFormFor('new')}>
            + Add a new address
          </button>
        )}
      </AcHead>
      {formFor === 'new' && (
        <AddressForm initial={EMPTY_FORM} editId="" onCancel={() => setFormFor(null)} onSaved={() => setFormFor(null)} />
      )}

      <div className="ac-list ac-addresses">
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
            <article className={`ac-card ac-address${a.isDefault ? ' is-default' : ''}`} key={a.id}>
              <p className="ac-tags">
                <span className="ac-addr-ic">{a.label === 'work' ? WORK_SVG : HOME_SVG}</span>
                <span className="ac-tag">{a.label === 'work' ? 'Work' : 'Home'}</span>
                {a.isDefault && <span className="ac-tag def">Default</span>}
              </p>
              <p className="ac-addr">
                <b>
                  {a.name} <span>+91 {a.phone}</span>
                </b>
                {/* full address on one line; long ones wrap */}
                <span>
                  {[a.address, a.landmark && `near ${a.landmark}`, a.city]
                    .map((v) => String(v || '').trim().replace(/,+$/, ''))
                    .filter(Boolean)
                    .join(', ')}
                  , {a.state} {a.pincode}
                </span>
              </p>
              {/* edit and delete as icons in the card's top-right corner */}
              <div className="ac-addr-icons">
                <button
                  className="ac-icon-btn"
                  type="button"
                  aria-label="Edit address"
                  title="Edit"
                  onClick={() => setFormFor(a.id)}
                >
                  {PEN_SVG}
                </button>
                <button
                  className="ac-icon-btn bad"
                  type="button"
                  aria-label="Delete address"
                  title="Delete"
                  onClick={() => setToDelete(a)}
                >
                  {BIN_SVG}
                </button>
              </div>
              {!a.isDefault && (
                <p className="ac-actions">
                  <button
                    className="ac-link"
                    type="button"
                    disabled={!!defaulting}
                    aria-busy={defaulting === a.id || undefined}
                    onClick={() => makeDefault(a.id)}
                  >
                    {defaulting === a.id ? 'Saving…' : 'Make default'}
                  </button>
                </p>
              )}
            </article>
          )
        )}
      </div>

      {!list.length && formFor !== 'new' && (
        <div className="ac-card ac-empty">
          <EmptyArt />
          <h2>No saved addresses yet</h2>
          <p>Addresses you deliver to while logged in are saved here too.</p>
        </div>
      )}

      <DeleteAddressDialog address={toDelete} onClose={() => setToDelete(null)} />
    </>
  );
}
