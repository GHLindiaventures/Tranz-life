// Shipping through Shiprocket, on an in-memory database with a fake Shiprocket: booking a paid order, the label,
// the status webhook moving it forward (and RTO marking a failed delivery), and the automatic booking.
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
  const ref = `TL-261222-SHPBKD${'23456789'[n++]}2`;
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
    const shipping = createShippingService({ db, shiprocket:sr, log:quiet });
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
