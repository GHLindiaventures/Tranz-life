// The checkout's choice of payment gateway, tried through the real app on an in-memory database with fake gateway clients:
// Cashfree's own checkout window first, Razorpay's UPI and Card tabs when Cashfree cannot take the payment.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig } from '../../config.js';
import { connectDb } from '../../db/index.js';
import { migrate } from '../../db/migrate.js';
import { addBuiltInProducts } from '../products/products.service.js';
import { createTestCodes } from '../auth/otp.test-mode.js';
import { createMailer } from '../../lib/mailer.js';
import { createCashfree } from './cashfree.client.js';

const quiet = { info(){}, warn(){}, error(){}, log(){} };
const SITE = 'https://tranzlife.in';
const CUSTOMER = { name:'Test Buyer', phone:'9876543210', email:'buyer@example.com', address:'12 Test Street', city:'Chennai', pincode:'600001', state:'Tamil Nadu' };

// a Cashfree client that works, remembers what it was asked, and can be told to fail or to report a payment
function fakeCashfree(){
  const f = { orders:[], terminated:[], payments:[], failCreate:false };
  return Object.assign(f, {
    mode:'live',
    createOrder:async args => {
      if (f.failCreate) throw new Error('Cashfree could not be reached (test)');
      f.orders.push(args);
      return { cf_order_id:1000 + f.orders.length, order_id:args.orderId, order_status:'ACTIVE', payment_session_id:`session_${args.orderId}` };
    },
    orderPayments:async () => f.payments,
    terminateOrder:async id => { f.terminated.push(id); return { order_status:'TERMINATED' }; },
    validWebhook:() => true
  });
}
// Razorpay order ids are unique in the database, and every app here shares it: so the ids keep counting across apps
let razorpayOrders = 0;
function fakeRazorpay(){
  const f = { orders:[], ids:[], qrs:[] };
  return Object.assign(f, {
    keyId:'rzp_test_fake', mode:'test', webhooks:true,
    createOrder:async args => { const id = `order_fake${++razorpayOrders}`; f.orders.push(args); f.ids.push(id); return { id }; },
    orderPayments:async () => [],
    createQr:async args => { f.qrs.push(args); return { id:`qr_fake${f.qrs.length}`, image_url:'https://example.test/qr.png' }; },
    qrPayments:async () => [],
    closeQr:async () => ({ status:'closed' }),
    validPaymentSignature:() => true,
    validWebhook:() => true
  });
}

let db, cookie, productId;
const servers = [];

// an app with these fake gateways (Cashfree first, as by default); every app shares the one database and the one login
async function makeApp({ cashfree = fakeCashfree(), razorpay = fakeRazorpay(), gateways, mailer = null } = {}){
  // loadConfig lists the gateways whose keys are set (none here), so the order is given as the default PAYMENT_GATEWAYS would
  const config = { ...loadConfig({}), staticDir:'', siteUrl:SITE, gateways:gateways || ['cashfree', 'razorpay'] };
  const app = createApp({ db, config, cashfree, razorpay, mailer, codes:createTestCodes({ db }), log:quiet });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers:{ 'Content-Type':'application/json', ...(cookie ? { Cookie:cookie } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) });
    return { status:res.status, body:await res.json().catch(() => ({})), res };
  };
  return { cashfree, razorpay, call, placeOrder:() => call('POST', '/orders', { items:[{ id:productId, qty:1 }], customer:CUSTOMER }) };
}

beforeAll(async () => {
  db = await connectDb({ log:quiet });
  await migrate(db, quiet);
  await addBuiltInProducts(db);
  const login = await makeApp();
  const sent = await login.call('POST', '/auth/otp', { phone:CUSTOMER.phone });
  const verified = await login.call('POST', '/auth/verify', { phone:CUSTOMER.phone, code:sent.body.testCode });
  cookie = verified.res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const list = await login.call('GET', '/products');
  const first = (list.body.products || list.body)[0];
  productId = first.id;
}, 30000);

afterAll(async () => {
  await Promise.all(servers.map(s => new Promise(resolve => s.close(resolve))));
  await db.close();
});

