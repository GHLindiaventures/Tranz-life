// Orders, for customers: placing one, paying by UTR (TranzLife's own QR code), and My Orders. The admin panel's steps
// are in orders.admin.service.js; online payments (Razorpay, Cashfree: whichever is working) are in payments.service.js.
// Prices come from the products table (the admin panel sets them), never from the browser, and the stock is checked
// before an order is saved. The delivery charge comes from the customer's PIN code (shipping.rates.js: the parcel's box
// and weight, and the cheapest courier's rate; free from ₹999), and the order keeps that parcel and courier for the
// booking. Only a logged-in customer can place an order: every order belongs to an account, so it
// shows in their My Orders and its delivery address is saved to their address book.
//
// Order status:   awaiting_payment -> paid                                     (a payment gateway: confirmed by itself)
//                 awaiting_payment -> verifying (UTR sent) -> paid             (own QR code: confirmed by the admin)
//                                                          -> rejected         (the customer sees why and can send a new UTR)
//                 awaiting_payment -> cod -> paid when delivered               (cash on delivery: chooseCod; the courier
//                                                                               collects the total)
//                 any of these, before it ships -> cancelled                   (by the admin; a paid one is then refunded)
// Delivery, once paid or cod (the admin or Shiprocket moves it along): packed -> shipped -> out_for_delivery -> delivered
import { randomBytes } from 'node:crypto';
import { badRequest, conflict, HttpError, notFound, unauthorized, unavailable } from '../../lib/errors.js';
import { HOLD_MINUTES } from '../products/products.repo.js';
import { shortText, takeStockForOrder } from '../products/stock.repo.js';
import { cardBrand, checkCustomer, isDefaultCard, orderRef, priceOrder, REF_PATTERN, toPaise, upiUri } from '../../lib/shared.js';
import { cancelOrder } from './cancel-order.js';
import { upsertOrderReview } from '../products/reviews.repo.js';
import * as repo from './orders.repo.js';
import { customerView, notificationView, publicStatus } from './orders.views.js';


