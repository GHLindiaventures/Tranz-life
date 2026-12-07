// Customer-facing TranzLife Assistant widget (loaded on storefront, stories, policies, account and sitemap pages).
// Sends conversation history + live page/bag context to POST /api/chat and renders rich replies + interactive product cards.
import '../../styles/components/chat.css';
import { cart, thumbs } from '../../app/state.js';
import { SHIPPING } from '../../data/shipping.js';
import { addToCart, loadSavedCart } from '../cart/cart.js';
import { findProduct, isSoldOut, loadCatalogue } from '../products/catalogue.js';
import { SHOTS } from '../products/product-images.js';

const STORAGE_KEY = 'tl.chat.v1';
const WELCOME_TEXT = "Hi! Ask me about our wellness products, prices, delivery, or your order.";
const QUICK_ITEMS = [
  {
    label: 'Help me pick a product',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 4.7L19 9.5l-4 3.4 1.2 5.1-4.2-2.7L7.8 18 9 12.9 5 9.5l5.1-1.8L12 3z"/></svg>',
  },
  {
    label: 'Prices & how to use',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V10M6 20V4M18 20v-6"/></svg>',
  },
  {
    label: 'Delivery & returns',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7.5" cy="18" r="1.7"/><circle cx="17.5" cy="18" r="1.7"/></svg>',
  },
  {
    label: 'Contact support',
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg>',
  },
];
const RESET_ICON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
const CLOSE_ICON_SVG = '<svg class="tl-chat-fab-x" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const MINI_CHAT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/></svg>';
const SEND_ICON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
const TEASER_HINTS = [
  ['Got a question about our ', 'products, orders or policies', '?'],
  ['Ask about ', 'prices, dosage & ingredients', ' anytime'],
  ['Track orders, cancellations', ' or request a callback']
];
const SAFE_HREF = /^(?:mailto:info@tranzlife\.in|tel:\+?(?:91)?915039444[23]|https:\/\/tranz-life\.com(?:\/[^\s)]*)?|\/?(?:index|policies|account|stories|sitemap)\.html(?:#[a-z0-9_-]+)?)$/i;
const TOKEN_RE = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|(https:\/\/tranz-life\.com(?:\/[^\s<>)]*)?|\/?(?:index|policies|account|stories|sitemap)\.html(?:#[a-z0-9_-]+)?|info@tranzlife\.in)/gi;
const LINK_LABELS = {
  'account.html#orders': 'My Orders',
  'account.html': 'My Account',
  'policies.html#shipping': 'Shipping Policy',
  'policies.html#refunds': 'Cancellation & Refunds',
  'policies.html#terms': 'Terms & Conditions',
  'policies.html#privacy': 'Privacy Policy',
  'policies.html#disclaimer': 'Health Disclaimer',
  'policies.html#grievance': 'Contact & Grievance',
  'policies.html': 'Policies',
  'index.html#contact': 'Contact Form',
  'index.html#shop': 'Shop Products',
  'stories.html': 'Wellness Stories',
  'sitemap.html': 'Sitemap'
};

function friendlyLabel(href, rawLabel) {
  const label = String(rawLabel || '').trim();
  const key = String(href || '').replace(/^https:\/\/tranz-life\.com\//i, '').replace(/^\//, '').toLowerCase();
  if (!label || /\.html(?:#|$)/i.test(label) || /^https?:\/\//i.test(label)) {
    return LINK_LABELS[key] || LINK_LABELS[key.split('#')[0]] || 'Click here';
  }
  return label;
}

function apiBase() {
  const api = String(import.meta.env.VITE_PAYMENT_API || '').trim().replace(/\/+$/, '');
  return api ? (/\/api$/.test(api) ? api : `${api}/api`) : '/api';
}

const chatEndpoint = () => `${apiBase()}/chat`;
const escalateEndpoint = () => `${apiBase()}/chat/escalate`;

function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function resolveProductThumb(product) {
  if (!product?.id) return '';
  if (thumbs[product.id]) return thumbs[product.id];
  if (SHOTS[product.id]) return SHOTS[product.id];
  if (product.imageVersion) {
    return `${apiBase()}/products/${encodeURIComponent(product.id)}/image?v=${encodeURIComponent(product.imageVersion)}`;
  }
  return '';
}

function currentPageContext() {
  if (typeof window === 'undefined') return null;
  const rawName = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const path = /^(?:index|policies|account|stories|sitemap)\.html$/.test(rawName) ? rawName : 'index.html';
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

function normaliseSafeHref(raw) {
  const href = String(raw || '').trim();
  if (/^info@tranzlife\.in$/i.test(href)) return 'mailto:info@tranzlife.in';
  return SAFE_HREF.test(href) ? href : '';
}

function appendInline(target, text) {
  const src = String(text || '');
  let last = 0;
  TOKEN_RE.lastIndex = 0;
  for (let m; (m = TOKEN_RE.exec(src));) {
    if (m.index > last) target.appendChild(document.createTextNode(src.slice(last, m.index)));
    if (m[1] && m[2]) {
      const href = normaliseSafeHref(m[2]);
      const label = friendlyLabel(href, m[1]);
      if (href) {
        const a = document.createElement('a');
        a.href = href;
        a.textContent = label;
        if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; }
        target.appendChild(a);
      } else {
        target.appendChild(document.createTextNode(m[1]));
      }
    } else if (m[3]) {
      const b = document.createElement('strong');
      b.textContent = m[3];
      target.appendChild(b);
    } else if (m[4]) {
      const em = document.createElement('em');
      em.textContent = m[4];
      target.appendChild(em);
    } else if (m[5]) {
      const href = normaliseSafeHref(m[5]);
      if (href) {
        const a = document.createElement('a');
        a.href = href;
        a.textContent = /^mailto:/i.test(href) ? m[5] : friendlyLabel(href, m[5]);
        if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; }
        target.appendChild(a);
      } else {
        target.appendChild(document.createTextNode(m[5]));
      }
    }
    last = TOKEN_RE.lastIndex;
  }
  if (last < src.length) target.appendChild(document.createTextNode(src.slice(last)));
}

const PAGE_LINKS = {
  'shipping policy': 'policies.html#shipping',
  'cancellation & refunds': 'policies.html#refunds',
  'terms & conditions': 'policies.html#terms',
  'privacy policy': 'policies.html#privacy',
  'health disclaimer': 'policies.html#disclaimer',
  'contact & grievance': 'policies.html#grievance',
  'contact form': 'index.html#contact',
  'my orders': 'account.html#orders',
  'my account': 'account.html',
  'shop products': 'index.html#shop'
};

function cleanParenLinks(text) {
  const urlRe = '(?:https:\\/\\/tranz-life\\.com\\/)?\\/?(?:account|policies|index|stories|sitemap)\\.html(?:#[a-z0-9_-]+)?';
  const namedRe = 'Shipping Policy|Cancellation & Refunds|Terms & Conditions|Privacy Policy|Health Disclaimer|Contact & Grievance|Contact Form|My Orders|My Account|Shop Products';
  let out = String(text || '');
  // `[Label] — [Label](url)` or `[Label] ([Label](url))` -> clean `Label [here](url)`
  out = out.replace(/\[([^\]\n]+)\]\s*(?:[-–—:]\s*)?(?:\(\s*)?\[([^\]]+)\]\(([^)\s]+)\)(?:\s*\))?/gi,
    (_, a, b, url) => a.trim().toLowerCase() === b.trim().toLowerCase()
      ? `${a.trim()} [here](${url})`
      : `${a.trim()} — [${b.trim()}](${url})`);
  // `[Label] — policies.html#x` or `[Label] (policies.html#x)` (never touching valid `[Label](url)` with no space) -> `Label [here](url)`
  out = out.replace(new RegExp(`\\[([^\\]\\n]+)\\](?:[ \\t]*[-–—:][ \\t]*|[ \\t]+\\(\\s*)(${urlRe})\\s*\\)?`, 'gi'),
    (_, label, url) => `${label.trim()} [here](${url})`);
  // `Shipping Policy ([Shipping Policy](policies.html#shipping))` or `My Orders (account.html#orders)` -> `[My Orders](account.html#orders)`
  out = out.replace(new RegExp(`\\b(${namedRe})\\b\\s*\\(\\s*(?:\\[[^\\]]+\\]\\(([^)\\s]+)\\)|(${urlRe}))\\s*\\)`, 'gi'),
    (_, name, mdUrl, rawUrl) => `[${name}](${mdUrl || rawUrl})`);
  // `Shipping Policy — [Shipping Policy](policies.html#shipping)` or `Shipping Policy — policies.html#shipping` -> `Shipping Policy [here](policies.html#shipping)`
  out = out.replace(new RegExp(`\\b(${namedRe})\\b\\s*[-–—:]\\s*(?:\\[\\1\\]\\(([^)\\s]+)\\)|(${urlRe}))`, 'gi'),
    (_, name, mdUrl, rawUrl) => `${name} [here](${mdUrl || rawUrl})`);
  // Any remaining `(policies.html#x)` or `([Label](policies.html#x))` preceded by space/punctuation (never `[x](url)`) -> `[here](url)`
  out = out.replace(new RegExp(`(^|[ \\t])\\(\\s*(?:\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)|(${urlRe}))\\s*\\)`, 'gi'),
    (_, pre, _label, mdUrl, rawUrl) => `${pre}[here](${mdUrl || rawUrl})`);
  // Known lone `[Shipping Policy]` without `(url)` -> clickable link; any other stray `[text]` -> plain `text`
  out = out.replace(/\[([^\]\n]+)\](?!\()/g, (full, inner) => {
    if (inner.startsWith('[')) return full;
    const mapped = PAGE_LINKS[inner.trim().toLowerCase()];
    return mapped ? `[${inner.trim()}](${mapped})` : inner;
  });
  return out;
}

