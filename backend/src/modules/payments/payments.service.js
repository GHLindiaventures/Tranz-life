// Payments, through whichever gateway is working (Razorpay, Cashfree: gateways.js). The customer only ever sees "UPI"
// and "Card"; which gateway took the money shows only on the admin page.
//
// An order becomes paid only when a gateway itself reports a successful payment for that order and the full amount,
// whichever way we hear about it first:
//   checkout  the customer's browser says it paid (Razorpay's script: we check the signature, then ask Razorpay)
//   webhook   a gateway calls us (signed)
//   check     we ask the gateways, when the customer's page or the admin page looks at an unpaid order
//
// Choosing the gateway: the checkout tries them in the order of PAYMENT_GATEWAYS. When one cannot make a QR code or a
// UPI app link (it is down, or refuses), the next one does, and the one that failed goes to the back of the line for a
// few minutes. A payment through any of them confirms the order.
import { orderAdminAlertEmail, orderCancelledEmail, orderConfirmedEmail } from '../../lib/email-templates.js';
import { badRequest, conflict, HttpError } from '../../lib/errors.js';
import { REF_PATTERN, toPaise } from '../../lib/shared.js';
import * as repo from '../orders/orders.repo.js';
import { shortText, takeStockForOrder } from '../products/stock.repo.js';
import { gatewayName } from './gateways.js';

const PAYMENT_ID = /^pay_[A-Za-z0-9]{6,40}$/;
const CHECK_EVERY_MS = 8000;   // ask the gateways about one order at most this often
const QR_MINUTES = 10;         // a QR code is shown for this long; "Show new QR code" makes the next one
const RESTING_MS = 3 * 60e3;   // a gateway that just failed is tried last for this long
const QR_UNAVAILABLE = "We can't show a QR code right now. Please pay by card, or open this page on your phone and pay with your UPI app.";
const APPS_UNAVAILABLE = "We can't open your UPI app right now. Please try again in a moment, or pay by card.";
const alreadyPaid = () => conflict('paid', 'This order is already paid.');
const checkoutEnded = () => conflict('expired', 'This checkout has ended. Close it and check out again from your bag. No payment was taken.');
const DEVICES = ['android', 'ios', 'desktop'];

