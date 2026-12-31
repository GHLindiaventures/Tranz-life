'use client';
import AdminLink from '../AdminLink.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  compactInr,
  download,
  inr,
  num,
  pct,
  plural,
  PREVIOUS,
  rangeQuery,
  readRange,
  shortName,
  toast
} from '../../../features/admin/lib.js';
import { ColumnChart } from '../AdminCharts.jsx';
import { BarRows, Delta, Empty, Kpi, Loading, PageHead, Problem, RangePicker } from '../AdminUi.jsx';

const METHOD = { upi: 'UPI', card: 'Card' };
const UNIT = { hour: 'hour', day: 'day', month: 'month' };
const CHAT_DAYS = { today: 1, '24h': 1, '7d': 7, '30d': 30, '90d': 90, month: 30, all: 90 };

function ChatAnalyticsCard({ c }) {
  const t = c?.totals || {};
  const today = c?.today || {};
  const total = Number(t.totalTurns || 0);
  const fastShare = total ? Number(t.fastPathTurns || 0) / total : 0;
  const issueCount = Number(t.rateLimits || 0) + Number(t.unavailableErrors || 0);
  const topics = Array.isArray(c?.topics) ? c.topics : [];
  const activeTopics = topics.filter((x) => x.count > 0);
  return (
    <section className="card section">
      <div className="card-head">
        <div>
          <h2>Website assistant (privacy-safe)</h2>
          <p className="muted">
            Last {num(c.days || 7)} days · anonymous topic counts, speed &amp; quota hits only (no chat text stored)
          </p>
        </div>
      </div>
      <div className="kpis six">
        <Kpi
          label="Questions"
          value={num(total)}
          foot={`${num(t.fastPathTurns || 0)} fast · ${num(t.geminiTurns || 0)} Gemini`}
        />
        <Kpi label="Zero-API rate" value={pct(fastShare)} foot="Starter/FAQ answered locally" />
        <Kpi
          label="Avg latency"
          value={`${num(t.avgLatencyMs || 0)} ms`}
          foot={`AI ${num(t.geminiAvgMs || 0)} ms · FAQ ${num(t.fastPathAvgMs || 0)} ms`}
        />
        <Kpi
          label="Key rotations"
          value={num(t.keyRotations || 0)}
          foot={`${num(issueCount)} limit/error hits`}
        />
        <Kpi label="Support sent" value={num(t.escalations || 0)} foot="From inline chat callbacks" />
        <Kpi
          label="Today quota"
          value={`${num(today.used || 0)}/${num(today.dailyLimit || 0)}`}
          foot={`${num(today.keys || 0)} key(s) · ${today.model || 'gemini'}`}
        />
      </div>
      <div className="section">
        <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>Most asked topics</h3>
        <BarRows
          rows={activeTopics.map((x) => ({
            key: x.key,
            label: x.label,
            value: x.count,
            text: num(x.count)
          }))}
          emptyText="No assistant questions recorded in this period yet."
        />
      </div>
    </section>
  );
}