function renderRichText(target, text) {
  target.textContent = '';
  const lines = cleanParenLinks(text).replace(/\r\n?/g, '\n').split('\n');
  let list = null;
  let listTag = '';
  let para = [];

  const flushPara = () => {
    if (!para.length) return;
    const p = document.createElement('p');
    para.forEach((line, idx) => {
      if (idx > 0) p.appendChild(document.createElement('br'));
      appendInline(p, line);
    });
    target.appendChild(p);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    target.appendChild(list);
    list = null;
    listTag = '';
  };

  for (const raw of lines) {
    const ulMatch = /^\s*[-•*]\s+(.+)$/.exec(raw);
    const olMatch = !ulMatch && /^\s*\d+\.\s+(.+)$/.exec(raw);
    if (ulMatch || olMatch) {
      const nextTag = ulMatch ? 'ul' : 'ol';
      flushPara();
      if (!list || listTag !== nextTag) {
        flushList();
        listTag = nextTag;
        list = document.createElement(nextTag);
      }
      const li = document.createElement('li');
      appendInline(li, (ulMatch || olMatch)[1]);
      list.appendChild(li);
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
}

function normaliseSavedProducts(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(p => p && typeof p.id === 'string' && typeof p.name === 'string')
    .slice(0, 3);
}

function normaliseFollowUps(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(s => typeof s === 'string' && s.trim())
    .map(s => s.trim().slice(0, 42))
    .slice(0, 3);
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
  } catch (e) { return []; }
}

function saveHistory(list) {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-12))); } catch (e) { }
}

