// Razorpay's API, with plain fetch (no SDK). Razorpay reports each payment itself, so the customer never types a UTR:
//   - the checkout's success response is signed with the key secret: HMAC-SHA256(order_id + "|" + payment_id)
//   - webhooks are signed with the webhook secret over the raw request body (header X-Razorpay-Signature)
//   - and we can always ask Razorpay for an order's payments, or a QR code's
import { createHmac, timingSafeEqual } from 'node:crypto';

const API = 'https://api.razorpay.com/v1';

const hmacHex = (secret, data) => createHmac('sha256', secret).update(data).digest('hex');
function sameText(a, b){
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

function createRazorpay({ keyId, keySecret, webhookSecret = '', fetchImpl = globalThis.fetch }){
  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  async function call(method, path, body){
    let res;
    try {
      res = await fetchImpl(API + path, {
        method, headers:{ Authorization:auth, ...(body ? { 'Content-Type':'application/json' } : {}) },
        body:body ? JSON.stringify(body) : undefined, signal:AbortSignal.timeout(15000)
      });
    } catch(err){ throw new Error(`Razorpay could not be reached (${err.message})`); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error(`Razorpay rejected the API keys (401) on ${method} ${path}. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (same account, same test/live mode).`);
    if (!res.ok) throw new Error(`Razorpay ${method} ${path} failed (${res.status}): ${data.error?.description || 'no details'}`);
    return data;
  }

  return {
    keyId, mode:keyId.startsWith('rzp_live_') ? 'live' : 'test', webhooks:!!webhookSecret,
    // amount in paise (Razorpay's minimum is 100, i.e. ₹1). Returns { id:'order_…', amount, status, … }
    createOrder:async ({ amount, receipt, notes }) => {
      if (!Number.isInteger(amount) || amount < 100) throw new Error(`Razorpay needs a whole number of paise, at least 100 (₹1); got ${amount}`);
      return call('POST', '/orders', { amount, currency:'INR', receipt, notes });
    },
    // every payment attempt on a Razorpay order (failed ones too)
    orderPayments:async orderId => (await call('GET', `/orders/${encodeURIComponent(orderId)}/payments`)).items || [],
    // A UPI QR code for one order: single use, for exactly `amount` paise, closing by itself at closeBy (unix seconds).
    // Returns { id:'qr_…', image_url, … }; image_url is Razorpay's QR image (the QR code on a branded card).
    createQr:async ({ amount, ref, closeBy }) => {
      if (!Number.isInteger(amount) || amount < 100) throw new Error(`Razorpay needs a whole number of paise, at least 100 (₹1); got ${amount}`);
      return call('POST', '/payments/qr_codes', {
        type:'upi_qr', name:'TranzLife order', usage:'single_use', fixed_amount:true, payment_amount:amount,
        description:`Order ${ref}`, close_by:closeBy, notes:{ ref }
      });
    },
    // payments made to a QR code (they carry no Razorpay order id)
    qrPayments:async qrId => (await call('GET', `/payments/qr_codes/${encodeURIComponent(qrId)}/payments`)).items || [],
    closeQr:qrId => call('POST', `/payments/qr_codes/${encodeURIComponent(qrId)}/close`),
    validPaymentSignature:({ orderId, paymentId, signature }) => !!signature && sameText(hmacHex(keySecret, `${orderId}|${paymentId}`), signature),
    validWebhook:(rawBody, signature) => !!webhookSecret && !!signature && sameText(hmacHex(webhookSecret, rawBody), signature)
  };
}

export { createRazorpay };
