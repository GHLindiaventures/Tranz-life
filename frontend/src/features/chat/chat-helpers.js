// Pure helpers for the TranzLife Assistant UI: context readers, markdown/link tokenizer, SSE client and storage.
import { cart, thumbs } from '../../site/state.js';
import { SHIPPING } from '../../data/shipping.js';
import { findProduct, isSoldOut } from '../products/catalogue.js';
import { SHOTS } from '../products/product-images.js';
import { cleanHref } from '../../utils/routes.js';

const STORAGE_KEY = 'tl.chat.v1';
const WELCOME_TEXT = 'I can help you pick the right product, explain how to use it, or check on your order.';

const QUICK_ITEMS = [
  { label: 'Help me pick a product', icon: 'sparkle' },
  { label: 'Prices & how to use', icon: 'bars' },
  { label: 'Delivery & returns', icon: 'truck' },
  { label: 'Contact support', icon: 'bubble' }
];

const TEASER_HINTS = [
  ['Questions about our ', 'products or your order', '?'],
  ['Ask about ', 'prices, ingredients & how to use', ''],
  ['Track an order', ' or request a callback']
];

const SAFE_HREF = /^(?:mailto:info@tranzlife\.in|tel:\+?(?:91)?915039444[23]|https:\/\/tranzlife\.in(?:\/[^\s)]*)?|\/?(?:(?:index|policies|account|stories|sitemap)(?:\.html)?)(?:#[a-z0-9_-]+)?|\/(?:policies|account)\/[a-z0-9_-]+|\/#[a-z0-9_-]+|\/)$/i;
const TOKEN_RE = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|(https:\/\/tranzlife\.in(?:\/[^\s<>)]*)?|\/(?:policies|account)\/[a-z0-9_-]+|\/(?:policies|account|stories|sitemap)(?:#[a-z0-9_-]+)?|\/#[a-z0-9_-]+|\/?(?:index|policies|account|stories|sitemap)\.html(?:#[a-z0-9_-]+)?|info@tranzlife\.in)/gi;

const LINK_LABELS = {
  'account#orders': 'My Orders',
  'account': 'My Account',
  'policies#shipping': 'Shipping Policy',
  'policies#refunds': 'Cancellation & Refunds',
  'policies#terms': 'Terms & Conditions',
  'policies#privacy': 'Privacy Policy',
  'policies#disclaimer': 'Health Disclaimer',
  'policies#grievance': 'Contact & Grievance',
  'policies': 'Policies',
  '#contact': 'Contact Form',
  '#shop': 'Shop Products',
  'stories': 'Wellness Stories',
  'sitemap': 'Sitemap'
};

const PAGE_LINKS = {
  'shipping policy': '/policies/shipping',
  'cancellation & refunds': '/policies/refunds',
  'terms & conditions': '/policies/terms',
  'privacy policy': '/policies/privacy',
  'health disclaimer': '/policies/disclaimer',
  'contact & grievance': '/policies/grievance',
  'contact form': '/#contact',
  'my orders': '/account/orders',
  'my account': '/account',
  'shop products': '/#shop'
};

const PAGE_ALIASES = new Map([
  ['', 'index.html'],
  ['index', 'index.html'],
  ['index.html', 'index.html'],
  ['policies', 'policies.html'],
  ['policies.html', 'policies.html'],
  ['account', 'account.html'],
  ['account.html', 'account.html'],
  ['stories', 'stories.html'],
  ['stories.html', 'stories.html'],
  ['sitemap', 'sitemap.html'],
  ['sitemap.html', 'sitemap.html']
]);

function apiBase() {
  const api = String(process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
  return api ? (/\/api$/.test(api) ? api : `${api}/api`) : '/api';
}

const chatEndpoint = () => `${apiBase()}/chat`;
const escalateEndpoint = () => `${apiBase()}/chat/escalate`;

function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function imgSrc(entry) {
  if (!entry) return '';
  return typeof entry === 'string' ? entry : String(entry.src || '');
}

function resolveProductThumb(product) {
  if (!product?.id) return '';
  if (thumbs[product.id]) return imgSrc(thumbs[product.id]);
  if (SHOTS[product.id]) return imgSrc(SHOTS[product.id]);
  if (product.imageVersion) {
    return `${apiBase()}/products/${encodeURIComponent(product.id)}/image?v=${encodeURIComponent(product.imageVersion)}`;
  }
  return '';
}

function seedShotThumbs() {
  for (const [k, v] of Object.entries(SHOTS)) {
    const src = imgSrc(v);
    if (src) thumbs[k] ||= src;
  }
}

function currentPageContext() {
  if (typeof window === 'undefined') return null;
  const seg = (window.location.pathname.replace(/\/+$/, '').split('/').pop() || '').toLowerCase();
  const path = PAGE_ALIASES.get(seg) || 'index.html';
  const hash = /^#[a-z0-9_-]{1,50}$/i.test(window.location.hash || '') ? window.location.hash : '';
  return { path, ...(hash ? { hash } : {}) };
}

function currentBagContext() {
  const items = [];
  let itemCount = 0;
  let subtotalINR = 0;
  for (const [id, qty] of cart) {
    if (!Number.isInteger(qty) || qty <= 0) continue;
    const p = findProduct(id);
    itemCount += qty;
    if (p && !isSoldOut(id)) subtotalINR += (Number(p.price) || 0) * qty;
    items.push({ id, qty });
    if (items.length >= 10) break;
  }
  const freeFrom = SHIPPING.freeFrom;
  return {
    items,
    itemCount,
    subtotalINR,
    freeShippingFromINR: freeFrom,
    remainingForFreeShippingINR: subtotalINR > 0 ? Math.max(0, freeFrom - subtotalINR) : freeFrom
  };
}

function toCleanSiteHref(href) {
  const trimmed = String(href || '').trim();
  if (/^(?:mailto:|tel:)/i.test(trimmed)) return trimmed;
  if (/^https:\/\/tranzlife\.in/i.test(trimmed)) {
    return trimmed
      .replace(/\/(policies|account|stories|sitemap)\.html(#|$)/i, '/$1$2')
      .replace(/\/index\.html(#|$)/i, '/$1');
  }
  const normalized = trimmed
    .replace(/^\/?index(?:\.html)?(?:#([a-z0-9_-]+))?$/i, (_, h) => (h ? `/#${h}` : '/'))
    .replace(/^\/?(policies|account|stories|sitemap)(?:\.html)?(?:#([a-z0-9_-]+))?$/i, (_, p, h) => `/${p.toLowerCase()}${h ? `#${h}` : ''}`)
    .replace(/^#([a-z0-9_-]+)$/i, (_, h) => `/#${h}`);
  return cleanHref(normalized.startsWith('/') ? normalized : `/${normalized}`);
}

function friendlyLabel(href, rawLabel) {
  const label = String(rawLabel || '').replace(/^\*+|\*+$/g, '').trim();
  const key = String(href || '')
    .replace(/^https:\/\/tranzlife\.in/i, '')
    .replace(/\.html(?=#|$)/i, '')
    .replace(/^\//, '')
    .replace(/^(policies|account)\//, '$1#')
    .toLowerCase();
  if (!label || /(?:index|policies|account|stories|sitemap)\.html(?:#|$)/i.test(label) || /^\/(?:policies|account|stories|sitemap|#|$)/i.test(label) || /^https?:\/\//i.test(label)) {
    return LINK_LABELS[key] || LINK_LABELS[key.split('#')[0]] || 'Click here';
  }
  return label;
}

function normaliseSafeHref(raw) {
  const href = String(raw || '').trim();
  if (/^info@tranzlife\.in$/i.test(href)) return 'mailto:info@tranzlife.in';
  if (!SAFE_HREF.test(href)) return '';
  return toCleanSiteHref(href);
}

function cleanParenLinks(text) {
  const urlRe = '(?:https:\\/\\/tranzlife\\.in\\/)?(?:\\/?(?:account|policies|index|stories|sitemap)\\.html(?:#[a-z0-9_-]+)?|\\/(?:account|policies|stories|sitemap)(?:#[a-z0-9_-]+)?|\\/#[a-z0-9_-]+)';
  const namedRe = 'Shipping Policy|Cancellation & Refunds|Terms & Conditions|Privacy Policy|Health Disclaimer|Contact & Grievance|Contact Form|My Orders|My Account|Shop Products';
  let out = String(text || '');
  out = out.replace(/\[([^\]\n]+)\]\s*(?:[-–—:]\s*)?(?:\(\s*)?\[([^\]]+)\]\(([^)\s]+)\)(?:\s*\))?/gi,
    (_, a, b, url) => a.trim().toLowerCase() === b.trim().toLowerCase()
      ? `${a.trim()} [here](${url})`
      : `${a.trim()} — [${b.trim()}](${url})`);
  out = out.replace(new RegExp(`\\[([^\\]\\n]+)\\](?:[ \\t]*[-–—:][ \\t]*|[ \\t]+\\(\\s*)(${urlRe})\\s*\\)?`, 'gi'),
    (_, label, url) => `${label.trim()} [here](${url})`);
  out = out.replace(new RegExp(`\\b(${namedRe})\\b\\s*\\(\\s*(?:\\[[^\\]]+\\]\\(([^)\\s]+)\\)|(${urlRe}))\\s*\\)`, 'gi'),
    (_, name, mdUrl, rawUrl) => `[${name}](${mdUrl || rawUrl})`);
  out = out.replace(new RegExp(`\\b(${namedRe})\\b\\s*[-–—:]\\s*(?:\\[\\1\\]\\(([^)\\s]+)\\)|(${urlRe}))`, 'gi'),
    (_, name, mdUrl, rawUrl) => `${name} [here](${mdUrl || rawUrl})`);
  out = out.replace(new RegExp(`(^|[ \\t])\\(\\s*(?:\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)|(${urlRe}))\\s*\\)`, 'gi'),
    (_, pre, _label, mdUrl, rawUrl) => `${pre}[here](${mdUrl || rawUrl})`);
  out = out.replace(/\[([^\]\n]+)\](?!\()/g, (full, inner) => {
    if (inner.startsWith('[')) return full;
    const mapped = PAGE_LINKS[inner.trim().toLowerCase()];
    return mapped ? `[${inner.trim()}](${mapped})` : inner;
  });
  return out;
}

function tokenizeInline(text, depth = 0) {
  const src = String(text || '');
  const tokens = [];
  const re = new RegExp(TOKEN_RE.source, 'gi');
  let last = 0;
  for (let m; (m = re.exec(src));) {
    if (m.index > last) tokens.push({ kind: 'text', text: src.slice(last, m.index) });
    if (m[1] && m[2]) {
      const href = normaliseSafeHref(m[2]);
      const label = friendlyLabel(href || m[2], m[1]);
      tokens.push(href ? { kind: 'link', text: label, href } : { kind: 'text', text: label });
    } else if (m[3]) {
      tokens.push(depth < 2
        ? { kind: 'strong', children: tokenizeInline(m[3], depth + 1) }
        : { kind: 'text', text: m[3] });
    } else if (m[4]) {
      tokens.push(depth < 2
        ? { kind: 'em', children: tokenizeInline(m[4], depth + 1) }
        : { kind: 'text', text: m[4] });
    } else if (m[5]) {
      const href = normaliseSafeHref(m[5]);
      if (href) {
        tokens.push({
          kind: 'link',
          text: /^mailto:/i.test(href) ? m[5] : friendlyLabel(href, m[5]),
          href
        });
      } else {
        tokens.push({ kind: 'text', text: m[5] });
      }
    }
    last = re.lastIndex;
  }
  if (last < src.length) tokens.push({ kind: 'text', text: src.slice(last) });
  return tokens;
}

function parseRichBlocks(text) {
  const lines = cleanParenLinks(text).replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let list = null;
  let para = [];

  const flushPara = () => {
    if (!para.length) return;
    blocks.push({ type: 'p', lines: para.map(tokenizeInline) });
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    blocks.push(list);
    list = null;
  };

  for (const raw of lines) {
    const ulMatch = /^\s*[-•*]\s+(.+)$/.exec(raw);
    const olMatch = !ulMatch && /^\s*\d+\.\s+(.+)$/.exec(raw);
    if (ulMatch || olMatch) {
      const nextTag = ulMatch ? 'ul' : 'ol';
      flushPara();
      if (!list || list.type !== nextTag) {
        flushList();
        list = { type: nextTag, items: [] };
      }
      list.items.push(tokenizeInline((ulMatch || olMatch)[1]));
      continue;
    }
    if (!raw.trim()) {
      flushPara();
      flushList();
      continue;
    }
    flushList();
    para.push(raw);
  }
  flushPara();
  flushList();
  return blocks;
}

function normaliseSavedProducts(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string').slice(0, 3);
}

function normaliseFollowUps(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(s => typeof s === 'string' && s.trim()).map(s => s.trim().slice(0, 42)).slice(0, 3);
}

function loadSavedHistory() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .slice(-12)
      .map(m => ({
        role: m.role,
        content: m.content,
        ...(m.role === 'assistant' && Array.isArray(m.products) && m.products.length
          ? { products: normaliseSavedProducts(m.products) }
          : {}),
        ...(m.role === 'assistant' && Array.isArray(m.followUps) && m.followUps.length
          ? { followUps: normaliseFollowUps(m.followUps) }
          : {}),
        ...(m.role === 'assistant' && m.supportOffer && typeof m.supportOffer === 'object'
          ? { supportOffer: m.supportOffer }
          : {})
      }));
  } catch {
    return [];
  }
}

function saveHistory(list) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-12)));
  } catch { /* ignore storage restrictions */ }
}

async function readSseChatResponse(res, onDeltaText) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let streamed = '';
  let finalData = null;
  let rafId = 0;

  const flushPaint = () => {
    rafId = 0;
    if (streamed) onDeltaText?.(streamed);
  };

  const schedulePaint = () => {
    if (typeof requestAnimationFrame === 'function') {
      if (!rafId) rafId = requestAnimationFrame(flushPaint);
    } else {
      flushPaint();
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const blocks = buf.split(/\r?\n\r?\n/);
    buf = blocks.pop() ?? '';
    for (const block of blocks) {
      let ev = 'message';
      const dataLines = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith('event:')) ev = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      const parsed = JSON.parse(dataLines.join('\n'));
      if (ev === 'delta' && parsed?.text) {
        streamed += parsed.text;
        schedulePaint();
      } else if (ev === 'done') {
        finalData = parsed;
      } else if (ev === 'error') {
        throw new Error(parsed?.error || 'Chat assistant unavailable right now.');
      }
    }
  }
  if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
  return finalData || (streamed ? { reply: streamed } : null);
}

async function sendChatTurn({ messages, context, onDeltaText }) {
  const res = await fetch(`${chatEndpoint()}?stream=1`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/json' },
    body: JSON.stringify({ messages, context })
  });
  const ct = res.headers.get('content-type') || '';
  const data = res.ok && ct.includes('text/event-stream') && res.body?.getReader
    ? await readSseChatResponse(res, onDeltaText)
    : await res.json().catch(() => null);
  return { ok: res.ok, data };
}

async function sendEscalation(payload) {
  const res = await fetch(escalateEndpoint(), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const out = await res.json().catch(() => null);
  if (!res.ok || !out?.ok) throw new Error(out?.error || 'Could not send request right now.');
  return out;
}

export {
  WELCOME_TEXT,
  QUICK_ITEMS,
  TEASER_HINTS,
  formatINR,
  resolveProductThumb,
  seedShotThumbs,
  currentPageContext,
  currentBagContext,
  parseRichBlocks,
  normaliseSavedProducts,
  normaliseFollowUps,
  loadSavedHistory,
  saveHistory,
  sendChatTurn,
  sendEscalation
};
