// The delivery charge from the customer's PIN code, on an in-memory database with a fake Shiprocket: the box and weight
// of an order, the cheapest courier's rate (free from ₹999), a PIN code no courier serves, Shiprocket not answering, the
// boxes the admin edits; then the real app: the delivery step's preview, placing an order with it, and the booking
// using the courier the customer paid for.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig } from '../../config.js';
import { connectDb } from '../../db/index.js';
import { migrate } from '../../db/migrate.js';
import { addBuiltInProducts } from '../products/products.service.js';
import { createTestCodes } from '../auth/otp.test-mode.js';
import * as repo from '../orders/orders.repo.js';
import { createShippingRates } from './shipping.rates.js';
import { createShippingService } from './shipping.service.js';

const quiet = { info(){}, warn(){}, error(){}, log(){} };
const CUSTOMER = { name:'Test Buyer', phone:'9876543210', email:'buyer@example.com', address:'12 Test Street', city:'Chennai', pincode:'600001', state:'Tamil Nadu' };
let db, cheap, dear;

// a Shiprocket that knows one pickup address and answers rates per delivery PIN code. codCharge: what the courier
// charges to collect cash (none: it does not do cash on delivery); a COD rate is the freight plus that, as Shiprocket's
const COD = { 10:40, 12:45, 14:30 };
// pickups: the warehouses; ratesFrom: another warehouse's rates by its PIN code (else rates); downFrom: a warehouse's
// PIN code Shiprocket does not answer for
function fakeShiprocket(){
  const f = { asked:[], awbCourier:[], created:[], down:false, downFrom:null, refuseCourier:false, ratesFrom:{},
    pickups:[{ name:'Primary', city:'Chennai', pincode:'600008', phoneVerified:true }], rates:{
    '600001':[{ id:10, name:'Delhivery Surface', rate:72.4, etd:'Dec 28', days:4 }, { id:11, name:'Xpressbees', rate:61.2, etd:'Dec 29', days:5 }],
    '110001':[{ id:12, name:'Blue Dart', rate:95, etd:'Dec 27', days:3 }],
    '560001':[{ id:13, name:'Ekart', rate:80, etd:'Dec 28', days:4 }]
  } };
  return Object.assign(f, {
    pickupLocations:async () => f.pickups,
    serviceability:async q => {
      if (f.down || f.downFrom === q.pickupPincode) throw new Error('Shiprocket could not be reached (test)');
      f.asked.push(q);
      const list = (f.ratesFrom[q.pickupPincode] || f.rates)[q.deliveryPincode] || [];
      return q.cod ? list.filter(c => COD[c.id]).map(c => ({ ...c, rate:c.rate + COD[c.id], codCharge:COD[c.id] }))
        : list.map(c => ({ ...c, codCharge:0 }));
    },
    createOrder:async body => { f.created.push(body); return { order_id:5000 + f.created.length, shipment_id:8000 + f.awbCourier.length }; },
    assignAwb:async (id, courierId = null) => {
      f.awbCourier.push(courierId);
      if (courierId && f.refuseCourier) throw new Error('Shiprocket POST /courier/assign/awb failed (400): courier not available');
      return { awb:`AWB${id}`, courier:courierId === 11 ? 'Xpressbees' : 'Delhivery' };
    },
    generatePickup:async () => ({}), generateLabel:async id => `https://labels.test/${id}.pdf`, validWebhook:() => false
  });
}

beforeAll(async () => {
  db = await connectDb({ log:quiet });
  await migrate(db, quiet);
  await addBuiltInProducts(db);
  const products = await db.query('SELECT slug FROM products ORDER BY sort_order, id LIMIT 2');
  [cheap, dear] = products.map(p => p.slug);
  // one product under the free-delivery line, one over it; 120 g and 400 g packed
  await db.query('UPDATE products SET price = 300, weight_g = 120 WHERE slug = $1', [cheap]);
  await db.query('UPDATE products SET price = 1200, weight_g = 400 WHERE slug = $1', [dear]);
});
afterAll(async () => { await db?.close(); });

