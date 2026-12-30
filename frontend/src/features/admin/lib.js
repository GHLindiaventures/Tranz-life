// Shared API client, formatting helpers, theme/range state, and toast/dialog stores for the Admin panel.
const rawApi = process.env.NEXT_PUBLIC_PAYMENT_API || '';
const cleanApi = rawApi.trim().replace(/\/+$/, '');

export const SHOP_API = cleanApi || '/api';
export const API = cleanApi
  ? cleanApi.endsWith('/api')
    ? `${cleanApi}/admin`
    : `${cleanApi}/api/admin`
  : '/api/admin';

// ---------- auth token ----------
let token = null;
let signedOut = () => {};
if (typeof window !== 'undefined') {
  try {
    token = localStorage.getItem('tl-admin-token') || sessionStorage.getItem('tl-admin-token');
  } catch {}
}

export const hasToken = () => !!token;

export function setToken(value, remember = true) {
  token = value;
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      if (remember) localStorage.setItem('tl-admin-token', value);
      else sessionStorage.setItem('tl-admin-token', value);
    } else {
      localStorage.removeItem('tl-admin-token');
      sessionStorage.removeItem('tl-admin-token');
    }
  } catch {}
}

export function onSignedOut(fn) {
  signedOut = fn || (() => {});
}

