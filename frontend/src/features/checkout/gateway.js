// Payment logic for the checkout. Our pages never name a payment gateway: the server takes each payment through the first
// one that works (Cashfree, then Razorpay: backend/src/modules/payments). Every payment is tied to this order, so the
// gateway reports it and the order confirms by itself, with no UTR.
//   Hosted (order.hosted, while Cashfree works): one "Pay" button opens the gateway's own checkout window on this page
//                      (UPI, cards with the bank's OTP, net banking). If it can't open, or the customer prefers, otherWay()
//                      switches the page to its own UPI and Card tabs below (they run on Razorpay).
//   Own tabs:
//   UPI on a computer: a UPI QR code made for this order (single use, exactly the order's amount) appears on the page;
//                      the customer scans it with any UPI app on their phone. The server gets it from the first gateway
//                      that can make one. The page draws it itself from its upi:// link (or shows the gateway's picture).
//   UPI on a phone:    the customer taps Google Pay, PhonePe, Paytm, BHIM or another app, which opens with the amount filled
//                      in: through the payment script (order.appPay 'sdk': Razorpay's Custom Checkout script, razorpay.js),
//                      or through a link from our server (order.appPay 'link').
//   Card:              razorpay.js; the bank's OTP page opens in a window.
// Without any gateway, the UPI tab falls back to a QR code for TranzLife's own UPI ID ("company" QR).
//
// Two providers behind one interface:
//   live: the TranzLife backend (backend/). Used when NEXT_PUBLIC_PAYMENT_API is set. Sends the login cookie, so a logged-in
//         customer's order goes to their account (My Orders).
//   demo: the same flow inside the browser, with no server and no money.
//
//   methods                          -> payment tabs: ['upi', 'card', 'cod'] (an order lists the ones it can use)
//   quote({ lines, pincode })        -> { subtotal, shipping, total, free, courier, days, etd }  the delivery charge to a PIN
//                                       code, shown as it is typed; rejects with code 'not_serviceable' (no courier goes
//                                       there) or 'unavailable' (it could not be worked out right now)
//   createOrder({ lines, customer }) -> order { ref, items, subtotal, shipping, total, customer, methods, upiMode, appPay,
//                                       testPayments, upi?, razorpay?, cod? }
//                                       cod: cash on delivery instead: { available, shipping, total, extra } or
//                                       { available:false, reason }; absent when the shop does not offer it
//   chooseCod(order)                 -> { status:'cod', subtotal, shipping, total }  the order is confirmed for cash on
//                                       delivery (no payment); rejects with code 'paid' (a payment had just arrived),
//                                       'cod_limit', 'cod_not_serviceable', 'expired', 'out_of_stock'
//                                       upiMode 'gateway': QR code / UPI apps; 'company': TranzLife's own QR + UTR
//   prepare(order)                   -> gets ready ahead of the tap (a UPI app opens only from a tap): loads the payment
//                                       script, or fetches the UPI app links
//   showQr(order, { onQr })          -> { done, cancel, simulate? }  computer: QR code for this order. onQr({ upi | image,
//                                       framed, expiresAt }) when it is ready (upi: a link to draw as a QR code; image: a
//                                       picture of one; demo: onQr({ uri, expiresAt })). The page counts down to expiresAt
//                                       and then cancels. Rejects with code 'qr_unavailable' when no QR code can be made.
//   payHosted(order, { onWaiting }) -> { done, cancel }  opens the checkout window (order.hosted). onWaiting() when the window
//                                       has closed after a payment that the bank has not confirmed yet. Rejects with code
//                                       'unavailable' when the window can't open: the page then calls otherWay()
//   otherWay(order, why)             -> { upiQr, appPay, testPayments, razorpay? }  the tabs' details; rejects with code 'paid'
//                                       when the payment had just arrived. why: 'unavailable' | 'choice'
//   payUpi(order, { app, ask })      -> { done, cancel }  phone: opens the UPI app
//   payCard(order, { card, ask })    -> { done, cancel }  card { number, name, month, year, cvv }: the card details go
//                                       straight from the browser to the payment gateway (never to our server); the bank's
//                                       OTP / 3-D Secure page opens in a window
//   status(order)                    -> { status:'awaiting_payment'|'verifying'|'paid'|'cod'|'rejected', utr, reason, paymentId }
// Failures reject with a PaymentError (code: invalid | cancelled | failed | network | unavailable | loading | qr_unavailable | ...).
import { orderRef, priceOrder } from '../../utils/order.js';
import { SHIPPING } from '../../data/shipping.js';
import { isDefaultCard } from '../../utils/payment.js';