describe('the parcel', () => {
  it('takes the smallest box that holds every unit, and weighs it', async () => {
    const rates = createShippingRates({ db, log:quiet });
    expect(await rates.parcel([{ id:cheap, qty:1 }])).toEqual({ units:1, weightG:120, box:{ name:'Small', length:15, breadth:10, height:8 } });
    expect((await rates.parcel([{ id:cheap, qty:2 }, { id:dear, qty:1 }]))).toMatchObject({ units:3, weightG:640, box:{ name:'Medium' } });
    // more than the largest box holds: the largest
    expect((await rates.parcel([{ id:cheap, qty:9 }])).box.name).toBe('Large');
  });
});

describe('the delivery charge', () => {
  it('is the cheapest courier, rounded up, and free from ₹999 (the courier is still kept)', async () => {
    const sr = fakeShiprocket();
    const rates = createShippingRates({ db, shiprocket:sr, log:quiet });
    const small = await rates.quote({ pincode:'600001', items:[{ id:cheap, qty:1 }], subtotal:300 });
    expect(small).toMatchObject({ fee:62, free:false, parcel:{ box:'Small', weightG:120, courierId:11, courier:'Xpressbees', days:5, rate:61.2 } });
    expect(sr.asked[0]).toMatchObject({ pickupPincode:'600008', deliveryPincode:'600001', weightKg:0.12, length:15, breadth:10, height:8, declaredValue:300 });

    const big = await rates.quote({ pincode:'110001', items:[{ id:dear, qty:1 }], subtotal:1200 });
    expect(big).toMatchObject({ fee:0, free:true, parcel:{ courierId:12, courier:'Blue Dart' } });
  });

  it('asks Shiprocket once for the same parcel and PIN code (the preview, then the order)', async () => {
    const sr = fakeShiprocket();
    const rates = createShippingRates({ db, shiprocket:sr, log:quiet });
    await rates.quote({ pincode:'600001', items:[{ id:cheap, qty:1 }], subtotal:300 });
    await rates.quote({ pincode:'600001', items:[{ id:cheap, qty:1 }], subtotal:300 });
    expect(sr.asked).toHaveLength(1);
  });

  it('refuses a PIN code no courier serves, a wrong PIN code, and answers 503 when Shiprocket cannot be asked', async () => {
    const sr = fakeShiprocket();
    const rates = createShippingRates({ db, shiprocket:sr, log:quiet });
    await expect(rates.quote({ pincode:'799999', items:[{ id:cheap, qty:1 }], subtotal:300 })).rejects.toMatchObject({ status:400, code:'not_serviceable' });
    await expect(rates.quote({ pincode:'12345', items:[{ id:cheap, qty:1 }], subtotal:300 })).rejects.toMatchObject({ status:400, code:'pincode' });
    sr.down = true;
    await expect(rates.quote({ pincode:'560001', items:[{ id:cheap, qty:1 }], subtotal:300 })).rejects.toMatchObject({ status:503 });
    // no pickup address by that name: the same 503 (and the log says why)
    const wrongPickup = createShippingRates({ db, shiprocket:fakeShiprocket(), settings:{ pickups:['Warehouse'] }, log:quiet });
    await expect(wrongPickup.quote({ pincode:'600001', items:[{ id:cheap, qty:1 }], subtotal:300 })).rejects.toMatchObject({ status:503 });
  });

  it('keeps the old flat fee while Shiprocket is not set up', async () => {
    const rates = createShippingRates({ db, log:quiet });
    expect(await rates.quote({ pincode:'600001', items:[{ id:cheap, qty:1 }], subtotal:300 })).toMatchObject({ fee:49, free:false, parcel:{ box:'Small', weightG:120 } });
    expect((await rates.quote({ pincode:'600001', items:[{ id:dear, qty:1 }], subtotal:1200 })).fee).toBe(0);
  });
});

