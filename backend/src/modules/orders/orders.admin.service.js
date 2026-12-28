// Orders on the admin panel: finding them (tabs, search, dates, pages), one order in full, and every step staff take
// on one: confirm or reject payment, pack, ship with a courier and tracking number, deliver, cancel, record a
// refund, and notes. Each step goes into the order's history with the name of whoever took it.
import { toCsv } from '../../lib/csv.js';
import { orderDeliveryEmail, orderRefundedEmail } from '../../lib/email-templates.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { DELIVERY_STEPS, REF_PATTERN } from '../../lib/shared.js';
import { istText } from '../reports/periods.js';
import { cancelOrder } from './cancel-order.js';
import * as repo from './orders.repo.js';
import { adminView, customerPayment } from './orders.views.js';

const PAGE_SIZE = 50;
const EXPORT_LIMIT = 5000;
const ADMIN_CHECK_DAYS = 2; // the order list also asks Razorpay about unpaid orders this recent
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TRACKING = /^[A-Z0-9-]{4,40}$/;
const NOT_SHIPPED = [null, 'packed'];
const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

const STATUS_TEXT = { awaiting_payment:'Awaiting payment', verifying:'Verifying payment', paid:'Paid', cod:'Cash on delivery (to collect)', rejected:'Payment rejected', cancelled:'Cancelled' };
// orders to send: paid, or cash on delivery (paid when it is delivered)
const SENDABLE = ['paid', 'cod'];
const STEP_TEXT = { packed:'Packed', shipped:'Shipped', out_for_delivery:'Out for delivery', delivered:'Delivered', returned:'Delivery failed' };

// the list's filters from the address bar: ?status=to_pack&q=asha&from=2026-11-01&to=2026-11-30&page=2
function checkFilters(query = {}){
  const view = String(query.status || 'all');
  if (!repo.ADMIN_VIEWS[view]) throw badRequest('Unknown status.');
  const from = String(query.from || ''), to = String(query.to || '');
  if ((from && !DAY.test(from)) || (to && !DAY.test(to))) throw badRequest('Dates look like 2026-11-30.');
  const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
  return { view, q:tidy(query.q, 80), from, to, page };
}

