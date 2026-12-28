// Shipping through Shiprocket, on an in-memory database with a fake Shiprocket: booking a paid order, the label,
// the status webhook moving it forward (and RTO marking a failed delivery), and the automatic booking (at payment, and
// the timer's retries) with the team's emails.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDb } from '../../db/index.js';
import { migrate } from '../../db/migrate.js';
import * as repo from '../orders/orders.repo.js';
import { addBuiltInProducts } from '../products/products.service.js';
import { createShippingService, stepFor } from './shipping.service.js';

const quiet = { info(){}, warn(){}, error(){}, log(){} };
const TOKEN = 'test-webhook-token-123456';
const admin = { id:null, name:'Test Admin' };
let db, n = 0, shipments = 7000;

function fakeShiprocket(){
  const f = { orders:[], pickups:[], failAwb:false };
  return Object.assign(f, {
    createOrder:async body => { f.orders.push(body); return { order_id:9000 + f.orders.length, shipment_id:++shipments, status:'NEW' }; },
    assignAwb:async id => {
      if (f.failAwb) throw new Error('Shiprocket could not assign a courier: wallet is low');
      return { awb:`AWB${id}`, courier:'Delhivery Surface' };
    },
    generatePickup:async id => { f.pickups.push(id); return {}; },
    generateLabel:async id => `https://labels.test/${id}.pdf`,
    validWebhook:h => h['x-api-key'] === TOKEN
  });
}

// a paid order of one Liver Booster
async function paidOrder(){
  const d = '23456789', i = n++;
  const ref = `TL-261222-SHPBK${d[Math.floor(i / 8) % 8]}${d[i % 8]}2`;
  await repo.insertOrder(db, {
    ref, customerId:null,
    customer:{ name:'Asha Kumar', phone:'9876543210', email:'asha@example.com', address:'12 Test Street', city:'Chennai', state:'Tamil Nadu', pincode:'600001' },
    priced:{ items:[{ id:'liver', name:'TranzLife Liver Booster', price:1599, qty:2 }], subtotal:3198, shipping:0, total:3198, currency:'INR' },
    upiId:null, razorpayOrderId:null
  });
  await db.query("UPDATE orders SET status = 'paid', paid_at = now() WHERE order_ref = $1", [ref]);
  return ref;
}

beforeAll(async () => {
  db = await connectDb({ log:quiet });
  await migrate(db, quiet);
  await addBuiltInProducts(db);
});
afterAll(async () => { await db?.close(); });

describe('Shiprocket status text', () => {
  it('maps to our delivery steps', () => {
    expect(stepFor('DELIVERED')).toBe('delivered');
    expect(stepFor('Out For Delivery')).toBe('out_for_delivery');
    expect(stepFor('RTO INITIATED')).toBe('returned');
    expect(stepFor('IN TRANSIT')).toBe(null);
  });
});

describe('booking a courier', () => {
  it('books, ships with the AWB, makes the label, then follows the webhook to delivered', async () => {
    const sr = fakeShiprocket();
    const shipping = createShippingService({ db, shiprocket:sr, log:quiet });
    const ref = await paidOrder();

    const view = await shipping.book(ref, admin);
    expect(view.deliveryStep).toBe('shipped');
    expect(view.courier).toBe('Delhivery Surface');
    expect(view.trackingNo).toBe('AWB7001');
    expect(view.shipment).toMatchObject({ booked:true, label:true, error:null });
    expect(sr.orders[0]).toMatchObject({ order_id:ref, payment_method:'Prepaid', weight:0.5, billing_customer_name:'Asha', billing_last_name:'Kumar' });
    expect(sr.pickups).toEqual(['7001']);
    expect(await shipping.label(ref)).toEqual({ url:'https://labels.test/7001.pdf' });

    // a wrong token is refused; unknown AWBs and in-between statuses change nothing
    await expect(shipping.handleWebhook({ awb:'AWB7001', current_status:'DELIVERED' }, { 'x-api-key':'nope' })).rejects.toThrow();
    await shipping.handleWebhook({ awb:'NOPE', current_status:'DELIVERED' }, { 'x-api-key':TOKEN });
    await shipping.handleWebhook({ awb:'AWB7001', current_status:'IN TRANSIT' }, { 'x-api-key':TOKEN });
    expect((await repo.getOrder(db, ref)).deliveryStep).toBe('shipped');

    await shipping.handleWebhook({ awb:'AWB7001', current_status:'OUT FOR DELIVERY' }, { 'x-api-key':TOKEN });
    await shipping.handleWebhook({ awb:'AWB7001', current_status:'DELIVERED' }, { 'x-api-key':TOKEN });
    // a late, older status does not move it back
    await shipping.handleWebhook({ awb:'AWB7001', current_status:'OUT FOR DELIVERY' }, { 'x-api-key':TOKEN });
    const done = await repo.getOrder(db, ref);
    expect(done.deliveryStep).toBe('delivered');
    expect(done.deliveredAt).toBeTruthy();
    await expect(shipping.book(ref, admin)).rejects.toThrow(/already shipped/);
  });

  it('marks an RTO as a failed delivery, and books a new shipment the second time', async () => {
    const sr = fakeShiprocket();
    const shipping = createShippingService({ db, shiprocket:sr, log:quiet });
    const ref = await paidOrder();
    await shipping.book(ref, admin);
    await shipping.handleWebhook({ awb:'AWB7002', current_status:'RTO INITIATED' }, { 'x-api-key':TOKEN });
    expect((await repo.getOrder(db, ref)).deliveryStep).toBe('returned');
    const again = await shipping.book(ref, admin);
    expect(again.deliveryStep).toBe('shipped');
    expect(sr.orders[1].order_id).toBe(`${ref}-2`);
  });

  it('keeps the reason when it fails, and the automatic booking retries later', async () => {
    const sr = fakeShiprocket();
    sr.failAwb = true;
    const shipping = createShippingService({ db, shiprocket:sr, settings:{ auto:true }, livePayments:true, log:quiet });
    const ref = await paidOrder();
    await expect(shipping.book(ref, admin)).rejects.toThrow(/wallet is low/);
    const failed = await repo.getOrder(db, ref);
    expect(failed.deliveryStep).toBe(null);
    expect(failed.shipment).toMatchObject({ booked:true, error:expect.stringMatching(/wallet/) });
    // just tried: the timer leaves it alone for 30 minutes
    await db.query("UPDATE orders SET shipment_tried_at = now() WHERE status = 'paid'");
    expect(await shipping.autoBook()).toBe(0);
    sr.failAwb = false;
    await db.query("UPDATE orders SET shipment_tried_at = now() - interval '1 hour' WHERE order_ref = $1", [ref]);
    expect(await shipping.autoBook()).toBe(1);
    expect(sr.orders).toHaveLength(1); // the Shiprocket order made the first time is reused
    expect((await repo.getOrder(db, ref)).trackingNo).toBe('AWB7004');
  });
});

