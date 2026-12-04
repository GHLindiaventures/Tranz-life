// Orders, for customers: placing one, paying by UTR (TranzLife's own QR code), and My Orders. The admin panel's steps
// are in orders.admin.service.js; Razorpay payments are in payments.service.js.
// Prices come from the products table (the admin panel sets them), never from the browser, and the stock is checked
// before an order is saved. Only a logged-in customer can place an order: every order belongs to an account, so it
// shows in their My Orders and its delivery address is saved to their address book.
//
// Order status:   awaiting_payment -> paid                                     (Razorpay: confirmed by itself)
//                 awaiting_payment -> verifying (UTR sent) -> paid             (own QR code: confirmed by the admin)
//                                                          -> rejected         (the customer sees why and can send a new UTR)
//                 any of these, before it ships -> cancelled                   (by the admin; a paid one is then refunded)
// Delivery, once paid (the admin moves it along): packed -> shipped -> out_for_delivery -> delivered
import { randomBytes } from 'node:crypto';
import { badRequest, conflict, notFound, unauthorized, unavailable } from '../../lib/errors.js';
<<<<<<< HEAD
import { checkCustomer, normaliseUtr, orderRef, priceOrder, REF_PATTERN, toPaise, upiUri } from '../../lib/shared.js';
=======
import { HOLD_MINUTES } from '../products/products.repo.js';
import { shortText, takeStockForOrder } from '../products/stock.repo.js';
import { cardBrand, checkCustomer, isDefaultCard, normaliseUtr, orderRef, priceOrder, REF_PATTERN, toPaise, upiUri } from '../../lib/shared.js';
import { cancelOrder } from './cancel-order.js';
import { upsertOrderReview } from '../products/reviews.repo.js';
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
import * as repo from './orders.repo.js';
import { customerView, publicStatus } from './orders.views.js';

const UTR_HELP = 'Enter the 12-digit UTR (UPI reference number) from your UPI app.';