describe('Cashfree first', () => {
  it('opens the checkout window and makes no Razorpay order', async () => {
    const t = await makeApp();
    const { status, body } = await t.placeOrder();
    expect(status).toBe(201);
    expect(body.hosted).toEqual({ sessionId:`session_${body.ref}`, mode:'production' });
    expect(body.razorpay).toBeUndefined();
    expect(t.razorpay.orders).toHaveLength(0);
    // Cashfree's order is ours, for the exact amount, with the webhook and the page to come back to
    expect(t.cashfree.orders).toHaveLength(1);
    const made = t.cashfree.orders[0];
    expect(made.orderId).toBe(body.ref);
    expect(made.amount).toBe(body.total);
    expect(made.notifyUrl).toBe(`${SITE}/api/webhooks/cashfree`);
    expect(made.returnUrl).toBe(`${SITE}/account/order?ref=${body.ref}`);
  });

  it('confirms the order once Cashfree reports the payment', async () => {
    const t = await makeApp();
    const { body } = await t.placeOrder();
    expect((await t.call('POST', `/orders/${body.ref}/check`, {})).body.status).toBe('awaiting_payment');
    t.cashfree.payments = [{ cf_payment_id:77, payment_status:'SUCCESS', payment_amount:body.total, payment_currency:'INR', payment_group:'upi', payment_method:{ upi:{ channel:'collect', upi_id:'buyer@upi' } } }];
    const paid = await t.call('POST', `/orders/${body.ref}/check`, {});
    expect(paid.body.status).toBe('paid');
    expect(paid.body.paymentId).toBe('77');
  });

  it('does not accept a payment for the wrong amount', async () => {
    const t = await makeApp();
    const { body } = await t.placeOrder();
    t.cashfree.payments = [{ cf_payment_id:78, payment_status:'SUCCESS', payment_amount:1, payment_currency:'INR', payment_group:'upi', payment_method:{ upi:{} } }];
    expect((await t.call('POST', `/orders/${body.ref}/check`, {})).body.status).toBe('awaiting_payment');
  });

  it('has no QR code of its own: the page\'s QR code comes from Razorpay', async () => {
    const t = await makeApp();
    const { body } = await t.placeOrder();
    const qr = await t.call('POST', `/orders/${body.ref}/qr`, {});
    expect(qr.status).toBe(200);
    expect(t.razorpay.qrs).toHaveLength(1);
    expect(t.cashfree.orders).toHaveLength(1);   // only the checkout window's order
  });
});

describe('the order confirmation email', () => {
  const SMTP = { SMTP_HOST:'smtp.test', SMTP_USER:'info@tranzlife.in', SMTP_PASS:'x', SMTP_FROM:'TranzLife Biosciences <info@tranzlife.in>', ADMIN_NOTIFY_EMAIL:'team@tranzlife.in' };
  async function mailsOfPaidOrder(env){
    const sent = [];
    const mailer = createMailer({ smtp:loadConfig(env).smtp, transportFactory:() => ({ sendMail:async m => { sent.push(m); } }), log:quiet });
    const app = await makeApp({ mailer });
    const { body:order } = await app.placeOrder();
    app.cashfree.payments = [{ cf_payment_id:`mail_${order.ref}`, payment_status:'SUCCESS', payment_amount:order.total, payment_currency:'INR', payment_group:'upi' }];
    await app.call('GET', `/orders/${order.ref}`);
    return { customer:sent.find(m => m.to === CUSTOMER.email), team:sent.find(m => m.to === 'team@tranzlife.in') };
  }

  it('goes to the customer from the no-reply address, with replies to our inbox; the team alert keeps the usual sender', async () => {
    const { customer, team } = await mailsOfPaidOrder({ ...SMTP, SMTP_ORDER_FROM:'noreply@tranzlife.in' });
    expect(customer.subject).toContain('is confirmed');
    expect(customer.from).toBe('TranzLife Biosciences <noreply@tranzlife.in>');
    expect(customer.replyTo).toBe('info@tranzlife.in');
    expect(team.from).toBe(SMTP.SMTP_FROM);
  });

  it('uses the usual sender while SMTP_ORDER_FROM is empty', async () => {
    const { customer } = await mailsOfPaidOrder(SMTP);
    expect(customer.from).toBe(SMTP.SMTP_FROM);
  });
});

describe('Cashfree cannot take the payment', () => {
  it('sends the checkout to Razorpay, and the next ones too for a few minutes', async () => {
    const cashfree = fakeCashfree(); cashfree.failCreate = true;
    const t = await makeApp({ cashfree });
    const first = await t.placeOrder();
    expect(first.status).toBe(201);
    expect(first.body.hosted).toBeUndefined();
    expect(first.body.razorpay).toMatchObject({ keyId:'rzp_test_fake', orderId:t.razorpay.ids[0], currency:'INR' });
    expect(first.body.appPay).toBe('sdk');
    expect(first.body.upiQr).toBe(true);
    // Cashfree is back, but it rests: this checkout does not even ask it
    cashfree.failCreate = false;
    const second = await t.placeOrder();
    expect(second.body.hosted).toBeUndefined();
    expect(second.body.razorpay.orderId).toBe(t.razorpay.ids[1]);
    expect(cashfree.orders).toHaveLength(0);
  });

  it('refuses the checkout when nothing at all can take the payment', async () => {
    const cashfree = fakeCashfree(); cashfree.failCreate = true;
    const razorpay = fakeRazorpay(); razorpay.createOrder = async () => { throw new Error('down'); };
    const t = await makeApp({ cashfree, razorpay });
    const { status, body } = await t.placeOrder();
    expect(status).toBe(503);
    expect(body.error).toMatch(/not available/i);
  });
});

