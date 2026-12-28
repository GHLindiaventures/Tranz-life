// Shipping a paid order through Shiprocket, from booking to delivery:
//   book      the admin's "Book courier" button, or by itself (SHIPROCKET_AUTO=true, see afterPaid):
//             Shiprocket order -> courier + AWB (the order becomes "shipped", the customer is emailed) -> pickup -> label
//   afterPaid automatic booking: the moment a payment confirms an order (payments.service.js), and again every few
//             minutes for any that failed. The team is emailed the label to print and pack, or, once, why it failed.
//             Only while payments take real money: a test payment never books a real courier (or spends the wallet).
//   label     the label PDF to print and stick on the parcel
//   webhook   Shiprocket reports each status: out for delivery, delivered, or RTO (returned to us); the order follows,
//             only forward, and the customer is emailed as when staff do it by hand. A cash-on-delivery order is
//             paid when it is delivered (the courier collected its total).
//   overview  the admin's Shipments page: the set-up, how many orders wait at each stage, and a page of one stage
//   check     asks Shiprocket now: sign-in, the warehouses (pickup addresses), the wallet (the page's "Check connection")
// Warehouses: each order ships from the one its checkout chose, the nearest to the customer (shipping.rates.js).
// Every step is in the order's history. A booking that fails keeps its reason on the order (the admin page shows it)
// and can be tried again; nothing here ever changes the payment. Staff can still ship by hand with the "Ship…" form.
import { orderDeliveryEmail, shipmentBookedTeamEmail, shipmentFailedTeamEmail } from '../../lib/email-templates.js';
import { badRequest, conflict, notFound, unauthorized } from '../../lib/errors.js';
import { REF_PATTERN } from '../../lib/shared.js';
import * as repo from '../orders/orders.repo.js';
import { adminView } from '../orders/orders.views.js';

const STEPS = ['packed', 'shipped', 'out_for_delivery', 'delivered'];
const RETRY_MS = 30 * 60e3;   // the automatic booking tries a failed order again after this long
const AUTO_DAYS = 7;          // and only orders paid within this many days
const BY = { name:'Shiprocket' };
// the Shipments page's tabs (views of orders.repo.js ADMIN_VIEWS), in the order the page shows them
const SHIP_TABS = ['ready_to_ship', 'booking_failed', 'shipped', 'delivery_failed', 'delivered'];
const PAGE_SIZE = 50;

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

