// Shipping a paid order through Shiprocket, from booking to delivery:
//   book      the admin's "Book courier" button, or by itself every few minutes (SHIPROCKET_AUTO=true):
//             Shiprocket order -> courier + AWB (the order becomes "shipped", the customer is emailed) -> pickup -> label
//   label     the label PDF to print and stick on the parcel
//   webhook   Shiprocket reports each status: out for delivery, delivered, or RTO (returned to us); the order follows,
//             only forward, and the customer is emailed as when staff do it by hand
// Every step is in the order's history. A booking that fails keeps its reason on the order (the admin page shows it)
// and can be tried again; nothing here ever changes the payment. Staff can still ship by hand with the "Ship…" form.
import { orderDeliveryEmail } from '../../lib/email-templates.js';
import { badRequest, conflict, notFound, unauthorized } from '../../lib/errors.js';
import { REF_PATTERN } from '../../lib/shared.js';
import * as repo from '../orders/orders.repo.js';
import { adminView } from '../orders/orders.views.js';

const STEPS = ['packed', 'shipped', 'out_for_delivery', 'delivered'];
const RETRY_MS = 30 * 60e3;   // the automatic booking tries a failed order again after this long
const AUTO_DAYS = 7;          // and only orders paid within this many days
const BY = { name:'Shiprocket' };

// Shiprocket's status text -> our delivery step (anything else, like PICKED UP or IN TRANSIT, is only recorded)
function stepFor(status){
  const s = String(status || '').toUpperCase().replace(/[_-]+/g, ' ').trim();
  if (s === 'DELIVERED') return 'delivered';
  if (s === 'OUT FOR DELIVERY') return 'out_for_delivery';
  if (s.startsWith('RTO')) return 'returned';
  return null;
}

function istDate(d){
  const t = new Date(new Date(d).getTime() + 5.5 * 3600e3).toISOString();
  return `${t.slice(0, 10)} ${t.slice(11, 16)}`;
}

