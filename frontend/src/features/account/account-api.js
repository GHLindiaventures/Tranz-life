// The customer account from the website's side. Two providers behind one interface, like the checkout's gateway:
//   live: the backend (backend/), used when NEXT_PUBLIC_PAYMENT_API is set. The login is an HttpOnly cookie the browser keeps.
//   demo: the same flow inside this browser and nothing sent anywhere. The code shows on screen, and the account and
//         its test orders stay in this browser (localStorage). For trying the site out before the backend is live.
//
//   mode                        'live' | 'demo'
//   me()                        -> { user, login, emailLogin }   user is null when logged out;
//                                  login: 'twilio' | 'test' | 'demo' | null (off); emailLogin: codes by email work too
//   requestCode(login)          -> { kind, to, resendIn, testCode? }   login: { phone } or { email }
//   verifyCode(login, code)     -> { user, isNew }
//   logout()
//   saveProfile(profile)        -> user           profile.email: unchanged or '' (a new email is verified first:)
//   sendEmailCode(email)        -> { to, resendIn, testCode? }   emails a 6-digit code to the address
//   verifyEmail(email, code)    -> user           the address saved on the account as verified
//   addAddress(a) / editAddress(id, a) / deleteAddress(id) / makeDefault(id) -> user
//   orders()                    -> [order]          newest first
//   order(ref)                  -> order            with the tracking timeline
//   recordOrder(order, status)  demo only: keeps a test checkout's order in My Orders
// Failures reject with an AccountError { code, message, field? }.
import {
  calcReturnRefund, checkAddress, checkProfile, computeReturnSummary, RETURN_REASON_LABELS, SUPPORT_TOPIC_LABELS
} from '../../utils/account.js';
import { emailProblem } from '../../utils/email-check.js';
import { normalisePhone, validEmail } from '../../utils/payment.js';

class AccountError extends Error {
  constructor(code, message, field){ super(message); this.name = 'AccountError'; this.code = code; this.field = field; }
}

