'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useState } from 'react';
import { api, dateTime, formDialog, num, toast } from '../../../features/admin/lib.js';
import { DataTable, Empty, Loading, PageHead, Problem, ProductThumb, StockBadge } from '../AdminUi.jsx';

const REASON = {
  count: 'Counted',
  restock: 'Delivery in',
  adjust: 'Removed',
  sale: 'Sold',
  cancel: 'Back from a cancelled order',
  return: 'Returned by customer',
  replacement: 'Replacement shipped'
};

function openStockDialog(p, mode) {
  const setup = {
    add: {
      title: `Add stock: ${p.name}`,
      label: 'Units that arrived',
      submit: 'Add to stock',
      note: 'e.g. Batch B-1124 delivered'
    },
    remove: {
      title: `Remove stock: ${p.name}`,
      label: 'Units to remove',
      submit: 'Remove from stock',
      note: 'e.g. damaged in transit, expired, samples'
    },
    count: {
      title: `Count stock: ${p.name}`,
      label: 'Units you counted',
      submit: 'Save the count',
      note: 'e.g. monthly stock count',
      text: p.trackStock
        ? `The stock becomes exactly this number (it is ${num(p.stock)} now).`
        : 'From now on the stock is counted: when it runs out, the website shows "Sold out".'
    }
  }[mode];
  return formDialog({
    title: setup.title,
    text: setup.text,
    fields: [
      {
        name: 'qty',
        label: setup.label,
        type: 'number',
        min: mode === 'count' ? 0 : 1,
        step: 1,
        required: true,
        inputMode: 'numeric',
        value: mode === 'count' && p.trackStock ? p.stock : ''
      },
      { name: 'note', label: 'Note (optional)', placeholder: setup.note }
    ],
    submit: setup.submit,
    onSubmit: (v) => api(`/products/${p.id}/stock`, { mode, qty: Number(v.qty), note: v.note })
  });
}

