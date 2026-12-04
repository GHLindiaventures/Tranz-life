// Payments through Razorpay (UPI QR code, UPI apps, cards). An order becomes paid only when Razorpay itself reports a
// captured payment for that order and the full amount, whichever way we hear about it first:
//   checkout  the customer's browser says it paid (we check the signature, then ask Razorpay)
//   webhook   Razorpay calls us (signed with the webhook secret)
//   check     we ask Razorpay, when the customer's page or the admin page looks at an unpaid order
import { orderAdminAlertEmail, orderCancelledEmail, orderConfirmedEmail } from '../../lib/email-templates.js';
import { badRequest, conflict, HttpError } from '../../lib/errors.js';
import { toPaise } from '../../lib/shared.js';
import * as repo from '../orders/orders.repo.js';
import { shortText, takeStockForOrder } from '../products/stock.repo.js';

const PAYMENT_ID = /^pay_[A-Za-z0-9]{6,40}$/;
const CHECK_EVERY_MS = 8000; // ask Razorpay about one order at most this often

function createPaymentService({ db, razorpay, mailer = null, log = console }){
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

  const lastCheck = new Map();

  // records one Razorpay payment and marks the order paid. Safe to call again with the same payment.
  async function applyPayment(order, p, source){
    if (!p || p.order_id !== order.razorpayOrderId || p.status !== 'captured') return false;
    if (p.amount !== toPaise(order.total) || p.currency !== 'INR'){
      log.error(`[razorpay] ${order.ref}: payment ${p.id} is for ${p.currency} ${p.amount / 100}, not ₹${order.total}. Not marked paid; check it in the Razorpay dashboard.`);
      return false;
    }
    let mail = null;   // what to email once the transaction is in: 'paid', or { reason } for a paid order cancelled for stock
    const done = await db.tx(async t => {
      if (!await repo.addPayment(t, order.ref, p, source)) return true; // already recorded
      const status = await repo.lockOrderStatus(t, order.ref);
      if (status === 'paid'){
        await repo.addEvent(t, order.ref, 'paid_twice', { paymentId:p.id });
        log.warn(`[razorpay] ${order.ref} was already paid, and payment ${p.id} paid ₹${order.total} again. Refund it from the Razorpay dashboard.`);
        return true;
      }
      if (status === 'cancelled' && order.expiredAt && !order.paidAt){
        // the checkout expired, but the customer paid after all (e.g. a slow UPI app): the order goes ahead when the
        // stock is still there, otherwise it stays cancelled and its refund is due
        const taken = await takeStockForOrder(t, order.ref);
        await repo.markPaid(t, order.ref);
        await repo.addEvent(t, order.ref, 'paid', { via:'razorpay', paymentId:p.id, source, late:true, ...(p.method ? { method:p.method } : {}) });
        if (taken.ok){
          mail = 'paid';
          log.info(`[razorpay] ${order.ref}: paid after its checkout expired. Stock was still there, so the order goes ahead.`);
          return true;
        }
        const reason = `Out of stock: ${shortText(taken.short)}`;
        await repo.markCancelled(t, order.ref, reason);
        await repo.addEvent(t, order.ref, 'cancelled', { reason, refundDue:true, by:'Shop' });
        mail = { reason };
        log.warn(`[razorpay] ${order.ref}: paid ₹${order.total} (${p.id}) after its checkout expired, but ${shortText(taken.short)}. Refund it from the Razorpay dashboard, then record it on the admin page.`);
        return true;
      }
      if (status === 'cancelled'){
        await repo.markPaidAfterCancel(t, order.ref);
        await repo.addEvent(t, order.ref, 'paid_after_cancel', { paymentId:p.id });
        log.warn(`[razorpay] ${order.ref} was cancelled, but payment ${p.id} paid ₹${order.total} for it. Refund it from the Razorpay dashboard.`);
        return true;
      }
      if (status === 'verifying') log.warn(`[razorpay] ${order.ref}: paid by Razorpay after UTR ${order.utr} was sent. Check whether the customer paid twice.`);
      await repo.markPaid(t, order.ref);
      const taken = await takeStockForOrder(t, order.ref);
      if (!taken.ok){
        // the money is in, but the units are gone (the order waited too long and others bought them): it is cancelled
        // and shows under Refunds due. Stock is untouched, so it never goes below 0.
        const reason = `Out of stock: ${shortText(taken.short)}`;
        await repo.addEvent(t, order.ref, 'paid', { via:'razorpay', paymentId:p.id, source, ...(p.method ? { method:p.method } : {}) });
        await repo.markCancelled(t, order.ref, reason);
        await repo.addEvent(t, order.ref, 'cancelled', { reason, refundDue:true, by:'Shop' });
        mail = { reason };
        log.warn(`[razorpay] ${order.ref}: paid ₹${order.total} (${p.id}) but ${shortText(taken.short)}. Cancelled; refund it from the Razorpay dashboard, then record it on the admin page.`);
        return true;
      }
      await repo.addEvent(t, order.ref, 'paid', {
        via:'razorpay',
        paymentId:p.id,
        source,
        ...(p.method ? { method:p.method } : {}),
        ...(p.card?.last4 ? { last4:p.card.last4 } : {}),
        ...(p.card?.network ? { brand:p.card.network } : {}),
        ...(p.card?.type ? { cardType:p.card.type } : {}),
        ...(p.bank ? { bank:p.bank } : {}),
        ...(p.wallet ? { wallet:p.wallet } : {})
      });
      justPaid = true;
      log.info(`[orders] ${order.ref} paid: ₹${order.total}, Razorpay ${p.id} (${source})`);
      mail = 'paid';
      return true;
    });
    await sendPaymentMail(order.ref, mail);
    return done;
  }

  // asks Razorpay for the order's payments (when the webhook has not arrived, or is not set up). Never throws.
  async function check(order, everyMs = CHECK_EVERY_MS){
    if (!razorpay || !order.razorpayOrderId || order.status === 'paid') return;
    if (Date.now() - (lastCheck.get(order.ref) || 0) < everyMs) return;
    lastCheck.set(order.ref, Date.now());
    if (lastCheck.size > 5000) lastCheck.clear();
    try {
      for (const p of await razorpay.orderPayments(order.razorpayOrderId)) if (await applyPayment(order, p, 'check')) break;
    } catch(err){ log.error(`[razorpay] ${order.ref}: ${err.message}`); }
  }

  // the browser's checkout says a payment went through: check its signature, then ask Razorpay for the truth
  async function confirmFromCheckout(order, { paymentId, signature }){
    if (!razorpay || !order.razorpayOrderId) throw conflict('state', 'This order is not paid through Razorpay.');
    const id = String(paymentId ?? '');
    if (!PAYMENT_ID.test(id)) throw badRequest('Missing payment details.');
    if (signature && !razorpay.validPaymentSignature({ orderId:order.razorpayOrderId, paymentId:id, signature:String(signature) })){
      log.warn(`[razorpay] ${order.ref}: a payment signature for ${id} did not match`);
      throw badRequest('We could not verify this payment. If money left your account, contact us with your order number.', 'bad_signature');
    }
    await check(order, 0);
  }

  // Razorpay calling us. rawBody is the exact bytes it sent (the signature covers them).
  async function handleWebhook(rawBody, signature){
    if (!razorpay?.webhooks) throw new HttpError(404, 'not_found', 'Not found.');
    if (!razorpay.validWebhook(rawBody, signature)) throw badRequest('Bad signature.', 'bad_signature');
    let event;
    try { event = JSON.parse(rawBody.toString('utf8')); } catch(err){ throw badRequest('The request was not valid JSON.'); }
    const p = event.payload?.payment?.entity;
    if ((event.event === 'payment.captured' || event.event === 'order.paid') && p?.order_id){
      const order = await repo.getOrderByRazorpayId(db, p.order_id);
      if (order) await applyPayment(order, p, 'webhook');
      else log.warn(`[razorpay] webhook ${event.event} for ${p.order_id}, which matches no order here`);
    } else if (event.event === 'payment.failed' && p){
      log.info(`[razorpay] payment ${p.id} for ${p.order_id} failed: ${p.error_description || p.error_reason || 'no reason given'}`);
    }
  }

  return { check, confirmFromCheckout, handleWebhook, sendPaymentMail };
}

export { createPaymentService };