export default function AnalyticsView({ admin }) {
  const isOwner = admin?.role === 'owner';
  const [range, setRange] = useState(() => readRange());
  const [state, setState] = useState({ data: null, chatStats: null, error: null, refreshing: false });
  const menuRef = useRef(null);

  const load = useCallback(
    async (targetRange = range) => {
      setState((prev) => ({ ...prev, error: null, refreshing: true }));
      try {
        const chatDays = CHAT_DAYS[targetRange.range] || 7;
        const [a, chatStats] = await Promise.all([
          api(`/analytics?${rangeQuery(targetRange)}`),
          isOwner ? api(`/chat-analytics?days=${chatDays}`).catch(() => null) : Promise.resolve(null)
        ]);
        setState({ data: a, chatStats, error: null, refreshing: false });
      } catch (err) {
        setState((prev) => ({ ...prev, error: err, refreshing: false }));
      }
    },
    [range, isOwner]
  );

  useEffect(() => {
    load(range);
  }, [range, load]);

  const { data: a, chatStats, error, refreshing } = state;
  const totalProductRev = a ? a.products.reduce((s, p) => s + p.revenue, 0) || 1 : 1;
  const unit = a ? UNIT[a.unit] || 'day' : 'day';

  return (
    <div className="page">
      <PageHead
        title="Sales analytics"
        sub="How sales, products and customers are doing, against the period before."
        actions={
          <>
            <RangePicker
              range={range}
              onChange={(next) => {
                setRange({ ...next });
                load(next);
              }}
            />
            {admin.role === 'owner' && (
              <details className="menu" ref={menuRef}>
                <summary className="btn">Download ▾</summary>
                <div className="popover">
                  {[
                    ['sales', 'Sales by period'],
                    ['products', 'Product performance'],
                    ['customers', 'Top customers']
                  ].map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      className="pop-item"
                      onClick={async () => {
                        if (menuRef.current) menuRef.current.open = false;
                        try {
                          await download(`/analytics/export?${rangeQuery(range)}&report=${k}`);
                        } catch (err) {
                          toast(err.message, { tone: 'bad' });
                        }
                      }}
                    >
                      <b>{label}</b>
                      <small>CSV, opens in Excel</small>
                    </button>
                  ))}
                </div>
              </details>
            )}
          </>
        }
      />

      <div className={refreshing && a ? 'refreshing' : undefined}>
        {error ? (
          <Problem err={error} />
        ) : !a ? (
          <Loading kind="dashboard" />
        ) : (
          <>
            <div className="kpis six">
              <Kpi
                label="Net revenue"
                value={compactInr(a.current.netRevenue)}
                title={inr(a.current.netRevenue)}
                change={<Delta now={a.current.netRevenue} before={a.previous.netRevenue} />}
                foot={`${inr(a.current.revenue)} sales − ${inr(a.current.returnRefunds || 0)} return refunds`}
              />
              <Kpi
                label="Paid orders"
                value={num(a.current.orders)}
                change={<Delta now={a.current.orders} before={a.previous.orders} />}
                foot={`from ${plural(a.current.buyers, 'buyer')}`}
              />
              <Kpi
                label="Average order"
                value={compactInr(a.current.aov)}
                title={inr(a.current.aov)}
                change={<Delta now={a.current.aov} before={a.previous.aov} />}
                foot={`was ${compactInr(a.previous.aov)}`}
              />
              <Kpi
                label="Repeat buyers"
                value={pct(a.current.repeatRate)}
                change={<Delta now={a.current.repeatRate} before={a.previous.repeatRate} points />}
                foot="have bought more than once"
              />
              <Kpi
                label="Paid"
                value={pct(a.current.paidRate)}
                change={<Delta now={a.current.paidRate} before={a.previous.paidRate} points />}
                foot={`of ${plural(a.current.placed, 'order')} placed`}
              />
              <Kpi
                label="Cancelled"
                value={pct(a.current.cancelRate)}
                change={<Delta now={a.current.cancelRate} before={a.previous.cancelRate} invert points />}
                foot={`of orders placed · vs ${PREVIOUS[range.range]}`}
              />
            </div>

            <div className="grid-2 section">
              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>Revenue</h2>
                    <p className="muted">{`${inr(a.series.reduce((s, x) => s + x.revenue, 0))} · by ${unit}`}</p>
                  </div>
                </div>
                <ColumnChart
                  rows={a.series}
                  title={`Revenue by ${unit}`}
                  series={[{ key: 'revenue', label: 'Revenue', cls: 'c1' }]}
                  format={{ axis: compactInr, value: inr }}
                />
              </section>

              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>New vs returning buyers</h2>
                    <p className="muted">
                      {`${num(a.series.reduce((s, x) => s + x.first, 0))} first orders · ${num(a.series.reduce((s, x) => s + x.repeat, 0))} from returning buyers`}
                    </p>
                  </div>
                </div>
                <ColumnChart
                  rows={a.series}
                  title="Stacked bars of first orders and orders from returning buyers"
                  whole
                  stacked
                  series={[
                    { key: 'first', label: 'First order', cls: 'c1' },
                    { key: 'repeat', label: 'Returning buyer', cls: 'c2' }
                  ]}
                  format={{ axis: num, value: num }}
                />
              </section>
            </div>

            <section className="card flush section">
              <div className="card-head pad">
                <div>
                  <h2>Product performance</h2>
                  <p className="muted">Paid orders in this period</p>
                </div>
              </div>
              {a.products.length ? (
                <div className="table-wrap plain">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th className="right">Units</th>
                        <th className="right hide-narrow">Orders</th>
                        <th className="right">Revenue</th>
                        <th className="share hide-narrow">Share of revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.products.map((p) => {
                        const share = p.revenue / totalProductRev;
                        return (
                          <tr key={p.id}>
                            <td>
                              <AdminLink className="link" href={`#/products/${p.id}`}>
                                {shortName(p.name)}
                              </AdminLink>
                            </td>
                            <td className="right num">{num(p.units)}</td>
                            <td className="right num hide-narrow">{num(p.orders)}</td>
                            <td className="right num">
                              <b>{inr(p.revenue)}</b>
                            </td>
                            <td className="hide-narrow">
                              <BarRows rows={[{ key: p.id, label: '', value: share, text: pct(share) }]} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty text="No sales in this period." />
              )}
            </section>

            <div className="grid-3 section">
              <section className="card">
                <h2>Top states</h2>
                <p className="muted">By revenue</p>
                <BarRows
                  rows={a.states.map((s) => ({
                    key: s.name,
                    label: s.name,
                    value: s.revenue,
                    text: `${compactInr(s.revenue)} · ${num(s.orders)}`
                  }))}
                />
              </section>
              <section className="card">
                <h2>Top cities</h2>
                <p className="muted">By revenue</p>
                <BarRows
                  rows={a.cities.map((s) => ({
                    key: s.name,
                    label: s.name,
                    value: s.revenue,
                    text: `${compactInr(s.revenue)} · ${num(s.orders)}`
                  }))}
                />
              </section>
              <section className="card">
                <h2>How customers paid</h2>
                <p className="muted">Paid orders (UPI &amp; Card)</p>
                <BarRows
                  rows={
                    a.payments.length
                      ? ['upi', 'card'].map((k) => {
                          const m = a.payments.find((x) => x.method === k);
                          return {
                            key: k,
                            label: METHOD[k],
                            value: m?.orders || 0,
                            text: `${num(m?.orders || 0)} · ${compactInr(m?.revenue || 0)}`
                          };
                        })
                      : []
                  }
                  emptyText="No paid orders in this period."
                />
              </section>
            </div>

            <section className="card section">
              <div className="card-head">
                <div>
                  <h2>Top customers</h2>
                  <p className="muted">By spend in this period</p>
                </div>
              </div>
              {a.topCustomers.length ? (
                <ol className="rows ranked">
                  {a.topCustomers.map((c, idx) => (
                    <li key={c.id || idx}>
                      <span>
                        {c.id ? (
                          <AdminLink className="link" href={`#/customers/${c.id}`}>
                            {c.name}
                          </AdminLink>
                        ) : (
                          <b>{c.name}</b>
                        )}
                        <small>
                          +91 {c.phone} · {plural(c.orders, 'order')}
                        </small>
                      </span>
                      <b className="num">{inr(c.spent)}</b>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted">No paid orders in this period.</p>
              )}
            </section>

            {isOwner && chatStats ? <ChatAnalyticsCard c={chatStats} /> : null}
          </>
        )}
      </div>
    </div>
  );
}
