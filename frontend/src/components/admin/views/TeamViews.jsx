'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, dateTime, formDialog, toast } from '../../../features/admin/lib.js';
import { Badge, DataTable, Empty, Loading, PageHead, Problem } from '../AdminUi.jsx';

const ROLES = [
  ['staff', 'Staff: orders, customers and stock'],
  ['owner', 'Owner: everything, including products, prices, refunds and the team']
];

export function TeamView({ admin }) {
  const [team, setTeam] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api('/team');
      setTeam(res.team);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async (message) => {
    toast(message);
    await load();
  };

  const addMember = () =>
    formDialog({
      title: 'Add someone',
      text: 'Give them their email and this password. They can change the password under My account.',
      fields: [
        { name: 'name', label: 'Name', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'off' },
        { name: 'role', label: 'Role', type: 'select', options: ROLES, value: 'staff' },
        {
          name: 'password',
          label: 'Password (at least 12 characters)',
          type: 'text',
          required: true,
          autocomplete: 'new-password'
        }
      ],
      submit: 'Add',
      onSubmit: (v) => api('/team', v)
    }).then((r) => r && refresh(`${r.admin.name} can now sign in.`));

  const editMember = (person) =>
    formDialog({
      title: `Change ${person.name}`,
      fields: [
        { name: 'name', label: 'Name', value: person.name, required: true },
        { name: 'email', label: 'Email', type: 'email', value: person.email, required: true },
        {
          name: 'role',
          label: 'Role',
          type: 'select',
          options: ROLES,
          value: person.role,
          disabled: person.id === admin.id
        },
        {
          name: 'active',
          label: 'Can sign in',
          type: 'checkbox',
          value: person.active,
          disabled: person.id === admin.id
        },
        {
          name: 'password',
          label: 'New password (leave empty to keep it)',
          type: 'text',
          autocomplete: 'new-password',
          help: 'Setting one signs them out everywhere.'
        }
      ],
      submit: 'Save',
      onSubmit: (v) => {
        const body = { name: v.name, email: v.email };
        if (person.id !== admin.id) {
          body.role = v.role;
          body.active = v.active;
        }
        if (v.password) body.password = v.password;
        return api(`/team/${person.id}`, body);
      }
    }).then((r) => r && refresh('Saved.'));

  if (error) {
    return (
      <div className="page">
        <PageHead title="Team" />
        <Problem err={error} />
      </div>
    );
  }
  if (!team) {
    return (
      <div className="page">
        <PageHead title="Team" />
        <Loading />
      </div>
    );
  }

  return (
    <div className="page">
      <PageHead
        title="Team"
        sub="Everyone who can sign in to this admin panel."
        actions={
          <button className="btn primary" type="button" onClick={addMember}>
            + Add someone
          </button>
        }
      />
      {team.length ? (
        <DataTable
          columns={[
            {
              title: 'Name',
              cell: (p) => (
                <>
                  <b>{p.name}</b>
                  {p.id === admin.id && <span className="sub">You</span>}
                </>
              )
            },
            { title: 'Email', cell: (p) => p.email },
            {
              title: 'Role',
              cell: (p) => (
                <Badge tone={p.role === 'owner' ? 'info' : ''}>{p.role === 'owner' ? 'Owner' : 'Staff'}</Badge>
              )
            },
            {
              title: 'Status',
              cell: (p) => (p.active ? <Badge tone="ok">Active</Badge> : <Badge tone="bad">Switched off</Badge>)
            },
            { title: 'Last sign-in', class: 'hide-narrow', cell: (p) => (p.lastLoginAt ? dateTime(p.lastLoginAt) : 'Never') },
            {
              title: '',
              cell: (p) => (
                <button className="btn small" type="button" onClick={() => editMember(p)}>
                  Change
                </button>
              )
            }
          ]}
          rows={team}
        />
      ) : (
        <Empty text="Nobody yet." />
      )}
      <p className="hint">
        Owners can do everything. Staff handle orders, customers and stock, but cannot change products or prices, record
        refunds, export data or manage the team.
      </p>
    </div>
  );
}

export function AdminAccountView({ admin }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [fieldErr, setFieldErr] = useState({ field: '', message: '' });
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErr({ field: '', message: '' });
    setFormErr('');
    if (next !== again) {
      setFormErr('The two new passwords are not the same.');
      return;
    }
    setSaving(true);
    try {
      await api('/me/password', { current, next });
      setCurrent('');
      setNext('');
      setAgain('');
      toast('Password changed. Your other devices are signed out.');
    } catch (err) {
      if (err.field && ['current', 'next', 'again'].includes(err.field)) {
        setFieldErr({ field: err.field, message: err.message });
      } else {
        setFormErr(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <PageHead title="My account" />
      <section className="card">
        <dl className="kv">
          <dt>Name</dt>
          <dd>{admin.name}</dd>
          <dt>Email</dt>
          <dd>{admin.email}</dd>
          <dt>Role</dt>
          <dd>{admin.role === 'owner' ? 'Owner' : 'Staff'}</dd>
        </dl>
      </section>

      <form className="card section" noValidate onSubmit={handleSubmit}>
        <h2>Change your password</h2>
        <div className="form-grid">
          <label className={`field span-2${fieldErr.field === 'current' ? ' has-error' : ''}`}>
            <span>Current password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
            {fieldErr.field === 'current' && <span className="field-error">{fieldErr.message}</span>}
          </label>
          <label className={`field${fieldErr.field === 'next' ? ' has-error' : ''}`}>
            <span>New password (at least 12 characters)</span>
            <input
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            {fieldErr.field === 'next' && <span className="field-error">{fieldErr.message}</span>}
          </label>
          <label className={`field${fieldErr.field === 'again' ? ' has-error' : ''}`}>
            <span>New password again</span>
            <input
              type="password"
              autoComplete="new-password"
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
            {fieldErr.field === 'again' && <span className="field-error">{fieldErr.message}</span>}
          </label>
        </div>

        <p className="form-error" role="alert" hidden={!formErr}>
          {formErr}
        </p>
        <div className="actions">
          <button className="btn primary" type="submit" disabled={saving}>
            Change password
          </button>
        </div>
      </form>
    </div>
  );
}
