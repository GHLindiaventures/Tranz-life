'use client';
import AdminLink from '../AdminLink.jsx';
import { useEffect, useState } from 'react';
import { API, api, dateTime, formDialog, num, toast } from '../../../features/admin/lib.js';
import { Badge, Loading, PageHead, Problem } from '../AdminUi.jsx';

const TONE = { ok: ['Working', 'ok'], wait: ['Check', 'wait'], bad: ['Action needed', 'bad'] };
const COUNTS = [
  ['orders', 'Orders'],
  ['customers', 'Customers'],
  ['products', 'Products'],
  ['admins', 'Team accounts'],
  ['enquiries', 'Enquiries'],
  ['return_requests', 'Returns'],
  ['order_support', 'Order support'],
  ['certificates', 'Licences'],
  ['activity_log', 'Activity entries']
];

const size = (b) => (b == null ? 'unknown' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

function uptime(s) {
  const d = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d} d ${hrs} h` : hrs ? `${hrs} h ${m} min` : `${m} min`;
}

export default function SystemView({ admin }) {
  const isOwner = admin?.role === 'owner';
  const [s, setS] = useState(null);
  const [chatStats, setChatStats] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      api('/system'),
      isOwner ? api('/chat-analytics?days=1').catch(() => null) : Promise.resolve(null)
    ])
      .then(([res, chat]) => {
        if (!active) return;
        setS(res);
        setChatStats(chat);
      })
      .catch((err) => {
        if (active) setError(err);
      });
    return () => {
      active = false;
    };
  }, [isOwner]);

  if (error) {
    return (
      <div className="page">
        <PageHead title="System health" />
        <Problem err={error} />
      </div>
    );
  }

  if (!s) {
    return (
      <div className="page">
        <PageHead title="System health" />
        <Loading kind="detail" />
      </div>
    );
  }

  const problems = s.checks.filter((c) => c.tone !== 'ok').length;
  const smtpReady = s.checks.some((c) => c.key === 'smtp' && c.on);

  return (
    <div className="page">
      <PageHead
        title="System health"
        sub={
          problems
            ? `${problems} ${problems === 1 ? 'thing needs' : 'things need'} a look before launch.`
            : 'Everything is switched on.'
        }
        actions={
          smtpReady && admin?.role === 'owner' ? (
            <button
              className="btn small"
              type="button"
              onClick={() =>
                formDialog({
                  title: 'Send test email',
                  text: 'Checks your SMTP settings by sending a sample email.',
                  submit: 'Send test email',
                  fields: [
                    {
                      name: 'to',
                      label: 'Send to',
                      type: 'email',
                      required: true,
                      value: admin?.email?.includes('@') ? admin.email : '',
                      placeholder: 'you@company.com'
                    }
                  ],
                  onSubmit: async ({ to }) => {
                    const res = await api('/system/test-email', { to });
                    toast(`Test email sent to ${res.to}`, { tone: 'ok' });
                    return res;
                  }
                })
              }
            >
              Send test email
            </button>
          ) : null
        }
      />

      <section className="card">
        <h2>Shop features</h2>
        <ul className="rows checks-list">
          {s.checks.map((c) => (
            <li key={c.key || c.label}>
              <span>
                <b>{c.label}</b>
                <small>{c.detail}</small>
              </span>
              <Badge tone={TONE[c.tone]?.[1] || ''}>{TONE[c.tone]?.[0] || c.tone}</Badge>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid-3 section">
        <section className="card">
          <h2>Database</h2>
          <dl className="kv">
            <dt>Kind</dt>
            <dd>
              {s.database.kind === 'postgres'
                ? 'PostgreSQL server'
                : s.database.kind === 'local'
                  ? 'Built-in (PGlite, on disk)'
                  : s.database.kind}
            </dd>
            <dt>Size</dt>
            <dd>{size(s.database.bytes)}</dd>
            <dt>Version</dt>
            <dd>{s.database.migrations.at(-1)?.name.replace(/\.sql$/, '') || '—'}</dd>
            <dt>Updated</dt>
            <dd>{dateTime(s.database.migrations.at(-1)?.at)}</dd>
          </dl>
          <details className="table-toggle">
            <summary>{s.database.migrations.length} migrations</summary>
            <ul className="plain-list">
              {s.database.migrations.map((m) => (
                <li key={m.name}>
                  <span className="mono">{m.name}</span> <small>{dateTime(m.at)}</small>
                </li>
              ))}
            </ul>
          </details>
        </section>

        <section className="card">
          <h2>Records</h2>
          <dl className="kv">
            {COUNTS.map(([k, label]) => (
              <div key={k} style={{ display: 'contents' }}>
                <dt>{label}</dt>
                <dd className="num">{num(s.counts[k])}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="card">
          <h2>Server</h2>
          <dl className="kv">
            <dt>API</dt>
            <dd className="mono">{API}</dd>
            <dt>Node.js</dt>
            <dd>{s.server.node}</dd>
            <dt>Running for</dt>
            <dd>{uptime(s.server.uptimeSeconds)}</dd>
            <dt>Memory</dt>
            <dd>{num(s.server.memoryMb)} MB</dd>
            <dt>Server time</dt>
            <dd>{dateTime(s.server.now)}</dd>
          </dl>
        </section>
      </div>

      {isOwner && chatStats ? (
        <section className="card section">
          <h2>Chat assistant quota &amp; errors (today)</h2>
          <dl className="kv">
            <dt>Gemini calls used today</dt>
            <dd className="num">
              {num(chatStats.today?.used || 0)} / {num(chatStats.today?.dailyLimit || 0)}
            </dd>
            <dt>Per-visitor daily cap</dt>
            <dd className="num">{num(chatStats.today?.perVisitorLimit || 0)}</dd>
            <dt>Instant FAQ saves (today)</dt>
            <dd className="num">{num(chatStats.totals?.fastPathTurns || 0)}</dd>
            <dt>Key rotations / quota hits (today)</dt>
            <dd className="num">
              {num(chatStats.totals?.keyRotations || 0)} rotated ·{' '}
              {num((chatStats.totals?.rateLimits || 0) + (chatStats.totals?.unavailableErrors || 0))} blocked
            </dd>
            <dt>Full topic breakdown</dt>
            <dd>
              <AdminLink className="link" href="#/analytics">
                View in Sales analytics →
              </AdminLink>
            </dd>
          </dl>
        </section>
      ) : null}
    </div>
  );
}
