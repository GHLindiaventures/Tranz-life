// Shared pieces of the admin panel: talking to the API, building the page safely, formatting, dialogs and toasts.
// Pages build their HTML with h(), which only ever adds text as text, so nothing typed by a customer can run as code.

// Dynamic API endpoints: respects VITE_PAYMENT_API when deploying live frontend separately from backend
const rawApi = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PAYMENT_API) || '';
const cleanApi = rawApi.trim().replace(/\/+$/, '');

export const SHOP_API = cleanApi || '/api';
export const API = cleanApi
  ? (cleanApi.endsWith('/api') ? `${cleanApi}/admin` : `${cleanApi}/api/admin`)
  : '/api/admin';

// ---------- the API ----------
let token = null;
let signedOut = () => { };
try {
  token = localStorage.getItem('tl-admin-token') || sessionStorage.getItem('tl-admin-token');
} catch (e) { }

export const hasToken = () => !!token;
export function setToken(value, remember = true) {
  token = value;
  try {
    if (value) {
      if (remember) {
        localStorage.setItem('tl-admin-token', value);
      } else {
        sessionStorage.setItem('tl-admin-token', value);
      }
    } else {
      localStorage.removeItem('tl-admin-token');
      sessionStorage.removeItem('tl-admin-token');
    }
  } catch (e) { }
}
export function onSignedOut(fn) { signedOut = fn; }

// GET when there is no body, POST otherwise. body: an object (sent as JSON) or a Blob (sent as itself, e.g. a photo).
// Errors carry the server's message (err.message) and the form field it is about (err.field).
export async function api(path, body) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const isBlob = body instanceof Blob;
  if (body !== undefined) headers['Content-Type'] = isBlob ? (body.type || 'application/octet-stream') : 'application/json';
  let res;
  try {
    res = await fetch(API + path, {
      method: body === undefined ? 'GET' : 'POST', cache: 'no-store', headers,
      body: body === undefined ? undefined : isBlob ? body : JSON.stringify(body)
    });
  } catch (e) { throw new Error('Could not reach backend server at ' + API + '. Check your backend status.'); }
  const data = await res.json().catch(() => null);
  // not JSON: there is no API behind this address (a static copy of the website), whatever the status says
  if (data === null) throw new Error('The admin server is not connected on this website.');
  // a 401 on the sign-in itself (wrong password, wrong emailed code) is an answer to show, not a signed-out session
  if (res.status === 401 && !path.startsWith('/login')) { signedOut(data.error); }
  if (!res.ok) {
    const err = new Error(data.error || `Something went wrong (${res.status}).`);
    err.field = data.field; err.status = res.status; err.code = data.code;
    throw err;
  }
  return data;
}

// sends a file itself (a PDF or photo), with its name in X-File-Name
export async function uploadFile(path, file) {
  let res;
  try {
    res = await fetch(API + path, {
      method: 'POST', cache: 'no-store', body: file,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': file.name.replace(/[^\w.\- ]+/g, '') }
    });
  } catch (e) { throw new Error('Could not reach the server. Check your connection and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) signedOut(data.error);
  if (!res.ok) throw new Error(data.error || `The upload failed (${res.status}).`);
  return data;
}

// opens a private file from the API (a licence's document) in a new tab, with the sign-in token
export async function openFile(path) {
  const tab = window.open('', '_blank');
  const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) { tab?.close(); const data = await res.json().catch(() => ({})); throw new Error(data.error || 'Could not open the file.'); }
  const url = URL.createObjectURL(await res.blob());
  if (tab) tab.location.href = url; else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// downloads a file the API makes (a CSV export) with the sign-in token
export async function download(path) {
  const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(data.error || 'Could not download the file.'); }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'export.csv';
  const url = URL.createObjectURL(await res.blob());
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- building the page ----------
// h('a', { class:'link', href:'#/orders', on:{ click } }, 'Orders', child, [more children])
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  setProps(el, props);
  append(el, children);
  return el;
}

// the same for SVG elements (the chart)
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
  append(el, children);
  return el;
}