// rates: shipping.rates.js (the warehouses, and the Shipments page lists its boxes). livePayments: a gateway has live
// keys (payments.live)
function createShippingService({ db, shiprocket = null, settings = {}, rates = null, mailer = null, livePayments = false, log = console }){
  const { box = { length:20, breadth:15, height:10 } } = settings;
  const only = settings.pickups?.length ? settings.pickups : null;
  const enabled = !!shiprocket;
  const autoOn = enabled && !!settings.auto && livePayments;
  const autoPaused = enabled && !!settings.auto && !livePayments;
  const busy = new Set();   // orders being booked right now: never two bookings of one order at once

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

  // the order as Shiprocket wants it. A re-shipment after a failed delivery needs a new Shiprocket order id. The box
  // and weight are the ones the checkout priced (order.parcel); older orders use SHIPROCKET_BOX and the products' weights.
  // the warehouse this order ships from -> { name, courierId }. Without the rates (tests): the first one named.
  async function warehouseFor(order){
    if (rates?.pickupFor) return rates.pickupFor(order);
    return { name:order.parcel?.pickup || only?.[0] || 'Primary', courierId:order.parcel?.courierId ?? null };
  }

  async function shiprocketOrder(order, attempt, pickupName){
    const p = order.parcel;
    const grams = p?.weightG || (await db.one(
      `SELECT coalesce(sum(p.weight_g * oi.qty), 250)::int AS grams FROM order_items oi
       JOIN products p ON p.id = oi.product_id JOIN orders o ON o.id = oi.order_id WHERE o.order_ref = $1`, [order.ref])).grams;
    const size = p?.length ? { length:p.length, breadth:p.breadth, height:p.height } : box;
    const [first, ...rest] = order.customer.name.trim().split(/\s+/);
    return {
      order_id:attempt > 1 ? `${order.ref}-${attempt}` : order.ref,
      order_date:istDate(order.paidAt || order.createdAt),
      pickup_location:pickupName,
      billing_customer_name:first, billing_last_name:rest.join(' '),
      billing_address:order.customer.address, billing_city:order.customer.city, billing_state:order.customer.state,
      billing_pincode:order.customer.pincode, billing_country:'India',
      billing_email:order.customer.email, billing_phone:order.customer.phone,
      shipping_is_billing:true,
      order_items:order.items.map(i => ({ name:i.name, sku:i.id, units:i.qty, selling_price:i.price })),
      // cash on delivery: the courier collects sub_total. Shiprocket does not say whether it adds shipping_charges to
      // the amount to collect, so the whole total (products + delivery) is the sub_total and shipping_charges is 0:
      // either way the courier collects exactly order.total
      ...(order.cod
        ? { payment_method:'COD', shipping_charges:0, sub_total:order.total }
        : { payment_method:'Prepaid', shipping_charges:order.shipping, sub_total:order.subtotal }),
      length:size.length, breadth:size.breadth, height:size.height, weight:Math.max(grams, 50) / 1000
    };
  }

  // books the courier for a paid order that has not shipped (or whose delivery failed). Safe to call again: each step
  // that already happened (Shiprocket order, AWB) is kept and skipped. by: the admin, or null when it runs by itself.
  async function book(ref, by = null){
    if (!enabled) throw conflict('off', 'Shiprocket is not set up. Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in backend/.env.');
    if (busy.has(ref)) throw conflict('busy', 'This order is being booked right now. Refresh in a moment.');
    busy.add(ref);
    try { return await bookNow(ref, by); }
    finally { busy.delete(ref); }
  }

  async function bookNow(ref, by){
    const order = await find(ref);
    if (!['paid', 'cod'].includes(order.status)) throw conflict('state', 'Only paid or cash-on-delivery orders can be shipped.');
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
      const from = await warehouseFor(order);
      if (!r.shiprocket_shipment_id) {
        const shipped = order.events.filter(e => e.type === 'shipped').length;
        const made = await shiprocket.createOrder(await shiprocketOrder(order, shipped + 1, from.name));
        if (!made.shipment_id) throw new Error(`Shiprocket did not create the shipment: ${made.message || made.status || 'no details'}`);
        await db.query('UPDATE orders SET shiprocket_order_id = $2, shiprocket_shipment_id = $3 WHERE order_ref = $1',
          [ref, String(made.order_id), String(made.shipment_id)]);
        r = await row(ref);
      }
      const { awb, courier } = await assignCourier(ref, r.shiprocket_shipment_id, from.courierId);
      await db.tx(async t => {
        await repo.saveShipment(t, ref, { courier, trackingNo:awb });
        await t.query('UPDATE orders SET shipment_error = NULL WHERE order_ref = $1', [ref]);
        await repo.addEvent(t, ref, 'shipped', { courier, trackingNo:awb, via:'shiprocket', from:from.name, ...(reship ? { reshipped:true } : {}), by:(by || BY).name }, by?.id ?? null);
      });
      log.info(`[shipping] ${ref}: booked with ${courier}, AWB ${awb}, from ${from.name}${by ? ` (${by.name})` : ''}`);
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

  // the courier the customer's delivery charge was priced with; if it will not take the parcel now, Shiprocket picks
  // one by the account's courier priority (logged; the "shipped" history entry names the courier booked)
  async function assignCourier(ref, shipmentId, courierId){
    if (!courierId) return shiprocket.assignAwb(shipmentId);
    try { return await shiprocket.assignAwb(shipmentId, courierId); }
    catch(err){
      if (err.status === 401) throw err;
      log.warn(`[shipping] ${ref}: the priced courier (${courierId}) was refused (${err.message}); letting Shiprocket pick`);
      return shiprocket.assignAwb(shipmentId);
    }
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

  // the team's inbox (ADMIN_NOTIFY_EMAIL): never throws
  async function teamMail(ref, build){
    if (!mailer?.isReady || !mailer.notifyTo) return;
    try { await mailer.notify(build(await find(ref), mailer.notifyTo)); }
    catch(err){ log.error(`[smtp] ${ref}: ${err.message}`); }
  }

  // books one paid order by itself. Booked: the team gets the label to print and pack. Failed: the team hears why, the
  // first time only (the timer tries again every 30 minutes, staff can press "Book again"). -> booked or not; never throws
  async function autoBookOne(ref){
    let before = null;
    try {
      before = await row(ref);
      await book(ref);
      const r = await row(ref);
      await teamMail(ref, (o, to) => shipmentBookedTeamEmail({ order:o, courier:o.courier, awb:o.trackingNo, labelUrl:r.shipping_label_url || '',
        warehouse:o.events.findLast(e => e.type === 'shipped')?.detail?.from || o.parcel?.pickup || '', to, siteUrl:mailer.siteUrl }));
      return true;
    } catch(err){
      // being booked already, already shipped, no longer paid: nothing went wrong
      if (['busy', 'state', 'not_found'].includes(err.code)) return false;
      if (!before?.shipment_error) await teamMail(ref, (o, to) => shipmentFailedTeamEmail({ order:o, reason:err.message, to, siteUrl:mailer.siteUrl }));
      return false;
    }
  }

  // payments.service.js: this order was just paid (orders.service.js: or confirmed for cash on delivery). With automatic
  // booking on, it goes to the courier now (in the background: the payment's answer does not wait for Shiprocket).
  // -> a promise of whether it was booked (the payment does not wait for it; tests do)
  function afterPaid(ref){
    if (!autoOn) return Promise.resolve(false);
    return autoBookOne(ref).catch(err => { log.error(`[shipping] ${ref}: ${err.message}`); return false; });
  }

  // SHIPROCKET_AUTO: books every recent paid order that has not shipped (the ones whose booking at payment failed,
  // or that were paid while the server was down), a few at a time (server.js runs it every 5 minutes)
  async function autoBook(limit = 10){
    if (!autoOn) return 0;
    const rows = await db.query(
      `SELECT order_ref FROM orders
       WHERE status IN ('paid', 'cod') AND (delivery_step IS NULL OR delivery_step = 'packed')
         AND coalesce(paid_at, created_at) > now() - make_interval(days => $1)
         AND (shipment_tried_at IS NULL OR shipment_tried_at < now() - make_interval(secs => $2))
       ORDER BY coalesce(paid_at, created_at) LIMIT $3`, [AUTO_DAYS, RETRY_MS / 1000, limit]);
    let booked = 0;
    for (const { order_ref } of rows) if (await autoBookOne(order_ref)) booked++;
    return booked;
  }

  // Shiprocket's status webhook: { awb, current_status, order_id, … } with our token in x-api-key
  async function handleWebhook(body, headers){
    if (!enabled || !shiprocket.validWebhook(headers)) throw unauthorized('Not a Shiprocket webhook.');
    const awb = String(body?.awb ?? '').trim().toUpperCase();
    const status = String(body?.current_status ?? body?.shipment_status ?? '').trim();
    if (!awb || !status) return { ok:true, ignored:'no awb or status' };
    const r = await db.one("SELECT order_ref FROM orders WHERE tracking_no = $1 AND status IN ('paid', 'cod') ORDER BY coalesce(paid_at, created_at) DESC LIMIT 1", [awb]);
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
      // cash on delivery: delivered means the courier collected the money
      if (step === 'delivered' && order.status === 'cod') await repo.collectCod(t, ref, BY.name);
    });
    log.info(`[shipping] ${ref}: ${step.replace(/_/g, ' ')}`);
    await mail(ref, o => orderDeliveryEmail({ order:o, step, siteUrl:mailer.siteUrl }));
    return { ok:true };
  }

  // the Shipments page: how shipping is set up, how many orders are at each stage, and one page of a stage's orders
  async function overview(query = {}){
    const tab = String(query.tab || 'ready_to_ship');
    if (!SHIP_TABS.includes(tab)) throw badRequest('Unknown shipments tab.');
    const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
    const q = String(query.q ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const { orders, total } = await repo.searchOrders(db, { view:tab, q, from:'', to:'' }, { limit:PAGE_SIZE, offset:(page - 1) * PAGE_SIZE });
    const all = await repo.countOrdersByView(db);
    return {
      setup:setup(), tab, boxes:rates ? await rates.boxes() : [],
      counts:Object.fromEntries(SHIP_TABS.map(k => [k, all[k] || 0])),
      orders:orders.map(o => ({ ...adminView(o), courierBooking:enabled })),
      page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), total
    };
  }

  // what the page shows about the set-up (never the password)
  function setup(){
    const { box:b = box, webhookToken = '', email = '' } = settings;
    return { enabled, apiUser:enabled ? email : null, pickups:only, auto:autoOn, autoPaused, webhook:enabled && !!webhookToken, box:`${b.length}x${b.breadth}x${b.height}` };
  }

  // asks Shiprocket now: does the API user sign in, which warehouses (pickup addresses) ship, what is in the wallet.
  // Each part is answered on its own, so one failure still shows the rest. pickups: every pickup address in Shiprocket,
  // used (it ships orders: named in SHIPROCKET_PICKUP_LOCATIONS, or all; with a PIN code), and missing: names in
  // SHIPROCKET_PICKUP_LOCATIONS that Shiprocket does not have.
  async function check(){
    if (!enabled) return { enabled:false };
    const result = { enabled:true, checkedAt:new Date().toISOString() };
    try {
      const list = await shiprocket.pickupLocations();
      result.login = { ok:true };
      rates?.forgetPickups?.();   // a warehouse added in Shiprocket is used from now on
      const warehouses = list.map(a => ({ ...a, used:(!only || only.includes(a.name)) && /^[1-9]\d{5}$/.test(a.pincode) }));
      result.pickups = { list:warehouses, missing:only ? only.filter(n => !list.some(a => a.name === n)) : [] };
    } catch(err){
      result.login = { ok:false, error:err.message };
      return result;   // nothing else can work without signing in
    }
    try { result.wallet = { ok:true, balance:await shiprocket.walletBalance() }; }
    catch(err){ result.wallet = { ok:false, error:err.message }; }
    return result;
  }

  return { enabled, book, label, autoBook, afterPaid, handleWebhook, overview, check, rates };
}

export { createShippingService, stepFor };