// ---------- live: the backend ----------
function liveAccount(api){
  async function call(path, body){
    let res;
    try {
      res = await fetch(api + path, body === undefined ? { credentials:'include', cache:'no-store' }
        : { method:'POST', credentials:'include', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) });
    } catch(err){ throw new AccountError('network', 'We could not reach our server. Check your connection and try again.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new AccountError(data.code || 'failed', data.error || `Our server returned an error (${res.status}).`, data.field);
    return data;
  }
  const user = p => p.then(r => r.user);
  return {
    mode:'live',
    me:() => call('/me'),
    requestCode:login => call('/auth/otp', login),
    verifyCode:(login, code) => call('/auth/verify', { ...login, code }),
    logout:() => call('/auth/logout', {}),
    saveProfile:p => user(call('/me', p)),
    sendEmailCode:email => call('/me/email/code', { email }),
    verifyEmail:(email, code) => user(call('/me/email/verify', { email, code })),
    addAddress:a => user(call('/me/addresses', a)),
    editAddress:(id, a) => user(call(`/me/addresses/${encodeURIComponent(id)}`, a)),
    deleteAddress:id => user(call(`/me/addresses/${encodeURIComponent(id)}/delete`, {})),
    makeDefault:id => user(call(`/me/addresses/${encodeURIComponent(id)}/default`, {})),
    orders:async () => (await call('/me/orders')).orders,
    order:async ref => (await call(`/me/orders/${encodeURIComponent(ref)}`)).order,
    cancelOrder:async (ref, reason = '') => (await call(`/me/orders/${encodeURIComponent(ref)}/cancel`, { reason })).order,
    notifications:() => call('/me/notifications'),
    markNotificationsRead:() => call('/me/notifications/read', {}),
    saveOrderReview:(ref, review) => call(`/me/orders/${encodeURIComponent(ref)}/reviews`, review),
    saveOrderFeedback:(ref, feedback) => call(`/me/orders/${encodeURIComponent(ref)}/feedback`, feedback),
    requestOrderReturn:(ref, req) => call(`/me/orders/${encodeURIComponent(ref)}/returns`, req),
    cancelOrderReturn:(ref, reqRef) => call(`/me/orders/${encodeURIComponent(ref)}/returns/${encodeURIComponent(reqRef)}/cancel`, {}),
    requestOrderSupport:(ref, req) => call(`/me/orders/${encodeURIComponent(ref)}/support`, req),
    recordOrder(){} // the backend links orders to the account itself
  };
}

// ---------- demo: everything in this browser ----------
const KEY = 'tl.account.demo';
const RESEND_SECONDS = 30, CODE_MINUTES = 10, MAX_TRIES = 5, MAX_ADDRESSES = 10;

function demoAccount(){
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ return {}; } };
  const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} };
  const fail = (code, message, field) => { throw new AccountError(code, message, field); };
  const later = v => new Promise(r => setTimeout(() => r(v), 350)); // feels like a network call

  // runs fn on the stored state for the logged-in customer and saves it; returns what fn returns
  function withCustomer(fn){
    const s = load(), c = s.session && s.customers?.[s.session];
    if (!c) fail('auth', 'Please log in to see your account.');
    const out = fn(c, s);
    save(s);
    return later(out);
  }
  const findAddress = (c, id) => c.addresses.find(a => a.id === id) || fail('not_found', 'That address is not in your account.');
  const firstError = errors => { const [field, msg] = Object.entries(errors)[0]; fail('invalid', msg, field); };

  // { phone } or { email } -> { kind, key }; the key (the number or the address) is how this browser stores the account
  function readLogin(login = {}){
    if (login.email){
      const email = String(login.email).trim().toLowerCase();
      if (!validEmail(email)) fail('invalid', 'Enter a valid email address, like you@example.com.');
      return { kind:'email', key:email };
    }
    return { kind:'phone', key:normalisePhone(login.phone) || fail('invalid', 'Enter a 10-digit Indian mobile number.') };
  }

  return {
    mode:'demo',
    me(){ const s = load(); return later({ user:(s.session && s.customers?.[s.session]) || null, login:'demo', emailLogin:true }); },

    requestCode(login){
      const { kind, key } = readLogin(login);
      const s = load(); s.codes ||= {};
      const last = s.codes[key];
      const wait = last ? Math.ceil(RESEND_SECONDS - (Date.now() - last.sentAt) / 1000) : 0;
      if (wait > 0) fail('busy', `Please wait ${wait} seconds before asking for another code.`);
      const code = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
      s.codes[key] = { code, sentAt:Date.now(), expiresAt:Date.now() + CODE_MINUTES * 60e3, tries:0 };
      save(s);
      return later({ kind, to:key, resendIn:RESEND_SECONDS, testCode:code });
    },

    verifyCode(login, codeInput){
      const { kind, key } = readLogin(login);
      const s = load(), c = s.codes?.[key], code = String(codeInput ?? '').replace(/\D/g, '');
      if (!c || c.expiresAt < Date.now()) fail('expired', 'This code has expired. Ask for a new one.');
      if (++c.tries > MAX_TRIES){ save(s); fail('too_many', 'Too many wrong codes. Ask for a new code.'); }
      if (c.code !== code){ save(s); fail('wrong_code', 'That code is not right. Check the code and try again.'); }
      delete s.codes[key];
      s.customers ||= {};
      const isNew = !s.customers[key];
      if (isNew){
        s.customers[key] = { id:`demo-${key}`, phone:kind === 'phone' ? key : null, loginEmail:kind === 'email' ? key : null,
          name:'', email:kind === 'email' ? key : '', emailVerified:kind === 'email', gender:'', memberSince:new Date().toISOString(), addresses:[] };
      }
      s.session = key;
      save(s);
      return later({ user:s.customers[key], isNew });
    },

    logout(){ const s = load(); s.session = null; save(s); return later({ ok:true }); },

    saveProfile(input){
      const { profile, errors } = checkProfile(input);
      if (errors) firstError(errors);
      return withCustomer(c => {
        if (profile.email && profile.email !== c.email) fail('verify_email', 'Verify this email first: we will send a 6-digit code to it.', 'email');
        if (!profile.email) c.emailVerified = false;
        return Object.assign(c, profile);
      });
    },

    // like the backend: a code for this address (shown on screen here), then the address is saved as verified
    sendEmailCode(input){
      const email = String(input ?? '').trim().toLowerCase();
      const problem = emailProblem(email);
      if (problem) fail('invalid', problem, 'email');
      return withCustomer((c, s) => {
        if (email === c.email && c.emailVerified) fail('verified', 'This email is already verified on your account.');
        s.codes ||= {};
        const key = `email-verify:${email}`, last = s.codes[key];
        const wait = last ? Math.ceil(RESEND_SECONDS - (Date.now() - last.sentAt) / 1000) : 0;
        if (wait > 0) fail('busy', `Please wait ${wait} seconds before asking for another code.`);
        const code = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
        s.codes[key] = { code, sentAt:Date.now(), expiresAt:Date.now() + CODE_MINUTES * 60e3, tries:0 };
        return { to:email, resendIn:RESEND_SECONDS, testCode:code };
      });
    },
    verifyEmail(input, codeInput){
      const email = String(input ?? '').trim().toLowerCase(), code = String(codeInput ?? '').replace(/\D/g, '');
      return withCustomer((c, s) => {
        const key = `email-verify:${email}`, sent = s.codes?.[key];
        if (!sent || sent.expiresAt < Date.now()) fail('expired', 'This code has expired. Ask for a new one.');
        if (++sent.tries > MAX_TRIES) fail('too_many', 'Too many wrong codes. Ask for a new code.');
        if (sent.code !== code) fail('wrong_code', 'That code is not right. Check the email and try again.', 'code');
        delete s.codes[key];
        return Object.assign(c, { email, emailVerified:true });
      });
    },

    addAddress(input){
      const { address, errors } = checkAddress(input);
      if (errors) firstError(errors);
      return withCustomer(c => {
        if (c.addresses.length >= MAX_ADDRESSES) fail('too_many', `You can save up to ${MAX_ADDRESSES} addresses. Delete one first.`);
        c.addresses.push({ ...address, id:`a${Date.now().toString(36)}`, isDefault:!c.addresses.length });
        return c;
      });
    },
    editAddress(id, input){
      const { address, errors } = checkAddress(input);
      if (errors) firstError(errors);
      return withCustomer(c => { Object.assign(findAddress(c, id), address); return c; });
    },
    deleteAddress(id){
      return withCustomer(c => {
        const gone = findAddress(c, id);
        c.addresses = c.addresses.filter(a => a !== gone);
        if (gone.isDefault && c.addresses[0]) c.addresses[0].isDefault = true;
        return c;
      });
    },
    makeDefault(id){
      return withCustomer(c => {
        const pick = findAddress(c, id);
        c.addresses.forEach(a => { a.isDefault = a === pick; });
        c.addresses = [pick, ...c.addresses.filter(a => a !== pick)];
        return c;
      });
    },

    orders(){ return withCustomer((c, s) => s.orders?.[s.session] || []); },
    order(ref){
      return withCustomer((c, s) => (s.orders?.[s.session] || []).find(o => o.ref === ref) || fail('not_found', 'We could not find that order in your account.'));
    },
    cancelOrder(ref, reason = ''){
      return withCustomer((c, s) => {
        const o = (s.orders?.[s.session] || []).find(x => x.ref === ref);
        if (!o) fail('not_found', 'We could not find that order in your account.');
        if (o.status === 'cancelled') return o;
        if (o.status === 'paid' && ['shipped', 'out_for_delivery', 'delivered'].includes(o.deliveryStep)){
          fail('state', 'This order has already shipped, so it cannot be cancelled.');
        }
        o.status = 'cancelled';
        o.canCancel = false;
        o.cancelReason = String(reason ?? '').trim().replace(/\s+/g, ' ').slice(0, 200) || 'Cancelled by customer.';
        o.cancelledAt = new Date().toISOString();
        o.timeline = [...(o.timeline || []), { step:'cancelled', at:o.cancelledAt, reason:o.cancelReason }];
        return o;
      });
    },
    notifications(){
      return withCustomer((c, s) => {
        const readAt = c.notificationsReadAt ? new Date(c.notificationsReadAt).getTime() : 0;
        const list = [];
        for (const o of (s.orders?.[s.session] || [])){
          for (const t of (o.timeline || [])){
            const at = t.at || o.createdAt;
            const title = t.step === 'paid' ? 'Payment confirmed' : t.step === 'cancelled' ? 'Order cancelled' : 'Order placed';
            const tone = t.step === 'paid' ? 'done' : t.step === 'cancelled' ? 'bad' : 'ok';
            const message = t.step === 'cancelled'
              ? `Order ${o.ref} was cancelled${t.reason ? `: ${t.reason}` : '.'}`
              : t.step === 'paid' ? `Payment confirmed for order ${o.ref}.` : `We received your order ${o.ref}.`;
            list.push({ id:`${o.ref}-${t.step}`, orderRef:o.ref, type:t.step, title, message, tone, at, unread:new Date(at).getTime() > readAt });
          }
        }
        list.sort((a, b) => new Date(b.at) - new Date(a.at));
        return { notifications:list, unreadCount:list.filter(n => n.unread).length };
      });
    },
    markNotificationsRead(){
      return withCustomer(c => {
        c.notificationsReadAt = new Date().toISOString();
      }).then(() => this.notifications());
    },
    saveOrderReview(ref, body = {}){
      return withCustomer((c, s) => {
        const o = (s.orders?.[s.session] || []).find(x => x.ref === ref);
        if (!o) fail('not_found', 'We could not find that order in your account.');
        if (o.status !== 'paid' || o.deliveryStep !== 'delivered'){
          fail('not_delivered', 'You can rate and review items once your order is delivered.');
        }
        const rating = Number(body.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail('invalid', 'Pick a rating from 1 to 5 stars.', 'rating');
        const productId = String(body.productId || '');
        if (!(o.items || []).some(i => i.id === productId)) fail('not_found', 'That product is not in this order.');
        const now = new Date().toISOString();
        const rev = {
          productId, rating,
          title:String(body.title ?? '').trim().slice(0, 80),
          comment:String(body.comment ?? '').trim().slice(0, 500),
          createdAt:now, updatedAt:now
        };
        o.reviews = [...(o.reviews || []).filter(r => r.productId !== productId), rev];
        return { review:rev, order:o };
      });
    },
    saveOrderFeedback(ref, body = {}){
      return withCustomer((c, s) => {
        const o = (s.orders?.[s.session] || []).find(x => x.ref === ref);
        if (!o) fail('not_found', 'We could not find that order in your account.');
        if (o.status !== 'paid' || o.deliveryStep !== 'delivered'){
          fail('not_delivered', 'You can rate and review items once your order is delivered.');
        }
        const rating = Number(body.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail('invalid', 'Pick a rating from 1 to 5 stars.', 'rating');
        o.orderReview = { rating, comment:String(body.comment ?? '').trim().slice(0, 500), at:new Date().toISOString() };
        return { orderReview:o.orderReview, order:o };
      });
    },
    requestOrderReturn(ref, body = {}){
      return withCustomer((c, s) => {
        const o = (s.orders?.[s.session] || []).find(x => x.ref === ref);
        if (!o) fail('not_found', 'We could not find that order in your account.');
        if (o.status !== 'paid' || o.deliveryStep !== 'delivered') fail('not_delivered', 'Returns and replacements are available after delivery.');
        const deliveredAt = o.deliveredAt || o.createdAt;
        const summary = computeReturnSummary({ status:o.status, deliveryStep:o.deliveryStep, deliveredAt, items:o.items, returns:o.returns || [] });
        if (summary.returnWindowExpired) fail('window_expired', 'Returns and replacements must be requested within 48 hours of delivery, and that time has passed for this order.');
        const type = body.type === 'replacement' ? 'replacement' : body.type === 'return' ? 'return' : fail('invalid', 'Choose Return or Replacement.', 'type');
        const reason = RETURN_REASON_LABELS[body.reason] ? body.reason : fail('invalid', 'Choose a reason for your request.', 'reason');
        const byItem = new Map(summary.returnableItems.map(i => [i.id, i]));
        const items = (body.items || []).map(x => {
          const m = byItem.get(x.productId);
          if (!m) fail('invalid', 'Pick a valid item and quantity.', 'items');
          if (m.cancelExhausted) fail('conflict', `Return or replacement limit reached for ${m.name}. Contact support if you still need help.`, 'items');
          if (x.qty < 1 || x.qty > m.remainingQty) fail('invalid', 'Pick a valid item and quantity.', 'items');
          return { id:m.id, productId:m.id, name:m.name, price:m.price, qty:Number(x.qty) };
        });
        if (!items.length) fail('invalid', 'Select at least one item to continue.', 'items');
        const now = new Date().toISOString();
        const req = {
          id:`${type === 'return' ? 'RET' : 'REP'}-DEMO-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
          orderRef:ref, type, status:'requested', reason, reasonLabel:RETURN_REASON_LABELS[reason],
          customerNote:String(body.note ?? '').trim().slice(0, 500), adminNote:'',
          refundAmount:type === 'return' ? calcReturnRefund({ order:o, requestedItems:items, existingReturns:o.returns || [] }) : 0,
          courier:'', trackingNo:'', refundRef:'', refundDue:false, createdAt:now, items
        };
        o.returns = [req, ...(o.returns || [])];
        const next = computeReturnSummary({ status:o.status, deliveryStep:o.deliveryStep, deliveredAt, items:o.items, returns:o.returns });
        Object.assign(o, next);
        return { request:req, order:o };
      });
    },
    cancelOrderReturn(ref, reqRef){
      return withCustomer((c, s) => {
        const o = (s.orders?.[s.session] || []).find(x => x.ref === ref);
        if (!o) fail('not_found', 'We could not find that order in your account.');
        const req = (o.returns || []).find(r => (r.reqRef || r.id) === reqRef);
        if (!req) fail('not_found', 'That return request was not found.');
        if (req.status !== 'cancelled'){
          if (req.refundedAt || !['requested', 'approved'].includes(req.status)){
            fail('conflict', 'This request can no longer be cancelled.');
          }
          req.status = 'cancelled';
          req.decidedAt = new Date().toISOString();
        }
        const deliveredAt = o.deliveredAt || o.createdAt;
        const next = computeReturnSummary({ status:o.status, deliveryStep:o.deliveryStep, deliveredAt, items:o.items, returns:o.returns });
        Object.assign(o, next);
        return { request:req, order:o };
      });
    },
    requestOrderSupport(ref, body = {}){
      return withCustomer((c, s) => {
        const o = (s.orders?.[s.session] || []).find(x => x.ref === ref) || fail('not_found', 'We could not find that order in your account.');
        const topic = SUPPORT_TOPIC_LABELS[body.topic] ? body.topic : fail('invalid', 'Choose what you need help with.', 'topic');
        const message = String(body.message ?? '').trim().replace(/\r\n?/g, '\n').slice(0, 2000);
        if (message.length < 8) fail('invalid', 'Tell us a little more about what happened (at least 8 characters).', 'message');
        const now = new Date().toISOString();
        const ticketRef = `SUP-DEMO-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        const ticket = {
          id:ticketRef, ticketRef,
          orderRef:ref, customerId:c.id || 'demo', topic, topicLabel:SUPPORT_TOPIC_LABELS[topic],
          status:'open', statusLabel:'Waiting for reply',
          customerMessage:message, adminReply:'', repliedBy:'', repliedAt:null, resolvedAt:null,
          createdAt:now, updatedAt:now
        };
        o.supportTickets = [ticket, ...(o.supportTickets || [])];
        return { ticket, order:o };
      });
    },

    // a test checkout finished: keep it in My Orders, and its address in the address book (like the backend does)
    recordOrder(order, status){
      const s = load(), c = s.session && s.customers?.[s.session];
      if (!c) return;
      const now = new Date().toISOString(), paid = status === 'paid';
      const view = {
        ref:order.ref, createdAt:now, status:paid ? 'paid' : status === 'verifying' ? 'verifying' : 'awaiting_payment', deliveryStep:null, canCancel:true,
        items:order.items, subtotal:order.subtotal, shipping:order.shipping, total:order.total, deliverTo:order.customer,
        payment:{
          method:order.method || 'upi', utr:order.utr || null, paymentId:order.paymentId || null,
          brand:order.brand || null, last4:order.last4 || null, amount:paid ? order.total : null, paidAt:paid ? now : null
        }, rejectedReason:null,
        supportTickets:[],
        timeline:[{ step:'placed', at:now }, ...(paid ? [{ step:'paid', at:now }] : [])]
      };
      s.orders ||= {};
      s.orders[s.session] = [view, ...(s.orders[s.session] || []).filter(o => o.ref !== order.ref)];
      const { address, errors } = checkAddress(order.customer);
      const known = c.addresses.some(a => a.address.toLowerCase() === address.address.toLowerCase() && a.pincode === address.pincode);
      if (!errors && !known && c.addresses.length < MAX_ADDRESSES) c.addresses.push({ ...address, id:`a${Date.now().toString(36)}`, isDefault:!c.addresses.length });
      save(s);
    }
  };
}

function createAccountApi(){
  const api = (process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
  return api ? liveAccount(api) : demoAccount();
}

export { createAccountApi, AccountError };
