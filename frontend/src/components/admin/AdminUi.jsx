'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  getDialogServerSnapshot,
  getDialogSnapshot,
  getToastsServerSnapshot,
  getToastsSnapshot,
  num,
  PAYMENT,
  RANGES,
  removeToast,
  saveRange,
  settleDialog,
  SHOP_API,
  STEP,
  subscribeDialog,
  subscribeToasts,
  todayIst
} from '../../features/admin/lib.js';

export function AdminIcon({ path }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

export function Badge({ tone = '', children }) {
  return <span className={`badge${tone ? ` ${tone}` : ''}`}>{children}</span>;
}

export function PaymentBadge({ order: o }) {
  const p = PAYMENT[o.status];
  return <Badge tone={p?.tone || ''}>{p?.label || o.status}</Badge>;
}

export function DeliveryBadge({ order: o }) {
  if (o.status === 'cancelled') return o.refundDue ? <Badge tone="bad">Refund due</Badge> : null;
  if (o.status !== 'paid' && o.status !== 'cod') return null;
  const stepBadge = !o.deliveryStep ? (
    <Badge tone="info">To pack</Badge>
  ) : (
    <Badge tone={o.deliveryStep === 'delivered' ? 'ok' : o.deliveryStep === 'returned' ? 'bad' : 'info'}>
      {STEP[o.deliveryStep]}
    </Badge>
  );
  if (o.returnRefundDue > 0) {
    return (
      <>
        {stepBadge} <Badge tone="bad">Refund due · ₹{num(o.returnRefundDue)}</Badge>
      </>
    );
  }
  return stepBadge;
}

export const Loading = ({ text = 'Loading…' }) => <p className="loading">{text}</p>;
export const Problem = ({ err }) => (
  <p className="problem" role="alert">
    {err?.message || String(err)}
  </p>
);
export const Empty = ({ text }) => <p className="empty">{text}</p>;

export function PageHead({ title, sub = null, actions = null }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
  );
}

export function Pager({ page, pages, go }) {
  if (pages <= 1) return null;
  return (
    <nav className="pager" aria-label="Pages">
      <button className="btn small" type="button" disabled={page <= 1} onClick={() => go(page - 1)}>
        ‹ Previous
      </button>
      <span>
        Page {page} of {pages}
      </span>
      <button className="btn small" type="button" disabled={page >= pages} onClick={() => go(page + 1)}>
        Next ›
      </button>
    </nav>
  );
}

