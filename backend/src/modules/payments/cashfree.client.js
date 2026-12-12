// Cashfree Payments' API (Payment Gateway, "PG"), with plain fetch (no SDK). Like Razorpay, Cashfree reports each payment
// itself, so the customer never types a UTR:
//   - a Cashfree order for the exact amount gives a payment session; each payment attempt (a UPI QR code, a UPI app
//     link) is started from that session with "Order Pay" (POST /orders/sessions, S2S payments switched on by Cashfree)
//   - webhooks are signed: base64(HMAC-SHA256(client secret, x-webhook-timestamp + raw body)), header x-webhook-signature
//   - and we can always ask Cashfree for an order's payments
// Amounts are in rupees (Razorpay's are in paise).
import { createHmac, timingSafeEqual } from 'node:crypto';

const BASE = { sandbox:'https://sandbox.cashfree.com/pg', production:'https://api.cashfree.com/pg' };
const API_VERSION = '2023-08-01';

function sameText(a, b){
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

function createCashfree({ clientId, clientSecret, env = 'sandbox', fetchImpl = globalThis.fetch }){
  const api = BASE[env] || BASE.sandbox;
  const keys = { 'x-client-id':clientId, 'x-client-secret':clientSecret };

  // withKeys: Order Pay is authorised by the payment session alone, so the keys are not sent with it
  async function call(method, path, body, { withKeys = true, headers = {} } = {}){
    let res;
    try {
      res = await fetchImpl(api + path, {
        method,
        headers:{ 'x-api-version':API_VERSION, Accept:'application/json', ...(withKeys ? keys : {}), ...(body ? { 'Content-Type':'application/json' } : {}), ...headers },
        body:body ? JSON.stringify(body) : undefined, signal:AbortSignal.timeout(15000)
      });
    } catch(err){ throw new Error(`Cashfree could not be reached (${err.message})`); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error(`Cashfree rejected the API keys (401) on ${method} ${path}. Check CASHFREE_CLIENT_ID, CASHFREE_CLIENT_SECRET and CASHFREE_ENV (sandbox keys only work with sandbox).`);
    if (!res.ok) throw new Error(`Cashfree ${method} ${path} failed (${res.status}): ${data.message || data.code || 'no details'}`);
    return data;
  }

  return {
    mode:env === 'production' ? 'live' : 'test',
    // order_id: ours (3-45 letters, digits, - and _). amount in rupees. customer: { id, phone (10 digits), email?, name? }.
    // Returns { cf_order_id, order_id, order_status:'ACTIVE', payment_session_id, … }
    createOrder:async ({ orderId, amount, customer, expiresAt, notifyUrl }) => {
      if (!(amount >= 1)) throw new Error(`Cashfree needs an amount of at least ₹1; got ${amount}`);
      return call('POST', '/orders', {
        order_id:orderId, order_amount:amount, order_currency:'INR',
        customer_details:{
          customer_id:customer.id, customer_phone:customer.phone,
          ...(customer.email ? { customer_email:customer.email } : {}),
          ...(customer.name?.length >= 3 ? { customer_name:customer.name.slice(0, 100) } : {})
        },
        order_expiry_time:expiresAt.toISOString(),
        order_note:`Order ${orderId}`,
        order_tags:{ ref:orderId },
        ...(notifyUrl ? { order_meta:{ notify_url:notifyUrl } } : {})
      });
    },
    // one UPI payment attempt on the order. channel 'qrcode': data.payload.qrcode is the QR code as a PNG data: URI.
    // channel 'link': data.payload holds upi:// links for the UPI apps (default, gpay, phonepe, paytm, bhim).
    // Returns { cf_payment_id, channel, data:{ payload } }
    payUpi:({ sessionId, channel, device = 'desktop' }) => call('POST', '/orders/sessions', {
      payment_session_id:sessionId, payment_method:{ upi:{ channel } }
    }, { withKeys:false, headers:{ 'x-client-device':device === 'desktop' ? 'desktop' : 'mobile', ...(device === 'desktop' ? {} : { 'x-client-rendering-type':'mweb' }) } }),
    // every payment attempt on the order (failed and dropped ones too)
    orderPayments:async orderId => {
      const list = await call('GET', `/orders/${encodeURIComponent(orderId)}/payments`);
      return Array.isArray(list) ? list : [];
    },
    // ends an unpaid order, so none of its QR codes or links can be paid any more
    terminateOrder:orderId => call('PATCH', `/orders/${encodeURIComponent(orderId)}`, { order_status:'TERMINATED' }),
    validWebhook:(rawBody, signature, timestamp) => {
      if (!signature || !timestamp) return false;
      const expected = createHmac('sha256', clientSecret).update(String(timestamp)).update(rawBody).digest('base64');
      return sameText(expected, signature);
    }
  };
}

export { createCashfree };
