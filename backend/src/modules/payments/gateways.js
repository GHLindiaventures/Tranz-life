// The payment gateways behind the checkout (Razorpay, Cashfree), each turned into the same small interface, so the rest
// of the shop never needs to know which one took a payment. The customer never sees it either: the checkout page only
// says "UPI" and "Card", and draws the QR code itself.
//
//   name                       'razorpay' | 'cashfree'
//   mode                       'test' | 'live'
//   makeQr(order, { minutes }) -> { ref, upi, image, framed, expiresAt:Date }   a UPI QR code for exactly the order's
//                                 amount. upi: the upi://pay link inside it (the page draws the QR code), or else image:
//                                 the gateway's picture of it (framed: a tall card around the QR code)
//   appLinks(order, device)    -> { gpay, phonepe, paytm, bhim, any }   links that open a UPI app on a phone. Null for a
//                                 gateway whose script opens the UPI app from the page instead (Razorpay)
//   payments(order, qrs)       -> [payment]   the order's successful payments (no API call when it never used this gateway)
//   closeQr(qr)                -> that QR code can no longer be paid. Null when the gateway cannot close one QR code
//   endOrder(order)            -> nothing of this order can be paid through this gateway any more
//   readWebhook(raw, headers)  -> null (nothing to do) | { payment, find:{ razorpayOrderId | cashfreeOrderId | qrRef | ref } }
//                                 a 400 bad_signature when the signature is wrong
//
// A payment, the same from every gateway:
//   { gateway, id, amount (paise), currency, method:'upi'|'card'|…, vpa, rrn, qrRef (the QR code it paid, when known),
//     card:{ last4, network, type } | null, bank, wallet }
import { badRequest, HttpError } from '../../lib/errors.js';
import { toPaise } from '../../lib/shared.js';
import { HOLD_MINUTES } from '../products/products.repo.js';
import * as repo from '../orders/orders.repo.js';

const NAMES = { razorpay:'Razorpay', cashfree:'Cashfree', test:'test card' };
const gatewayName = id => NAMES[id] || id;

function readJson(raw){
  try { return JSON.parse(raw.toString('utf8')); } catch(err){ throw badRequest('The request was not valid JSON.'); }
}

