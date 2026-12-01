// Shared pieces of the admin panel: talking to the API, building the page safely, formatting, dialogs and toasts.
// Pages build their HTML with h(), which only ever adds text as text, so nothing typed by a customer can run as code.
import { handleDemoApi } from './demo.js';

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
  if (token === 'demo-admin-token') {
    return handleDemoApi(path, body);
  }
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
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') { signedOut(data.error); }
  if (!res.ok) {
    const err = new Error(data.error || `Something went wrong (${res.status}).`);
    err.field = data.field; err.status = res.status; err.code = data.code;
    throw err;
  }
  return data;
}

export function loginWithDemo(email = 'karthi@gmail.com') {
  return handleDemoApi('/login', { email });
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

// ---------- order words ----------
export const PAYMENT = {
  awaiting_payment: { label: 'Awaiting payment', tone: 'wait' },
  verifying: { label: 'Verify UTR', tone: 'wait' },
  paid: { label: 'Paid', tone: 'ok' },
  rejected: { label: 'UTR rejected', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'muted' }
};
export const STEPS = ['packed', 'shipped', 'out_for_delivery', 'delivered'];
export const STEP = { packed: 'Packed', shipped: 'Shipped', out_for_delivery: 'Out for delivery', delivered: 'Delivered' };

export function badge(text, tone = '') { return h('span', { class: `badge ${tone}` }, text); }
export const paymentBadge = o => badge(PAYMENT[o.status]?.label || o.status, PAYMENT[o.status]?.tone);
export function deliveryBadge(o) {
  if (o.status === 'cancelled') return o.refundDue ? badge('Refund due', 'bad') : null;
  if (o.status !== 'paid') return null;
  if (!o.deliveryStep) return badge('To pack', 'info');
  return badge(STEP[o.deliveryStep], o.deliveryStep === 'delivered' ? 'ok' : 'info');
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
export function toast(text, { tone = '', action = null, ms = 5000 } = {}) {
  const el = h('div', { class: `toast ${tone}` }, h('span', {}, text),
    action ? h('button', { class: 'btn small', type: 'button', on: { click: () => { action.run(); el.remove(); } } }, action.label) : null);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), ms);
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
  return Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.type === 'checkbox' ? el.checked : el.value]));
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