describe('the Shipments page', () => {
  const settings = { email:'shipping@example.com', password:'secret-pass', pickups:['Primary'], webhookToken:TOKEN, auto:false, box:{ length:20, breadth:15, height:10 } };

  it('lists each stage with its count, and shows the set-up without the password', async () => {
    const sr = fakeShiprocket();
    const shipping = createShippingService({ db, shiprocket:sr, settings, log:quiet });
    const waiting = await paidOrder();
    const failing = await paidOrder();
    sr.failAwb = true;
    await expect(shipping.book(failing, admin)).rejects.toThrow(/wallet is low/);

    const ready = await shipping.overview({});
    expect(ready.tab).toBe('ready_to_ship');
    expect(ready.orders.map(o => o.ref)).toEqual(expect.arrayContaining([waiting, failing]));
    expect(ready.orders.every(o => o.courierBooking)).toBe(true);
    expect(ready.setup).toEqual({ enabled:true, apiUser:'shipping@example.com', pickups:['Primary'], auto:false, autoPaused:false, webhook:true, box:'20x15x10' });
    expect(JSON.stringify(ready)).not.toContain('secret-pass');
    expect(Object.keys(ready.counts)).toEqual(['ready_to_ship', 'booking_failed', 'shipped', 'delivery_failed', 'delivered']);

    const failed = await shipping.overview({ tab:'booking_failed' });
    expect(failed.orders.map(o => o.ref)).toEqual([failing]);
    expect(failed.counts.booking_failed).toBe(1);
    expect((await shipping.overview({ tab:'ready_to_ship', q:waiting })).orders.map(o => o.ref)).toEqual([waiting]);
    await expect(shipping.overview({ tab:'cancelled' })).rejects.toThrow(/Unknown shipments tab/);
  });

  it('checks the connection: sign-in, the warehouses and the wallet, each on its own', async () => {
    const sr = Object.assign(fakeShiprocket(), {
      pickupLocations:async () => [{ name:'Warehouse', city:'Chennai', pincode:'600001', phoneVerified:true }],
      walletBalance:async () => { throw new Error('Shiprocket GET /account/details/wallet-balance failed (500): no details'); }
    });
    const shipping = createShippingService({ db, shiprocket:sr, settings, log:quiet });
    const res = await shipping.check();
    expect(res.login).toEqual({ ok:true });
    // SHIPROCKET_PICKUP_LOCATIONS names "Primary", which Shiprocket does not have
    expect(res.pickups).toEqual({ list:[{ name:'Warehouse', city:'Chennai', pincode:'600001', phoneVerified:true, used:false }], missing:['Primary'] });
    const all = await createShippingService({ db, shiprocket:sr, settings:{ ...settings, pickups:null }, log:quiet }).check();
    expect(all.pickups).toEqual({ list:[{ name:'Warehouse', city:'Chennai', pincode:'600001', phoneVerified:true, used:true }], missing:[] });
    expect(res.wallet).toMatchObject({ ok:false, error:expect.stringMatching(/500/) });

    sr.pickupLocations = async () => { throw new Error('Shiprocket refused the sign-in (401) on /auth/login.'); };
    const refused = await shipping.check();
    expect(refused.login).toMatchObject({ ok:false, error:expect.stringMatching(/401/) });
    expect(refused.wallet).toBeUndefined();

    const off = createShippingService({ db, log:quiet });
    expect(await off.check()).toEqual({ enabled:false });
    expect((await off.overview({})).setup).toMatchObject({ enabled:false, apiUser:null, webhook:false });
  });
});