function attachPanelNode(target, child) {
  if (!target) return;
  const parent = target.parentNode;
  if (parent && target.classList?.contains?.('tl-chat-m')) {
    let tray = target.nextElementSibling;
    if (!tray || !tray.classList?.contains?.('tl-chat-attach')) {
      tray = document.createElement('div');
      tray.className = 'tl-chat-attach';
      target.after ? target.after(tray) : parent.insertBefore(tray, target.nextSibling || null);
    }
    tray.appendChild(child);
    return;
  }
  target.appendChild(child);
}

function renderProductCards(target, products) {
  const list = normaliseSavedProducts(products);
  if (!list.length) return;
  const wrap = document.createElement('div');
  wrap.className = 'tl-chat-cards';

  for (const item of list) {
    const live = findProduct(item.id);
    const name = live?.name || item.name;
    const price = Number(live?.price ?? item.price) || 0;
    const size = live?.size || item.size || '';
    const soldOut = live ? isSoldOut(item.id) : !!item.soldOut;
    const thumbSrc = resolveProductThumb(item);

    const card = document.createElement('div');
    card.className = 'tl-chat-card';
    card.dataset.productId = item.id;

    const thumb = document.createElement('div');
    thumb.className = 'tl-chat-card-img';
    if (thumbSrc) {
      const img = document.createElement('img');
      img.src = thumbSrc;
      img.alt = name;
      img.loading = 'lazy';
      thumb.appendChild(img);
    } else {
      const emblem = document.createElement('span');
      emblem.className = 'logo-em';
      emblem.setAttribute('aria-hidden', 'true');
      thumb.appendChild(emblem);
    }
    card.appendChild(thumb);

    const body = document.createElement('div');
    body.className = 'tl-chat-card-body';

    const title = document.createElement('b');
    title.className = 'tl-chat-card-name';
    title.textContent = name;
    body.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'tl-chat-card-meta';
    if (size) {
      const sizeEl = document.createElement('span');
      sizeEl.textContent = `${size} · `;
      meta.appendChild(sizeEl);
    }
    const stockEl = document.createElement('span');
    stockEl.className = `tl-chat-stock ${soldOut ? 'is-out' : 'is-in'}`;
    stockEl.textContent = soldOut ? 'Sold out' : 'In stock';
    meta.appendChild(stockEl);
    body.appendChild(meta);

    const acts = document.createElement('div');
    acts.className = 'tl-chat-card-acts';
    const priceEl = document.createElement('span');
    priceEl.className = 'tl-chat-card-price';
    priceEl.textContent = formatINR(price);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'tl-chat-add';
    addBtn.dataset.chatAdd = item.id;
    addBtn.disabled = soldOut;
    addBtn.textContent = soldOut ? 'Sold out' : '+ Add to bag';

    const note = document.createElement('small');
    note.className = 'tl-chat-card-note';
    note.hidden = true;

    let resetTimer = 0;
    addBtn.addEventListener('click', async () => {
      if (!findProduct(item.id)) await loadCatalogue();
      const res = addToCart(item.id, addBtn);
      if (!res?.ok) {
        note.textContent = res?.message || 'Unable to add right now.';
        note.hidden = false;
        if (isSoldOut(item.id)) {
          stockEl.className = 'tl-chat-stock is-out';
          stockEl.textContent = 'Sold out';
          addBtn.disabled = true;
          addBtn.textContent = 'Sold out';
        }
        return;
      }
      clearTimeout(resetTimer);
      addBtn.classList.add('is-added');
      addBtn.textContent = res.qty > 1 ? `Added ✓ (${res.qty})` : 'Added ✓';
      if (!document.getElementById('drawer')) {
        note.textContent = 'Saved to bag · ';
        const go = document.createElement('a');
        go.href = 'index.html#shop';
        go.textContent = 'Go to Shop';
        note.appendChild(go);
        note.hidden = false;
      } else {
        note.hidden = true;
      }
      resetTimer = setTimeout(() => {
        addBtn.classList.remove('is-added');
        addBtn.textContent = isSoldOut(item.id) ? 'Sold out' : '+ Add to bag';
      }, 1700);
    });

    acts.append(priceEl, addBtn);
    body.append(acts, note);
    card.appendChild(body);
    wrap.appendChild(card);
  }
  attachPanelNode(target, wrap);
}