class PaymentError extends Error {
  constructor(code, message){ super(message); this.name = 'PaymentError'; this.code = code; }
}

const QR_MINUTES = 10;            // a QR code is shown for 10 minutes
const LINKS_FRESH_MS = 8 * 60e3;  // UPI app links are fetched again after this long
const wait = ms => new Promise(r => setTimeout(r, ms));

// Where the shopper is. UPI apps open straight from Android and iPhone browsers; a computer gets a QR code instead.
function device(){
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
}

// The UPI app buttons on a phone, with the payment script's app codes (the server's links use the same keys). "Other UPI app" ('any') opens Android's list of installed
// UPI apps, so it is not offered on iPhone.
const UPI_APPS = [
  { id:'gpay', name:'Google Pay' },
  { id:'phonepe', name:'PhonePe' },
  { id:'paytm', name:'Paytm' },
  { id:'bhim', name:'BHIM' },
  { id:'any', name:'Other UPI app' }
];
const upiApps = (where = device()) => UPI_APPS.filter(a => a.id !== 'any' || where !== 'ios');
const appName = id => (UPI_APPS.find(a => a.id === id) || { name:'your UPI app' }).name;

// a { done, cancel } that has already failed, for when a payment cannot start
const failedPay = err => { const done = Promise.reject(err); done.catch(() => {}); return { done, cancel(){} }; };

// ---------- live: the TranzLife payment server, with its payment gateways ----------
const SCRIPT = 'https://checkout.razorpay.com/v1/razorpay.js';
let scriptLoad = null;
function loadRazorpay(){
  if (!scriptLoad) scriptLoad = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT; s.async = true;
    s.onload = () => window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay did not load'));
    s.onerror = () => { scriptLoad = null; s.remove(); reject(new PaymentError('network', 'The payment window could not load. Check your connection and try again.')); };
    document.head.appendChild(s);
  });
  return scriptLoad;
}

// The hosted checkout window's script (cashfree.js). It has to come from the gateway's own address, not our bundle.
const HOSTED_SCRIPT = 'https://sdk.cashfree.com/js/v3/cashfree.js';
let hostedLoad = null, hostedFailed = false;
function loadHosted(){
  if (!hostedLoad) hostedLoad = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = HOSTED_SCRIPT; s.async = true;
    s.onload = () => window.Cashfree ? resolve(window.Cashfree) : (hostedFailed = true, reject(new PaymentError('unavailable', 'The payment window did not load.')));
    s.onerror = () => { hostedLoad = null; hostedFailed = true; s.remove(); reject(new PaymentError('unavailable', 'The payment window could not load.')); };
    document.head.appendChild(s);
  });
  return hostedLoad;
}
const HOSTED_FAILED = 'The payment did not go through. If any money left your account it is returned automatically. Try again, or pay another way.';

// The payment script's error (payment.error) as a message for the customer. Its descriptions sometimes lack the full stop.
const rzError = err => err?.error || err || {};
const sentence = (s, fallback) => { const t = String(s || fallback).trim(); return /[.!?]$/.test(t) ? t : `${t}.`; };
function upiFailure(err, app){
  const e = rzError(err);
  if (e.reason === 'payment_cancelled') return new PaymentError('cancelled', 'Payment cancelled.');
  if (e.reason === 'intent_no_apps_error') return new PaymentError('failed', `We couldn't open ${appName(app)}. Is it installed on this phone? Try another UPI app.`);
  return new PaymentError('failed', `${sentence(e.description, 'The payment did not go through.')} No money was taken; if any was, it is returned automatically. Try again, or try another UPI app.`);
}
const qrUnavailable = () => new PaymentError('qr_unavailable', "We can't show a QR code right now.");
function cardFailure(err){
  const e = rzError(err);
  if (e.reason === 'payment_cancelled') return new PaymentError('cancelled', 'Payment cancelled.');
  if (e.field && /card/.test(e.field)) return new PaymentError('invalid', e.description || 'Please check your card details.');
  return new PaymentError('failed', `${sentence(e.description, 'Your card payment did not go through.')} No money was taken; if any was, it is returned automatically. Try again, or pay with UPI.`);
}
// the tabs an order can use: cash on delivery only when the server offered it (available or not: the tab says why not)
const orderMethods = o => ['upi', 'card', ...(o.cod ? ['cod'] : [])];

