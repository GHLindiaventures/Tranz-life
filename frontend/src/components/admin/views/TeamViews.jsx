'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, dateTime, formDialog, toast } from '../../../features/admin/lib.js';
import { Badge, DataTable, Empty, Loading, PageHead, Problem } from '../AdminUi.jsx';

const ROLES = [
  ['staff', 'Staff: orders, customers and stock'],
  ['owner', 'Owner: everything, including products, prices, refunds and the team']
];

// The switch for the emailed code asked for after the password at sign-in. It is for the signed-in person's own account only.
function LoginCodeCard() {
  const [setting, setSetting] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api('/me/login-code')
      .then((res) => active && setSetting(res))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, []);

  const change = async () => {
    setBusy(true);
    try {
      const res = await api('/me/login-code', { on: !setting.on });
      setSetting(res);
      toast(res.on ? 'OTP is on. You will need your password and the emailed code.' : 'OTP is off. You sign in with your password only.');
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    } finally {
      setBusy(false);
    }
  };

  let text = 'Loading…';
  if (error) text = error;
  else if (setting) {
    text = setting.on
      ? 'On: you enter your password, then a 6-digit code sent to your email.'
      : 'Off: you sign in with your password only.';
    if (!setting.canEmail) text += ' Set up email (SMTP) on the server to use the code.';
    else if (!setting.canChange) text += ' This is fixed by ADMIN_LOGIN_OTP in the server settings; leave that empty to use this switch.';
  }

  return (
    <section className="card section login-code">
      <div>
        <h2 id="loginCodeTitle">Email OTP at sign-in</h2>
        <p className="hint">{text}</p>
      </div>
      <button
        type="button"
        className="switch"
        role="switch"
        aria-checked={!!setting?.on}
        aria-labelledby="loginCodeTitle"
        disabled={!setting?.canChange || busy}
        onClick={change}
      >
        <i aria-hidden="true" />
      </button>
    </section>
  );
}

export function TeamView({ admin }) {
  const [team, setTeam] = useState(null);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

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
      title: `Edit ${person.name}`,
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
        if (person.id !== admin.id) body.role = v.role;
        if (v.password) body.password = v.password;
        return api(`/team/${person.id}`, body);
      }
    }).then((r) => r && refresh('Saved.'));

  const deactivateMember = (person) =>
    formDialog({
      title: `Deactivate ${person.name}?`,
      text: `${person.name} is signed out now and cannot sign in until you activate them again. Nothing is deleted.`,
      fields: [],
      submit: 'Deactivate',
      danger: true,
      onSubmit: () => api(`/team/${person.id}`, { active: false })
    }).then((r) => r && refresh(`${person.name} is deactivated.`));

  const activateMember = async (person) => {
    setBusyId(person.id);
    try {
      await api(`/team/${person.id}`, { active: true });
      await refresh(`${person.name} can sign in again.`);
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    } finally {
      setBusyId(null);
    }
  };

  const deleteMember = (person) =>
    formDialog({
      title: `Delete ${person.name}?`,
      text: `${person.email} is signed out and can no longer sign in. This cannot be undone. What they did stays in the history. To stop them only for now, use Deactivate.`,
      fields: [],
      submit: 'Delete',
      danger: true,
      onSubmit: () => api(`/team/${person.id}/delete`, {})
    }).then((r) => r && refresh(`${person.name} was deleted.`));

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
              cell: (p) => (p.active ? <Badge tone="ok">Active</Badge> : <Badge tone="bad">Inactive</Badge>)
            },
            { title: 'Last sign-in', class: 'hide-narrow', cell: (p) => (p.lastLoginAt ? dateTime(p.lastLoginAt) : 'Never') },
            {
              title: '',
              cell: (p) => (
                <div className="actions team-actions">
                  <button className="btn small" type="button" onClick={() => editMember(p)}>
                    Edit
                  </button>
                  {p.id !== admin.id && (
                    <>
                      {p.active ? (
                        <button className="btn small" type="button" onClick={() => deactivateMember(p)}>
                          Deactivate
                        </button>
                      ) : (
                        <button
                          className="btn small primary"
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => activateMember(p)}
                        >
                          {busyId === p.id ? 'Activating…' : 'Activate'}
                        </button>
                      )}
                      <button className="btn small danger" type="button" onClick={() => deleteMember(p)}>
                        Delete
                      </button>
                    </>
                  )}
                </div>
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

      <LoginCodeCard />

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