// courierBooking: Shiprocket is set up (the order page then offers "Book courier" and the label)
function createOrderAdminService({ db, payments, mailer = null, courierBooking = false, log = console }){
  // emails the customer about what staff just did (SMTP, lib/mailer.js). Sent after the change is saved; a failed
  // email is logged and never undoes or fails the action.
  async function mail(ref, build){
    if (!mailer?.isReady) return;
    try { await mailer.notify(build(await find(ref))); }
    catch(err){ log.error(`[smtp] ${ref}: ${err.message}`); }
  }

  async function find(ref){
    const order = REF_PATTERN.test(ref || '') ? await repo.getOrder(db, ref) : null;
    if (!order) throw notFound('We could not find that order.');
    return order;
  }

  // writes the change and its history row together, then answers with the order as it is now
  async function change(ref, write){
    await db.tx(write);
    return adminView(await find(ref));
  }

  // ---------- finding orders ----------
  async function list(query){
    const filter = checkFilters(query);
    // unpaid orders a payment gateway knows about, from the last two days: ask the gateways, in case a webhook never arrived
    if (filter.page === 1) for (const o of await repo.recentUnpaidOnlineOrders(db, ADMIN_CHECK_DAYS, 25)) await payments.check(o, 60e3);
    const { orders, total } = await repo.searchOrders(db, filter, { limit:PAGE_SIZE, offset:(filter.page - 1) * PAGE_SIZE });
    return {
      orders:orders.map(adminView), counts:await repo.countOrdersByView(db),
      page:filter.page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), total
    };
  }

  // one order in full, with how many orders its customer's account has placed
  async function detail(ref){
    const order = await find(ref);
    if (order.status === 'awaiting_payment') await payments.check(order);
    const fresh = await find(ref);
    const account = fresh.customerId ? await repo.customerOrderStats(db, fresh.customerId) : null;
    return { ...adminView(fresh), account, courierBooking };
  }

  // the new-order alert: orders placed after `since` (an ISO time the panel got from `now` last time)
  async function pulse(sinceInput){
    const now = new Date();
    const since = new Date(String(sinceInput || ''));
    const from = Number.isNaN(since.getTime()) ? now : since;
    return { now:now.toISOString(), orders:await repo.ordersPlacedSince(db, from), counts:await repo.countOrdersByView(db) };
  }

  // the orders matching the list's filters (all pages, up to 5,000) as a spreadsheet
  async function exportCsv(query){
    const filter = checkFilters(query);
    const { orders } = await repo.searchOrders(db, filter, { limit:EXPORT_LIMIT, offset:0 });
    return toCsv([
      { title:'Order number', value:o => o.ref },
      { title:'Placed (India time)', value:o => istText(o.createdAt) },
      { title:'Customer', value:o => o.customer.name },
      { title:'Phone', value:o => o.customer.phone },
      { title:'Email', value:o => o.customer.email },
      { title:'Address', value:o => o.customer.address },
      { title:'City', value:o => o.customer.city },
      { title:'State', value:o => o.customer.state },
      { title:'PIN code', value:o => o.customer.pincode },
      { title:'Items', value:o => o.items.map(i => `${i.qty} x ${i.name}`).join('; ') },
      { title:'Subtotal (₹)', value:o => o.subtotal },
      { title:'Delivery (₹)', value:o => o.shipping },
      { title:'Total (₹)', value:o => o.total },
      { title:'Payment', value:o => STATUS_TEXT[o.status] },
      { title:'Paid (India time)', value:o => istText(o.paidAt) },
      { title:'Paid by', value:o => {
        const pay = customerPayment(o);
        return pay.method === 'card' ? 'Card' : pay.method ? 'UPI' : '';
      } },
      { title:'Payment reference', value:o => {
        const pay = customerPayment(o);
        return pay.paymentId || pay.reference || o.utr || '';
      } },
      { title:'Delivery', value:o => STEP_TEXT[o.deliveryStep] || '' },
      { title:'Courier', value:o => o.courier || '' },
      { title:'Tracking number', value:o => o.trackingNo || '' },
      { title:'Cancelled because', value:o => o.cancelReason || '' },
      { title:'Refunded', value:o => o.refundedAt ? `${istText(o.refundedAt)} ${o.refundNote || ''}`.trim() : '' }
    ], orders);
  }

  // ---------- delivery ----------
  // moves a paid (or cash-on-delivery) order along its delivery steps (forward only; a step may be skipped). A
  // cash-on-delivery order marked delivered is paid: the courier collected the money.
  async function moveDelivery(ref, step, admin){
    const order = await find(ref);
    if (!SENDABLE.includes(order.status)) throw conflict('state', 'Only paid or cash-on-delivery orders can be packed and shipped.');
    if (!DELIVERY_STEPS.includes(step)) throw badRequest('Unknown delivery step.');
    if (order.deliveryStep === step) return adminView(order);
    if (order.deliveryStep === 'returned') throw conflict('state', 'This delivery failed. Ship it again with the new tracking number, or cancel and refund it.');
    if (DELIVERY_STEPS.indexOf(step) < DELIVERY_STEPS.indexOf(order.deliveryStep)) throw conflict('state', 'This order is already further along.');
    log.info(`[orders] ${ref}: ${step.replace(/_/g, ' ')} (${admin.name})`);
    const view = await change(ref, async t => {
      await repo.saveDeliveryStep(t, ref, step);
      await repo.addEvent(t, ref, step, { by:admin.name }, admin.id);
      if (step === 'delivered' && order.status === 'cod') await repo.collectCod(t, ref, admin.name, admin.id);
    });
    await mail(ref, o => orderDeliveryEmail({ order:o, step, siteUrl:mailer.siteUrl }));
    return view;
  }

  // ships a paid order with the courier and its tracking number (the customer sees both in My Orders). Can be sent
  // again while it is "shipped" to correct a typing mistake.
  async function ship(ref, input, admin){
    const order = await find(ref);
    if (!SENDABLE.includes(order.status)) throw conflict('state', 'Only paid or cash-on-delivery orders can be shipped.');
    // 'returned': shipping it again after a failed delivery
    if (![...NOT_SHIPPED, 'shipped', 'returned'].includes(order.deliveryStep)) throw conflict('state', 'This order is already out for delivery.');
    const courier = tidy(input.courier, 40);
    const trackingNo = String(input.trackingNo ?? '').replace(/\s+/g, '').toUpperCase();
    if (courier.length < 2) throw badRequest('Enter the courier (for example Delhivery or India Post).');
    if (!TRACKING.test(trackingNo)) throw badRequest('Enter the tracking number (AWB) from the courier slip.');
    log.info(`[orders] ${ref}: shipped with ${courier}, ${trackingNo} (${admin.name})`);
    const firstShipment = order.deliveryStep !== 'shipped';
    const reshipped = order.deliveryStep === 'returned';
    const view = await change(ref, async t => {
      await repo.saveShipment(t, ref, { courier, trackingNo });
      await repo.addEvent(t, ref, 'shipped', { courier, trackingNo, ...(reshipped ? { reshipped:true } : {}), by:admin.name }, admin.id);
    });
    if (firstShipment) await mail(ref, o => orderDeliveryEmail({ order:o, step:'shipped', courier, trackingNo, siteUrl:mailer.siteUrl }));
    return view;
  }

  // the courier could not deliver and is returning the parcel (Shipping & Delivery Policy, section 10). The customer is
  // told we will contact them; the team then ships it again (ship) or cancels it, which refunds a paid order (cancel).
  async function deliveryFailed(ref, reasonInput, admin){
    const order = await find(ref);
    if (!SENDABLE.includes(order.status) || !['shipped', 'out_for_delivery'].includes(order.deliveryStep)){
      throw conflict('state', 'Only an order that has shipped and is not delivered yet can be marked as a failed delivery.');
    }
    const reason = tidy(reasonInput, 200);
    if (reason.length < 3) throw badRequest('Say why the delivery failed (for example: customer not reachable, address not found).');
    log.info(`[orders] ${ref}: delivery failed, returned to us: ${reason} (${admin.name})`);
    const view = await change(ref, async t => {
      await repo.markDeliveryFailed(t, ref, reason);
      await repo.addEvent(t, ref, 'delivery_failed', { reason, by:admin.name }, admin.id);
    });
    await mail(ref, o => orderDeliveryEmail({ order:o, step:'returned', reason, siteUrl:mailer.siteUrl }));
    return view;
  }

  // ---------- cancelling and refunds ----------
  // cancels an order that has not shipped. A paid one gets its units back into stock and is marked for a refund.
  async function cancel(ref, reasonInput, admin){
    return adminView(await cancelOrder(db, {
      ref, reasonInput, defaultReason:'Cancelled by TranzLife.', by:admin, mailer, log
    }));
  }

  // the money of a cancelled, paid order went back to the customer (refunded in the Razorpay dashboard or the bank)
  async function recordRefund(ref, noteInput, admin){
    const order = await find(ref);
    if (order.status !== 'cancelled' || !order.paidAt) throw conflict('state', 'Only cancelled orders that were paid can be refunded.');
    if (order.refundedAt) return adminView(order);
    const note = tidy(noteInput, 200);
    log.info(`[orders] ${ref}: refund of ₹${order.total} recorded by ${admin.name}${note ? ` (${note})` : ''}`);
    const view = await change(ref, async t => {
      await repo.markRefunded(t, ref, note);
      await repo.addEvent(t, ref, 'refunded', { note, amount:order.total, by:admin.name }, admin.id);
    });
    await mail(ref, o => orderRefundedEmail({ order:o, note, siteUrl:mailer.siteUrl }));
    return view;
  }

  // a note for the team (customers never see it)
  async function addNote(ref, textInput, admin){
    await find(ref);
    const text = String(textInput ?? '').trim().slice(0, 500);
    if (!text) throw badRequest('Write the note first.');
    return change(ref, t => repo.addEvent(t, ref, 'note', { text, by:admin.name }, admin.id));
  }

  return { list, detail, pulse, exportCsv, moveDelivery, ship, deliveryFailed, cancel, recordRefund, addNote };
}

export { createOrderAdminService };