// ---------- Razorpay ----------
// Cards and UPI apps (phones) pay the order's Razorpay order, made when the order is placed, through Razorpay's script on
// the checkout page. QR codes are Razorpay QR Codes (single use, closing by themselves); their payments carry no Razorpay
// order id and are matched by the QR code, or by the order number in its notes.
function razorpayGateway({ client, log }){
  const toPayment = (p, qrRef = null) => ({
    gateway:'razorpay', id:p.id, amount:p.amount, currency:p.currency, method:p.method || 'upi', vpa:p.vpa || null,
    rrn:p.acquirer_data?.rrn || null, qrRef,
    card:p.card ? { last4:p.card.last4 || null, network:p.card.network || null, type:p.card.type || null } : null,
    bank:p.bank || null, wallet:p.wallet || null
  });

  return {
    name:'razorpay', mode:client.mode, keyId:client.keyId,
    async makeQr(order, { minutes }){
      const closeBy = Math.floor(Date.now() / 1000) + minutes * 60;
      const made = await client.createQr({ amount:toPaise(order.total), ref:order.ref, closeBy });
      // image_content (the upi:// link) comes only when Razorpay has switched it on for the account; without it the page
      // shows the middle of Razorpay's QR picture
      const upi = /^upi:\/\//i.test(made.image_content || '') ? made.image_content : null;
      if (!upi && !made.image_url) throw new Error('Razorpay returned no QR code');
      return { ref:made.id, upi, image:upi ? null : made.image_url, framed:!upi, expiresAt:new Date(closeBy * 1000) };
    },
    appLinks:null,
    async payments(order, qrs){
      const found = [];
      if (order.razorpayOrderId){
        for (const p of await client.orderPayments(order.razorpayOrderId)){
          if (p.status === 'captured' && p.order_id === order.razorpayOrderId) found.push(toPayment(p));
        }
      }
      for (const q of qrs.filter(q => q.gateway === 'razorpay')){
        for (const p of await client.qrPayments(q.ref)) if (p.status === 'captured' && !p.order_id) found.push(toPayment(p, q.ref));
      }
      return found;
    },
    closeQr:qr => client.closeQr(qr.ref),
    // a Razorpay order cannot be closed (and it is paid only from the checkout page); its QR codes are closed one by one
    async endOrder(){},
    // the signature the checkout's success response carries: HMAC-SHA256(order_id + "|" + payment_id, key secret)
    validCheckout:args => client.validPaymentSignature(args),
    readWebhook(raw, headers){
      if (!client.webhooks) throw new HttpError(404, 'not_found', 'Not found.');
      if (!client.validWebhook(raw, headers['x-razorpay-signature'])) throw badRequest('Bad signature.', 'bad_signature');
      const event = readJson(raw);
      const p = event.payload?.payment?.entity;
      if (!p) return null;
      if (event.event === 'payment.failed'){
        log.info(`[razorpay] payment ${p.id} for ${p.order_id || 'a QR code'} failed: ${p.error_description || p.error_reason || 'no reason given'}`);
        return null;
      }
      if (p.status !== 'captured') return null;
      if ((event.event === 'payment.captured' || event.event === 'order.paid') && p.order_id){
        return { payment:toPayment(p), find:{ razorpayOrderId:p.order_id } };
      }
      if (event.event === 'qr_code.credited' || event.event === 'payment.captured'){
        // a payment to a QR code: one of ours by its id, or by the order number we put in its notes
        const qrCode = event.payload?.qr_code?.entity;
        return { payment:toPayment(p, qrCode?.id || null), find:{ qrRef:qrCode?.id || null, ref:String(qrCode?.notes?.ref || p.notes?.ref || '') } };
      }
      return null;
    }
  };
}

// ---------- Cashfree ----------
// The Cashfree order (order_id = our order number) is made the first time the order is paid through Cashfree. Each QR
// code or UPI app link is one payment attempt on it; ending the Cashfree order stops all of them.
const APP_LINK = /^(upi|tez|gpay|phonepe|paytmmp|paytm|bhim):/i;
const CARD_GROUPS = ['credit_card', 'debit_card', 'prepaid_card', 'card', 'credit_card_emi', 'debit_card_emi'];