function createOrderService({ db, razorpay, payments, customers, products, merchant, mailer = null, log = console }){
  // an order by its number, or a 404 (order numbers are long and random, so they cannot be guessed)
  async function find(ref){
    const order = REF_PATTERN.test(ref || '') ? await repo.getOrder(db, ref) : null;
    if (!order) throw notFound('We could not find that order.');
    return order;
  }

  // the bag priced from the products table, after checking there are enough units (conn: the database or a transaction)
  async function priceBag(conn, lines){
    const catalogue = await products.forPricing(conn, lines.map(l => String(l?.id ?? '')));
    const priced = priceOrder(lines, catalogue);
    products.checkAvailable(priced.items, catalogue);
    return priced;
  }

  // ---------- checkout ----------
  // { items:[{ id, qty }], customer:{ name, phone, … } } for the logged-in customer -> what the checkout needs to take
  // the payment
  async function placeOrder(body, customerId){
    if (!customerId) throw unauthorized('Please log in to place your order.');
    const lines = Array.isArray(body.items) ? body.items : [];
    // the same checkout made a new order (quantity or address changed): its earlier unpaid one ends first
    if (body.replaces) await expire(String(body.replaces), 'Replaced by a newer checkout', { customerId });
    const priced = await priceBag(db, lines);
    const { customer, errors } = checkCustomer(body.customer || {});
    if (errors) throw badRequest(Object.values(errors)[0]);
    const ref = orderRef(new Date(), randomBytes(8));
    const razorpayOrderId = await createRazorpayOrder(ref, priced.total);
    const upiId = merchant.upiId || null;

    // the products stay locked from the final stock check until the order is saved, so two customers cannot both
    // check out the last unit with a stale price or a stock that just ran out
    await db.tx(async t => {
      await products.lockForCheckout(t, priced.items.map(i => i.id));
      const final = await priceBag(t, lines);
      if (final.total !== priced.total) throw conflict('price_changed', 'Our prices just changed. Please check your bag and try again.');
      await repo.insertOrder(t, { ref, customerId, customer, priced, upiId, razorpayOrderId });
      await repo.addEvent(t, ref, 'placed');
    });
    await customers.rememberAddress(customerId, customer);
    log.info(`[orders] ${ref} placed: ₹${priced.total} for ${customer.name}`);

    return {
      ref, items:priced.items, subtotal:priced.subtotal, shipping:priced.shipping, total:priced.total, currency:priced.currency,
      ...(upiId ? { upi:{ id:upiId, name:merchant.name, uri:upiUri({ vpa:upiId, name:merchant.name, amount:priced.total, note:ref }) } } : {}),
      ...(razorpayOrderId ? { razorpay:{ keyId:razorpay.keyId, orderId:razorpayOrderId, amount:toPaise(priced.total), currency:'INR', name:merchant.name } } : {})
    };
  }

  // ---------- unpaid checkouts ----------
  // Ends one unpaid order (cancelled + expired: it holds no stock and customers no longer see it). customerId: only when
  // it is that customer's. Does nothing when the order is paid, or no longer waiting for payment. Returns true if ended.
  async function expire(ref, reason, { customerId = null } = {}){
    if (!REF_PATTERN.test(ref)) return false;
    const order = await repo.getOrder(db, ref);
    if (!order || order.status !== 'awaiting_payment') return false;
    if (customerId && String(order.customerId) !== String(customerId)) return false;
    // a payment may have arrived without its webhook: ask Razorpay once more before giving up on the order
    await payments.check(order, 0);
    return db.tx(async t => {
      if (!await repo.markExpired(t, ref, reason)) return false;
      await repo.addEvent(t, ref, 'expired', { reason });
      return true;
    });
  }

  // the customer pressed Back on the payment page or closed the checkout: that checkout ends now (its products are
  // still in their bag). A payment that was already on its way still counts: expire() asks Razorpay first, and a late
  // payment on an ended checkout is applied anyway (payments.service.js applyPayment).
  async function leaveCheckout(customerId, ref){
    await expire(String(ref || ''), 'Checkout closed by the customer', { customerId });
    return { ok:true };
  }

  // safety net for a checkout nobody closed (the phone switched off, the browser was killed): it ends HOLD_MINUTES after
  // it was made. Customers never see unpaid checkouts, and they hold no stock. The server runs this every minute.
  // Returns how many ended.
  async function expireUnpaid(){
    let n = 0;
    for (const ref of await repo.staleUnpaidRefs(db, HOLD_MINUTES)){
      try { if (await expire(ref, `Payment not completed within ${HOLD_MINUTES} minutes`)) n++; }
      catch(err){ log.error(`[orders] could not expire ${ref}: ${err.message}`); }
    }
    if (n) log.info(`[orders] ${n} unpaid checkout${n === 1 ? '' : 's'} expired after ${HOLD_MINUTES} minutes`);
    return n;
  }

  // a Razorpay order for the exact amount, so Razorpay can tell us when it is paid. Null when Razorpay is off or down
  // (the order can still be paid by the own-UPI QR code, if there is one).
  async function createRazorpayOrder(ref, total){
    if (!razorpay) return null;
    try { return (await razorpay.createOrder({ amount:toPaise(total), receipt:ref, notes:{ ref } })).id; }
    catch(err){
      log.error(`[razorpay] could not create a Razorpay order for ${ref}: ${err.message}`);
      if (!merchant.upiId) throw unavailable('Payments are not available right now. Please try again in a few minutes.');
      return null;
    }
  }

  // the checkout page asking how the payment is going
  async function status(ref){
    const order = await find(ref);
    if (order.status === 'awaiting_payment') await payments.check(order);
    return publicStatus(await find(ref));
  }

  // own-QR payments: the customer sends the UTR, and the admin checks it against the bank statement
  async function submitUtr(ref, utrInput){
    const order = await find(ref);
    if (order.status === 'paid') throw conflict('paid', 'This order is already paid.');
    if (order.status === 'cancelled') throw conflict('cancelled', 'This order was cancelled. Please contact us with your order number.');
    const utr = normaliseUtr(utrInput);
    if (!utr) throw badRequest(UTR_HELP);
    if (await repo.utrRejectedBefore(db, ref, utr)) throw conflict('rejected_utr', 'This UTR was checked and not accepted. Check the number in your UPI app, or contact us with your order number.');
    if (await repo.utrInUse(db, utr, ref)) throw conflict('utr_used', 'This UTR is already used for another order. Check the number in your UPI app.');
    await db.tx(async t => {
      await repo.saveUtr(t, ref, utr);
      await repo.addEvent(t, ref, 'utr_submitted', { utr });
    });
    log.info(`[orders] ${ref}: UTR ${utr} sent for ₹${order.total}. Check it in your bank app, then confirm it on the admin panel.`);
    return publicStatus(await find(ref));
  }

  // Razorpay's checkout window says the customer paid
  async function confirmRazorpay(ref, body){
    await payments.confirmFromCheckout(await find(ref), body);
    return publicStatus(await find(ref));
  }

  // ---------- My Orders ----------
  // the default card (frontend/src/utils/payment.js) pays the order straight away, with or without Razorpay. No money moves.
  async function payTestCard(ref, body = {}){
    const order = await find(ref);
    if (order.status === 'paid') throw conflict('paid', 'This order is already paid.');
    if (order.status === 'cancelled' && order.expiredAt) throw conflict('expired', 'This checkout has ended. Close it and check out again from your bag. No payment was taken.');
    if (order.status === 'cancelled') throw conflict('cancelled', 'This order was cancelled. Please contact us with your order number.');
    if (!isDefaultCard({ number:body.number, cvv:body.cvv })) throw badRequest('Please check your card details.', 'invalid');
    const paymentId = `pay_TEST${randomBytes(7).toString('hex')}`;
    const paidNow = await db.tx(async t => {
      const status = await repo.lockOrderStatus(t, ref);
      if (status === 'paid') return false;
      const last4 = String(body.number ?? '').replace(/\D/g, '').slice(-4);
      const brand = cardBrand(body.number);
      // no money moves with the default card, so when the stock has run out the payment is simply refused
      const taken = await takeStockForOrder(t, ref);
      if (!taken.ok) throw conflict('out_of_stock', `Sorry, not enough stock left: ${shortText(taken.short)}. No payment was taken. Please update your bag.`);
      await repo.addPayment(t, ref, { id:paymentId, method:'card', amount:toPaise(order.total) }, 'checkout');
      await repo.markPaid(t, ref);
      await repo.addEvent(t, ref, 'paid', { via:'test_card', paymentId, last4, ...(brand ? { brand } : {}) });
      return true;
    });
    log.info(`[orders] ${ref} paid: ₹${order.total}, default card ${paymentId} (no money moved)`);
    // the same order-confirmed email and team alert as a real payment
    if (paidNow) await payments.sendPaymentMail(ref, 'paid');
    return publicStatus(await find(ref));
  }

  async function myOrders(customerId){
    return (await repo.listCustomerOrders(db, customerId)).map(customerView);
  }

  async function myOrder(customerId, ref){
    const order = REF_PATTERN.test(ref || '') ? await repo.getOrder(db, ref) : null;
    if (!order || String(order.customerId) !== String(customerId)) throw notFound('We could not find that order in your account.');
    if (order.status === 'awaiting_payment') await payments.check(order);
    return customerView(await repo.getOrder(db, ref));
  }

<<<<<<< HEAD
  return { placeOrder, status, submitUtr, confirmRazorpay, myOrders, myOrder };
=======
  async function cancelMyOrder(customerId, ref, reasonInput){
    const order = REF_PATTERN.test(ref || '') ? await repo.getOrder(db, ref) : null;
    if (!order || String(order.customerId) !== String(customerId)) throw notFound('We could not find that order in your account.');
    if (order.status === 'awaiting_payment') await payments.check(order);
    return customerView(await cancelOrder(db, {
      ref, customerId, reasonInput, defaultReason:'Cancelled by customer.', by:'Customer', mailer, log
    }));
  }

  async function myNotifications(customerId){
    const notifications = (await repo.listCustomerNotifications(db, customerId)).map(notificationView);
    return { notifications, unreadCount:notifications.filter(n => n.unread).length };
  }

  async function readNotifications(customerId){
    await repo.markNotificationsRead(db, customerId);
    return myNotifications(customerId);
  }

  async function requireDeliveredOrder(customerId, ref){
    const order = REF_PATTERN.test(ref || '') ? await repo.getOrder(db, ref) : null;
    if (!order || String(order.customerId) !== String(customerId)) throw notFound('We could not find that order in your account.');
    if (order.status !== 'paid' || order.deliveryStep !== 'delivered'){
      throw conflict('not_delivered', 'You can rate and review items once your order is delivered.');
    }
    return order;
  }

  async function reviewMyOrderItem(customerId, ref, body = {}){
    const order = await requireDeliveredOrder(customerId, ref);
    const productId = String(body.productId ?? '').trim();
    if (!order.items.some(i => i.id === productId)) throw notFound('That product is not in this order.');
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5){
      const err = badRequest('Pick a rating from 1 to 5 stars.'); err.field = 'rating';
      throw err;
    }
    const title = String(body.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const comment = String(body.comment ?? '').trim().slice(0, 500);
    const review = await upsertOrderReview(db, { orderRef:ref, productId, customerId, rating, title, comment });
    return { review, order:customerView(await repo.getOrder(db, ref)) };
  }

  async function reviewWholeOrder(customerId, ref, body = {}){
    await requireDeliveredOrder(customerId, ref);
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5){
      const err = badRequest('Pick a rating from 1 to 5 stars.'); err.field = 'rating';
      throw err;
    }
    const comment = String(body.comment ?? '').trim().slice(0, 500);
    const orderReview = await repo.saveOrderFeedback(db, ref, { rating, comment });
    return { orderReview, order:customerView(await repo.getOrder(db, ref)) };
  }

  return {
    placeOrder, status, submitUtr, confirmRazorpay, payTestCard, leaveCheckout, expireUnpaid, myOrders, myOrder, cancelMyOrder,
    myNotifications, readNotifications, reviewMyOrderItem, reviewWholeOrder
  };
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
}

export { createOrderService };