describe('the cash-on-delivery charge', () => {
  it('is the cheapest courier that collects cash, at its COD rate; from ₹999 only its COD charge', async () => {
    const rates = createShippingRates({ db, shiprocket:fakeShiprocket(), log:quiet });
    // Xpressbees is cheaper but does not collect cash: Delhivery, 72.4 + 40
    expect(await rates.quote({ pincode:'600001', items:[{ id:cheap, qty:1 }], subtotal:300, cod:true }))
      .toMatchObject({ fee:113, free:false, parcel:{ courierId:10, courier:'Delhivery Surface', cod:true, codCharge:40, rate:112.4 } });
    expect(await rates.quote({ pincode:'110001', items:[{ id:dear, qty:1 }], subtotal:1200, cod:true }))
      .toMatchObject({ fee:45, free:true, parcel:{ courierId:12, cod:true, codCharge:45 } });
  });

  it('is not offered over ₹1,500, where no courier collects cash, or without Shiprocket', async () => {
    const rates = createShippingRates({ db, shiprocket:fakeShiprocket(), log:quiet });
    await expect(rates.quote({ pincode:'110001', items:[{ id:dear, qty:2 }], subtotal:2400, cod:true }))
      .rejects.toMatchObject({ status:409, code:'cod_limit', message:expect.stringMatching(/up to ₹1,500/) });
    await expect(rates.quote({ pincode:'560001', items:[{ id:cheap, qty:1 }], subtotal:300, cod:true }))
      .rejects.toMatchObject({ status:400, code:'cod_not_serviceable' });
    // the same PIN code, paid online: fine
    expect((await rates.quote({ pincode:'560001', items:[{ id:cheap, qty:1 }], subtotal:300 })).fee).toBe(80);
    await expect(createShippingRates({ db, log:quiet }).quote({ pincode:'600001', items:[{ id:cheap, qty:1 }], subtotal:300, cod:true }))
      .rejects.toMatchObject({ code:'cod_off' });
  });
});

describe('several warehouses', () => {
  // Chennai (Primary) and Coimbatore ship; Madurai's phone is not verified yet, so it does not, though its courier is cheapest
  function warehouses(){
    const sr = fakeShiprocket();
    sr.pickups = [
      { name:'Primary', city:'Chennai', pincode:'600008', phoneVerified:true },
      { name:'Coimbatore', city:'Coimbatore', pincode:'641001', phoneVerified:true },
      { name:'Madurai', city:'Madurai', pincode:'625001', phoneVerified:false }
    ];
    sr.ratesFrom = {
      '641001':{ '560001':[{ id:15, name:'Ekart', rate:58, etd:'Dec 27', days:2 }], '600001':[{ id:14, name:'DTDC', rate:61.2, etd:'Dec 27', days:3 }] },
      '625001':{ '560001':[{ id:16, name:'Local Courier', rate:10, etd:'Dec 26', days:1 }] }
    };
    return sr;
  }
  const one = { id:'', qty:1 };

  it('ships each order from the warehouse with the cheapest courier, then the quickest', async () => {
    const sr = warehouses();
    const rates = createShippingRates({ db, shiprocket:sr, log:quiet });
    const items = [{ ...one, id:cheap }];
    // Bengaluru: Coimbatore's ₹58 beats Chennai's ₹80
    expect(await rates.quote({ pincode:'560001', items, subtotal:300 }))
      .toMatchObject({ fee:58, parcel:{ pickup:'Coimbatore', from:'641001', courierId:15, courier:'Ekart' } });
    // Chennai: ₹61.20 from both; Coimbatore's courier takes 3 days, Chennai's 5
    expect((await rates.quote({ pincode:'600001', items, subtotal:300 })).parcel).toMatchObject({ pickup:'Coimbatore', courierId:14 });
    // Delhi: only Chennai has a courier
    expect((await rates.quote({ pincode:'110001', items, subtotal:300 })).parcel).toMatchObject({ pickup:'Primary', courierId:12 });
    // cash on delivery: the same, among the couriers that collect cash
    expect(await rates.quote({ pincode:'600001', items, subtotal:300, cod:true }))
      .toMatchObject({ fee:92, parcel:{ pickup:'Coimbatore', courierId:14, cod:true, codCharge:30 } });
    expect(sr.asked.some(q => q.pickupPincode === '625001')).toBe(false);
  });

  it('leaves out a warehouse Shiprocket does not answer for, and ships only from the ones named', async () => {
    const sr = warehouses();
    sr.downFrom = '641001';
    const rates = createShippingRates({ db, shiprocket:sr, log:quiet });
    const items = [{ ...one, id:cheap }];
    expect((await rates.quote({ pincode:'560001', items, subtotal:300 })).parcel).toMatchObject({ pickup:'Primary', courierId:13 });
    // no courier from Chennai, and Coimbatore could not be asked: "try again", not "we cannot deliver there"
    await expect(rates.quote({ pincode:'799999', items, subtotal:300 })).rejects.toMatchObject({ status:503 });

    const onlyChennai = createShippingRates({ db, shiprocket:warehouses(), settings:{ pickups:['Primary'] }, log:quiet });
    expect((await onlyChennai.quote({ pincode:'560001', items, subtotal:300 })).parcel.pickup).toBe('Primary');
  });

  it('books from the warehouse the checkout chose; the nearest now when that one is gone', async () => {
    const sr = warehouses();
    const rates = createShippingRates({ db, shiprocket:sr, log:quiet });
    const priced = await rates.quote({ pincode:'560001', items:[{ ...one, id:cheap }], subtotal:300 });
    const ref = 'TL-261224-WHSECBE2';
    await repo.insertOrder(db, {
      ref, customerId:null, customer:{ ...CUSTOMER, city:'Bengaluru', state:'Karnataka', pincode:'560001' },
      priced:{ items:[{ id:cheap, name:'Test product', price:300, qty:1 }], subtotal:300, shipping:priced.fee, total:300 + priced.fee, currency:'INR', parcel:priced.parcel },
      upiId:null, razorpayOrderId:null
    });
    await db.query("UPDATE orders SET status = 'paid', paid_at = now() WHERE order_ref = $1", [ref]);
    const shipping = createShippingService({ db, shiprocket:sr, rates, log:quiet });
    const booked = await shipping.book(ref, { id:null, name:'Test Admin' });
    expect(sr.created.at(-1).pickup_location).toBe('Coimbatore');
    expect(sr.awbCourier.at(-1)).toBe(15);
    expect(booked.history.findLast(e => e.type === 'shipped').detail).toMatchObject({ from:'Coimbatore' });

    // an order whose warehouse Shiprocket no longer has (or an older order without one): the nearest one now
    const order = { ref, subtotal:300, cod:false, customer:{ pincode:'560001' }, items:[{ id:cheap, qty:1 }] };
    expect(await rates.pickupFor({ ...order, parcel:{ pickup:'Primary', courierId:13 } })).toMatchObject({ name:'Primary', pincode:'600008', courierId:13 });
    expect(await rates.pickupFor({ ...order, parcel:{ pickup:'Closed', courierId:99 } })).toMatchObject({ name:'Coimbatore', courierId:15 });
    expect(await rates.pickupFor({ ...order, parcel:null })).toMatchObject({ name:'Coimbatore', courierId:15 });
  });
});

