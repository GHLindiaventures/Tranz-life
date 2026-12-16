// Gemini assistant service: validates visitor turns, grounds prompts from the live product catalogue, the product
// write-ups and official policies, keeps daily limits in the database, rotates across configured API keys on
// quota/rate errors, and falls back gracefully.
import { createHash } from 'node:crypto';
import { badRequest, tooMany, unavailable } from '../../lib/errors.js';
import { listCustomerOrders } from '../orders/orders.repo.js';
import { customerView } from '../orders/orders.views.js';
import {
  buildSystemPrompt, buildTurnContext, classifyChatTopic, COMPANY,
  detectSupportOfferKind, matchFastFaq, STORE_CHECKOUT
} from './chat.data.js';

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const CATALOGUE_TTL_MS = 60e3;
const TIMEOUT_MS = 15e3;
const KEEP_USAGE_DAYS = 7;
const MAX_PRODUCT_CARDS = 3;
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
const DIRECTIVE_RE = /[ \t]*\[{2}\s*(product|followup|support)\s*:\s*([^\]]*?)\s*\]{2}[ \t]*/gi;
const SUPPORT_PRESETS = {
  bulk: { title: 'Bulk & retail enquiry', topicLabel: 'Bulk / Retail Enquiry' },
  post_48h: { title: 'Post-48h / delivery help', topicLabel: 'Post-48h Order Claim' },
  medical: { title: 'Ask TranzLife product specialist', topicLabel: 'Product & Label Query' },
  callback: { title: 'Send to Support / Request Callback', topicLabel: 'Chat Callback Request' },
  grievance: { title: 'Raise a grievance / team help', topicLabel: 'Grievance / Support Request' }
};
const TOPIC_LABELS = {
  product: 'Products & dosage',
  shipping: 'Shipping & delivery',
  refunds: 'Cancellations & refunds',
  order: 'Order status & tracking',
  grievance: 'Contact & grievance',
  other: 'General wellness'
};

function normaliseMessages(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const cleaned = list
    .filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12)
    .map(m => ({ role: m.role, content: m.content.trim().slice(0, 1000) }));
  if (!cleaned.length || cleaned[cleaned.length - 1].role !== 'user') {
    throw badRequest('Send at least one message to start the chat.');
  }
  const contents = cleaned.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));
  while (contents.length && contents[0].role !== 'user') contents.shift();
  return { cleaned, contents };
}

function isRotatable(status, message) {
  const text = `${status || ''} ${message || ''}`.toLowerCase();
  return status === 429 || status === 404 || status === 503
    || /quota|resource_exhausted|rate limit|not found|overloaded|unavailable/.test(text);
}

function extractReplyText(json) {
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  // Preserve leading/trailing whitespace so streamed chunks keep word boundaries intact.
  return parts.map(p => (typeof p?.text === 'string' ? p.text : '')).join('');
}

function normalisePageContext(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const seg = String(raw.path || '').trim().toLowerCase().replace(/\/+$/, '').split('/').pop() || '';
  const path = PAGE_ALIASES.get(seg) || 'index.html';
  const rawHash = String(raw.hash || '').trim();
  const hash = /^#[a-z0-9_-]{1,50}$/i.test(rawHash) ? rawHash : '';
  return { path, ...(hash ? { hash } : {}) };
}

