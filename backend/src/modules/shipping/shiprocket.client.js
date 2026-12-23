// Shiprocket's API (apiv2.shiprocket.in/v1/external), with plain fetch (no SDK). Shiprocket is a shipping aggregator:
// one account reaches Delhivery, Xpressbees, Blue Dart, DTDC, Ekart and others, and picks a courier for each parcel.
//   - sign in with an API user (Settings → API → Configure, not the main login) -> a token valid for 10 days; we keep
//     it for 9 and sign in again when it is refused
//   - create order -> shipment id; assign AWB -> courier + tracking number; label -> PDF link; pickup -> booked
//   - its webhook sends the shipment's status with the "x-api-key" header we set in Shiprocket (SHIPROCKET_WEBHOOK_TOKEN)
import { timingSafeEqual } from 'node:crypto';

const API = 'https://apiv2.shiprocket.in/v1/external';
const TOKEN_MS = 9 * 24 * 3600e3;

function sameText(a, b){
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

function createShiprocket({ email, password, webhookToken = '', fetchImpl = globalThis.fetch }){
  let token = null, tokenUntil = 0;

  async function login(){
    const data = await send('POST', '/auth/login', { email, password }, null);
    if (!data.token) throw new Error('Shiprocket did not return a token. Check SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD (the API user).');
    token = data.token; tokenUntil = Date.now() + TOKEN_MS;
  }

  async function send(method, path, body, auth){
    let res;
    try {
      res = await fetchImpl(API + path, {
        method,
        headers:{ Accept:'application/json', ...(body ? { 'Content-Type':'application/json' } : {}), ...(auth ? { Authorization:`Bearer ${auth}` } : {}) },
        body:body ? JSON.stringify(body) : undefined, signal:AbortSignal.timeout(20000)
      });
    } catch(err){ throw new Error(`Shiprocket could not be reached (${err.message})`); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { const e = new Error(`Shiprocket refused the sign-in (401) on ${path}.`); e.status = 401; throw e; }
    if (!res.ok) {
      const detail = data.message || (data.errors ? Object.values(data.errors).flat().join(' ') : '') || 'no details';
      throw new Error(`Shiprocket ${method} ${path} failed (${res.status}): ${detail}`);
    }
    return data;
  }

  // every call but the sign-in: signs in when needed, and once more if the token was refused
  async function call(method, path, body){
    if (!token || Date.now() > tokenUntil) await login();
    try { return await send(method, path, body, token); }
    catch(err){
      if (err.status !== 401) throw err;
      await login();
      return send(method, path, body, token);
    }
  }

  return {
    // order: Shiprocket's "adhoc" order body (see shipping.service.js) -> { order_id, shipment_id, status }
    createOrder:order => call('POST', '/orders/create/adhoc', order),
    // picks the courier (Shiprocket's rules: cheapest/fastest as set in the account) -> { awb, courier }
    assignAwb:async shipmentId => {
      const data = await call('POST', '/courier/assign/awb', { shipment_id:shipmentId });
      const d = data?.response?.data || {};
      if (!d.awb_code) throw new Error(`Shiprocket could not assign a courier: ${data.message || d.awb_assign_error || 'no courier serves this PIN code or the wallet is low'}`);
      return { awb:String(d.awb_code), courier:String(d.courier_name || 'Courier') };
    },
    generatePickup:shipmentId => call('POST', '/courier/generate/pickup', { shipment_id:[shipmentId] }),
    // -> the label's PDF link
    generateLabel:async shipmentId => {
      const data = await call('POST', '/courier/generate/label', { shipment_id:[shipmentId] });
      if (!data.label_url) throw new Error(`Shiprocket did not make the label: ${data.response || data.message || 'no details'}`);
      return data.label_url;
    },
    cancelOrder:orderId => call('POST', '/orders/cancel', { ids:[orderId] }),
    validWebhook:headers => !!webhookToken && sameText(headers['x-api-key'] || '', webhookToken)
  };
}

export { createShiprocket };