export function CopyButton({ value }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="copy"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {}
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export function DataTable({ columns, rows, onRow = null, rowKey }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c, idx) => (
              <th key={idx} className={c.class || undefined}>
                {c.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const k = rowKey ? rowKey(row, idx) : row.id || row.ref || idx;
            return (
              <tr
                key={k}
                className={onRow ? 'clickable' : undefined}
                tabIndex={onRow ? 0 : undefined}
                onClick={
                  onRow
                    ? (e) => {
                        if (!e.target.closest('a,button')) onRow(row);
                      }
                    : undefined
                }
                onKeyDown={
                  onRow
                    ? (e) => {
                        if (e.key === 'Enter') onRow(row);
                      }
                    : undefined
                }
              >
                {columns.map((c, colIdx) => (
                  <td key={colIdx} className={c.class || undefined}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function RangePicker({ range, onChange }) {
  const [selected, setSelected] = useState(range.range);
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const maxDate = todayIst();

  useEffect(() => {
    setSelected(range.range);
    setFrom(range.from);
    setTo(range.to);
  }, [range.range, range.from, range.to]);

  const apply = (next) => {
    const updated = { range: selected, from, to, ...next };
    saveRange(updated);
    onChange(updated);
  };

  return (
    <div className="range">
      <select
        className="range-select"
        aria-label="Date range"
        value={selected}
        onChange={(e) => {
          const val = e.target.value;
          setSelected(val);
          if (val !== 'custom') apply({ range: val });
        }}
      >
        {RANGES.map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
      <form
        className="range-custom"
        hidden={selected !== 'custom'}
        onSubmit={(e) => {
          e.preventDefault();
          if (from && to) apply({ range: 'custom', from, to });
        }}
      >
        <input type="date" aria-label="From" max={maxDate} value={from} onChange={(e) => setFrom(e.target.value)} />
        <span aria-hidden="true">–</span>
        <input type="date" aria-label="To" max={maxDate} value={to} onChange={(e) => setTo(e.target.value)} />
        <button className="btn small" type="submit">
          Apply
        </button>
      </form>
    </div>
  );
}

export function Delta({ now, before, invert = false, points = false }) {
  if (points) {
    const p = Math.round((now - before) * 100);
    if (!p) return <span className="delta flat">± 0 pts</span>;
    const good = invert ? p < 0 : p > 0;
    return (
      <span className={`delta ${good ? 'up' : 'down'}`} title="Change in percentage points">
        {p > 0 ? '▲' : '▼'} {Math.abs(p)} pts
      </span>
    );
  }
  if (!before && !now) return <span className="delta flat">no change</span>;
  if (!before) return <span className="delta up">new</span>;
  const change = Math.round(((now - before) / before) * 100);
  if (!change) return <span className="delta flat">± 0%</span>;
  const good = invert ? change < 0 : change > 0;
  return (
    <span className={`delta ${good ? 'up' : 'down'}`} title="Compared with the period before">
      {change > 0 ? '▲' : '▼'} {Math.abs(change)}%
    </span>
  );
}

export function BarRows({ rows, emptyText = 'Nothing in this period.' }) {
  if (!rows.length) return <p className="muted">{emptyText}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bars">
      {rows.map((r) => {
        const width = r.value > 0 ? `${Math.max(1.5, (r.value / max) * 100)}%` : '0';
        const Tag = r.href ? 'a' : 'div';
        return (
          <Tag key={r.key} className="bar-row" href={r.href || undefined} title={`${r.label}: ${r.text}`}>
            <span>{r.label}</span>
            <span className="bar-track">
              <i className={r.muted ? 'muted' : undefined} style={{ width }} />
            </span>
            <b className="num">{r.text}</b>
          </Tag>
        );
      })}
    </div>
  );
}

export function SplitBar({ a, b }) {
  const total = a.n + b.n;
  if (!total) return <p className="muted">Nothing in this period.</p>;
  const share = Math.round((a.n / total) * 100);
  return (
    <div>
      <div className="split" role="img" aria-label={`${a.label} ${share}%, ${b.label} ${100 - share}%`}>
        {a.n > 0 && <i className="c1" style={{ width: `${share}%` }} />}
        {b.n > 0 && <i className="c2" style={{ width: `${100 - share}%` }} />}
      </div>
      <div className="split-legend">
        <div>
          <i className="c1" />
          {a.label} <b>{`${share}% · ${a.text}`}</b>
        </div>
        <div>
          <i className="c2" />
          {b.label} <b>{`${100 - share}% · ${b.text}`}</b>
        </div>
      </div>
    </div>
  );
}

export function Kpi({ label, value, title, change, spark = null, foot = null }) {
  return (
    <div className="kpi">
      <div className="kpi-label">
        <span className="eyebrow">{label}</span>
        {change}
      </div>
      <strong className="kpi-value" title={title}>
        {value}
      </strong>
      {spark}
      {foot ? <div className="kpi-foot">{foot}</div> : null}
    </div>
  );
}

export const photoUrl = (p) => `${SHOP_API}/products/${encodeURIComponent(p.id)}/image?v=${p.imageVersion}`;

export function ProductThumb({ product: p }) {
  if (p.builtIn) {
    return (
      <span className="thumb" title="Uses the website’s 3D design">
        3D
      </span>
    );
  }
  if (p.hasImage) return <img className="thumb" src={photoUrl(p)} alt="" />;
  return <span className="thumb">—</span>;
}

export function StockBadge({ product: p }) {
  switch (p.stockStatus) {
    case 'untracked':
      return <Badge>Not counted</Badge>;
    case 'oversold':
      return <Badge tone="bad">Oversold by {num(-p.stock)}</Badge>;
    case 'out':
      return <Badge tone="bad">Sold out</Badge>;
    case 'low':
      return <Badge tone="wait">Low: {num(p.available)} left</Badge>;
    default:
      return <Badge tone="ok">{num(p.available)} available</Badge>;
  }
}

export function AdminToastHost() {
  const list = useSyncExternalStore(subscribeToasts, getToastsSnapshot, getToastsServerSnapshot);
  const hostRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if ('popover' in host && !host.hasAttribute('popover')) host.setAttribute('popover', 'manual');
    if (typeof host.showPopover !== 'function' || typeof host.hidePopover !== 'function') return;

    try {
      if (list.length > 0) {
        if (host.matches(':popover-open')) host.hidePopover();
        host.showPopover();
      } else if (host.matches(':popover-open')) {
        host.hidePopover();
      }
    } catch {}
  }, [list]);

  return (
    <div id="toasts" ref={hostRef} className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast${t.tone ? ` ${t.tone}` : ''}`}>
          <span>{t.text}</span>
          {t.action && (
            <button
              className="btn small"
              type="button"
              onClick={() => {
                t.action.run();
                removeToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function AdminFormDialog() {
  const dlg = useSyncExternalStore(subscribeDialog, getDialogSnapshot, getDialogServerSnapshot);
  const dialogRef = useRef(null);
  const inputRefs = useRef({});

  const [values, setValues] = useState({});
  const [fieldError, setFieldError] = useState({ field: '', message: '' });
  const [generalError, setGeneralError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (dlg) {
      const init = {};
      for (const f of dlg.fields || []) {
        if (f.type === 'checks') init[f.name] = Array.isArray(f.value) ? [...f.value] : [];
        else if (f.type === 'checkbox') init[f.name] = Boolean(f.value);
        else init[f.name] = f.value ?? '';
      }
      setValues(init);
      setFieldError({ field: '', message: '' });
      setGeneralError('');
      setBusy(false);
      inputRefs.current = {};
      if (!el.open) el.showModal();
      setTimeout(() => {
        el.querySelector('input:not([type="hidden"]),select,textarea')?.focus();
      }, 0);
    } else if (el.open) {
      el.close();
    }
  }, [dlg]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!dlg || busy) return;
    setFieldError({ field: '', message: '' });
    setGeneralError('');
    setBusy(true);
    try {
      const result = await dlg.onSubmit(values);
      settleDialog(result);
    } catch (err) {
      if (err?.field && dlg.fields.some((f) => f.name === err.field)) {
        setFieldError({ field: err.field, message: err.message });
        inputRefs.current[err.field]?.focus?.();
      } else {
        setGeneralError(err?.message || String(err));
      }
      setBusy(false);
    }
  };

  return (
    <dialog
      id="dialog"
      ref={dialogRef}
      className="dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) settleDialog(null);
      }}
    >
      {dlg && (
        <form method="dialog" noValidate onSubmit={handleSubmit}>
          <h2>{dlg.title}</h2>
          {dlg.text && <p>{dlg.text}</p>}

          {(dlg.fields || []).map((f) => {
            const hasErr = fieldError.field === f.name;
            if (f.type === 'checkbox') {
              return (
                <label className={`check ${f.class || ''}`} key={f.name}>
                  <input
                    ref={(el) => {
                      inputRefs.current[f.name] = el;
                    }}
                    type="checkbox"
                    name={f.name}
                    id={`f-${f.name}`}
                    checked={Boolean(values[f.name])}
                    disabled={Boolean(f.disabled)}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.name]: e.target.checked }))}
                  />
                  {f.label}
                </label>
              );
            }
            if (f.type === 'checks') {
              const selectedList = Array.isArray(values[f.name]) ? values[f.name] : [];
              return (
                <div className={`field ${f.class || ''}${hasErr ? ' has-error' : ''}`} key={f.name}>
                  <span>{f.label}</span>
                  <div className="checks" role="group" aria-label={f.label}>
                    {(f.options || []).map(([v, label]) => (
                      <label className="check-chip" key={v}>
                        <input
                          type="checkbox"
                          value={v}
                          checked={selectedList.includes(v)}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...selectedList, v]
                              : selectedList.filter((item) => item !== v);
                            setValues((prev) => ({ ...prev, [f.name]: next }));
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                  {f.help && <small>{f.help}</small>}
                  {hasErr && <span className="field-error">{fieldError.message}</span>}
                </div>
              );
            }
            return (
              <label className={`field ${f.class || ''}${hasErr ? ' has-error' : ''}`} key={f.name}>
                <span>{f.label}</span>
                {f.type === 'select' ? (
                  <select
                    ref={(el) => {
                      inputRefs.current[f.name] = el;
                    }}
                    name={f.name}
                    id={`f-${f.name}`}
                    required={Boolean(f.required)}
                    disabled={Boolean(f.disabled)}
                    value={values[f.name] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                  >
                    {(f.options || []).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                ) : f.type === 'textarea' ? (
                  <textarea
                    ref={(el) => {
                      inputRefs.current[f.name] = el;
                    }}
                    name={f.name}
                    id={`f-${f.name}`}
                    rows={f.rows || 3}
                    placeholder={f.placeholder || ''}
                    required={Boolean(f.required)}
                    disabled={Boolean(f.disabled)}
                    value={values[f.name] ?? ''}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                  />
                ) : (
                  <>
                    <input
                      ref={(el) => {
                        inputRefs.current[f.name] = el;
                      }}
                      name={f.name}
                      id={`f-${f.name}`}
                      type={f.type || 'text'}
                      placeholder={f.placeholder || ''}
                      autoComplete={f.autocomplete || 'off'}
                      min={f.min}
                      max={f.max}
                      step={f.step}
                      inputMode={f.inputMode}
                      list={f.suggestions ? `dl-${f.name}` : undefined}
                      required={Boolean(f.required)}
                      disabled={Boolean(f.disabled)}
                      value={values[f.name] ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                    />
                    {f.suggestions && (
                      <datalist id={`dl-${f.name}`}>
                        {f.suggestions.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    )}
                  </>
                )}
                {f.help && <small>{f.help}</small>}
                {hasErr && <span className="field-error">{fieldError.message}</span>}
              </label>
            );
          })}

          <p className="form-error" role="alert" hidden={!generalError}>
            {generalError}
          </p>

          <div className="dialog-actions">
            <button
              className="btn ghost"
              type="button"
              disabled={busy}
              onClick={() => settleDialog(null)}
            >
              Cancel
            </button>
            <button className={`btn ${dlg.danger ? 'danger' : 'primary'}`} type="submit" disabled={busy}>
              {dlg.submit}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