function cashfreeGateway({ client, db, notifyUrl = null, log }){
  function toPayment(p){
    const m = p.payment_method || {}, card = m.card || null, upi = m.upi || null;
    const group = String(p.payment_group || Object.keys(m)[0] || 'upi').toLowerCase();
    return {
      gateway:'cashfree', id:String(p.cf_payment_id), amount:toPaise(Number(p.payment_amount)), currency:p.payment_currency || 'INR',
      method:CARD_GROUPS.includes(group) ? 'card' : group === 'net_banking' ? 'netbanking' : group,
      vpa:upi?.upi_id || null, rrn:p.bank_reference || null, qrRef:upi?.channel === 'qrcode' ? String(p.cf_payment_id) : null,
      card:card ? { last4:String(card.card_number || '').slice(-4) || null, network:card.card_network ? String(card.card_network).toLowerCase() : null, type:card.card_type || null } : null,
      bank:m.netbanking?.netbanking_bank_name || null, wallet:m.app?.provider || null
    };
  }

  // the order's payment session: its Cashfree order, made now if it has none yet. Cashfree's order lives a little longer
  // than our checkout (HOLD_MINUTES), so a payment made in its last moments still arrives.
  async function session(order){
    if (order.cashfreeOrderId && order.cashfreeSessionId) return order.cashfreeSessionId;
    const expiresAt = new Date(Math.max(new Date(order.createdAt).getTime() + (HOLD_MINUTES + 15) * 60e3, Date.now() + 20 * 60e3));
    const c = order.customer;
    let made;
    try {
      made = await client.createOrder({
        orderId:order.ref, amount:order.total, expiresAt, notifyUrl,
        customer:{ id:`tlcustomer${order.customerId || 0}`, phone:c.phone, email:c.email, name:c.name }
      });
    } catch(err){
      // two requests at once: the other one made it
      const fresh = await repo.getOrder(db, order.ref);
      if (fresh?.cashfreeSessionId) return fresh.cashfreeSessionId;
      throw err;
    }
    await repo.saveCashfreeOrder(db, order.ref, { orderId:made.order_id, sessionId:made.payment_session_id });
    Object.assign(order, { cashfreeOrderId:made.order_id, cashfreeSessionId:made.payment_session_id });
    return made.payment_session_id;
  }

  return {
    name:'cashfree', mode:client.mode,
    async makeQr(order, { minutes }){
      const r = await client.payUpi({ sessionId:await session(order), channel:'qrcode' });
      const image = r.data?.payload?.qrcode;
      if (!/^data:image\/(png|jpeg|svg\+xml);base64,/i.test(image || '')) throw new Error('Cashfree returned no QR code');
      if (!r.cf_payment_id) throw new Error('Cashfree returned a QR code without its payment id');
      return { ref:String(r.cf_payment_id), upi:null, image, framed:false, expiresAt:new Date(Date.now() + minutes * 60e3) };
    },
    async appLinks(order, device){
      const r = await client.payUpi({ sessionId:await session(order), channel:'link', device });
      const p = r.data?.payload || {};
      const any = APP_LINK.test(p.default || '') ? p.default : null;
      if (!any) throw new Error('Cashfree returned no UPI app link');
      const pick = key => APP_LINK.test(p[key] || '') ? p[key] : any;
      return { gpay:pick('gpay'), phonepe:pick('phonepe'), paytm:pick('paytm'), bhim:pick('bhim'), any };
    },
    async payments(order){
      if (!order.cashfreeOrderId) return [];
      const list = await client.orderPayments(order.cashfreeOrderId);
      return list.filter(p => p.payment_status === 'SUCCESS').map(toPayment);
    },
    closeQr:null,
    async endOrder(order){
      if (order.cashfreeOrderId) await client.terminateOrder(order.cashfreeOrderId);
    },
    readWebhook(raw, headers){
      if (!client.validWebhook(raw, headers['x-webhook-signature'], headers['x-webhook-timestamp'])) throw badRequest('Bad signature.', 'bad_signature');
      const event = readJson(raw);
      const p = event.data?.payment, orderId = event.data?.order?.order_id;
      if (!p || !orderId) return null;
      if (event.type === 'PAYMENT_SUCCESS_WEBHOOK' && p.payment_status === 'SUCCESS'){
        return { payment:toPayment(p), find:{ cashfreeOrderId:String(orderId) } };
      }
      if (event.type === 'PAYMENT_FAILED_WEBHOOK' || event.type === 'PAYMENT_USER_DROPPED_WEBHOOK'){
        log.info(`[cashfree] payment ${p.cf_payment_id} for ${orderId} ${event.type === 'PAYMENT_FAILED_WEBHOOK' ? 'failed' : 'was dropped by the customer'}: ${p.payment_message || 'no reason given'}`);
      }
      return null;
    }
  };
}

// The gateways that are set up, in the order the checkout tries them (PAYMENT_GATEWAYS in backend/.env).
// clients: { razorpay, cashfree } (the API clients, or null)
function createGateways({ order = ['razorpay', 'cashfree'], clients = {}, db, siteUrl = '', log = console }){
  const notifyUrl = /^https:\/\//.test(siteUrl) ? `${siteUrl}/api/webhooks/cashfree` : null;
  const make = {
    razorpay:client => razorpayGateway({ client, log }),
    cashfree:client => cashfreeGateway({ client, db, notifyUrl, log })
  };
  return order.filter(name => clients[name]).map(name => make[name](clients[name]));
}

export { createGateways, gatewayName };