function renderSupportCard(target, offer, onSent) {
  if (!offer || typeof offer !== 'object') return;
  const box = document.createElement('form');
  box.className = 'tl-chat-support';

  const head = document.createElement('div');
  head.className = 'tl-chat-support-head';
  const title = document.createElement('b');
  title.textContent = offer.title || 'Send to Support / Request Callback';
  const pill = document.createElement('span');
  pill.className = 'tl-chat-support-pill';
  pill.textContent = offer.topicLabel || 'Support';
  head.append(title, pill);
  box.appendChild(head);

  if (offer.submittedText) {
    const done = document.createElement('p');
    done.className = 'tl-chat-support-ok';
    done.textContent = offer.submittedText;
    box.appendChild(done);
    attachPanelNode(target, box);
    return;
  }

  let orderSelect = null;
  if (offer.signedIn && Array.isArray(offer.recentOrderRefs) && offer.recentOrderRefs.length) {
    orderSelect = document.createElement('select');
    orderSelect.className = 'tl-chat-support-in';
    orderSelect.setAttribute('aria-label', 'Link to order (optional)');
    const optNone = document.createElement('option');
    optNone.value = '';
    optNone.textContent = 'General enquiry / callback';
    orderSelect.appendChild(optNone);
    for (const o of offer.recentOrderRefs) {
      const opt = document.createElement('option');
      opt.value = o.ref;
      opt.textContent = `Order ${o.ref} (${String(o.deliveryStep || o.status || '').replace(/_/g, ' ')})`;
      orderSelect.appendChild(opt);
    }
    box.appendChild(orderSelect);
  }

  const row = document.createElement('div');
  row.className = 'tl-chat-support-row';
  const nameIn = document.createElement('input');
  nameIn.type = 'text';
  nameIn.className = 'tl-chat-support-in';
  nameIn.placeholder = 'Your name';
  nameIn.required = true;
  nameIn.maxLength = 80;
  nameIn.value = offer.customerName || '';

  const emailIn = document.createElement('input');
  emailIn.type = 'email';
  emailIn.className = 'tl-chat-support-in';
  emailIn.placeholder = 'Email address';
  emailIn.required = true;
  emailIn.maxLength = 120;
  emailIn.value = offer.customerEmail || '';
  row.append(nameIn, emailIn);
  box.appendChild(row);

  const phoneIn = document.createElement('input');
  phoneIn.type = 'tel';
  phoneIn.className = 'tl-chat-support-in';
  phoneIn.placeholder = 'Phone number (optional for callback)';
  phoneIn.maxLength = 20;
  phoneIn.value = offer.customerPhone || '';
  box.appendChild(phoneIn);

  const msgIn = document.createElement('textarea');
  msgIn.className = 'tl-chat-support-in tl-chat-support-msg';
  msgIn.rows = 2;
  msgIn.required = true;
  msgIn.maxLength = 1500;
  msgIn.placeholder = 'Brief details so our team can help…';
  msgIn.value = offer.prefillMessage || '';
  box.appendChild(msgIn);

  const errEl = document.createElement('small');
  errEl.className = 'tl-chat-support-err';
  errEl.hidden = true;

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'tl-chat-support-btn';
  submitBtn.textContent = 'Send to Support';

  const syncOrderFields = () => {
    const linked = Boolean(orderSelect?.value);
    nameIn.required = !linked;
    emailIn.required = !linked;
    row.hidden = linked;
    submitBtn.textContent = linked ? 'Create Order Support Ticket' : 'Send to Support';
  };
  if (orderSelect) {
    orderSelect.addEventListener('change', syncOrderFields);
    syncOrderFields();
  }

  box.append(errEl, submitBtn);

  box.addEventListener('submit', async e => {
    e.preventDefault();
    errEl.hidden = true;
    submitBtn.disabled = true;
    const prev = submitBtn.textContent;
    submitBtn.textContent = 'Sending…';
    try {
      const payload = {
        name: nameIn.value.trim(),
        email: emailIn.value.trim(),
        phone: phoneIn.value.trim(),
        orderRef: orderSelect?.value || '',
        kind: offer.kind || 'callback',
        topicLabel: offer.topicLabel || 'Chat Callback Request',
        message: msgIn.value.trim()
      };
      const res = await fetch(escalateEndpoint(), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const out = await res.json().catch(() => null);
      if (!res.ok || !out?.ok) throw new Error(out?.error || 'Could not send request right now.');
      const text = out.kind === 'support'
        ? `✓ Support ticket ${out.ticketRef} opened for order ${out.orderRef}. Follow replies inside My Orders.`
        : '✓ Sent to TranzLife Care. Our team will respond via email/phone shortly.';
      offer.submittedText = text;
      onSent?.(text);
      box.innerHTML = '';
      box.appendChild(head);
      const ok = document.createElement('p');
      ok.className = 'tl-chat-support-ok';
      ok.textContent = text;
      box.appendChild(ok);
    } catch (err) {
      errEl.textContent = err.message || 'Could not send right now.';
      errEl.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = prev;
    }
  });

  attachPanelNode(target, box);
}

function initChatbot() {
  if (typeof document === 'undefined' || document.getElementById('tlChatRoot')) return;
  for (const [k, v] of Object.entries(SHOTS)) thumbs[k] ||= v;
  if (!cart.size) loadSavedCart();
  loadCatalogue();

  const root = document.createElement('div');
  root.id = 'tlChatRoot';
  root.className = 'tl-chat-root';
  root.innerHTML = `
    <div class="tl-chat-teaser" id="tlChatTeaser" role="dialog" aria-label="Chat with TranzLife Care">
      <button class="tl-chat-teaser-body" id="tlChatTeaserBody" type="button" aria-label="Open TranzLife Care">
        <span class="tl-chat-teaser-sub"></span>
      </button>
      <button class="tl-chat-teaser-x" id="tlChatTeaserClose" type="button" aria-label="Dismiss assistant tip">×</button>
      <span class="tl-chat-teaser-tail" aria-hidden="true"></span>
    </div>
    <button class="tl-chat-fab" id="tlChatFab" type="button" aria-label="Open TranzLife Care" title="Chat with TranzLife Care" aria-expanded="false" aria-controls="tlChatBox">
      <span class="tl-chat-fab-mark"><span class="logo-em" aria-hidden="true"></span></span>
      <span class="tl-chat-fab-badge" aria-hidden="true">${MINI_CHAT_SVG}</span>
      ${CLOSE_ICON_SVG}
    </button>
    <section class="tl-chat-box" id="tlChatBox" role="dialog" aria-label="TranzLife Care" aria-hidden="true" data-lenis-prevent>
      <header class="tl-chat-head">
        <div class="tl-chat-brand">
          <span class="tl-chat-emblem" aria-hidden="true"><span class="logo-em"></span></span>
          <div class="tl-chat-title">
            <b>TranzLife Care</b>
            <span class="tl-chat-sub"><i aria-hidden="true"></i>Your Wellness Assistant</span>
          </div>
        </div>
        <div class="tl-chat-head-acts">
          <button class="tl-chat-icon-btn" type="button" data-chat-clear aria-label="Start a new chat" title="Start a new chat">${RESET_ICON_SVG}</button>
          <button class="tl-chat-icon-btn tl-chat-close" type="button" data-chat-close aria-label="Close chat">×</button>
        </div>
      </header>
      <div class="tl-chat-msgs" id="tlChatMsgs" aria-live="polite" tabindex="0" data-lenis-prevent></div>
      <div class="tl-chat-foot">
        <form class="tl-chat-form" id="tlChatForm">
          <input class="tl-chat-in" id="tlChatIn" type="text" placeholder="Ask anything about TranzLife…" maxlength="500" autocomplete="off">
          <button class="tl-chat-send" id="tlChatSend" type="submit" aria-label="Send message"><span>Send</span>${SEND_ICON_SVG}</button>
        </form>
      </div>
    </section>`;
  document.body.appendChild(root);

  const fab = root.querySelector('#tlChatFab');
  const teaser = root.querySelector('#tlChatTeaser');
  const teaserBody = root.querySelector('#tlChatTeaserBody');
  const teaserClose = root.querySelector('#tlChatTeaserClose');
  const teaserText = root.querySelector('.tl-chat-teaser-sub');
  const box = root.querySelector('#tlChatBox');
  const msgs = root.querySelector('#tlChatMsgs');
  const form = root.querySelector('#tlChatForm');
  const input = root.querySelector('#tlChatIn');
  const send = root.querySelector('#tlChatSend');
  const closeBtn = root.querySelector('[data-chat-close]');
  const clearBtn = root.querySelector('[data-chat-clear]');

  let history = loadSavedHistory();
  let busy = false;
  let hintIdx = 0;
  let hintTimer = 0;
  let swapTimer = 0;
  let teaserDismissed = false;
  try { sessionStorage.removeItem('tl.chat.teaser.off'); } catch (e) { }
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function clearHintTimer() {
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    if (swapTimer) { clearTimeout(swapTimer); swapTimer = 0; }
  }

  function scheduleNextHint(delay) {
    clearHintTimer();
    if (teaserDismissed || box.classList.contains('open')) return;
    hintTimer = setTimeout(showTeaserStep, delay);
  }

  function setTeaserHint(idx) {
    const item = TEASER_HINTS[idx % TEASER_HINTS.length];
    teaserText.textContent = '';
    if (!Array.isArray(item)) {
      teaserText.textContent = item;
      return;
    }
    if (item.length === 3) {
      const b = document.createElement('strong');
      b.textContent = item[1];
      teaserText.append(document.createTextNode(item[0]), b, document.createTextNode(item[2]));
    } else {
      const b = document.createElement('strong');
      b.textContent = item[0];
      teaserText.append(b, document.createTextNode(item[1] || ''));
    }
  }

  function showTeaserStep() {
    if (teaserDismissed || box.classList.contains('open')) return;
    if (!teaser.classList.contains('show')) {
      setTeaserHint(hintIdx);
      teaser.classList.add('show');
    } else if (TEASER_HINTS.length > 1 && !reduceMotion) {
      const idx = hintIdx;
      teaserText.classList.add('is-swapping');
      swapTimer = setTimeout(() => {
        swapTimer = 0;
        if (teaserDismissed || box.classList.contains('open')) return;
        setTeaserHint(idx);
        teaserText.classList.remove('is-swapping');
      }, 220);
    }
    if (reduceMotion || TEASER_HINTS.length <= 1) return;
    hintIdx = (hintIdx + 1) % TEASER_HINTS.length;
    hintTimer = setTimeout(showTeaserStep, 4600);
  }

  function syncTurnScroll(anchorEl) {
    if (!anchorEl || anchorEl.parentNode !== msgs) return;
    const maxScroll = Math.max(0, (msgs.scrollHeight || 0) - (msgs.clientHeight || 0));
    const maxAnchorTop = Math.max(0, (anchorEl.offsetTop || 0) - 12);
    msgs.scrollTop = Math.min(maxAnchorTop, maxScroll);
  }

  function clearFollowUps() {
    for (const el of msgs.querySelectorAll('.tl-chat-followups, .tl-chat-chips, .tl-chat-welcome')) el.remove();
  }

  function renderFollowUpBar(followUps) {
    const list = normaliseFollowUps(followUps);
    if (!list.length) return;
    const bar = document.createElement('div');
    bar.className = 'tl-chat-followups';
    for (const label of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tl-chat-followup';
      b.textContent = label;
      b.addEventListener('click', () => { clearFollowUps(); ask(label); });
      bar.appendChild(b);
    }
    msgs.appendChild(bar);
  }

  function appendBubble(role, text, products, supportOffer) {
    const div = document.createElement('div');
    div.className = `tl-chat-m ${role === 'user' ? 'user' : 'bot'}`;
    if (role === 'user') div.textContent = text;
    else renderRichText(div, text);
    msgs.appendChild(div);
    if (role !== 'user') {
      if (Array.isArray(products) && products.length) renderProductCards(div, products);
      if (supportOffer) renderSupportCard(div, supportOffer, () => saveHistory(history));
    }
    return div;
  }

  function appendTyping() {
    const div = document.createElement('div');
    div.className = 'tl-chat-m bot';
    div.setAttribute('aria-label', 'Assistant is typing');
    div.innerHTML = '<span class="tl-chat-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
    msgs.appendChild(div);
    return div;
  }

  function renderInitial() {
    msgs.textContent = '';

    if (history.length) {
      appendBubble('bot', WELCOME_TEXT);
      let lastAnchor = null;
      history.forEach((m, i) => {
        const bubble = appendBubble(m.role === 'user' ? 'user' : 'bot', m.content, m.products, m.supportOffer);
        if (m.role === 'user' || !lastAnchor) lastAnchor = bubble;
        if (i === history.length - 1 && m.role === 'assistant' && Array.isArray(m.followUps) && m.followUps.length) {
          renderFollowUpBar(m.followUps);
        }
      });
      syncTurnScroll(lastAnchor);
      return;
    }

    const welcome = document.createElement('div');
    welcome.className = 'tl-chat-welcome';

    const intro = document.createElement('div');
    intro.className = 'tl-chat-intro';
    const introHead = document.createElement('div');
    introHead.className = 'tl-chat-intro-head';
    introHead.innerHTML = '<span class="tl-chat-intro-mark" aria-hidden="true"><span class="logo-em"></span></span><b>How can we help today?</b>';
    const introSub = document.createElement('p');
    introSub.className = 'tl-chat-intro-sub';
    introSub.textContent = WELCOME_TEXT;
    intro.append(introHead, introSub);

    const quick = document.createElement('div');
    quick.className = 'tl-chat-quick';
    const quickLabel = document.createElement('div');
    quickLabel.className = 'tl-chat-quick-label';
    quickLabel.textContent = 'Popular questions';

    const wrap = document.createElement('div');
    wrap.className = 'tl-chat-chips';
    for (const item of QUICK_ITEMS) {
      const b = document.createElement('button');
      b.className = 'tl-chat-chip';
      b.type = 'button';

      const ic = document.createElement('span');
      ic.className = 'tl-chat-chip-ic';
      ic.setAttribute('aria-hidden', 'true');
      ic.innerHTML = item.icon;

      const txt = document.createElement('span');
      txt.className = 'tl-chat-chip-txt';
      txt.textContent = item.label;

      const go = document.createElement('span');
      go.className = 'tl-chat-chip-go';
      go.setAttribute('aria-hidden', 'true');
      go.textContent = '›';

      b.append(ic, txt, go);
      b.addEventListener('click', () => { welcome.remove(); ask(item.label); });
      wrap.appendChild(b);
    }

    quick.append(quickLabel, wrap);
    welcome.append(intro, quick);
    msgs.appendChild(welcome);
  }

  function setOpen(open) {
    box.classList.toggle('open', open);
    box.setAttribute('aria-hidden', open ? 'false' : 'true');
    fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    fab.setAttribute('aria-label', open ? 'Close TranzLife Care' : 'Open TranzLife Care');
    if (open) {
      clearHintTimer();
      teaser.classList.remove('show');
      teaser.hidden = true;
      setTimeout(() => input.focus({ preventScroll: true }), 40);
    } else if (!teaserDismissed) {
      teaser.hidden = false;
      scheduleNextHint(1200);
    }
  }

  async function readSseChatResponse(res, targetBubble, onPaint) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let streamed = '';
    let finalData = null;
    let rafId = 0;

    const flushPaint = () => {
      rafId = 0;
      if (!streamed) return;
      renderRichText(targetBubble, streamed);
      onPaint?.();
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

  async function ask(text) {
    if (busy) return;
    busy = true;
    send.disabled = true;
    clearFollowUps();
    const userBubble = appendBubble('user', text);
    history.push({ role: 'user', content: text });
    saveHistory(history);
    const pending = appendTyping();
    syncTurnScroll(userBubble);

    let autoFollow = true;
    const stopAutoFollow = () => { autoFollow = false; };
    msgs.addEventListener('wheel', stopAutoFollow, { passive: true, once: true });
    msgs.addEventListener('touchstart', stopAutoFollow, { passive: true, once: true });
    msgs.addEventListener('pointerdown', stopAutoFollow, { passive: true, once: true });

    try {
      const wireMessages = history.map(({ role, content }) => ({ role, content }));
      const context = { page: currentPageContext(), bag: currentBagContext() };
      const res = await fetch(`${chatEndpoint()}?stream=1`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream, application/json' },
        body: JSON.stringify({ messages: wireMessages, context })
      });
      const ct = res.headers.get('content-type') || '';
      const data = res.ok && ct.includes('text/event-stream') && res.body?.getReader
        ? await readSseChatResponse(res, pending, () => { if (autoFollow) syncTurnScroll(userBubble); })
        : await res.json().catch(() => null);
      const reply = (res.ok || data?.reply) && data?.reply
        ? data.reply
        : (data?.error || 'Chat assistant is currently unavailable. Please call 9150394442 or email info@tranzlife.in.');
      renderRichText(pending, reply);
      if (data?.reply) {
        const cards = normaliseSavedProducts(data.products);
        const followUps = normaliseFollowUps(data.followUps);
        const supportOffer = data.supportOffer && typeof data.supportOffer === 'object' ? data.supportOffer : null;
        if (cards.length) renderProductCards(pending, cards);
        if (supportOffer) renderSupportCard(pending, supportOffer, () => saveHistory(history));
        if (followUps.length) renderFollowUpBar(followUps);
        history.push({
          role: 'assistant',
          content: data.reply,
          ...(cards.length ? { products: cards } : {}),
          ...(followUps.length ? { followUps } : {}),
          ...(supportOffer ? { supportOffer } : {})
        });
        saveHistory(history);
      }
      if (autoFollow) syncTurnScroll(userBubble);
    } catch (err) {
      renderRichText(pending, err?.message || 'Connection issue right now. Please try again, or contact 9150394442 / info@tranzlife.in.');
      if (autoFollow) syncTurnScroll(userBubble);
    } finally {
      msgs.removeEventListener('wheel', stopAutoFollow);
      msgs.removeEventListener('touchstart', stopAutoFollow);
      msgs.removeEventListener('pointerdown', stopAutoFollow);
      busy = false;
      send.disabled = false;
      if (box.classList.contains('open')) input.focus({ preventScroll: true });
    }
  }

  renderInitial();
  if (reduceMotion) {
    setTeaserHint(0);
    teaser.classList.add('show');
  } else {
    setTeaserHint(0);
    scheduleNextHint(700);
  }

  teaserBody.addEventListener('click', () => setOpen(true));
  teaserClose.addEventListener('click', e => {
    e.stopPropagation();
    teaserDismissed = true;
    clearHintTimer();
    teaser.classList.remove('show');
    teaser.hidden = true;
  });
  fab.addEventListener('click', () => setOpen(!box.classList.contains('open')));
  closeBtn.addEventListener('click', () => { setOpen(false); fab.focus(); });
  clearBtn.addEventListener('click', () => {
    if (busy) return;
    history = [];
    saveHistory(history);
    renderInitial();
    input.focus();
  });
  const onKeyDown = e => {
    if (e.key === 'Escape' && box.classList.contains('open')) {
      setOpen(false);
      fab.focus();
    }
  };
  document.addEventListener('keydown', onKeyDown);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    input.value = '';
    for (const el of msgs.querySelectorAll('.tl-chat-welcome, .tl-chat-chips')) el.remove();
    ask(text);
  });

  root.__tlCleanup = () => {
    clearHintTimer();
    document.removeEventListener('keydown', onKeyDown);
  };
}

if (import.meta.hot) {
  import.meta.hot.dispose((data) => {
    if (typeof document === 'undefined') return;
    const existing = document.getElementById('tlChatRoot');
    data.remount = Boolean(existing);
    data.wasOpen = Boolean(document.getElementById('tlChatBox')?.classList.contains('open'));
    existing?.__tlCleanup?.();
    existing?.remove();
  });
  import.meta.hot.accept();
  if (import.meta.hot.data?.remount && typeof document !== 'undefined') {
    initChatbot();
    if (import.meta.hot.data.wasOpen) {
      document.getElementById('tlChatFab')?.click();
    }
  }
}

export { initChatbot, renderRichText, renderProductCards, currentBagContext, currentPageContext };