// cod: cash on delivery is offered (CASH_ON_DELIVERY; it also needs Shiprocket: rates.enabled). onConfirmed(ref): a
// cash-on-delivery order was confirmed (app.js: the courier is booked next), as payments.service.js onPaid for a paid one.
function createOrderService({ db, razorpay, payments, customers, products, rates = null, merchant, cod = false, onConfirmed = null, mailer = null, log = console }){
  const codOn = !!(cod && rates?.enabled);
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

  // the bag with the delivery charge to this PIN code (rates.quote throws when no courier serves it, or Shiprocket
  // cannot be asked) -> priced with shipping and total, and the parcel the order keeps
  async function withDelivery(priced, pincode){
    // no rates given (some tests): the flat fee priceOrder already worked out
    if (!rates) return { ...priced, free:priced.shipping === 0, parcel:null };
    const { fee, free, parcel } = await rates.quote({ pincode, items:priced.items, subtotal:priced.subtotal });
    return { ...priced, shipping:fee, total:priced.subtotal + fee, free, parcel };
  }

  // the delivery step's preview, as soon as a PIN code is typed: { items, pincode } -> { subtotal, shipping, total, free,
  // courier, days, etd }. The order itself is priced again when it is placed.
  async function deliveryQuote(body = {}){
    const lines = Array.isArray(body.items) ? body.items : [];
    const catalogue = await products.forPricing(db, lines.map(l => String(l?.id ?? '')));
    let priced;
    try { priced = priceOrder(lines, catalogue); }
    catch(err){ throw badRequest(err.message); }
    const q = await withDelivery(priced, body.pincode);
    return { subtotal:q.subtotal, shipping:q.shipping, total:q.total, free:q.free,
      courier:q.parcel?.courier || null, days:q.parcel?.days ?? null, etd:q.parcel?.etd || null };
  }

  // ---------- cash on delivery ----------
  const COD_NO_ANSWER = "Cash on delivery can't be offered right now. Please pay online.";
  // what cash on delivery would cost for this checkout ({ pincode, items, subtotal, shipping }) -> null when the shop does
  // not offer it at all; { available:false, reason } when not for this order (over SHIPPING.codMax, no courier collects
  // cash at that PIN code, Shiprocket not answering); else { available:true, shipping, total, extra } (extra: what it
  // costs over paying online)
  async function codOffer({ pincode, items, subtotal, shipping }){
    if (!codOn) return null;
    try {
      const q = await rates.quote({ pincode, items, subtotal, cod:true });
      return { available:true, shipping:q.fee, total:subtotal + q.fee, extra:Math.max(0, q.fee - shipping) };
    } catch(err){
      const why = err instanceof HttpError && err.status < 500 && err.code !== 'pincode' ? err.message : COD_NO_ANSWER;
      return { available:false, reason:why };
    }
  }

  // The customer chose cash on delivery for their checkout: it is priced again with the courier's COD rate, its stock is
  // taken, and it is confirmed (status 'cod') with no payment; the gateways' open checkouts for it end. The customer
  // gets the order confirmation and the team the new-order alert, and the courier is booked (onConfirmed). 409 'paid'
  // when a payment had just arrived (then it is a paid order), 'expired' when the checkout ended, 'cod_off' /
  // 'cod_limit' / 400 'cod_not_serviceable' when COD is not available for it, 'out_of_stock'.
  async function chooseCod(customerId, ref){
    const order = REF_PATTERN.test(ref || '') ? await repo.getOrder(db, ref) : null;
    if (!order || String(order.customerId) !== String(customerId)) throw notFound('We could not find that order in your account.');
    if (order.status === 'cod') return codAnswer(order);   // a second tap
    if (order.status === 'paid') throw conflict('paid', 'This order is already paid.');
    if (order.status !== 'awaiting_payment') throw conflict('expired', 'This checkout has ended. Close it and check out again from your bag. No payment was taken.');
    if (!codOn) throw conflict('cod_off', 'Cash on delivery is not available right now. Please pay online.');
    const q = await rates.quote({ pincode:order.customer.pincode, items:order.items, subtotal:order.subtotal, cod:true });
    // a payment may already be on its way (a UPI app that was opened): ask the gateways once more first
    await payments.check(order, 0);
    const total = order.subtotal + q.fee;
    const status = await db.tx(async t => {
      const now = await repo.lockOrderStatus(t, ref);
      if (now !== 'awaiting_payment') return now;
      const taken = await takeStockForOrder(t, ref);
      if (!taken.ok) throw conflict('out_of_stock', `Sorry, not enough stock left: ${shortText(taken.short)}. Please update your bag.`);
      if (!await repo.confirmCod(t, ref, { shipping:q.fee, total, parcel:q.parcel })) return 'changed';
      await repo.addEvent(t, ref, 'cod_confirmed', { shipping:q.fee, total, codCharge:q.parcel.codCharge, courier:q.parcel.courier });
      return 'cod';
    });
    if (status === 'paid') throw conflict('paid', 'This order is already paid.');
    if (status !== 'cod') throw conflict('expired', 'This checkout has ended. Close it and check out again from your bag. No payment was taken.');
    log.info(`[orders] ${ref} confirmed for cash on delivery: ₹${total} to collect (delivery ₹${q.fee})`);
    // nothing can be paid online for it any more: its QR codes close and its orders at the gateways end
    await payments.endCheckout(order);
    await payments.sendPaymentMail(ref, 'paid');
    if (onConfirmed){
      try { onConfirmed(ref); }
      catch(err){ log.error(`[orders] ${ref}: after cash on delivery: ${err.message}`); }
    }
    return codAnswer(await find(ref));
  }
  const codAnswer = o => ({ ...publicStatus(o), subtotal:o.subtotal, shipping:o.shipping });

  // ---------- checkout ----------
  // { items:[{ id, qty }], customer:{ name, phone, … } } for the logged-in customer -> what the checkout needs to take
  // the payment, and cod: what cash on delivery would cost instead (codOffer)
  async function placeOrder(body, customerId){
    if (!customerId) throw unauthorized('Please log in to place your order.');
    const lines = Array.isArray(body.items) ? body.items : [];
    // the same checkout made a new order (quantity or address changed): its earlier unpaid one ends first
    if (body.replaces) await expire(String(body.replaces), 'Replaced by a newer checkout', { customerId });
    const { customer, errors } = checkCustomer(body.customer || {});
    if (errors) throw badRequest(Object.values(errors)[0]);
    const priced = await withDelivery(await priceBag(db, lines), customer.pincode);
    const ref = orderRef(new Date(), randomBytes(8));
    const upiId = merchant.upiId || null;

    // the products stay locked from the final stock check until the order is saved, so two customers cannot both
    // check out the last unit with a stale price or a stock that just ran out
    await db.tx(async t => {
      await products.lockForCheckout(t, priced.items.map(i => i.id));
      const final = await priceBag(t, lines);
      if (final.subtotal !== priced.subtotal) throw conflict('price_changed', 'Our prices just changed. Please check your bag and try again.');
      await repo.insertOrder(t, { ref, customerId, customer, priced, upiId, razorpayOrderId:null });
      await repo.addEvent(t, ref, 'placed');
    });
    await customers.rememberAddress(customerId, customer);
    log.info(`[orders] ${ref} placed: ₹${priced.total} for ${customer.name}`);

    let options;
    try { options = await payOptions(ref); }
    catch(err){
      // nothing can take the payment: this checkout ends now, so it holds no stock
      await expire(ref, 'No way to pay was available').catch(() => {});
      throw err;
    }
    const codQuote = await codOffer({ pincode:customer.pincode, items:priced.items, subtotal:priced.subtotal, shipping:priced.shipping });
    return {
      ref, items:priced.items, subtotal:priced.subtotal, shipping:priced.shipping, total:priced.total, currency:priced.currency,
      ...options,
      ...(codQuote ? { cod:codQuote } : {}),
      ...(upiId ? { upi:{ id:upiId, name:merchant.name, uri:upiUri({ vpa:upiId, name:merchant.name, amount:priced.total, note:ref }) } } : {})
    };
  }

  // How the checkout page takes this order's payment. It never names a gateway to the customer.
  //   hosted      Cashfree's own checkout window for the order: { sessionId, mode }. The first choice while Cashfree works
  //   razorpay    what the page's own UPI and Card tabs need (the order's Razorpay order, made only now that they are used)
  //   upiQr, appPay, testPayments   how those tabs pay (payments.service.js)
  // allowHosted false: the customer chose the tabs, or the window could not open
  async function payOptions(ref, { allowHosted = true } = {}){
    const order = await repo.getOrder(db, ref);
    const hosted = allowHosted ? await payments.hostedCheckout(order) : null;
    const razorpayOrderId = hosted ? null : await ensureRazorpayOrder(order);
    // gateways are set up but none can take this payment, and there is no UPI ID of our own to fall back on
    if (payments.gateways.length > 0 && !hosted && !razorpayOrderId && !merchant.upiId) throw unavailable('Payments are not available right now. Please try again in a few minutes.');
    return {
      ...payments.ownFormOptions({ razorpayOrderId }),
      ...(hosted ? { hosted } : {}),
      ...(razorpayOrderId ? { razorpay:{ keyId:razorpay.keyId, orderId:razorpayOrderId, amount:toPaise(order.total), currency:'INR', name:merchant.name } } : {})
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
    // a payment may have arrived without its webhook: ask the gateways once more before giving up on the order
    await payments.check(order, 0);
    const ended = await db.tx(async t => {
      if (!await repo.markExpired(t, ref, reason)) return false;
      await repo.addEvent(t, ref, 'expired', { reason });
      return true;
    });
    // its QR codes close and its orders at the gateways end now, so nobody pays a checkout that has ended
    if (ended) await payments.endCheckout(order);
    return ended;
  }

  // the customer pressed Back on the payment page or closed the checkout: that checkout ends now (its products are
  // still in their bag). A payment that was already on its way still counts: expire() asks the gateways first, and a late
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

  // the order's Razorpay order, for the exact amount (made once): Razorpay's script on the checkout page pays it (cards, and
  // UPI apps on a phone), and Razorpay tells us when it is paid. Null when Razorpay is off or down: the order is then paid
  // through the own-UPI QR code if there is one.
  async function ensureRazorpayOrder(order){
    if (order.razorpayOrderId) return order.razorpayOrderId;
    if (!razorpay || !payments.gateways.some(g => g.name === 'razorpay')) return null;
    try {
      const id = (await razorpay.createOrder({ amount:toPaise(order.total), receipt:order.ref, notes:{ ref:order.ref } })).id;
      if (await repo.saveRazorpayOrder(db, order.ref, id)) return id;
      return (await repo.getOrder(db, order.ref))?.razorpayOrderId || null;   // two requests at once: the other one made it
    } catch(err){
      log.error(`[razorpay] could not create a Razorpay order for ${order.ref}: ${err.message}`);
      return null;
    }
  }

  // The customer left the checkout window for the page's own UPI and Card tabs, or the window could not open (why:
  // 'unavailable'). The window's order ends, so it cannot be paid by mistake; a payment that just arrived answers 409
  // 'paid'. Answers with the options for the tabs.
  async function otherWay(ref, body = {}){
    const order = await find(ref);
    await payments.leaveHosted(order, { broken:body.why === 'unavailable' });
    return payOptions(ref, { allowHosted:false });
  }

  // the checkout page has just seen the checkout window close or finish: ask the gateway right now
  async function checkNow(ref){
    const order = await find(ref);
    if (order.status === 'awaiting_payment') await payments.checkNow(order);
    return publicStatus(await find(ref));
  }

  // the checkout page asking how the payment is going
  async function status(ref){
    const order = await find(ref);
    if (order.status === 'awaiting_payment') await payments.check(order);
    return publicStatus(await find(ref));
  }

  // the computer checkout's UPI QR code for this order, from whichever gateway is working -> { upi | image, framed, expiresAt }
  async function qr(ref){
    return payments.orderQr(await find(ref));
  }

  // a phone's UPI app links for this order -> { links:{ gpay, phonepe, paytm, bhim, any } }
  async function upiLinks(ref, body = {}){
    return payments.appLinks(await find(ref), String(body.device || ''));
  }

  // Razorpay's script on the checkout page says the customer paid
  async function confirmRazorpay(ref, body){
    await payments.confirmRazorpay(await find(ref), body);
    return publicStatus(await find(ref));
  }

  // ---------- My Orders ----------
  // the default card (frontend/src/utils/payment.js) pays the order straight away, with or without a gateway. No money
  // moves. Refused once any gateway has live keys: on the real shop it would give orders away for free.
  async function payTestCard(ref, body = {}){
    if (payments.live) throw conflict('test_card_off', 'This card is for testing only. Please pay with UPI or another card.');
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
      await repo.addPayment(t, ref, { id:paymentId, gateway:'test', method:'card', amount:toPaise(order.total) }, 'checkout');
      await repo.markPaid(t, ref);
      await repo.addEvent(t, ref, 'paid', { via:'test_card', paymentId, last4, ...(brand ? { brand } : {}) });
      return true;
    });
    log.info(`[orders] ${ref} paid: ₹${order.total}, default card ${paymentId} (no money moved)`);
    // the same order-confirmed email and team alert as a real payment; its QR codes can no longer be paid
    if (paidNow){ await payments.endCheckout(order); await payments.sendPaymentMail(ref, 'paid'); }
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
    placeOrder, deliveryQuote, chooseCod, status, checkNow, otherWay, qr, upiLinks, confirmRazorpay, payTestCard, leaveCheckout, expireUnpaid, myOrders, myOrder, cancelMyOrder,
    myNotifications, readNotifications, reviewMyOrderItem, reviewWholeOrder
  };
}

export { createOrderService };