describe('the boxes', () => {
  it('can be changed, added and removed, but never the last one', async () => {
    const rates = createShippingRates({ db, log:quiet });
    const [small] = await rates.boxes();
    let list = await rates.saveBox(small.id, { name:'Small', length:'16', breadth:'11', height:'9', maxUnits:'2' });
    expect(list[0]).toMatchObject({ name:'Small', length:16, breadth:11, height:9, maxUnits:2 });
    list = await rates.saveBox(null, { name:'Jumbo', length:40, breadth:30, height:20, maxUnits:12 });
    expect(list.map(b => b.name)).toEqual(['Small', 'Medium', 'Large', 'Jumbo']);
    await expect(rates.saveBox(null, { name:'Jumbo', length:40, breadth:30, height:20, maxUnits:12 })).rejects.toMatchObject({ code:'exists' });
    await expect(rates.saveBox(null, { name:'Huge', length:400, breadth:30, height:20, maxUnits:12 })).rejects.toThrow(/1 to 200 cm/);
    for (const b of list.slice(1)) await rates.removeBox(b.id);
    await expect(rates.removeBox(list[0].id)).rejects.toMatchObject({ code:'last' });
    // put the placeholders back for the tests below
    await rates.saveBox(list[0].id, { name:'Small', length:15, breadth:10, height:8, maxUnits:1 });
    await rates.saveBox(null, { name:'Medium', length:20, breadth:15, height:10, maxUnits:3 });
    await rates.saveBox(null, { name:'Large', length:30, breadth:20, height:15, maxUnits:6 });
  });
});