// ---------- API requests ----------
export async function api(path, body) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const isBlob = typeof Blob !== 'undefined' && body instanceof Blob;
  if (body !== undefined) {
    headers['Content-Type'] = isBlob ? body.type || 'application/octet-stream' : 'application/json';
  }
  let res;
  try {
    res = await fetch(API + path, {
      method: body === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      headers,
      body: body === undefined ? undefined : isBlob ? body : JSON.stringify(body)
    });
  } catch {
    throw new Error(`Could not reach backend server at ${API}. Check your backend status.`);
  }
  const data = await res.json().catch(() => null);
  if (data === null) throw new Error('The admin server is not connected on this website.');
  // a 401 on the sign-in itself (wrong password, wrong emailed code) is an answer to show, not a signed-out session
  if (res.status === 401 && !path.startsWith('/login')) signedOut(data.error);
  if (!res.ok) {
    const err = new Error(data.error || `Something went wrong (${res.status}).`);
    err.field = data.field;
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

export async function uploadFile(path, file) {
  let res;
  try {
    res = await fetch(API + path, {
      method: 'POST',
      cache: 'no-store',
      body: file,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': file.type || 'application/octet-stream',
        'X-File-Name': file.name.replace(/[^\w.\- ]+/g, '')
      }
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) signedOut(data.error);
  if (!res.ok) throw new Error(data.error || `The upload failed (${res.status}).`);
  return data;
}

export async function openFile(path) {
  const tab = window.open('', '_blank');
  const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) {
    tab?.close();
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Could not open the file.');
  }
  const url = URL.createObjectURL(await res.blob());
  if (tab) tab.location.href = url;
  else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function download(path) {
  const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Could not download the file.');
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'export.csv';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Shrinks uploaded product/story images on the client (at most 1200 px longest side).
const MAX_PHOTO_SIDE = 1200;
export async function shrinkPhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP photo.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const draw = (background) => {
    const ctx = canvas.getContext('2d');
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  };
  const blobOf = (type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  draw();
  const webp = await blobOf('image/webp', 0.86);
  if (webp?.type === 'image/webp') return webp;
  draw('#ffffff');
  return blobOf('image/jpeg', 0.86);
}

// ---------- formatting ----------
const IN = new Intl.NumberFormat('en-IN');
export const num = (n) => IN.format(Number(n) || 0);
export const inr = (n) => `₹${IN.format(Number(n) || 0)}`;

export function compactInr(n) {
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(1)}L`;
  if (n >= 1e4) return `₹${Math.round(n / 1e3)}K`;
  return inr(n);
}

export const dateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      })
    : '';

export const date = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export function ago(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return date(iso);
}

export const utrText = (u) => (u ? String(u).replace(/(\d{4})(?=\d)/g, '$1 ') : '');
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const pct = (v) => `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`;
export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';
export const shortName = (name) => String(name || '').replace(/^TranzLife /, '');

// ---------- theme ----------
export function currentTheme() {
  if (typeof window === 'undefined') return 'light';
  try {
    const t = localStorage.getItem('tl-admin-theme');
    if (t === 'light' || t === 'dark') return t;
  } catch {}
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function setTheme(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('tl-admin-theme', theme);
  } catch {}
}

// ---------- date ranges ----------
export const RANGES = [
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['90d', 'Last 90 days'],
  ['month', 'This month'],
  ['365d', 'Last 12 months'],
  ['custom', 'Custom dates']
];

export const PREVIOUS = {
  today: 'yesterday',
  '7d': 'the 7 days before',
  '30d': 'the 30 days before',
  '90d': 'the 90 days before',
  month: 'the same days last month',
  '365d': 'the 12 months before',
  custom: 'the period before'
};

const RANGE_KEY = 'tl-admin-range-v2';
export const todayIst = () => new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 10);

export function readRange() {
  if (typeof window === 'undefined') return { range: '30d', from: todayIst(), to: todayIst() };
  try {
    const v = JSON.parse(localStorage.getItem(RANGE_KEY));
    if (RANGES.some(([k]) => k === v?.range)) return v;
  } catch {}
  return { range: '30d', from: todayIst(), to: todayIst() };
}

export function saveRange(r) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RANGE_KEY, JSON.stringify(r));
  } catch {}
}

export function rangeQuery(r) {
  return r.range === 'custom' ? `range=custom&from=${r.from}&to=${r.to}` : `range=${r.range}`;
}

// ---------- order vocabulary ----------
export const PAYMENT = {
  awaiting_payment: { label: 'Awaiting payment', tone: 'wait' },
  verifying: { label: 'Pending review', tone: 'wait' },
  paid: { label: 'Paid', tone: 'ok' },
  // cash on delivery: confirmed, the courier collects the total (paid when delivered)
  cod: { label: 'COD · to collect', tone: 'wait' },
  rejected: { label: 'Rejected', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'muted' }
};

export const GATEWAY = { razorpay: 'Razorpay', cashfree: 'Cashfree' };
export const gatewayLabel = (id) => GATEWAY[id] || 'Razorpay';
export const STEPS = ['packed', 'shipped', 'out_for_delivery', 'delivered'];
export const STEP = {
  packed: 'Packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  returned: 'Delivery failed'
};

// ---------- reactive toast store ----------
let toastSeq = 0;
let toasts = [];
const toastListeners = new Set();
const emitToasts = () => toastListeners.forEach((fn) => fn());

export function toast(text, { tone = '', action = null, ms = 5000 } = {}) {
  const id = ++toastSeq;
  const item = { id, text: String(text ?? ''), tone, action };
  toasts = [...toasts, item];
  emitToasts();
  setTimeout(() => removeToast(id), ms);
}

export function removeToast(id) {
  const next = toasts.filter((t) => t.id !== id);
  if (next.length !== toasts.length) {
    toasts = next;
    emitToasts();
  }
}

export function subscribeToasts(fn) {
  toastListeners.add(fn);
  return () => toastListeners.delete(fn);
}

export function getToastsSnapshot() {
  return toasts;
}

const EMPTY_TOASTS = [];
export function getToastsServerSnapshot() {
  return EMPTY_TOASTS;
}

// ---------- reactive form / confirm dialog store ----------
let dlgSeq = 0;
let dlgState = null;
const dlgListeners = new Set();
const emitDlg = () => dlgListeners.forEach((fn) => fn());

export function formDialog({ title, text = '', fields = [], submit = 'Save', danger = false, onSubmit }) {
  return new Promise((resolve) => {
    dlgState = { id: ++dlgSeq, title, text, fields, submit, danger, onSubmit, resolve };
    emitDlg();
  });
}

export function confirmDialog({ title, text = '', confirm = 'Yes', danger = false }) {
  return formDialog({ title, text, fields: [], submit: confirm, danger, onSubmit: () => true }).then(Boolean);
}

export function settleDialog(result = null) {
  const cur = dlgState;
  dlgState = null;
  emitDlg();
  cur?.resolve?.(result);
}

export function subscribeDialog(fn) {
  dlgListeners.add(fn);
  return () => dlgListeners.delete(fn);
}

export function getDialogSnapshot() {
  return dlgState;
}

export function getDialogServerSnapshot() {
  return null;
}