function normaliseBagContext(raw, liveProducts = []) {
  const byId = new Map(liveProducts.map(p => [String(p.id).toLowerCase(), p]));
  const rawItems = Array.isArray(raw?.items) ? raw.items.slice(0, 10) : [];
  const merged = new Map();
  for (const entry of rawItems) {
    const id = String(entry?.id || '').trim().toLowerCase();
    const p = byId.get(id);
    const qty = Math.min(20, Math.max(0, Math.trunc(Number(entry?.qty) || 0)));
    if (!p || qty <= 0) continue;
    const prev = merged.get(p.id);
    if (prev) prev.qty = Math.min(20, prev.qty + qty);
    else merged.set(p.id, {
      id: p.id,
      name: p.name,
      priceINR: Number(p.price) || 0,
      qty,
      soldOut: !!p.soldOut
    });
  }
  const items = [...merged.values()];
  const itemCount = items.reduce((s, it) => s + it.qty, 0);
  const subtotalINR = items.filter(it => !it.soldOut).reduce((s, it) => s + it.priceINR * it.qty, 0);
  const freeFrom = STORE_CHECKOUT.freeShippingFromINR;
  const remaining = subtotalINR > 0 ? Math.max(0, freeFrom - subtotalINR) : freeFrom;
  return {
    itemCount,
    subtotalINR,
    freeShippingFromINR: freeFrom,
    remainingForFreeShippingINR: remaining,
    freeShippingUnlocked: subtotalINR >= freeFrom,
    items
  };
}