function createPaymentService({ db, gateways = [], mailer = null, log = console }){
  const byName = new Map(gateways.map(g => [g.name, g]));
  const lastCheck = new Map();

  // ---------- which gateway ----------
  const restingUntil = new Map();
  const isResting = g => (restingUntil.get(g.name) || 0) > Date.now();
  // the gateways in the order to try: PAYMENT_GATEWAYS, except that one which just failed goes last
  const ranked = () => [...gateways.filter(g => !isResting(g)), ...gateways.filter(isResting)];
  // tries `run` on each gateway in turn until one works -> { gateway, result }, or null when none did
  async function firstWorking(list, what, ref, run){
    for (const g of list){
      try {
        const result = await run(g);
        restingUntil.delete(g.name);
        return { gateway:g, result };
      } catch(err){
        if (err instanceof HttpError) throw err;
        restingUntil.set(g.name, Date.now() + RESTING_MS);
        log.error(`[${g.name}] ${ref}: could not make ${what}: ${err.message}`);
      }
    }
    return null;
  }

  // what the checkout page needs to know about how this order can be paid (none of it names a gateway)
  //   upiQr       a QR code can be made for it (computer)
  //   appPay      how a phone opens a UPI app: 'sdk' (the checkout's payment script, with the order's Razorpay order),
  //               'link' (a link from our server), or null
  //   testPayments  every gateway is in test mode: no real money moves
  function checkoutOptions({ razorpayOrderId }){
    const app = ranked().find(g => g.appLinks || (g.name === 'razorpay' && razorpayOrderId));
    return {
      upiQr:gateways.length > 0,
      appPay:!app ? null : app.appLinks ? 'link' : 'sdk',
      testPayments:gateways.length > 0 && gateways.every(g => g.mode === 'test')
    };
  }

  // ---------- emails ----------
  // after a payment: the customer gets the order confirmation and the team a new-order alert, or, when the stock ran
  // out meanwhile, the customer hears it was cancelled and refunded. Sent after the database work; never throws.
  async function sendPaymentMail(ref, mail){
    if (!mail || !mailer?.isReady) return;
    try {
      const fresh = await repo.getOrder(db, ref);
      if (!fresh) return;
      if (mail === 'paid'){
        await mailer.notify(orderConfirmedEmail({ order:fresh, siteUrl:mailer.siteUrl }));
        if (mailer.notifyTo) await mailer.notify(orderAdminAlertEmail({ order:fresh, to:mailer.notifyTo }));
      } else {
        await mailer.notify(orderCancelledEmail({ order:fresh, reason:mail.reason, refundDue:true, siteUrl:mailer.siteUrl }));
      }
    } catch(err){ log.error(`[smtp] ${ref}: ${err.message}`); }
  }

  // ---------- a payment arrived ----------
  // records one gateway payment (gateways.js: the same shape from every gateway) and marks the order paid. Safe to call
  // again with the same payment. The caller has made sure the payment belongs to this order.
  async function applyPayment(order, p, source){
    if (!p?.id) return false;
    const tag = `[${p.gateway}]`, where = `${gatewayName(p.gateway)} dashboard`;
    if (p.amount !== toPaise(order.total) || p.currency !== 'INR'){
      log.error(`${tag} ${order.ref}: payment ${p.id} is for ${p.currency} ${p.amount / 100}, not ₹${order.total}. Not marked paid; check it in the ${where}.`);
      return false;
    }
    const paidDetail = extra => ({
      via:p.gateway, paymentId:p.id, source, ...extra,
      ...(p.method ? { method:p.method } : {}),
      ...(p.qrRef ? { qr:true } : {}),
      ...(p.card?.last4 ? { last4:p.card.last4 } : {}),
      ...(p.card?.network ? { brand:p.card.network } : {}),
      ...(p.card?.type ? { cardType:p.card.type } : {}),
      ...(p.bank ? { bank:p.bank } : {}),
      ...(p.wallet ? { wallet:p.wallet } : {})
    });
    let mail = null;   // what to email once the transaction is in: 'paid', or { reason } for a paid order cancelled for stock
    const done = await db.tx(async t => {
      if (!await repo.addPayment(t, order.ref, p, source)) return true; // already recorded
      const status = await repo.lockOrderStatus(t, order.ref);
      if (status === 'paid'){
        await repo.addEvent(t, order.ref, 'paid_twice', { paymentId:p.id, via:p.gateway });
        log.warn(`${tag} ${order.ref} was already paid, and payment ${p.id} paid ₹${order.total} again. Refund it from the ${where}.`);
        return true;
      }
      if (status === 'cancelled' && order.expiredAt && !order.paidAt){
        // the checkout expired, but the customer paid after all (e.g. a slow UPI app): the order goes ahead when the
        // stock is still there, otherwise it stays cancelled and its refund is due
        const taken = await takeStockForOrder(t, order.ref);
        await repo.markPaid(t, order.ref);
        await repo.addEvent(t, order.ref, 'paid', paidDetail({ late:true }));
        if (taken.ok){
          mail = 'paid';
          log.info(`${tag} ${order.ref}: paid after its checkout expired. Stock was still there, so the order goes ahead.`);
          return true;
        }
        const reason = `Out of stock: ${shortText(taken.short)}`;
        await repo.markCancelled(t, order.ref, reason);
        await repo.addEvent(t, order.ref, 'cancelled', { reason, refundDue:true, by:'Shop' });
        mail = { reason };
        log.warn(`${tag} ${order.ref}: paid ₹${order.total} (${p.id}) after its checkout expired, but ${shortText(taken.short)}. Refund it from the ${where}, then record it on the admin page.`);
        return true;
      }
      if (status === 'cancelled'){
        await repo.markPaidAfterCancel(t, order.ref);
        await repo.addEvent(t, order.ref, 'paid_after_cancel', { paymentId:p.id, via:p.gateway });
        log.warn(`${tag} ${order.ref} was cancelled, but payment ${p.id} paid ₹${order.total} for it. Refund it from the ${where}.`);
        return true;
      }
      if (status === 'verifying') log.warn(`${tag} ${order.ref}: paid after UTR ${order.utr} was sent. Check whether the customer paid twice.`);
      await repo.markPaid(t, order.ref);
      const taken = await takeStockForOrder(t, order.ref);
      if (!taken.ok){
        // the money is in, but the units are gone (the order waited too long and others bought them): it is cancelled
        // and shows under Refunds due. Stock is untouched, so it never goes below 0.
        const reason = `Out of stock: ${shortText(taken.short)}`;
        await repo.addEvent(t, order.ref, 'paid', paidDetail({}));
        await repo.markCancelled(t, order.ref, reason);
        await repo.addEvent(t, order.ref, 'cancelled', { reason, refundDue:true, by:'Shop' });
        mail = { reason };
        log.warn(`${tag} ${order.ref}: paid ₹${order.total} (${p.id}) but ${shortText(taken.short)}. Cancelled; refund it from the ${where}, then record it on the admin page.`);
        return true;
      }
      await repo.addEvent(t, order.ref, 'paid', paidDetail({}));
      log.info(`[orders] ${order.ref} paid: ₹${order.total}, ${gatewayName(p.gateway)} ${p.id} (${source})`);
      mail = 'paid';
      return true;
    });
    // paid: whatever else of this order could still be paid (its other QR codes, its order at the other gateway) ends now
    if (mail) await closeOpen(order, p);
    await sendPaymentMail(order.ref, mail);
    return done;
  }

  // asks each gateway the order has used for its payments (when the webhook has not arrived, or is not set up).
  // Never throws.
  async function check(order, everyMs = CHECK_EVERY_MS){
    if (!gateways.length || order.status === 'paid') return;
    if (Date.now() - (lastCheck.get(order.ref) || 0) < everyMs) return;
    lastCheck.set(order.ref, Date.now());
    if (lastCheck.size > 5000) lastCheck.clear();
    let qrs;
    try { qrs = await repo.orderQrs(db, order.ref); }
    catch(err){ log.error(`[payments] ${order.ref}: ${err.message}`); return; }
    for (const g of gateways){
      try {
        for (const p of await g.payments(order, qrs)) if (await applyPayment(order, p, 'check')) return;
      } catch(err){ log.error(`[${g.name}] ${order.ref}: ${err.message}`); }
    }
  }

  // ---------- QR code (computer checkout) ----------
  // The order's UPI QR code: the one on show, or a new one from the first gateway that can make it -> { upi | image,
  // framed, expiresAt (ms) }. upi: the upi://pay link the page draws as a QR code; image: a picture of the QR code.
  async function orderQr(order){
    if (!gateways.length) throw new HttpError(409, 'qr_unavailable', QR_UNAVAILABLE);
    if (order.status === 'paid') throw alreadyPaid();
    if (order.status !== 'awaiting_payment') throw checkoutEnded();
    const qrs = await repo.orderQrs(db, order.ref);
    const open = qrs.find(q => !q.closedAt && byName.has(q.gateway) && new Date(q.expiresAt).getTime() - Date.now() > 60e3);
    if (open) return qrView(open);
    if (qrs.length){
      // the last one may have been paid just before it closed
      await check(order, 0);
      const fresh = await repo.getOrder(db, order.ref);
      if (fresh?.status === 'paid') throw alreadyPaid();
      if (fresh?.status !== 'awaiting_payment') throw checkoutEnded();
    }
    const made = await firstWorking(ranked(), 'a QR code', order.ref, g => g.makeQr(order, { minutes:QR_MINUTES }));
    if (!made) throw new HttpError(503, 'qr_unavailable', QR_UNAVAILABLE);
    return qrView(await repo.saveQr(db, order.ref, { gateway:made.gateway.name, ...made.result }));
  }
  const qrView = q => ({
    ...(q.upi ? { upi:q.upi } : { image:q.image, framed:!!q.framed }),
    expiresAt:new Date(q.expiresAt).getTime()
  });

  // ---------- UPI app links (phone checkout) ----------
  // links that open the customer's UPI app with the payment filled in -> { links:{ gpay, phonepe, paytm, bhim, any } }
  async function appLinks(order, device){
    if (order.status === 'paid') throw alreadyPaid();
    if (order.status !== 'awaiting_payment') throw checkoutEnded();
    const where = DEVICES.includes(device) ? device : 'android';
    const made = await firstWorking(ranked().filter(g => g.appLinks), 'UPI app links', order.ref, g => g.appLinks(order, where));
    if (!made) throw new HttpError(503, 'upi_unavailable', APPS_UNAVAILABLE);
    return { links:made.result };
  }

  // ---------- ending ----------
  // Nothing more of this order can be paid: its open QR codes close and its orders at the gateways end. paid: the payment
  // that just paid it (its own QR code closes by itself, and its own gateway's order is done). Never throws.
  async function closeOpen(order, paid = null){
    let qrs = [];
    try { qrs = await repo.orderQrs(db, order.ref); } catch(err){ log.warn(`[payments] ${order.ref}: ${err.message}`); }
    for (const q of qrs){
      const g = byName.get(q.gateway);
      if (!g?.closeQr || q.closedAt || new Date(q.expiresAt).getTime() <= Date.now()) continue;
      if (paid && paid.gateway === q.gateway && paid.qrRef === q.ref) continue;
      try { await g.closeQr(q); await repo.markQrClosed(db, q.id); }
      catch(err){ log.warn(`[${g.name}] ${order.ref}: could not close QR code ${q.ref}: ${err.message}`); }
    }
    for (const g of gateways){
      if (paid?.gateway === g.name) continue;
      try { await g.endOrder(order); }
      catch(err){ log.warn(`[${g.name}] ${order.ref}: could not end its order there: ${err.message}`); }
    }
  }
  // the checkout ended unpaid (expired, replaced, left by the customer), or it was paid by the default test card
  const endCheckout = order => closeOpen(order);

  // ---------- callbacks ----------
  // Razorpay's script on the checkout page says a payment went through: check its signature, then ask Razorpay
  async function confirmRazorpay(order, { paymentId, signature }){
    const rz = byName.get('razorpay');
    if (!rz || !order.razorpayOrderId) throw conflict('state', 'This order cannot be paid this way.');
    const id = String(paymentId ?? ''), sig = String(signature ?? '');
    if (!PAYMENT_ID.test(id) || !sig) throw badRequest('Missing payment details.');
    // HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, key secret), with the order id we stored, never the browser's
    if (!rz.validCheckout({ orderId:order.razorpayOrderId, paymentId:id, signature:sig })){
      log.warn(`[razorpay] ${order.ref}: a payment signature for ${id} did not match`);
      throw badRequest('We could not verify this payment. If money left your account, contact us with your order number.', 'bad_signature');
    }
    await check(order, 0);
  }

  // a gateway calling us. rawBody: the exact bytes it sent (the signature covers them); headers: lower-case names
  async function handleWebhook(name, rawBody, headers){
    const g = byName.get(name);
    if (!g) throw new HttpError(404, 'not_found', 'Not found.');
    const hit = await g.readWebhook(rawBody, headers);
    if (!hit) return;
    const order = await findOrder(g.name, hit.find);
    if (order) await applyPayment(order, hit.payment, 'webhook');
    else log.warn(`[${g.name}] webhook: payment ${hit.payment.id} (₹${hit.payment.amount / 100}) matches no order here (a QR code or payment link made in the ${gatewayName(g.name)} dashboard?). Check it there.`);
  }
  async function findOrder(gateway, find){
    if (find.razorpayOrderId) return repo.getOrderByRazorpayId(db, find.razorpayOrderId);
    if (find.cashfreeOrderId) return repo.getOrderByCashfreeId(db, find.cashfreeOrderId);
    const byQr = find.qrRef ? await repo.getOrderByQr(db, gateway, find.qrRef) : null;
    if (byQr) return byQr;
    return REF_PATTERN.test(find.ref || '') ? repo.getOrder(db, find.ref) : null;
  }

  return {
    check, orderQr, appLinks, endCheckout, confirmRazorpay, handleWebhook, sendPaymentMail, checkoutOptions,
    // real money: at least one gateway has live keys (the default test card is refused then)
    live:gateways.some(g => g.mode === 'live'),
    gateways:gateways.map(g => ({ name:g.name, mode:g.mode }))
  };
}

export { createPaymentService };
