'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ago, api, date, dateTime, download, inr, num, plural, toast } from '../../../features/admin/lib.js';
import { DataTable, DeliveryBadge, Empty, Loading, PageHead, Pager, PaymentBadge, Problem } from '../AdminUi.jsx';

const COLUMNS = [
  {
    title: 'Customer',
    cell: (c) => (
      <>
        <AdminLink className="link" href={`#/customers/${c.id}`}>
          {c.name || 'No name yet'}
        </AdminLink>
        <span className="sub">{c.phone ? `+91 ${c.phone}` : c.loginEmail}</span>
      </>
    )
  },
  { title: 'Email', class: 'hide-narrow', cell: (c) => c.email || c.loginEmail || <span className="faint">—</span> },
  { title: 'Joined', class: 'hide-narrow', cell: (c) => date(c.memberSince) },
  { title: 'Orders', class: 'right num', cell: (c) => num(c.orders) },
  { title: 'Paid in all', class: 'right num', cell: (c) => inr(c.spent) },
  {
    title: 'Last order',
    class: 'hide-narrow',
    cell: (c) => (c.lastOrderAt ? ago(c.lastOrderAt) : <span className="faint">Never</span>)
  }
];

export function CustomersListView({ params, admin, go }) {
  const [searchInput, setSearchInput] = useState(params.get('q') || '');
  const [queryQ, setQueryQ] = useState(params.get('q') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const typingRef = useRef(0);

  const qs = useCallback(
    (qVal = queryQ, pVal = page) =>
      new URLSearchParams(
        Object.entries({ q: qVal, page: pVal > 1 ? pVal : '' }).filter(([, v]) => v)
      ).toString(),
    [queryQ, page]
  );

  const load = useCallback(
    async (qVal, pVal) => {
      const qStr = qs(qVal, pVal);
      adminReplaceUrl(`#/customers${qStr ? `?${qStr}` : ''}`);
      setError(null);
      try {
        const res = await api(`/customers?${qStr}`);
        setData(res);
      } catch (err) {
        setError(err);
      }
    },
    [qs]
  );

  useEffect(() => {
    load(queryQ, page);
  }, [queryQ, page, load]);

  useEffect(() => () => clearTimeout(typingRef.current), []);

  return (
    <div className="page">
      <PageHead
        title="Customers"
        sub="Everyone with an account, newest first."
        actions={
          admin.role === 'owner' ? (
            <button
              className="btn"
              type="button"
              onClick={async () => {
                try {
                  await download(`/customers/export${queryQ ? `?q=${encodeURIComponent(queryQ)}` : ''}`);
                } catch (err) {
                  toast(err.message, { tone: 'bad' });
                }
              }}
            >
              Export CSV
            </button>
          ) : null
        }
      />

      <div className="filters">
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            placeholder="Name, mobile number or email"
            value={searchInput}
            onChange={(e) => {
              const val = e.target.value;
              setSearchInput(val);
              clearTimeout(typingRef.current);
              typingRef.current = setTimeout(() => {
                setQueryQ(val.trim());
                setPage(1);
              }, 350);
            }}
          />
        </label>
      </div>

      {error ? (
        <Problem err={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {data.customers.length ? (
            <DataTable columns={COLUMNS} rows={data.customers} onRow={(c) => go(`#/customers/${c.id}`)} />
          ) : (
            <Empty
              text={
                queryQ
                  ? 'No customers match this search.'
                  : 'No customers yet. A customer account is made the first time someone logs in on the website.'
              }
            />
          )}
          <p className="pager faint">{data.total ? plural(data.total, 'customer') : null}</p>
          <Pager page={page} pages={data.pages} go={(p) => setPage(p)} />
        </>
      )}
    </div>
  );
}

export function CustomerDetailView({ id, go }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    api(`/customers/${encodeURIComponent(id)}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="page">
        <AdminLink className="back" href="#/customers">
          ← Customers
        </AdminLink>
        <Problem err={error} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="page">
        <AdminLink className="back" href="#/customers">
          ← Customers
        </AdminLink>
        <Loading kind="detail" />
      </div>
    );
  }

  const { customer: c, addresses, orders } = data;

  return (
    <div className="page">
      <AdminLink className="back" href="#/customers">
        ← Customers
      </AdminLink>
      <PageHead title={c.name || 'No name yet'} sub={`Customer since ${date(c.memberSince)}`} />

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Orders</span>
          <span className="stat-value">{num(c.orders)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Paid in all</span>
          <span className="stat-value">{inr(c.spent)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Last order</span>
          <span className="stat-value">{c.lastOrderAt ? date(c.lastOrderAt) : '—'}</span>
        </div>
      </div>

      <div className="detail section">
        <section className="card">
          <h2>Orders</h2>
          {orders.length ? (
            <DataTable
              rowKey={(o) => o.ref}
              onRow={(o) => go(`#/orders/${o.ref}`)}
              rows={orders}
              columns={[
                {
                  title: 'Order',
                  cell: (o) => (
                    <AdminLink className="link mono" href={`#/orders/${o.ref}`}>
                      {o.ref}
                    </AdminLink>
                  )
                },
                { title: 'Placed', class: 'hide-narrow', cell: (o) => dateTime(o.createdAt) },
                { title: 'Total', class: 'right num', cell: (o) => inr(o.total) },
                { title: 'Payment', cell: (o) => <PaymentBadge order={o} /> },
                {
                  title: 'Delivery',
                  cell: (o) => (
                    <>
                      <DeliveryBadge order={o} />
                      {o.status !== 'paid' && !(o.status === 'cancelled' && o.refundDue) && (
                        <span className="faint">—</span>
                      )}
                    </>
                  )
                }
              ]}
            />
          ) : (
            <Empty text="No orders yet." />
          )}
        </section>

        <div className="stack">
          <section className="card">
            <h2>Details</h2>
            <dl className="kv">
              <dt>Mobile</dt>
              <dd>{c.phone ? <a href={`tel:+91${c.phone}`}>+91 {c.phone}</a> : '—'}</dd>
              <dt>Email</dt>
              <dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</dd>
              {c.loginEmail && c.loginEmail !== c.email && (
                <>
                  <dt>Logs in with</dt>
                  <dd>{c.loginEmail}</dd>
                </>
              )}
              <dt>Gender</dt>
              <dd>{c.gender ? c.gender[0].toUpperCase() + c.gender.slice(1) : '—'}</dd>
              <dt>Last login</dt>
              <dd>{c.lastLoginAt ? dateTime(c.lastLoginAt) : '—'}</dd>
            </dl>
          </section>

          <section className="card">
            <h2>{plural(addresses.length, 'saved address', 'saved addresses')}</h2>
            {addresses.length ? (
              <ul className="history">
                {addresses.map((a, idx) => (
                  <li key={a.id || idx}>
                    <b>
                      {a.name}{' '}
                      {a.isDefault && <span className="badge ok">Default</span>}{' '}
                      <span className="badge">{a.label}</span>
                    </b>
                    <span className="sub">
                      {`${a.address}${a.landmark ? `, ${a.landmark}` : ''}, ${a.city}, ${a.state} ${a.pincode} · +91 ${a.phone}`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty text="None saved." />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
