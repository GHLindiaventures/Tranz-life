'use client';
import AdminLink from '../AdminLink.jsx';
import { useCallback, useEffect, useState } from 'react';
import {
  ago,
  api,
  compactInr,
  inr,
  num,
  plural,
  PREVIOUS,
  rangeQuery,
  readRange,
  shortName
} from '../../../features/admin/lib.js';
import { LineChart, Sparkline } from '../AdminCharts.jsx';
import {
  Badge,
  BarRows,
  DeliveryBadge,
  Delta,
  Empty,
  Kpi,
  Loading,
  PaymentBadge,
  Problem,
  RangePicker,
  SplitBar
} from '../AdminUi.jsx';

const METHOD = { upi: 'UPI', card: 'Card' };
const PIPELINE = [
  ['to_pack', 'To pack', 'to_pack'],
  ['to_ship', 'Ready to ship', 'to_ship'],
  ['shipped', 'On the way', 'shipped'],
  ['delivered', 'Delivered', 'delivered'],
  ['cancelled', 'Cancelled', 'cancelled']
];
const QUIET = ['cancelled'];

function greeting(name) {
  const hour = new Date().getHours();
  return `${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, ${String(name || '').split(' ')[0]}`;
}

export default function DashboardView({ admin, alerts, reloadSignal = 0 }) {
  const [range, setRange] = useState(() => readRange());
  const [metric, setMetric] = useState('revenue');
  const [state, setState] = useState({ data: null, products: [], items: [], error: null, refreshing: false });

  const load = useCallback(
    async (targetRange = range) => {
      setState((prev) => ({ ...prev, error: null, refreshing: true }));
      try {
        const [data, products, items] = await Promise.all([
          api(`/overview?${rangeQuery(targetRange)}`),
          api('/products')
            .then((r) => r.products || [])
            .catch(() => []),
          alerts
            ? alerts()
                .then((r) => r.items || [])
                .catch(() => [])
            : Promise.resolve([])
        ]);
        setState({ data, products, items, error: null, refreshing: false });
      } catch (err) {
        setState((prev) => ({ ...prev, error: err, refreshing: false }));
      }
    },
    [alerts, range]
  );

  useEffect(() => {
    load(range);
  }, [range, reloadSignal, load]);

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const { data, products, items, error, refreshing } = state;

  const isMoney = metric === 'revenue';
  const beforeLabel = `vs ${PREVIOUS[range.range]}`;

  const stockLabel = { low: ['Low', 'wait'], out: ['Sold out', 'bad'], oversold: ['Oversold', 'bad'] };
  const watchStock = products.filter((p) => p.status === 'active' && ['low', 'out', 'oversold'].includes(p.stockStatus));

  const paymentMethods = data?.payments?.length
    ? ['upi', 'card'].map((k) => {
        const m = data.payments.find((x) => x.method === k);
        return { key: k, label: METHOD[k], value: m?.orders || 0, text: plural(m?.orders || 0, 'order') };
      })
    : [];

  return (
    <div className="page">
      <div className="page-head hello">
        <div>
          <p className="eyebrow">{today}</p>
          <h1>{greeting(admin.name)}</h1>
        </div>
        <div className="page-actions">
          <RangePicker
            range={range}
            onChange={(next) => {
              setRange({ ...next });
              load(next);
            }}
          />
        </div>
      </div>

      <div className={refreshing && data ? 'refreshing' : undefined}>
        {error ? (
          <Problem err={error} />
        ) : !data ? (
          <Loading kind="dashboard" />
        ) : (
          <>
            {items.length ? (
              <section aria-label="Needs your attention">
                <p className="eyebrow">Needs your attention</p>
                <div className="attention">
                  {items.map((a, idx) => (
                    <AdminLink key={`${a.href}:${idx}`} className={`tone-${a.tone}`} href={a.href}>
                      <strong className="num">{num(a.count)}</strong>
                      <span>
                        {a.label}
                        {a.detail ? <small>{a.detail}</small> : null}
                      </span>
                    </AdminLink>
                  ))}
                </div>
              </section>
            ) : (
              <div className="all-clear">
                ✓ All clear: no orders to pack, no pending returns or refunds, stock is fine.
              </div>
            )}

            <div className="kpis">
              <Kpi
                label="Revenue"
                value={compactInr(data.current.revenue)}
                title={inr(data.current.revenue)}
                change={<Delta now={data.current.revenue} before={data.previous.revenue} />}
                spark={<Sparkline values={data.trend.map((t) => t.revenue)} />}
                foot={`${beforeLabel}: ${compactInr(data.previous.revenue)}`}
              />
              <Kpi
                label="Orders"
                value={num(data.current.orders)}
                change={<Delta now={data.current.orders} before={data.previous.orders} />}
                spark={<Sparkline values={data.trend.map((t) => t.orders)} />}
                foot={`${num(data.current.paid)} paid · ${beforeLabel}: ${num(data.previous.orders)}`}
              />
              <Kpi
                label="Average order"
                value={compactInr(data.current.aov)}
                title={inr(data.current.aov)}
                change={<Delta now={data.current.aov} before={data.previous.aov} />}
                foot={`${beforeLabel}: ${compactInr(data.previous.aov)}`}
              />
              <Kpi
                label="New customers"
                value={num(data.current.newCustomers)}
                change={<Delta now={data.current.newCustomers} before={data.previous.newCustomers} />}
                foot={`accounts made · ${beforeLabel}: ${num(data.previous.newCustomers)}`}
              />
            </div>

            <div className="grid-2 wide-left section">
              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>Sales trend</h2>
                    <p className="muted">
                      {isMoney
                        ? `${inr(data.trend.reduce((s, t) => s + t[metric], 0))} from paid orders`
                        : plural(
                            data.trend.reduce((s, t) => s + t[metric], 0),
                            'order placed',
                            'orders placed'
                          )}
                    </p>
                  </div>
                  <div className="segmented" role="group" aria-label="Measure">
                    {[
                      ['revenue', 'Revenue'],
                      ['orders', 'Orders']
                    ].map(([k, label]) => (
                      <button key={k} type="button" aria-pressed={k === metric} onClick={() => setMetric(k)}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <LineChart
                  rows={data.trend}
                  whole={!isMoney}
                  title={`Line chart of ${metric} in this period against ${PREVIOUS[range.range]}`}
                  series={[
                    { key: metric, label: 'This period', cls: 'c1' },
                    {
                      key: isMoney ? 'prevRevenue' : 'prevOrders',
                      label: `${PREVIOUS[range.range][0].toUpperCase()}${PREVIOUS[range.range].slice(1)}`,
                      cls: 'prev',
                      dashed: true
                    }
                  ]}
                  format={{ axis: isMoney ? compactInr : num, value: isMoney ? inr : num }}
                />
              </section>

              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>Order pipeline</h2>
                    <p className="muted">Orders placed in this period, by where they are now</p>
                  </div>
                </div>
                <BarRows
                  rows={PIPELINE.filter(([k]) => data.pipeline[k] > 0 || !QUIET.includes(k)).map(([k, label, tab]) => ({
                    key: k,
                    label,
                    value: data.pipeline[k] || 0,
                    text: num(data.pipeline[k] || 0),
                    href: `#/orders?status=${tab}`,
                    muted: QUIET.includes(k)
                  }))}
                />
              </section>
            </div>

            <div className="grid-3 section">
              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>Best sellers</h2>
                    <p className="muted">By revenue in this period</p>
                  </div>
                  <AdminLink className="link" href="#/products">
                    Products
                  </AdminLink>
                </div>
                <BarRows
                  rows={data.best.map((b) => ({
                    key: b.id,
                    label: shortName(b.name),
                    value: b.revenue,
                    text: `${compactInr(b.revenue)} · ${num(b.units)} u`
                  }))}
                  emptyText="No sales in this period yet."
                />
              </section>

              <section className="card stack-gap">
                <div>
                  <h3>New vs returning buyers</h3>
                  <SplitBar
                    a={{ label: 'First order', n: data.customers.first, text: num(data.customers.first) }}
                    b={{ label: 'Returning', n: data.customers.repeat, text: num(data.customers.repeat) }}
                  />
                </div>
                <div>
                  <h3>How they paid</h3>
                  <BarRows rows={paymentMethods} emptyText="No paid orders in this period." />
                </div>
              </section>

              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>Stock to watch</h2>
                    <p className="muted">Low, sold out or oversold</p>
                  </div>
                  <AdminLink className="link" href="#/inventory">
                    Inventory
                  </AdminLink>
                </div>
                {watchStock.length ? (
                  <ul className="rows">
                    {watchStock.map((p) => (
                      <li key={p.id}>
                        <span>
                          <b>{shortName(p.name)}</b>
                          <small>
                            {num(Math.max(p.available ?? p.stock ?? 0, 0))} available · warn at {num(p.lowStockAt ?? 0)}
                          </small>
                        </span>
                        <Badge tone={stockLabel[p.stockStatus][1]}>{stockLabel[p.stockStatus][0]}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">Every counted product has enough stock.</p>
                )}
              </section>
            </div>

            <div className="section">
              <section className="card flush">
                <div className="card-head pad">
                  <h2>Latest orders</h2>
                  <AdminLink className="link" href="#/orders">
                    All orders
                  </AdminLink>
                </div>
                {data.latest.length ? (
                  <div className="table-wrap plain">
                    <table>
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Customer</th>
                          <th className="hide-narrow">Placed</th>
                          <th>Payment</th>
                          <th className="hide-narrow">Delivery</th>
                          <th className="right">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.latest.map((o) => (
                          <tr key={o.ref}>
                            <td>
                              <AdminLink className="link mono" href={`#/orders/${o.ref}`}>
                                {o.ref}
                              </AdminLink>
                            </td>
                            <td>
                              {o.name}
                              <span className="sub">{plural(o.units || 0, 'item')}</span>
                            </td>
                            <td className="hide-narrow nowrap">{ago(o.createdAt)}</td>
                            <td>
                              <PaymentBadge order={o} />
                            </td>
                            <td className="hide-narrow">
                              <DeliveryBadge order={o} />
                              {o.status !== 'paid' && !(o.status === 'cancelled' && o.refundDue) && (
                                <span className="faint">—</span>
                              )}
                            </td>
                            <td className="right num">{inr(o.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty text="No orders yet. They show here the moment a customer checks out." />
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