// the payment arrived, but an item sold out first: the shop cancelled the order and refunds it in full
const soldOut = () => new PaymentError('out_of_stock',
  'Sorry, an item in your order sold out just before your payment arrived. Your order was cancelled and the full amount will be refunded. You can see it in My Orders.');

function liveGateway(api){
  async function call(path, body){
    let res;
    try {
      res = await fetch(api + path, body === undefined ? { cache:'no-store', credentials:'include' }
        : { method:'POST', credentials:'include', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) });
    } catch(err){ throw new PaymentError('network', 'We could not reach our server. Check your connection and try again.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new PaymentError(data.code || 'failed', data.error || `Our server returned an error (${res.status}).`);
    return data;
  }

  // Waits for our server to have the order as paid: asks every few seconds, and as soon as the shopper comes back to this
  // tab (from their UPI app, say). -> { done, cancel, check, finish }
  function watchPaid(order){
    let resolve, reject, over = false;
    const done = new Promise((y, n) => { resolve = y; reject = n; });
    const finish = (fn, v) => { if (over) return; over = true; clearInterval(watch); document.removeEventListener('visibilitychange', onBack); fn(v); };
    async function check(){
      if (over) return;
      try {
        const s = await call(`/orders/${order.ref}`);
        if (s.status === 'paid') finish(resolve, s);
        else if (s.status === 'cancelled' && s.paymentId) finish(reject, soldOut());
      } catch(err){}
    }
    const watch = setInterval(check, 4000);
    const onBack = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onBack);
    return {
      done, check,
      succeed:s => finish(resolve, s),
      fail:err => finish(reject, err),
      isOver:() => over,
      cancel:() => finish(reject, new PaymentError('cancelled', 'Payment cancelled.'))
    };
  }

  // UPI app links from our server (order.appPay 'link'), fetched ahead of the tap. Never throws.
  let appLinks = null; // { ref, links, at }
  function fetchLinks(order){
    const got = call(`/orders/${order.ref}/upi-links`, { device:device() })
      .then(r => { appLinks = { ref:order.ref, links:r.links, at:Date.now() }; return r.links; });
    got.catch(() => {});
    return got;
  }
  const readyLinks = order => appLinks?.ref === order.ref && Date.now() - appLinks.at < LINKS_FRESH_MS ? appLinks.links : null;

  // Runs one payment through the payment script (razorpay.js) for the order. start({ Razorpay, rz, base, succeeded, fail })
  // creates it and returns the script's instance. `done` settles once our server has the order as paid: from the success
  // callback (signed by the gateway), or from asking the server every few seconds, because the server may hear first
  // (webhook), for example while the customer is in their UPI app.
  function track(order, start, unavailable){
    const rz = order.razorpay, Razorpay = window.Razorpay, c = order.customer;
    if (!rz) return failedPay(new PaymentError('unavailable', unavailable));
    if (!Razorpay){ loadRazorpay().catch(() => {}); return failedPay(new PaymentError('loading', 'The payment window is still loading. Please tap again in a moment.')); }

    let resolve, reject, over = false, confirmedAt = 0, paymentId = null, rzp = null;
    const done = new Promise((y, n) => { resolve = y; reject = n; });
    const finish = (fn, v) => { if (over) return; over = true; clearInterval(watch); document.removeEventListener('visibilitychange', onBack); fn(v); };

    // Razorpay says the payment went through: have the server check it. Usually it is "paid" straight away; if the bank
    // is slow to settle it, the watch below keeps asking, then hands over to the receipt page ("processing").
    async function succeeded(resp){
      paymentId = resp?.razorpay_payment_id || null; confirmedAt = Date.now();
      try {
        const s = await call(`/orders/${order.ref}/razorpay`, { paymentId, signature:resp?.razorpay_signature || '' });
        if (s.status === 'paid') finish(resolve, s);
        else if (s.status === 'cancelled') finish(reject, soldOut());
      } catch(err){
        if (err.code === 'bad_signature') finish(reject, err);
      }
    }
    async function check(){
      if (over) return;
      if (confirmedAt && Date.now() - confirmedAt > 45000) return finish(resolve, { status:'processing', paymentId });
      try {
        const s = await call(`/orders/${order.ref}`);
        if (s.status === 'paid') finish(resolve, s);
        else if (s.status === 'cancelled' && (s.paymentId || paymentId)) finish(reject, soldOut());
      } catch(err){}
    }
    const watch = setInterval(check, 4000);
    const onBack = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onBack);

    const base = { amount:rz.amount, currency:rz.currency, order_id:rz.orderId, email:c.email, contact:`+91${c.phone}` };
    try { rzp = start({ Razorpay, rz, base, succeeded, fail:err => finish(reject, err) }); }
    catch(err){ finish(reject, new PaymentError('failed', 'The payment could not start. Please try again.')); }

    function cancel(){
      try { rzp?.emit('payment.cancel'); } catch(err){}
      finish(reject, new PaymentError('cancelled', 'Payment cancelled.'));
    }
    return { done, cancel };
  }

  return {
    mode:'live', methods:['upi', 'card', 'cod'], device, upiApps:() => upiApps(),
    // the customer left the payment page: the server ends this unpaid checkout. keepalive, so it is still sent when the
    // page is being closed. Never throws.
    leave(ref){
      try { fetch(`${api}/orders/${encodeURIComponent(ref)}/leave`, { method:'POST', credentials:'include', keepalive:true, headers:{ 'Content-Type':'application/json' }, body:'{}' }).catch(() => {}); } catch(_){}
    },
    quote({ lines, pincode }){
      return call('/orders/quote', { items:lines, pincode });
    },
    // replaces: this checkout's earlier unpaid order, which the server ends first
    async createOrder({ lines, customer, replaces = null }){
      const o = await call('/orders', { items:lines, customer, ...(replaces ? { replaces } : {}) });
      // no payment gateway set up: the UPI tab shows TranzLife's own QR code
      return { ...o, customer, methods:orderMethods(o), upiMode:o.upiQr ? 'gateway' : 'company' };
    },
    // cash on delivery: the server confirms the order with the COD delivery charge, and nothing is paid now
    chooseCod:order => call(`/orders/${order.ref}/cod`, {}),
    prepare(order){
      if (order?.hosted) loadHosted().catch(() => {});
      if (order?.razorpay) loadRazorpay().catch(() => {});
      if (order?.appPay === 'link' && device() !== 'desktop' && !readyLinks(order)) fetchLinks(order);
    },

    // The hosted checkout window for this order (order.hosted): the gateway's own window opens over this page, with UPI,
    // cards (the bank's OTP step is inside it) and net banking. When it closes we ask our server right away whether the
    // payment arrived; the watch keeps asking too (the webhook may be first, a UPI app may return late). Closing the window
    // without paying is "cancelled". A window that cannot open (script blocked, session refused, or it closes at once with
    // an error) rejects with 'unavailable', so the page can move to its own tabs.
    payHosted(order, { onWaiting } = {}){
      const h = order.hosted;
      if (!h) return failedPay(new PaymentError('unavailable', 'The payment window is not available right now.'));
      if (!window.Cashfree){
        if (hostedFailed) return failedPay(new PaymentError('unavailable', 'The payment window could not load.'));
        loadHosted().catch(() => {});
        return failedPay(new PaymentError('loading', 'The payment window is still loading. Please tap again in a moment.'));
      }
      const w = watchPaid(order), openedAt = Date.now();
      // asks our server now; true once this payment has ended (paid, or sold out meanwhile)
      const settle = async () => {
        let s = null;
        try { s = await call(`/orders/${order.ref}/check`, {}); } catch(err){}
        if (w.isOver()) return true;
        if (s?.status === 'paid'){ w.succeed(s); return true; }
        if (s?.status === 'cancelled' && s.paymentId){ w.fail(soldOut()); return true; }
        return false;
      };
      let checkout;
      try { checkout = window.Cashfree({ mode:h.mode }).checkout({ paymentSessionId:h.sessionId, redirectTarget:'_modal' }); }
      catch(err){ w.fail(new PaymentError('unavailable', 'The payment window could not open.')); return { done:w.done, cancel:w.cancel }; }
      Promise.resolve(checkout).then(async result => {
        if (w.isOver() || await settle()) return;
        if (result?.paymentDetails){
          // a payment was made but is not confirmed yet: give the bank a moment, then look once more
          onWaiting?.();
          setTimeout(async () => { if (!w.isOver() && !await settle()) w.fail(new PaymentError('failed', HOSTED_FAILED)); }, 15000);
        } else if (Date.now() - openedAt < 2500) w.fail(new PaymentError('unavailable', 'The payment window could not open.'));
        else w.cancel();
      }, () => w.fail(new PaymentError('unavailable', 'The payment window could not open.')));
      return { done:w.done, cancel:w.cancel };
    },

    // The customer left the checkout window for the page's own UPI and Card tabs (why 'choice'), or it could not open
    // ('unavailable'). Our server ends the window's order so it cannot be paid by mistake, and sends the tabs' details.
    otherWay:(order, why = 'choice') => call(`/orders/${order.ref}/other-way`, { why }),

    // QR code on this page, for this order: our server has the first payment gateway that can make one make a UPI QR code
    // for exactly the order's amount, and the page shows it for 10 minutes. The customer pays it from their phone, the
    // gateway tells our server, and `done` settles once the server has the order as paid.
    showQr(order, { onQr }){
      if (order.upiMode !== 'gateway') return failedPay(qrUnavailable());
      const w = watchPaid(order);
      call(`/orders/${order.ref}/qr`, {}).then(
        q => { if (!w.isOver()) onQr({ upi:q.upi || null, image:q.image || null, framed:!!q.framed, expiresAt:q.expiresAt }); },
        // already paid (say, from another tab): the status check confirms it
        err => err.code === 'paid' ? w.check() : w.fail(err.code === 'qr_unavailable' ? qrUnavailable() : err)
      );
      return { done:w.done, cancel:w.cancel };
    },

    // phone: opens the chosen UPI app with the amount filled in (UPI intent). The app opens only straight from the tap,
    // so the links were fetched ahead (prepare); if they are not there yet, the customer taps again in a moment.
    payUpi(order, { app }){
      if (order.appPay === 'link'){
        const links = readyLinks(order);
        if (!links){
          fetchLinks(order);
          return failedPay(new PaymentError('loading', 'Getting your UPI app ready. Please tap again in a moment.'));
        }
        const w = watchPaid(order);
        // a failed or cancelled attempt: fresh links for the next tap
        w.done.catch(() => { appLinks = null; fetchLinks(order); });
        location.href = links[app] || links.any;
        return { done:w.done, cancel:w.cancel };
      }
      return track(order, ({ Razorpay, rz, base, succeeded, fail }) => {
        const rzp = new Razorpay({ key:rz.keyId });
        rzp.on('payment.success', succeeded);
        rzp.on('payment.error', err => fail(upiFailure(err, app)));
        rzp.createPayment({ ...base, method:'upi' }, { app });
        return rzp;
      }, "We can't open your UPI app right now. Please pay by card, or scan the QR code from another phone or a computer.");
    },

    // card: the payment script opens the bank's OTP / 3-D Secure page in its own window (so this must run straight from the tap)
    // the default card (utils/payment.js) pays straight away, with or without a gateway
    payCard:(order, { card }) => isDefaultCard(card) ? {
      done:call(`/orders/${order.ref}/test-card`, { number:card.number, cvv:card.cvv })
        .then(s => ({ status:s.status, paymentId:s.paymentId || null })),
      cancel(){}
    } : track(order, ({ Razorpay, rz, base, succeeded, fail }) => {
      const rzp = new Razorpay({ key:rz.keyId });
      rzp.on('payment.success', succeeded);
      rzp.on('payment.error', err => fail(cardFailure(err)));
      rzp.createPayment({ ...base, method:'card',
        'card[number]':card.number, 'card[name]':card.name, 'card[expiry_month]':String(card.month).padStart(2, '0'),
        'card[expiry_year]':String(card.year).slice(-2), 'card[cvv]':card.cvv });
      return rzp;
    }, 'Card payments are not available right now. Please pay with UPI.'),

    status:order => call(`/orders/${order.ref}`)
  };
}