// a mailer that keeps what it was asked to send
function fakeMailer(){
  const sent = [];
  return { sent, isReady:true, notifyTo:'team@tranzlife.test', siteUrl:'https://tranzlife.in', notify:async m => { sent.push(m); return true; } };
}

describe('automatic booking (SHIPROCKET_AUTO=true)', () => {
  it('books an order the moment it is paid, and emails the team the label to pack', async () => {
    const sr = fakeShiprocket();
    const mailer = fakeMailer();
    const shipping = createShippingService({ db, shiprocket:sr, settings:{ auto:true }, livePayments:true, mailer, log:quiet });
    const ref = await paidOrder();
    expect(await shipping.afterPaid(ref)).toBe(true);
    const order = await repo.getOrder(db, ref);
    expect(order.deliveryStep).toBe('shipped');
    expect(order.events.at(-1)).toMatchObject({ type:'shipped', detail:{ via:'shiprocket', by:'Shiprocket' } });
    const team = mailer.sent.find(m => m.to === 'team@tranzlife.test');
    // the warehouse that packs it: the one SHIPROCKET_PICKUP_LOCATIONS names (no rates here)
    expect(team.subject).toBe(`[Pack now · Primary] #${ref} · Delhivery Surface · AWB ${order.trackingNo}`);
    expect(team.text).toContain('Ships from: Primary');
    expect(team.html).toContain(`https://labels.test/`);
    expect(team.text).toContain('https://tranzlife.in/admin#/shipments');
    // the customer's "shipped" email went too
    expect(mailer.sent.some(m => m.to === 'asha@example.com')).toBe(true);
    // paid again (a duplicate webhook): nothing more happens
    expect(await shipping.afterPaid(ref)).toBe(false);
    expect(sr.orders).toHaveLength(1);
  });

  it('tells the team once when it fails, and books it on a later try', async () => {
    const sr = fakeShiprocket();
    sr.failAwb = true;
    const mailer = fakeMailer();
    const shipping = createShippingService({ db, shiprocket:sr, settings:{ auto:true }, livePayments:true, mailer, log:quiet });
    const ref = await paidOrder();
    expect(await shipping.afterPaid(ref)).toBe(false);
    const alert = mailer.sent.filter(m => m.subject.startsWith('[Courier not booked]'));
    expect(alert).toHaveLength(1);
    expect(alert[0].subject).toBe(`[Courier not booked] #${ref}: action needed`);
    expect(alert[0].text).toContain('wallet is low');
    // the timer's retry fails the same way: no second email
    expect(await shipping.afterPaid(ref)).toBe(false);
    expect(mailer.sent.filter(m => m.subject.startsWith('[Courier not booked]'))).toHaveLength(1);
    // the wallet is topped up: the next try books it
    sr.failAwb = false;
    expect(await shipping.afterPaid(ref)).toBe(true);
    expect(mailer.sent.at(-1).subject).toMatch(/^\[Pack now · Primary\]/);
    expect((await repo.getOrder(db, ref)).shipment).toMatchObject({ error:null });
  });

  it('is paused while payments are in test mode: nothing is booked by itself', async () => {
    const sr = fakeShiprocket();
    const shipping = createShippingService({ db, shiprocket:sr, settings:{ auto:true }, livePayments:false, log:quiet });
    const ref = await paidOrder();
    expect(await shipping.afterPaid(ref)).toBe(false);
    expect(await shipping.autoBook()).toBe(0);
    expect(sr.orders).toHaveLength(0);
    expect((await shipping.overview({})).setup).toMatchObject({ auto:false, autoPaused:true });
    // staff can still book it
    expect((await shipping.book(ref, admin)).deliveryStep).toBe('shipped');
  });

  it('books an order only once when two bookings start together', async () => {
    const sr = fakeShiprocket();
    const createOrder = sr.createOrder;
    sr.createOrder = async body => { await new Promise(r => setTimeout(r, 30)); return createOrder(body); };
    const shipping = createShippingService({ db, shiprocket:sr, settings:{ auto:true }, livePayments:true, log:quiet });
    const ref = await paidOrder();
    // the payment's booking and a staff click at the same moment: whichever starts first books it, the other stands back
    const [auto, staff] = await Promise.allSettled([shipping.afterPaid(ref), shipping.book(ref, admin)]);
    expect(auto.value === true || staff.status === 'fulfilled').toBe(true);
    expect(auto.value === true && staff.status === 'fulfilled').toBe(false);
    if (staff.status === 'rejected') expect(staff.reason.code).toBe('busy');
    expect(sr.orders).toHaveLength(1);
    expect((await repo.getOrder(db, ref)).deliveryStep).toBe('shipped');
  });
});