describe('"Pay another way"', () => {
  it('ends the window\'s order and gives the tabs\' details (Razorpay order made now)', async () => {
    const t = await makeApp();
    const { body } = await t.placeOrder();
    expect(t.razorpay.orders).toHaveLength(0);
    const other = await t.call('POST', `/orders/${body.ref}/other-way`, { why:'choice' });
    expect(other.status).toBe(200);
    expect(other.body.hosted).toBeUndefined();
    expect(other.body.razorpay.orderId).toBe(t.razorpay.ids[0]);
    expect(other.body.appPay).toBe('sdk');
    expect(t.cashfree.terminated).toEqual([body.ref]);
    // a plain choice does not make Cashfree rest: the next checkout uses it again
    expect((await t.placeOrder()).body.hosted).toBeDefined();
  });

  it('rests Cashfree when its window could not open', async () => {
    const t = await makeApp();
    const { body } = await t.placeOrder();
    await t.call('POST', `/orders/${body.ref}/other-way`, { why:'unavailable' });
    const next = await t.placeOrder();
    expect(next.body.hosted).toBeUndefined();
    expect(next.body.razorpay).toBeDefined();
  });

  it('answers 409 "paid" when the payment had just arrived, and leaves Cashfree\'s order alone', async () => {
    const t = await makeApp();
    const { body } = await t.placeOrder();
    t.cashfree.payments = [{ cf_payment_id:79, payment_status:'SUCCESS', payment_amount:body.total, payment_currency:'INR', payment_group:'card', payment_method:{ card:{ card_number:'XXXXXXXXXXXX1111', card_network:'visa', card_type:'credit_card' } } }];
    const other = await t.call('POST', `/orders/${body.ref}/other-way`, { why:'choice' });
    expect(other.status).toBe(409);
    expect(other.body.code).toBe('paid');
    expect(t.cashfree.terminated).not.toContain(body.ref);
  });
});

describe('without Cashfree', () => {
  it('is the page\'s own tabs on Razorpay, as before', async () => {
    const t = await makeApp({ cashfree:null });
    const { body } = await t.placeOrder();
    expect(body.hosted).toBeUndefined();
    expect(body.razorpay.orderId).toBe(t.razorpay.ids[0]);
  });

  it('does not use Cashfree when Razorpay is listed first (a hosted window has to be first)', async () => {
    const t = await makeApp({ gateways:['razorpay', 'cashfree'] });
    const { body } = await t.placeOrder();
    expect(body.hosted).toBeUndefined();
    expect(t.cashfree.orders).toHaveLength(0);
  });
});

describe('the Cashfree client', () => {
  const sent = [];
  const client = createCashfree({
    clientId:'id', clientSecret:'secret', env:'production',
    fetchImpl:async (url, opts) => { sent.push({ url, opts }); return { status:200, ok:true, json:async () => ({ order_id:'x', payment_session_id:'s' }) }; }
  });

  it('puts the webhook and the return page in order_meta, and nothing else when there are none', async () => {
    await client.createOrder({ orderId:'TL-1', amount:5, customer:{ id:'c', phone:'9876543210' }, expiresAt:new Date(Date.now() + 3600e3), notifyUrl:`${SITE}/api/webhooks/cashfree`, returnUrl:`${SITE}/account.html#orders/TL-1` });
    const body = JSON.parse(sent.at(-1).opts.body);
    expect(body.order_meta).toEqual({ notify_url:`${SITE}/api/webhooks/cashfree`, return_url:`${SITE}/account.html#orders/TL-1` });
    await client.createOrder({ orderId:'TL-2', amount:5, customer:{ id:'c', phone:'9876543210' }, expiresAt:new Date(Date.now() + 3600e3) });
    expect(JSON.parse(sent.at(-1).opts.body).order_meta).toBeUndefined();
  });

  it('talks to the production API with the keys, and has no server-to-server Order Pay call', () => {
    expect(sent.at(-1).url).toBe('https://api.cashfree.com/pg/orders');
    expect(sent.at(-1).opts.headers['x-client-id']).toBe('id');
    expect(client.payUpi).toBeUndefined();
  });
});

describe('the default gateway order', () => {
  it('is Razorpay, then Cashfree', () => {
    const config = loadConfig({ RAZORPAY_KEY_ID:'rzp_test_abc', RAZORPAY_KEY_SECRET:'s', CASHFREE_CLIENT_ID:'c', CASHFREE_CLIENT_SECRET:'s' });
    expect(config.gateways).toEqual(['razorpay', 'cashfree']);
  });
});