// ---------- demo: everything happens in the browser ----------
function demoGateway(){
  const orders = new Map(); // ref -> state
  const id = prefix => `${prefix}_demo${Math.random().toString(36).slice(2, 12)}`;
  const fakeUtr = () => String(5e11 + Math.floor(Math.random() * 4e11));
  const paid = ref => Object.assign(orders.get(ref), { status:'paid', utr:fakeUtr(), paymentId:id('pay') });
  // a { done, cancel } whose outcome the test controls decide
  function manual(){
    let y, n; const done = new Promise((a, b) => { y = a; n = b; });
    return { done, resolve:y, reject:n, cancel(){ n(new PaymentError('cancelled', 'Payment cancelled.')); } };
  }
  return {
    mode:'demo', methods:['upi', 'card', 'cod'], device, upiApps:() => upiApps(),
    leave(ref){ const s = orders.get(ref); if (s?.status === 'awaiting_payment') orders.delete(ref); },
    async quote({ lines }){
      await wait(250);
      const p = priceOrder(lines);
      return { subtotal:p.subtotal, shipping:p.shipping, total:p.total, free:p.shipping === 0, courier:null, days:null, etd:null };
    },
    async createOrder({ lines, customer }){
      await wait(400);
      const priced = priceOrder(lines), ref = orderRef(new Date(), crypto.getRandomValues(new Uint8Array(8)));
      orders.set(ref, { status:'awaiting_payment', utr:null, reason:null, paymentId:null });
      // a stand-in COD charge of ₹45 on top of the online delivery charge (the server asks the courier)
      const cod = priced.subtotal > SHIPPING.codMax
        ? { available:false, reason:`Cash on delivery is available for orders up to ₹${SHIPPING.codMax.toLocaleString('en-IN')}. Please pay online.` }
        : { available:true, shipping:priced.shipping + 45, total:priced.total + 45, extra:45 };
      const o = { ...priced, ref, customer, upiMode:'gateway', appPay:'sdk', testPayments:true, cod };
      return { ...o, methods:orderMethods(o) };
    },
    async chooseCod(order){
      await wait(600);
      if (!order.cod?.available) throw new PaymentError('cod_limit', order.cod?.reason || 'Cash on delivery is not available for this order.');
      Object.assign(orders.get(order.ref), { status:'cod' });
      return { ref:order.ref, status:'cod', subtotal:order.subtotal, shipping:order.cod.shipping, total:order.cod.total };
    },
    prepare(){},

    // A test QR code (it is not a UPI payment link, so no UPI app will pay it). The test controls under it play the
    // customer's phone: simulate('paid' | 'declined').
    showQr(order, { onQr }){
      const p = manual();
      const t = setTimeout(() => onQr({ uri:`TranzLife test QR code. Order ${order.ref}. Not a real payment.`, expiresAt:Date.now() + QR_MINUTES * 60000 }), 700);
      p.done.catch(() => clearTimeout(t));
      return { done:p.done, cancel:p.cancel, async simulate(outcome){
        await wait(900);
        if (outcome === 'declined') return p.reject(new PaymentError('failed', 'Your bank declined the payment, so no money was taken. Show the QR code again to retry.'));
        const s = paid(order.ref);
        p.resolve({ status:'paid', paymentId:s.paymentId, utr:s.utr });
      } };
    },

    // A test panel stands in for what happens inside the UPI app. It never asks for a UPI PIN: the PIN is only ever typed
    // in the customer's UPI app, so a site must never show a PIN box. The tester picks the outcome: 'paid' | 'declined' | null.
    payUpi(order, { app, ask }){
      const done = (async () => {
        const outcome = await ask({ kind:'upi', app:appName(app), amount:order.total });
        if (outcome === null) throw new PaymentError('cancelled', 'Payment cancelled.');
        await wait(900);
        if (outcome === 'declined') throw new PaymentError('failed', `Your bank declined the payment in ${appName(app)}, so no money was taken. Try again, or try another UPI app.`);
        const s = paid(order.ref);
        return { status:'paid', paymentId:s.paymentId, utr:s.utr };
      })();
      return { done, cancel(){} };
    },

    // A test panel stands in for the bank's OTP page. The tester picks the outcome: 'paid' | 'declined' | null.
    payCard(order, { card, ask }){
      if (isDefaultCard(card)){
        const done = wait(900).then(() => { const s = paid(order.ref); return { status:'paid', paymentId:s.paymentId, utr:null }; });
        return { done, cancel(){} };
      }
      const done = (async () => {
        const outcome = await ask({ kind:'card', last4:card.number.slice(-4), amount:order.total });
        if (outcome === null) throw new PaymentError('cancelled', 'Payment cancelled.');
        await wait(900);
        if (outcome === 'declined') throw new PaymentError('failed', 'Your bank declined the card payment, so no money was taken. Try again, or pay with UPI.');
        const s = paid(order.ref);
        return { status:'paid', paymentId:s.paymentId, utr:null };
      })();
      return { done, cancel(){} };
    },

    async status(order){ const s = orders.get(order.ref); return { status:s.status, utr:s.utr, reason:s.reason, paymentId:s.paymentId }; }
  };
}

function createGateway(){
  const api = (process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
  return api ? liveGateway(api) : demoGateway();
}

export { createGateway, PaymentError };