export default function InventoryView({ admin, params }) {
  const [filter, setFilter] = useState(params.get('product') || '');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async (targetFilter = filter) => {
    setError(null);
    try {
      const [{ products }, { movements }] = await Promise.all([
        api('/products'),
        api(`/stock${targetFilter ? `?product=${encodeURIComponent(targetFilter)}` : ''}`)
      ]);
      setData({ products, movements });
    } catch (err) {
      setError(err);
    }
  }, [filter]);

  useEffect(() => {
    load(filter);
  }, [filter, load]);

  const runAction = async (promise) => {
    const result = await promise;
    if (!result) return;
    toast('Stock saved.');
    await load(filter);
  };

  if (error) {
    return (
      <div className="page">
        <PageHead title="Inventory" />
        <Problem err={error} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="page">
        <PageHead title="Inventory" />
        <Loading kind="stats" />
      </div>
    );
  }

  const { products, movements } = data;
  const counted = products.filter((p) => p.trackStock);
  const countStatus = (status) => products.filter((p) => p.stockStatus === status).length;

  return (
    <div className="page">
      <PageHead
        title="Inventory"
        sub="Available = in stock − held by unpaid orders. When it reaches 0 the website shows “Sold out”."
      />

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Counted products</span>
          <span className="stat-value">
            {num(counted.length)} of {num(products.length)}
          </span>
        </div>
        <div className={`stat${countStatus('low') ? ' alert' : ''}`}>
          <span className="stat-label">Running low</span>
          <span className="stat-value">{num(countStatus('low'))}</span>
        </div>
        <div className={`stat${countStatus('out') + countStatus('oversold') ? ' bad' : ''}`}>
          <span className="stat-label">Sold out</span>
          <span className="stat-value">{num(countStatus('out') + countStatus('oversold'))}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Held by unpaid orders</span>
          <span className="stat-value">{num(products.reduce((n, p) => n + p.held, 0))}</span>
          <span className="stat-sub">units</span>
        </div>
      </div>

      {countStatus('untracked') > 0 && (
        <p className="note section">
          {countStatus('untracked')} product{countStatus('untracked') === 1 ? ' is' : 's are'} not counted yet, so
          they never sell out. Use “Count stock” once you know how many you have.
        </p>
      )}

      <div className="section">
        <DataTable
          rows={products}
          columns={[
            { title: '', cell: (p) => <ProductThumb product={p} /> },
            {
              title: 'Product',
              cell: (p) => (
                <>
                  <AdminLink className="link" href={`#/products/${p.id}`}>
                    {p.name}
                  </AdminLink>
                  {p.status === 'hidden' && <span className="sub">Hidden from the website</span>}
                </>
              )
            },
            { title: 'In stock', class: 'right num', cell: (p) => (p.trackStock ? num(p.stock) : '—') },
            { title: 'Held', class: 'right num hide-narrow', cell: (p) => num(p.held) },
            { title: 'Available', class: 'right num', cell: (p) => (p.trackStock ? num(p.available) : '∞') },
            { title: 'Warn at', class: 'right num hide-narrow', cell: (p) => (p.trackStock ? num(p.lowStockAt) : '—') },
            { title: 'Status', cell: (p) => <StockBadge product={p} /> },
            {
              title: '',
              cell: (p) =>
                !p.trackStock ? (
                  <div className="actions">
                    <button
                      className="btn small primary"
                      type="button"
                      onClick={() => runAction(openStockDialog(p, 'count'))}
                    >
                      Count stock
                    </button>
                  </div>
                ) : (
                  <div className="actions">
                    <button className="btn small" type="button" onClick={() => runAction(openStockDialog(p, 'add'))}>
                      + Add
                    </button>
                    <button className="btn small" type="button" onClick={() => runAction(openStockDialog(p, 'remove'))}>
                      − Remove
                    </button>
                    <button className="btn small" type="button" onClick={() => runAction(openStockDialog(p, 'count'))}>
                      Count
                    </button>
                    {admin.role === 'owner' && (
                      <button
                        className="btn small ghost"
                        type="button"
                        onClick={() =>
                          runAction(
                            formDialog({
                              title: `Stop counting ${p.name}?`,
                              text: 'It will never show as sold out until you count it again. Its history is kept.',
                              fields: [],
                              submit: 'Stop counting',
                              danger: true,
                              onSubmit: () => api(`/products/${p.id}/untrack`, {})
                            })
                          )
                        }
                      >
                        Stop counting
                      </button>
                    )}
                  </div>
                )
            }
          ]}
        />
      </div>

      <section className="card section">
        <div className="card-head">
          <h2>Stock history</h2>
          <select
            aria-label="Product"
            value={filter}
            onChange={async (e) => {
              const next = e.target.value;
              setFilter(next);
              adminReplaceUrl(`#/inventory${next ? `?product=${encodeURIComponent(next)}` : ''}`);
              try {
                const { movements: nextMovs } = await api(
                  `/stock${next ? `?product=${encodeURIComponent(next)}` : ''}`
                );
                setData((prev) => (prev ? { ...prev, movements: nextMovs } : prev));
              } catch (err) {
                toast(err.message, { tone: 'bad' });
              }
            }}
          >
            <option value="">All products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {movements.length ? (
          <DataTable
            rowKey={(m, idx) => m.id || `${m.at}:${idx}`}
            rows={movements}
            columns={[
              { title: 'When', class: 'nowrap', cell: (m) => dateTime(m.at) },
              { title: 'Product', cell: (m) => m.productName },
              {
                title: 'Change',
                class: 'right num',
                cell: (m) => <b>{m.change > 0 ? `+${num(m.change)}` : num(m.change)}</b>
              },
              { title: 'In stock after', class: 'right num hide-narrow', cell: (m) => num(m.stockAfter) },
              {
                title: 'Why',
                cell: (m) => (
                  <>
                    {REASON[m.reason] || m.reason}
                    {m.note && <span className="sub">{m.note}</span>}
                  </>
                )
              },
              {
                title: 'Order',
                class: 'hide-narrow',
                cell: (m) =>
                  m.orderRef ? (
                    <AdminLink className="link mono" href={`#/orders/${m.orderRef}`}>
                      {m.orderRef}
                    </AdminLink>
                  ) : (
                    ''
                  )
              },
              { title: 'By', class: 'hide-narrow', cell: (m) => m.by }
            ]}
          />
        ) : (
          <Empty text="No stock changes yet." />
        )}
      </section>
    </div>
  );
}