// attributes whose same-named property cannot be set (input.list is read-only)
const ATTRIBUTE_ONLY = new Set(['list', 'form']);

function setProps(el, props) {
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'on') for (const [ev, fn] of Object.entries(value)) el.addEventListener(ev, fn);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'text') el.textContent = value;
    else if (key in el && !key.includes('-') && !ATTRIBUTE_ONLY.has(key)) el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

// replaces what is inside an element
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

// a small inline icon from a fixed path (never from data)
export function icon(path) {
  return svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
    svg('path', { d: path }));
}

// ---------- formatting ----------
const IN = new Intl.NumberFormat('en-IN');
export const num = n => IN.format(Number(n) || 0);
export const inr = n => `₹${IN.format(Number(n) || 0)}`;
// compact for chart axes: 950, 1.2K, 12K, 1.5L (lakh), 1.2Cr
export function compactInr(n) {
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(1)}L`;
  if (n >= 1e4) return `₹${Math.round(n / 1e3)}K`;
  return inr(n);
}
export const dateTime = iso => iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
export const date = iso => iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export function ago(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return date(iso);
}
export const utrText = u => u ? String(u).replace(/(\d{4})(?=\d)/g, '$1 ') : '';
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
// a rate from 0 to 1 as "12%" (one decimal below 10%)
export const pct = v => `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`;
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
export const shortName = name => String(name || '').replace(/^TranzLife /, '');

// ---------- light and dark ----------
// remembered per browser; the first time it follows the computer's setting
export function currentTheme() {
  try { const t = localStorage.getItem('tl-admin-theme'); if (t === 'light' || t === 'dark') return t; } catch (e) { }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('tl-admin-theme', theme); } catch (e) { }
}

// ---------- date ranges (dashboard and analytics) ----------
// One choice, remembered across pages and visits. Each range is compared with the period of the same length before.
export const RANGES = [['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['month', 'This month'], ['365d', 'Last 12 months'], ['custom', 'Custom dates']];
export const PREVIOUS = { today: 'yesterday', '7d': 'the 7 days before', '30d': 'the 30 days before', '90d': 'the 90 days before', month: 'the same days last month', '365d': 'the 12 months before', custom: 'the period before' };
const RANGE_KEY = 'tl-admin-range-v2';
const todayIst = () => new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 10);

export function readRange() {
  try { const v = JSON.parse(localStorage.getItem(RANGE_KEY)); if (RANGES.some(([k]) => k === v?.range)) return v; } catch (e) { }
  return { range: '30d', from: todayIst(), to: todayIst() };
}
export function rangeQuery(r) {
  return r.range === 'custom' ? `range=custom&from=${r.from}&to=${r.to}` : `range=${r.range}`;
}

// the range menu (with two dates for "Custom"); onChange(range) after a choice
export function rangePicker(r, onChange) {
  const save = next => {
    Object.assign(r, next);
    try { localStorage.setItem(RANGE_KEY, JSON.stringify(r)); } catch (e) { }
    onChange(r);
  };
  const from = h('input', { type: 'date', value: r.from, max: todayIst(), 'aria-label': 'From' });
  const to = h('input', { type: 'date', value: r.to, max: todayIst(), 'aria-label': 'To' });
  const custom = h('form', { class: 'range-custom', hidden: r.range !== 'custom', on: { submit: e => { e.preventDefault(); if (from.value && to.value) save({ from: from.value, to: to.value }); } } },
    from, h('span', { 'aria-hidden': 'true' }, '–'), to, h('button', { class: 'btn small', type: 'submit' }, 'Apply'));
  const select = h('select', {
    class: 'range-select', 'aria-label': 'Date range', on: {
      change: e => { custom.hidden = e.target.value !== 'custom'; if (e.target.value !== 'custom') save({ range: e.target.value }); else r.range = 'custom'; }
    }
  }, RANGES.map(([k, label]) => h('option', { value: k, selected: k === r.range }, label)));
  return h('div', { class: 'range' }, select, custom);
}

// "▲ 12%" against the period before. invert: for numbers where down is good. points: rates, shown in % points.
export function delta(now, before, { invert = false, points = false } = {}) {
  const tone = good => `delta ${good ? 'up' : 'down'}`;
  if (points) {
    const p = Math.round((now - before) * 100);
    if (!p) return h('span', { class: 'delta flat' }, '± 0 pts');
    return h('span', { class: tone(invert ? p < 0 : p > 0), title: 'Change in percentage points' }, `${p > 0 ? '▲' : '▼'} ${Math.abs(p)} pts`);
  }
  if (!before && !now) return h('span', { class: 'delta flat' }, 'no change');
  if (!before) return h('span', { class: 'delta up' }, 'new');
  const change = Math.round(((now - before) / before) * 100);
  if (!change) return h('span', { class: 'delta flat' }, '± 0%');
  return h('span', { class: tone(invert ? change < 0 : change > 0), title: 'Compared with the period before' }, `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}%`);
}

// horizontal bars: [{ key, label, value, text, href, muted }]
export function barRows(rows, emptyText = 'Nothing in this period.') {
  if (!rows.length) return h('p', { class: 'muted' }, emptyText);
  const max = Math.max(1, ...rows.map(r => r.value));
  return h('div', { class: 'bars' }, rows.map(r => {
    const fillEl = h('i', { class: r.muted ? 'muted' : '' });
    fillEl.style.width = r.value > 0 ? `${Math.max(1.5, (r.value / max) * 100)}%` : '0';
    return h(r.href ? 'a' : 'div', { class: 'bar-row', href: r.href, title: `${r.label}: ${r.text}` },
      h('span', {}, r.label), h('span', { class: 'bar-track' }, fillEl), h('b', { class: 'num' }, r.text));
  }));
}

// one bar split in two (prepaid vs …, new vs returning) with a legend under it
export function split(a, b) {
  const total = a.n + b.n;
  if (!total) return h('p', { class: 'muted' }, 'Nothing in this period.');
  const share = Math.round((a.n / total) * 100);
  const part = (n, cls, width) => { const el = h('i', { class: cls }); el.style.width = `${width}%`; return n ? el : null; };
  return h('div', {},
    h('div', { class: 'split', role: 'img', 'aria-label': `${a.label} ${share}%, ${b.label} ${100 - share}%` },
      part(a.n, 'c1', share), part(b.n, 'c2', 100 - share)),
    h('div', { class: 'split-legend' },
      h('div', {}, h('i', { class: 'c1' }), a.label, h('b', {}, `${share}% · ${a.text}`)),
      h('div', {}, h('i', { class: 'c2' }), b.label, h('b', {}, `${100 - share}% · ${b.text}`))));
}

// a key number: label with its change, the number, a small trend line, and a line under it
export function kpi({ label, value, title, change, spark, foot }) {
  return h('div', { class: 'kpi' },
    h('div', { class: 'kpi-label' }, h('span', { class: 'eyebrow' }, label), change),
    h('strong', { class: 'kpi-value', title }, value),
    spark || null,
    foot ? h('div', { class: 'kpi-foot' }, foot) : null);
}

// ---------- order words ----------
export const PAYMENT = {
  awaiting_payment: { label: 'Awaiting payment', tone: 'wait' },
  verifying: { label: 'Pending review', tone: 'wait' },
  paid: { label: 'Paid', tone: 'ok' },
  rejected: { label: 'Rejected', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'muted' }
};
// the payment gateway that took a payment (staff only: customers never see which one)
export const GATEWAY = { razorpay: 'Razorpay', cashfree: 'Cashfree' };
export const gatewayLabel = id => GATEWAY[id] || 'Razorpay';
export const STEPS = ['packed', 'shipped', 'out_for_delivery', 'delivered'];
export const STEP = { packed: 'Packed', shipped: 'Shipped', out_for_delivery: 'Out for delivery', delivered: 'Delivered', returned: 'Delivery failed' };

export function badge(text, tone = '') { return h('span', { class: `badge ${tone}` }, text); }
export const paymentBadge = o => badge(PAYMENT[o.status]?.label || o.status, PAYMENT[o.status]?.tone);
export function deliveryBadge(o) {
  if (o.status === 'cancelled') return o.refundDue ? badge('Refund due', 'bad') : null;
  if (o.status !== 'paid') return null;
  const step = !o.deliveryStep ? badge('To pack', 'info')
    : badge(STEP[o.deliveryStep], o.deliveryStep === 'delivered' ? 'ok' : o.deliveryStep === 'returned' ? 'bad' : 'info');
  return o.returnRefundDue > 0 ? [step, ' ', badge(`Refund due · ${inr(o.returnRefundDue)}`, 'bad')] : step;
}

// ---------- page helpers ----------
export const loading = text => h('p', { class: 'loading' }, text || 'Loading…');
export const problem = err => h('p', { class: 'problem', role: 'alert' }, err?.message || String(err));
export const empty = text => h('p', { class: 'empty' }, text);

export function pageHead(title, sub, ...actions) {
  return h('div', { class: 'page-head' },
    h('div', {}, h('h1', {}, title), sub ? h('p', {}, sub) : null),
    actions.length ? h('div', { class: 'page-actions' }, actions) : null);
}

// "‹ Previous   Page 2 of 7   Next ›", calling go(page)
export function pager(page, pages, go) {
  if (pages <= 1) return null;
  return h('nav', { class: 'pager', 'aria-label': 'Pages' },
    h('button', { class: 'btn small', type: 'button', disabled: page <= 1, on: { click: () => go(page - 1) } }, '‹ Previous'),
    h('span', {}, `Page ${page} of ${pages}`),
    h('button', { class: 'btn small', type: 'button', disabled: page >= pages, on: { click: () => go(page + 1) } }, 'Next ›'));
}

// a table: columns [{ title, cell:row => content, class }], onRow(row) makes rows clickable (and keyboard-openable)
export function table(columns, rows, onRow) {
  return h('div', { class: 'table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, columns.map(c => h('th', { class: c.class || '' }, c.title)))),
    h('tbody', {}, rows.map(row => h('tr', onRow ? {
      class: 'clickable', tabIndex: 0,
      on: { click: e => { if (!e.target.closest('a,button')) onRow(row); }, keydown: e => { if (e.key === 'Enter') onRow(row); } }
    } : {}, columns.map(c => h('td', { class: c.class || '' }, c.cell(row))))))));
}

export function copyButton(value) {
  return h('button', {
    class: 'copy', type: 'button', on: {
      click: async e => {
        try { await navigator.clipboard.writeText(value); e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1500); } catch (err) { }
      }
    }
  }, 'Copy');
}

// ---------- toasts ----------
function hideToastsIfEmpty(host) {
  if (!host.children.length && typeof host.hidePopover === 'function' && host.matches(':popover-open')) {
    try { host.hidePopover(); } catch (err) {}
  }
}

export function toast(text, { tone = '', action = null, ms = 5000 } = {}) {
  const host = document.getElementById('toasts');
  if (!host) return;
  if ('popover' in host && !host.hasAttribute('popover')) host.setAttribute('popover', 'manual');
  const el = h('div', { class: `toast ${tone}` }, h('span', {}, text),
    action ? h('button', { class: 'btn small', type: 'button', on: { click: () => { action.run(); el.remove(); hideToastsIfEmpty(host); } } }, action.label) : null);
  host.append(el);
  if (typeof host.showPopover === 'function') {
    try {
      if (host.matches(':popover-open')) host.hidePopover();
      host.showPopover();
    } catch (err) {}
  }
  setTimeout(() => { el.remove(); hideToastsIfEmpty(host); }, ms);
}

// ---------- dialogs ----------
const dialog = () => document.getElementById('dialog');

// a form in a dialog. fields: [{ name, label, type, value, required, options:[[value, label]], help, rows, min, max }]
// onSubmit(values) may throw: the message shows next to the field it is about. Resolves with onSubmit's result, or
// null when closed.
export function formDialog({ title, text, fields, submit = 'Save', danger = false, onSubmit }) {
  return new Promise(resolve => {
    const d = dialog();
    const inputs = {};
    const errorEl = h('p', { class: 'form-error', role: 'alert', hidden: true });
    const button = h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, type: 'submit' }, submit);
    const form = h('form', { method: 'dialog', novalidate: true },
      h('h2', {}, title), text ? h('p', {}, text) : null,
      fields.map(f => field(f, inputs)),
      errorEl,
      h('div', { class: 'dialog-actions' },
        h('button', { class: 'btn ghost', type: 'button', on: { click: () => { d.close(); } } }, 'Cancel'), button));
    let result = null;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      clearErrors(form); errorEl.hidden = true; button.disabled = true;
      try { result = await onSubmit(readValues(inputs)); d.close(); }
      catch (err) { showError(err, inputs, errorEl); }
      finally { button.disabled = false; }
    });
    d.addEventListener('close', () => resolve(result), { once: true });
    fill(d, form);
    d.showModal();
    form.querySelector('input:not([type="hidden"]),select,textarea')?.focus();
  });
}

// asks yes or no
export function confirmDialog({ title, text, confirm = 'Yes', danger = false }) {
  return formDialog({ title, text, fields: [], submit: confirm, danger, onSubmit: () => true }).then(Boolean);
}

// one labelled form field, remembered in `inputs` under its name
export function field(f, inputs) {
  let input;
  const common = { name: f.name, id: `f-${f.name}`, required: !!f.required, disabled: !!f.disabled };
  if (f.type === 'select') input = h('select', common, f.options.map(([v, label]) => h('option', { value: v, selected: String(f.value ?? '') === String(v) }, label)));
  else if (f.type === 'textarea') input = h('textarea', { ...common, rows: f.rows || 3, placeholder: f.placeholder || '' }, f.value ?? '');
  else if (f.type === 'checks') {
    // several choices: options [[value, label]], value: the chosen values; read back as an array
    const group = h('div', { class: 'checks', role: 'group', 'aria-label': f.label, dataset: { checks: '1' } },
      f.options.map(([v, label]) => h('label', { class: 'check-chip' }, h('input', { type: 'checkbox', value: v, checked: (f.value || []).includes(v) }), h('span', {}, label))));
    inputs[f.name] = group;
    return h('div', { class: `field ${f.class || ''}`, dataset: { field: f.name } }, h('span', {}, f.label), group, f.help ? h('small', {}, f.help) : null);
  }
  else if (f.type === 'checkbox') {
    input = h('input', { ...common, type: 'checkbox', checked: !!f.value });
    inputs[f.name] = input;
    return h('label', { class: `check ${f.class || ''}` }, input, f.label);
  } else input = h('input', {
    ...common, type: f.type || 'text', value: f.value ?? '', placeholder: f.placeholder || '',
    autocomplete: f.autocomplete || 'off', min: f.min, max: f.max, step: f.step, inputMode: f.inputMode,
    list: f.suggestions ? `dl-${f.name}` : null
  });
  inputs[f.name] = input;
  // suggestions: a list to pick from that still lets them type something else
  const suggestions = f.suggestions ? h('datalist', { id: `dl-${f.name}` }, f.suggestions.map(s => h('option', { value: s }))) : null;
  return h('label', { class: `field ${f.class || ''}`, dataset: { field: f.name } }, h('span', {}, f.label), input, suggestions, f.help ? h('small', {}, f.help) : null);
}

export function readValues(inputs) {
  return Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k,
    el.dataset?.checks ? [...el.querySelectorAll('input:checked')].map(i => i.value) : el.type === 'checkbox' ? el.checked : el.value]));
}

export function clearErrors(form) {
  form.querySelectorAll('.has-error').forEach(el => el.classList.remove('has-error'));
  form.querySelectorAll('.field-error').forEach(el => el.remove());
}

// shows a server error next to its field (err.field), or in the form's error line
export function showError(err, inputs, errorEl) {
  const input = err.field && inputs[err.field];
  if (input) {
    const label = input.closest('.field');
    label?.classList.add('has-error');
    label?.append(h('span', { class: 'field-error' }, err.message));
    input.focus();
  } else { errorEl.hidden = false; errorEl.textContent = err.message; }
}