describe('the checkout and the booking', () => {
  let call, cookie, sr;
  const servers = [];

  beforeAll(async () => {
    sr = fakeShiprocket();
    const config = { ...loadConfig({ SHIPROCKET_EMAIL:'ship@test.dev', SHIPROCKET_PASSWORD:'secret-pass-123' }), staticDir:'', merchant:{ upiId:'tranzlife@okhdfcbank', name:'TranzLife' } };
    const app = createApp({ db, config, shiprocket:sr, codes:createTestCodes({ db }), log:quiet });
    const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    servers.push(server);
    const base = `http://127.0.0.1:${server.address().port}/api`;
    call = async (method, path, body) => {
      const res = await fetch(base + path, { method, headers:{ 'Content-Type':'application/json', ...(cookie ? { Cookie:cookie } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) });
      return { status:res.status, body:await res.json().catch(() => ({})), res };
    };
    const sent = await call('POST', '/auth/otp', { phone:CUSTOMER.phone });
    const verified = await call('POST', '/auth/verify', { phone:CUSTOMER.phone, code:sent.body.testCode });
    cookie = verified.res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  });
  afterAll(async () => { await Promise.all(servers.map(s => new Promise(resolve => s.close(resolve)))); });

  it('shows the charge for a PIN code, then charges exactly that, and books that courier', async () => {
    const preview = await call('POST', '/orders/quote', { items:[{ id:cheap, qty:1 }], pincode:'600001' });
    expect(preview.status).toBe(200);
    expect(preview.body).toEqual({ subtotal:300, shipping:62, total:362, free:false, courier:'Xpressbees', days:5, etd:'Dec 29' });

    const placed = await call('POST', '/orders', { items:[{ id:cheap, qty:1 }], customer:CUSTOMER });
    expect(placed.status).toBe(201);
    expect(placed.body).toMatchObject({ subtotal:300, shipping:62, total:362 });
    const order = await repo.getOrder(db, placed.body.ref);
    expect(order).toMatchObject({ shipping:62, total:362, parcel:{ box:'Small', weightG:120, courierId:11, courier:'Xpressbees' } });

    // paid: the booking asks for the courier that was priced, with the priced box
    await db.query("UPDATE orders SET status = 'paid', paid_at = now() WHERE order_ref = $1", [order.ref]);
    const shipping = createShippingService({ db, shiprocket:sr, log:quiet });
    const booked = await shipping.book(order.ref, { id:null, name:'Test Admin' });
    expect(sr.awbCourier.at(-1)).toBe(11);
    expect(booked.courier).toBe('Xpressbees');
  });

  it('falls back to Shiprocket\'s own pick when the priced courier refuses at booking', async () => {
    const placed = await call('POST', '/orders', { items:[{ id:cheap, qty:2 }], customer:CUSTOMER });
    await db.query("UPDATE orders SET status = 'paid', paid_at = now() WHERE order_ref = $1", [placed.body.ref]);
    sr.refuseCourier = true;
    const shipping = createShippingService({ db, shiprocket:sr, log:quiet });
    const booked = await shipping.book(placed.body.ref, { id:null, name:'Test Admin' });
    expect(sr.awbCourier.slice(-2)).toEqual([11, null]);
    expect(booked.deliveryStep).toBe('shipped');
    sr.refuseCourier = false;
  });

  it('places no order where no courier delivers, or while Shiprocket cannot be asked; ₹999+ is free', async () => {
    const away = await call('POST', '/orders', { items:[{ id:cheap, qty:1 }], customer:{ ...CUSTOMER, pincode:'799999' } });
    expect(away.status).toBe(400);
    expect(away.body.code).toBe('not_serviceable');
    expect(away.body.error).toMatch(/cannot deliver to PIN code 799999/);

    sr.down = true;
    const down = await call('POST', '/orders/quote', { items:[{ id:cheap, qty:1 }], pincode:'560001' });
    expect(down.status).toBe(503);
    sr.down = false;

    const free = await call('POST', '/orders', { items:[{ id:dear, qty:1 }], customer:{ ...CUSTOMER, pincode:'110001' } });
    expect(free.status).toBe(201);
    expect(free.body).toMatchObject({ subtotal:1200, shipping:0, total:1200 });
  });

  it('offers cash on delivery at its own charge, confirms it without a payment, and a cancel gives the stock back', async () => {
    await db.query('UPDATE products SET track_stock = true, stock = 50 WHERE slug = $1', [cheap]);
    const placed = await call('POST', '/orders', { items:[{ id:cheap, qty:2 }], customer:CUSTOMER });
    expect(placed.status).toBe(201);
    // online: Xpressbees ₹62; cash on delivery: Delhivery 72.4 + 40 -> ₹113 (₹51 more)
    expect(placed.body).toMatchObject({ subtotal:600, shipping:62, total:662, cod:{ available:true, shipping:113, total:713, extra:51 } });

    const chosen = await call('POST', `/orders/${placed.body.ref}/cod`, {});
    expect(chosen.status).toBe(200);
    expect(chosen.body).toMatchObject({ ref:placed.body.ref, status:'cod', subtotal:600, shipping:113, total:713 });
    // a second tap: the same answer
    expect((await call('POST', `/orders/${placed.body.ref}/cod`, {})).body.status).toBe('cod');
    const order = await repo.getOrder(db, placed.body.ref);
    expect(order).toMatchObject({ status:'cod', cod:true, paidAt:null, stockTaken:true, shipping:113, total:713, parcel:{ courierId:10, cod:true, codCharge:40 } });
    expect(order.events.map(e => e.type)).toEqual(['placed', 'cod_confirmed']);
    expect((await db.one('SELECT stock FROM products WHERE slug = $1', [cheap])).stock).toBe(48);

    // My Orders: confirmed, nothing paid yet, the amount to pay on delivery
    const mine = (await call('GET', `/me/orders/${placed.body.ref}`)).body.order;
    expect(mine).toMatchObject({ status:'cod', cod:true, canCancel:true, payment:{ method:'cod', amount:null, due:713 } });
    expect(mine.timeline.map(t => t.step)).toEqual(['placed', 'paid']);

    // cancelled before it ships: the units come back, and there is nothing to refund
    const cancelled = await call('POST', `/me/orders/${placed.body.ref}/cancel`, { reason:'Changed my mind' });
    expect(cancelled.body.order.status).toBe('cancelled');
    expect((await db.one('SELECT stock FROM products WHERE slug = $1', [cheap])).stock).toBe(50);
    expect((await repo.getOrder(db, placed.body.ref)).events.at(-1)).toMatchObject({ type:'cancelled', detail:{ refundDue:false } });
    await db.query('UPDATE products SET track_stock = false WHERE slug = $1', [cheap]);
  });

  it('says why cash on delivery is not offered, and refuses it then', async () => {
    const big = await call('POST', '/orders', { items:[{ id:dear, qty:2 }], customer:{ ...CUSTOMER, pincode:'110001' } });
    expect(big.body.cod).toEqual({ available:false, reason:'Cash on delivery is available for orders up to ₹1,500. Please pay online.' });
    const refused = await call('POST', `/orders/${big.body.ref}/cod`, {});
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('cod_limit');
    expect((await repo.getOrder(db, big.body.ref)).status).toBe('awaiting_payment');

    const far = await call('POST', '/orders', { items:[{ id:cheap, qty:1 }], customer:{ ...CUSTOMER, pincode:'560001' } });
    expect(far.body).toMatchObject({ shipping:80, cod:{ available:false, reason:expect.stringMatching(/not available for PIN code 560001/) } });
  });
});

describe('the whole way, by itself (SHIPROCKET_AUTO=true, live payments)', () => {
  let call, cookie, sr, cashfree, mailed;
  const buyer = { ...CUSTOMER, phone:'9876500001', email:'second@example.com' };   // its own login (the codes have a cooldown)
  const servers = [];

  beforeAll(async () => {
    sr = fakeShiprocket();
    // a live Cashfree whose payment the test reports
    cashfree = {
      mode:'live', payments:[],
      createOrder:async args => ({ cf_order_id:1, order_id:args.orderId, order_status:'ACTIVE', payment_session_id:`session_${args.orderId}` }),
      orderPayments:async () => cashfree.payments, terminateOrder:async () => ({}), validWebhook:() => true
    };
    mailed = [];
    const mailer = { isReady:true, notifyTo:'team@tranzlife.test', siteUrl:'https://tranzlife.in', from:'shop@tranzlife.test', host:'smtp.test', port:465,
      notify:async m => { mailed.push(m); return true; }, send:async m => { mailed.push(m); return true; }, verify:async () => true, close(){} };
    const config = { ...loadConfig({ SHIPROCKET_EMAIL:'ship@test.dev', SHIPROCKET_PASSWORD:'secret-pass-123', SHIPROCKET_AUTO:'true' }),
      staticDir:'', siteUrl:'https://tranzlife.in', gateways:['cashfree'] };
    const app = createApp({ db, config, shiprocket:sr, cashfree, mailer, codes:createTestCodes({ db }), log:quiet });
    const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    servers.push(server);
    const base = `http://127.0.0.1:${server.address().port}/api`;
    call = async (method, path, body) => {
      const res = await fetch(base + path, { method, headers:{ 'Content-Type':'application/json', ...(cookie ? { Cookie:cookie } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) });
      return { status:res.status, body:await res.json().catch(() => ({})), res };
    };
    const sent = await call('POST', '/auth/otp', { phone:buyer.phone });
    const verified = await call('POST', '/auth/verify', { phone:buyer.phone, code:sent.body.testCode });
    cookie = verified.res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  });
  afterAll(async () => { await Promise.all(servers.map(s => new Promise(resolve => s.close(resolve)))); });

  it('charges the PIN code\'s delivery, and once paid, books that courier and emails the team the label', async () => {
    const placed = await call('POST', '/orders', { items:[{ id:cheap, qty:1 }], customer:buyer });
    expect(placed.status).toBe(201);
    expect(placed.body).toMatchObject({ subtotal:300, shipping:62, total:362 });
    const ref = placed.body.ref;
    const before = sr.awbCourier.length;

    // Cashfree reports the full amount, delivery included
    cashfree.payments = [{ cf_payment_id:91, payment_status:'SUCCESS', payment_amount:362, payment_currency:'INR', payment_group:'upi', payment_method:{ upi:{} } }];
    expect((await call('POST', `/orders/${ref}/check`, {})).body.status).toBe('paid');

    // the booking runs after the payment's answer: wait for it
    let order;
    for (let i = 0; i < 50; i++){
      order = await repo.getOrder(db, ref);
      if (order.deliveryStep === 'shipped') break;
      await new Promise(r => setTimeout(r, 20));
    }
    expect(order.deliveryStep).toBe('shipped');
    expect(order.courier).toBe('Xpressbees');
    expect(sr.awbCourier.slice(before)).toEqual([11]);
    await new Promise(r => setTimeout(r, 30));
    expect(mailed.map(m => m.subject)).toEqual(expect.arrayContaining([`[Pack now · Primary] #${ref} · Xpressbees · AWB ${order.trackingNo}`]));
  });

  it('cash on delivery: confirmed, booked as COD for the whole total, and paid when the courier delivers it', async () => {
    const placed = await call('POST', '/orders', { items:[{ id:cheap, qty:1 }], customer:buyer });
    const ref = placed.body.ref;
    expect(placed.body.cod).toMatchObject({ available:true, shipping:113, total:413 });
    mailed.length = 0;
    expect((await call('POST', `/orders/${ref}/cod`, {})).body).toMatchObject({ status:'cod', total:413 });

    let order;
    for (let i = 0; i < 50; i++){
      order = await repo.getOrder(db, ref);
      if (order.deliveryStep === 'shipped') break;
      await new Promise(r => setTimeout(r, 20));
    }
    expect(order).toMatchObject({ status:'cod', deliveryStep:'shipped', courier:'Delhivery' });
    // the courier collects everything: products + delivery
    expect(sr.created.at(-1)).toMatchObject({ order_id:ref, payment_method:'COD', sub_total:413, shipping_charges:0 });
    expect(sr.awbCourier.at(-1)).toBe(10);

    await new Promise(r => setTimeout(r, 30));
    const confirm = mailed.find(m => m.to === buyer.email && /is confirmed/.test(m.subject));
    expect(confirm.text).toContain('To pay on delivery: ₹413');
    expect(confirm.text).toContain('Please keep ₹413 ready');
    expect(mailed.map(m => m.subject)).toEqual(expect.arrayContaining([
      `[New COD order] #${ref} · ₹413 to collect · ${buyer.name}`, `[Pack now · Primary] #${ref} · Delhivery · AWB ${order.trackingNo}`
    ]));
    expect(mailed.find(m => m.subject.startsWith('[Pack now')).text).toContain('the courier collects ₹413');

    // Shiprocket: delivered -> paid (cash collected)
    sr.validWebhook = () => true;
    const hook = await call('POST', '/webhooks/courier', { awb:order.trackingNo, current_status:'DELIVERED' });
    expect(hook.status).toBe(200);
    const done = await repo.getOrder(db, ref);
    expect(done).toMatchObject({ status:'paid', cod:true, deliveryStep:'delivered' });
    expect(done.paidAt).toBeTruthy();
    expect(done.events.at(-1)).toMatchObject({ type:'paid', detail:{ via:'cod', amount:413, by:'Shiprocket' } });
    expect((await call('GET', `/me/orders/${ref}`)).body.order.payment).toMatchObject({ method:'cod', amount:413, due:null });
  });
});