function extractDirectives(rawText, liveProducts = []) {
  const byId = new Map(liveProducts.map(p => [String(p.id).toLowerCase(), p]));
  const picked = [];
  const seenProducts = new Set();
  const followUps = [];
  const seenFollow = new Set();
  let explicitSupportKind = '';

  for (const m of String(rawText || '').matchAll(DIRECTIVE_RE)) {
    const tag = String(m[1] || '').toLowerCase();
    const val = String(m[2] || '').trim();
    if (tag === 'product') {
      const p = byId.get(val.toLowerCase());
      if (!p || seenProducts.has(p.id) || picked.length >= MAX_PRODUCT_CARDS) continue;
      seenProducts.add(p.id);
      picked.push({
        id: p.id, name: p.name, short: p.short, category: p.category, tag: p.tag,
        price: p.price, size: p.size, imageVersion: p.imageVersion ?? null,
        available: p.available ?? 10, soldOut: !!p.soldOut
      });
    } else if (tag === 'followup') {
      for (const part of val.split('|')) {
        const label = part.trim().replace(/\s+/g, ' ').slice(0, 42);
        const key = label.toLowerCase();
        if (!label || seenFollow.has(key) || followUps.length >= 3) continue;
        seenFollow.add(key);
        followUps.push(label);
      }
    } else if (tag === 'support' && !explicitSupportKind) {
      explicitSupportKind = val.toLowerCase();
    }
  }

  const text = String(rawText || '')
    .replace(DIRECTIVE_RE, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { text, products: picked, followUps, explicitSupportKind };
}

function buildFollowUps({ explicit = [], products = [], topic = 'other' } = {}) {
  if (explicit.length) return explicit.slice(0, 3);
  if (products.length === 1) {
    const s = products[0].short || products[0].name;
    return [`How to take ${s}?`.slice(0, 38), `Precautions for ${s}?`.slice(0, 38), 'Shipping & delivery'];
  }
  if (products.length > 1) {
    return ['How to take these?', 'Who shouldn’t take them?', 'Shipping & delivery'];
  }
  if (topic === 'order') return ['Pre-dispatch cancel', '48-hour return rule', 'Delivery & returns'];
  if (topic === 'refunds') return ['Refund timeline', 'Where is my order?', 'Contact support'];
  if (topic === 'shipping') return ['Refund timeline', 'Prices & how to use', 'Where is my order?'];
  return [];
}

function buildSupportOffer({ kind, step = '', lastUser, customer, orders }) {
  if (!kind) return null;
  const preset = SUPPORT_PRESETS[kind] || SUPPORT_PRESETS.callback;
  const resolvedStep = step || (kind === 'callback' || kind === 'grievance' ? 'menu' : 'form');
  const base = {
    kind,
    step: resolvedStep,
    title: preset.title,
    topicLabel: preset.topicLabel,
    prefillMessage: String(lastUser || '').slice(0, 400),
    signedIn: !!customer?.id,
    contact: {
      phone: COMPANY.phone,
      privacyPhone: COMPANY.privacyPhone,
      email: COMPANY.email,
      address: COMPANY.address
    }
  };
  if (!customer?.id) return base;
  return {
    ...base,
    customerName: customer.name || '',
    customerEmail: customer.email || customer.loginEmail || '',
    customerPhone: customer.phone || '',
    recentOrderRefs: (orders || []).slice(0, 5).map(o => ({ ref: o.ref, status: o.status, deliveryStep: o.deliveryStep }))
  };
}

// Buffers trailing `[[...]]` directive prefixes while streaming markdown cleanly.
function createStreamTagFilter(onDelta) {
  let tail = '';
  const push = chunk => {
    tail += String(chunk || '');
    while (tail.length) {
      const idx = tail.indexOf('[');
      if (idx === -1) {
        onDelta(tail);
        tail = '';
        return;
      }
      if (idx > 0) {
        onDelta(tail.slice(0, idx));
        tail = tail.slice(idx);
      }
      if (tail.length === 1) return;
      if (tail[1] !== '[') {
        onDelta(tail[0]);
        tail = tail.slice(1);
        continue;
      }
      const close = tail.indexOf(']]', 2);
      if (close !== -1) {
        tail = tail.slice(close + 2);
        continue;
      }
      if (tail.length > 180) {
        onDelta(tail.slice(0, 2));
        tail = tail.slice(2);
        continue;
      }
      return;
    }
  };
  const flush = () => {
    if (tail && !tail.startsWith('[[')) onDelta(tail);
    tail = '';
  };
  return { push, flush };
}

function summariseOrder(row) {
  const v = customerView(row);
  return {
    ref: v.ref,
    placedAt: v.createdAt,
    status: v.status,
    deliveryStep: v.deliveryStep,
    totalINR: v.total,
    items: (v.items || []).map(i => `${i.name} × ${i.qty}`),
    courier: v.shipment?.courier || null,
    trackingNo: v.shipment?.trackingNo || null,
    canCancel: !!v.canCancel,
    canReturn: !!v.canReturn,
    deliveredAt: v.deliveredAt || null,
    returnDeadline: v.returnDeadline || null,
    returnWindowExpired: !!v.returnWindowExpired,
    deliveryFailed: v.deliveryFailed || null,
    cancelledAt: v.cancelledAt || null,
    cancelReason: v.cancelReason || null,
    refundCompletedAt: v.refund?.at || null,
    returns: (v.returns || []).slice(0, 3).map(r => ({
      reqRef: r.reqRef,
      type: r.type,
      status: r.status,
      courier: r.courier || null,
      trackingNo: r.trackingNo || null
    }))
  };
}

// a visitor's IP as a short one-way hash: enough to count their messages, never stored as the address itself
const visitorKey = ip => `v:${createHash('sha256').update(String(ip || 'unknown')).digest('hex').slice(0, 20)}`;

// db: optional (tests run without it); limits.daily / limits.perVisitor: messages a day (0 = no limit)
function createChatService({ db = null, products, gemini = {}, fetchImpl = globalThis.fetch, log = console }) {
  const keys = Array.isArray(gemini.keys) ? gemini.keys.filter(Boolean) : [];
  const model = gemini.model || 'gemini-2.5-flash';
  const mock = !!gemini.mock;
  const dailyLimit = Number(gemini.dailyLimit) || 0;
  const perVisitorLimit = Number(gemini.perVisitorLimit) || 0;
  let keyIndex = 0;
  let cachedCatalogue = { at: 0, text: '', live: [] };
  let lastCleanup = 0;

  async function catalogueAndPrompt() {
    const now = Date.now();
    if (cachedCatalogue.text && now - cachedCatalogue.at < CATALOGUE_TTL_MS) return cachedCatalogue;
    const { products: live = [] } = await products.shopCatalogue();
    const text = buildSystemPrompt(live);
    cachedCatalogue = { at: now, text, live };
    return cachedCatalogue;
  }

  async function loadSignedInOrders(customer) {
    if (!db || !customer?.id) return [];
    const rows = await listCustomerOrders(db, customer.id);
    return rows.slice(0, 5).map(summariseOrder);
  }

  // counts one message against today's limits (whole site, and this visitor); stops it when either is used up
  async function countMessage(ip) {
    if (!db || (!dailyLimit && !perVisitorLimit)) return;
    const bump = async bucket => Number((await db.one(
      `INSERT INTO chat_usage (day, bucket, count) VALUES (current_date, $1, 1)
       ON CONFLICT (day, bucket) DO UPDATE SET count = chat_usage.count + 1
       RETURNING count`, [bucket])).count);
    if (perVisitorLimit && await bump(visitorKey(ip)) > perVisitorLimit) {
      throw tooMany(`You have reached today's chat limit. Please call ${COMPANY.phone} or email ${COMPANY.email}, and we will be happy to help.`);
    }
    if (dailyLimit && await bump('all') > dailyLimit) {
      log.warn(`[chat] daily limit of ${dailyLimit} messages reached`);
      throw unavailable(`The chat assistant is very busy today. Please call ${COMPANY.phone} or email ${COMPANY.email}.`);
    }
    // old days are not needed (at most once an hour)
    if (Date.now() - lastCleanup > 3600e3) {
      lastCleanup = Date.now();
      db.query(`DELETE FROM chat_usage WHERE day < current_date - ${KEEP_USAGE_DAYS}`).catch(() => { });
    }
  }

  async function bumpMetric(metric, countInc = 1, msInc = 0) {
    if (!db) return;
    try {
      await db.query(
        `INSERT INTO chat_analytics (day, metric, count, total_ms) VALUES (current_date, $1, $2, $3)
         ON CONFLICT (day, metric) DO UPDATE
         SET count = chat_analytics.count + $2, total_ms = chat_analytics.total_ms + $3`,
        [metric, countInc, msInc]
      );
    } catch { /* keep chat replies working even before migration or in partial test DBs */ }
  }

  function recordStat({ topic = 'other', mode = 'gemini', latencyMs = 0, rotations = 0, rateLimited = false, unavailableErr = false } = {}) {
    const ms = Math.max(0, Math.round(latencyMs));
    bumpMetric('turns:total', 1, ms);
    bumpMetric(`turns:${mode}`, 1, ms);
    bumpMetric(`topic:${topic}`, 1, 0);
    if (rotations > 0) bumpMetric('errors:key_rotated', rotations, 0);
    if (rateLimited) bumpMetric('errors:rate_limit', 1, 0);
    if (unavailableErr) bumpMetric('errors:unavailable', 1, 0);
  }

  function modelRequestBody(systemInstruction, contents) {
    return {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        maxOutputTokens: 800,
        temperature: 0.4,
        ...(/2\.5-flash/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {})
      }
    };
  }

  async function callModel({ apiKey, systemInstruction, contents }) {
    const url = `${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(modelRequestBody(systemInstruction, contents)),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return extractReplyText(data);
  }

  async function callModelStream({ apiKey, systemInstruction, contents, onDelta }) {
    const url = `${GEMINI_URL}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(modelRequestBody(systemInstruction, contents)),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const err = new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    if (!res.body?.getReader) {
      const text = extractReplyText(await res.json().catch(() => ({})));
      if (text) onDelta(text);
      return text;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const filter = createStreamTagFilter(onDelta);
    let sseBuf = '';
    let full = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuf += decoder.decode(value, { stream: true });
      const lines = sseBuf.split(/\r?\n/);
      sseBuf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const piece = extractReplyText(JSON.parse(payload));
          if (piece) {
            full += piece;
            filter.push(piece);
          }
        } catch { /* ignore partial JSON keep-alive lines */ }
      }
    }
    filter.flush();
    return full.trim();
  }

  async function reply({ messages, ip, customer = null, context = null, onDelta = null } = {}) {
    const startedAt = Date.now();
    const { cleaned, contents } = normaliseMessages(messages);
    const lastUser = cleaned[cleaned.length - 1].content;
    const page = normalisePageContext(context?.page);

    if (mock) {
      const text = `(mock mode) You asked: "${lastUser}". Live Gemini keys are disabled in mock mode.`;
      if (onDelta) onDelta(text);
      return { reply: text };
    }

    const [{ text: basePrompt, live }, orders] = await Promise.all([
      catalogueAndPrompt(),
      loadSignedInOrders(customer)
    ]);
    const bag = normaliseBagContext(context?.bag, live);

    const fast = matchFastFaq({ message: lastUser, liveProducts: live, bag, page });
    if (fast) {
      const productsList = Array.isArray(fast.products) ? fast.products : [];
      const topic = classifyChatTopic({ message: lastUser, page, products: productsList });
      const followUps = buildFollowUps({ explicit: fast.followUps || [], products: productsList, topic });
      const supportOffer = buildSupportOffer({
        kind: fast.supportKind || '',
        step: fast.supportStep || '',
        lastUser,
        customer,
        orders
      });
      recordStat({ topic, mode: 'fast_path', latencyMs: Date.now() - startedAt });
      if (onDelta) onDelta(fast.reply);
      return {
        reply: fast.reply,
        fastPath: true,
        ...(productsList.length ? { products: productsList } : {}),
        ...(followUps.length ? { followUps } : {}),
        ...(supportOffer ? { supportOffer } : {})
      };
    }

    if (!keys.length) {
      recordStat({ topic: classifyChatTopic({ message: lastUser, page }), unavailableErr: true });
      throw unavailable(`Chat assistant is currently offline. Please call ${COMPANY.phone} or email ${COMPANY.email}.`);
    }
    try { await countMessage(ip); }
    catch (err) {
      recordStat({ topic: classifyChatTopic({ message: lastUser, page }), rateLimited: err?.status === 429, unavailableErr: err?.status === 503 });
      throw err;
    }

    const turnContext = buildTurnContext({
      page,
      bag,
      customer: customer?.id ? { name: customer.name || null } : null,
      orders
    });
    const systemInstruction = `${basePrompt}\n\n${turnContext}`;

    let lastErr = null;
    let rotations = 0;
    for (let attempt = 0; attempt < keys.length; attempt++) {
      const idx = (keyIndex + attempt) % keys.length;
      let streamedAny = false;
      try {
        const raw = onDelta
          ? await callModelStream({
            apiKey: keys[idx],
            systemInstruction,
            contents,
            onDelta: chunk => { streamedAny = true; onDelta(chunk); }
          })
          : await callModel({ apiKey: keys[idx], systemInstruction, contents });
        keyIndex = idx;
        const { text, products: cards, followUps: explicitFollowUps, explicitSupportKind } = extractDirectives(raw, live);
        const topic = classifyChatTopic({ message: lastUser, page, products: cards });
        const followUps = buildFollowUps({ explicit: explicitFollowUps, products: cards, topic });
        const supportKind = detectSupportOfferKind({ explicitKind: explicitSupportKind, message: lastUser, reply: text, orders });
        const supportOffer = buildSupportOffer({ kind: supportKind, lastUser, customer, orders });
        recordStat({ topic, mode: 'gemini', latencyMs: Date.now() - startedAt, rotations });
        return {
          reply: text || "Sorry, I couldn't generate an answer right now. Please try again.",
          ...(cards.length ? { products: cards } : {}),
          ...(followUps.length ? { followUps } : {}),
          ...(supportOffer ? { supportOffer } : {})
        };
      } catch (err) {
        lastErr = err;
        log.warn(`[chat] key #${idx + 1}/${keys.length} failed (${err.status || 'err'}): ${err.message}`);
        if (streamedAny || !isRotatable(err.status, err.message)) break;
        rotations++;
      }
    }
    if (keys.length > 1) keyIndex = (keyIndex + 1) % keys.length;
    log.error(`[chat] unavailable after ${keys.length} key(s): ${lastErr?.message || 'unknown error'}`);
    recordStat({ topic: classifyChatTopic({ message: lastUser, page }), rotations, unavailableErr: true });
    throw unavailable(`Sorry, I'm having trouble connecting right now. Please call ${COMPANY.phone} or email ${COMPANY.email}.`);
  }

  async function analytics(days = 7) {
    const span = Math.max(1, Math.min(90, Math.trunc(Number(days) || 7)));
    const empty = {
      days: span,
      totals: { totalTurns: 0, fastPathTurns: 0, geminiTurns: 0, avgLatencyMs: 0, fastPathAvgMs: 0, geminiAvgMs: 0, keyRotations: 0, rateLimits: 0, unavailableErrors: 0, escalations: 0 },
      topics: Object.entries(TOPIC_LABELS).map(([key, label]) => ({ key, label, count: 0 })),
      byDay: [],
      today: { used: 0, dailyLimit, perVisitorLimit, keys: keys.length, model }
    };
    if (!db) return empty;
    const [rows, usageRow] = await Promise.all([
      db.query(
        `SELECT to_char(day, 'YYYY-MM-DD') AS day, metric, count, total_ms
         FROM chat_analytics
         WHERE day >= current_date - ($1 - 1) * interval '1 day'
         ORDER BY day DESC, metric`, [span]),
      db.one("SELECT count FROM chat_usage WHERE day = current_date AND bucket = 'all'")
    ]);
    const sums = new Map();
    const byDayMap = new Map();
    for (const r of rows) {
      const count = Number(r.count) || 0, ms = Number(r.total_ms) || 0;
      const cur = sums.get(r.metric) || { count: 0, ms: 0 };
      cur.count += count; cur.ms += ms;
      sums.set(r.metric, cur);

      if (!byDayMap.has(r.day)) byDayMap.set(r.day, { day: r.day, total: 0, fastPath: 0, gemini: 0, errors: 0 });
      const d = byDayMap.get(r.day);
      if (r.metric === 'turns:total') d.total += count;
      else if (r.metric === 'turns:fast_path') d.fastPath += count;
      else if (r.metric === 'turns:gemini') d.gemini += count;
      else if (r.metric.startsWith('errors:')) d.errors += count;
    }
    const avg = key => { const x = sums.get(key); return x?.count ? Math.round(x.ms / x.count) : 0; };
    const cnt = key => sums.get(key)?.count || 0;
    return {
      days: span,
      totals: {
        totalTurns: cnt('turns:total'),
        fastPathTurns: cnt('turns:fast_path'),
        geminiTurns: cnt('turns:gemini'),
        avgLatencyMs: avg('turns:total'),
        fastPathAvgMs: avg('turns:fast_path'),
        geminiAvgMs: avg('turns:gemini'),
        keyRotations: cnt('errors:key_rotated'),
        rateLimits: cnt('errors:rate_limit'),
        unavailableErrors: cnt('errors:unavailable'),
        escalations: cnt('escalations:submitted')
      },
      topics: Object.entries(TOPIC_LABELS).map(([key, label]) => ({ key, label, count: cnt(`topic:${key}`) }))
        .sort((a, b) => b.count - a.count),
      byDay: [...byDayMap.values()],
      today: { used: Number(usageRow?.count || 0), dailyLimit, perVisitorLimit, keys: keys.length, model }
    };
  }

  const recordEscalation = () => bumpMetric('escalations:submitted', 1, 0);

  // for the admin panel's System health page
  const status = () => ({ on: mock || keys.length > 0, mock, model, keys: keys.length, dailyLimit, perVisitorLimit });

  return { reply, analytics, recordEscalation, status };
}

export { createChatService, visitorKey };