function createShippingService({ db, shiprocket = null, settings = {}, mailer = null, log = console }){
  const { pickupLocation = 'Primary', box = { length:20, breadth:15, height:10 } } = settings;
  const enabled = !!shiprocket;

  async function find(ref){
    const order = REF_PATTERN.test(ref || '') ? await repo.getOrder(db, ref) : null;
    if (!order) throw notFound('We could not find that order.');
    return order;
  }
  async function mail(ref, build){
    if (!mailer?.isReady) return;
    try { await mailer.notify(build(await find(ref))); }
    catch(err){ log.error(`[smtp] ${ref}: ${err.message}`); }
  }
  const row = ref => db.one('SELECT * FROM orders WHERE order_ref = $1', [ref]);

  // the order as Shiprocket wants it. A re-shipment after a failed delivery needs a new Shiprocket order id.
  async function shiprocketOrder(order, attempt){
    const { grams } = await db.one(
      `SELECT coalesce(sum(p.weight_g * oi.qty), 250)::int AS grams FROM order_items oi
       JOIN products p ON p.id = oi.product_id JOIN orders o ON o.id = oi.order_id WHERE o.order_ref = $1`, [order.ref]);
    const [first, ...rest] = order.customer.name.trim().split(/\s+/);
    return {
      order_id:attempt > 1 ? `${order.ref}-${attempt}` : order.ref,
      order_date:istDate(order.paidAt || order.createdAt),
      pickup_location:pickupLocation,
      billing_customer_name:first, billing_last_name:rest.join(' '),
      billing_address:order.customer.address, billing_city:order.customer.city, billing_state:order.customer.state,
      billing_pincode:order.customer.pincode, billing_country:'India',
      billing_email:order.customer.email, billing_phone:order.customer.phone,
      shipping_is_billing:true,
      order_items:order.items.map(i => ({ name:i.name, sku:i.id, units:i.qty, selling_price:i.price })),
      payment_method:'Prepaid',
      shipping_charges:order.shipping, sub_total:order.subtotal,
      length:box.length, breadth:box.breadth, height:box.height, weight:Math.max(grams, 50) / 1000
    };
  }

  // books the courier for a paid order that has not shipped (or whose delivery failed). Safe to call again: each step
  // that already happened (Shiprocket order, AWB) is kept and skipped. by: the admin, or null when it runs by itself.
  async function book(ref, by = null){
    if (!enabled) throw conflict('off', 'Shiprocket is not set up. Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in backend/.env.');
    const order = await find(ref);
    if (order.status !== 'paid') throw conflict('state', 'Only paid orders can be shipped.');
    const reship = order.deliveryStep === 'returned';
    if (![null, 'packed', 'returned'].includes(order.deliveryStep)) throw conflict('state', 'This order has already shipped.');
    let r = await row(ref);
    await db.query('UPDATE orders SET shipment_tried_at = now() WHERE order_ref = $1', [ref]);
    try {
      if (reship && r.shiprocket_shipment_id) {
        // the old shipment is finished: start a new one
        await db.query('UPDATE orders SET shiprocket_order_id = NULL, shiprocket_shipment_id = NULL, shipping_label_url = NULL WHERE order_ref = $1', [ref]);
        r = await row(ref);
      }
      if (!r.shiprocket_shipment_id) {
        const shipped = order.events.filter(e => e.type === 'shipped').length;
        const made = await shiprocket.createOrder(await shiprocketOrder(order, shipped + 1));
        if (!made.shipment_id) throw new Error(`Shiprocket did not create the shipment: ${made.message || made.status || 'no details'}`);
        await db.query('UPDATE orders SET shiprocket_order_id = $2, shiprocket_shipment_id = $3 WHERE order_ref = $1',
          [ref, String(made.order_id), String(made.shipment_id)]);
        r = await row(ref);
      }
      const { awb, courier } = await shiprocket.assignAwb(r.shiprocket_shipment_id);
      await db.tx(async t => {
        await repo.saveShipment(t, ref, { courier, trackingNo:awb });
        await t.query('UPDATE orders SET shipment_error = NULL WHERE order_ref = $1', [ref]);
        await repo.addEvent(t, ref, 'shipped', { courier, trackingNo:awb, via:'shiprocket', ...(reship ? { reshipped:true } : {}), by:(by || BY).name }, by?.id ?? null);
      });
      log.info(`[shipping] ${ref}: booked with ${courier}, AWB ${awb}${by ? ` (${by.name})` : ''}`);
      await mail(ref, o => orderDeliveryEmail({ order:o, step:'shipped', courier, trackingNo:awb, siteUrl:mailer.siteUrl }));
      // the pickup and the label: a failure here does not undo the booking (the admin page can fetch the label again)
      try { await shiprocket.generatePickup(r.shiprocket_shipment_id); }
      catch(err){ log.error(`[shipping] ${ref}: pickup not booked: ${err.message}`); }
      try { await saveLabel(ref, r.shiprocket_shipment_id); }
      catch(err){ log.error(`[shipping] ${ref}: label not made: ${err.message}`); }
    } catch(err){
      log.error(`[shipping] ${ref}: ${err.message}`);
      await db.query('UPDATE orders SET shipment_error = $2 WHERE order_ref = $1', [ref, String(err.message).slice(0, 300)]);
      throw badRequest(err.message);
    }
    return { ...adminView(await find(ref)), courierBooking:true };
  }

  async function saveLabel(ref, shipmentId){
    const url = await shiprocket.generateLabel(shipmentId);
    await db.query('UPDATE orders SET shipping_label_url = $2 WHERE order_ref = $1', [ref, url]);
    return url;
  }

  // the label's PDF link (made now if it was not made at booking)
  async function label(ref){
    if (!enabled) throw conflict('off', 'Shiprocket is not set up.');
    await find(ref);
    const r = await row(ref);
    if (!r.shiprocket_shipment_id || !r.tracking_no) throw conflict('state', 'Book the courier first.');
    try { return { url:r.shipping_label_url || await saveLabel(ref, r.shiprocket_shipment_id) }; }
    catch(err){ throw badRequest(err.message); }
  }

  // SHIPROCKET_AUTO: books every recent paid order that has not shipped, a few at a time (server.js runs it on a timer)
  async function autoBook(limit = 10){
    if (!enabled) return 0;
    const rows = await db.query(
      `SELECT order_ref FROM orders
       WHERE status = 'paid' AND (delivery_step IS NULL OR delivery_step = 'packed')
         AND paid_at > now() - make_interval(days => $1)
         AND (shipment_tried_at IS NULL OR shipment_tried_at < now() - make_interval(secs => $2))
       ORDER BY paid_at LIMIT $3`, [AUTO_DAYS, RETRY_MS / 1000, limit]);
    let booked = 0;
    for (const { order_ref } of rows){
      try { await book(order_ref); booked++; } catch { /* logged and kept on the order by book() */ }
    }
    return booked;
  }

  // Shiprocket's status webhook: { awb, current_status, order_id, … } with our token in x-api-key
  async function handleWebhook(body, headers){
    if (!enabled || !shiprocket.validWebhook(headers)) throw unauthorized('Not a Shiprocket webhook.');
    const awb = String(body?.awb ?? '').trim().toUpperCase();
    const status = String(body?.current_status ?? body?.shipment_status ?? '').trim();
    if (!awb || !status) return { ok:true, ignored:'no awb or status' };
    const r = await db.one("SELECT order_ref FROM orders WHERE tracking_no = $1 AND status = 'paid' ORDER BY paid_at DESC LIMIT 1", [awb]);
    if (!r) return { ok:true, ignored:'unknown awb' };
    const ref = r.order_ref;
    const order = await find(ref);
    const step = stepFor(status);
    const last = order.events.at(-1);
    if (!step) {
      // a status worth seeing in the history (PICKED UP, IN TRANSIT…), once each
      if (!(last?.type === 'courier_update' && last.detail?.status === status)) {
        await repo.addEvent(db, ref, 'courier_update', { status, awb, by:BY.name });
      }
      return { ok:true };
    }
    if (step === 'returned') {
      if (!['shipped', 'out_for_delivery'].includes(order.deliveryStep)) return { ok:true };
      const reason = `Courier: ${status}`;
      await db.tx(async t => {
        await repo.markDeliveryFailed(t, ref, reason);
        await repo.addEvent(t, ref, 'delivery_failed', { reason, by:BY.name });
      });
      log.info(`[shipping] ${ref}: ${status}`);
      await mail(ref, o => orderDeliveryEmail({ order:o, step:'returned', reason, siteUrl:mailer.siteUrl }));
      return { ok:true };
    }
    // forward only, and never out of a failed delivery (staff decide that)
    if (order.deliveryStep === 'returned' || STEPS.indexOf(step) <= STEPS.indexOf(order.deliveryStep)) return { ok:true };
    await db.tx(async t => {
      await repo.saveDeliveryStep(t, ref, step);
      await repo.addEvent(t, ref, step, { by:BY.name, status });
    });
    log.info(`[shipping] ${ref}: ${step.replace(/_/g, ' ')}`);
    await mail(ref, o => orderDeliveryEmail({ order:o, step, siteUrl:mailer.siteUrl }));
    return { ok:true };
  }

  return { enabled, book, label, autoBook, handleWebhook };
}

export { createShippingService, stepFor };
