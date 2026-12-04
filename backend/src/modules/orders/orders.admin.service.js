// Orders on the admin panel: finding them (tabs, search, dates, pages), one order in full, and every step staff take
// on one: confirm or reject payment, pack, ship with a courier and tracking number, deliver, cancel, record a
// refund, and notes. Each step goes into the order's history with the name of whoever took it.
import { toCsv } from '../../lib/csv.js';
import { orderConfirmedEmail, orderDeliveryEmail, orderRefundedEmail, orderUtrRejectedEmail } from '../../lib/email-templates.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
<<<<<<< HEAD
import { DELIVERY_STEPS, normaliseUtr, REF_PATTERN } from '../../lib/shared.js';
import { returnStockForOrder, takeStockForOrder } from '../products/stock.repo.js';
=======
import { DELIVERY_STEPS, REF_PATTERN } from '../../lib/shared.js';
import { shortText, takeStockForOrder } from '../products/stock.repo.js';
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
import { istText } from '../reports/periods.js';
import * as repo from './orders.repo.js';
import { adminView, customerPayment } from './orders.views.js';

const PAGE_SIZE = 50;
const EXPORT_LIMIT = 5000;
const ADMIN_CHECK_DAYS = 2; // the order list also asks Razorpay about unpaid orders this recent
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TRACKING = /^[A-Z0-9-]{4,40}$/;
const NOT_SHIPPED = [null, 'packed'];
const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

const STATUS_TEXT = { awaiting_payment:'Awaiting payment', verifying:'Verifying payment', paid:'Paid', rejected:'Payment rejected', cancelled:'Cancelled' };
const STEP_TEXT = { packed:'Packed', shipped:'Shipped', out_for_delivery:'Out for delivery', delivered:'Delivered' };

// the list's filters from the address bar: ?status=to_pack&q=asha&from=2026-11-01&to=2026-11-30&page=2
function checkFilters(query = {}){
  const view = String(query.status || 'all');
  if (!repo.ADMIN_VIEWS[view]) throw badRequest('Unknown status.');
  const from = String(query.from || ''), to = String(query.to || '');
  if ((from && !DAY.test(from)) || (to && !DAY.test(to))) throw badRequest('Dates look like 2026-11-30.');
  const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
  return { view, q:tidy(query.q, 80), from, to, page };
}

function createOrderAdminService({ db, payments, mailer = null, log = console }){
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
    // unpaid Razorpay orders from the last two days: ask Razorpay, in case a payment's webhook never arrived
    if (filter.page === 1) for (const o of await repo.recentUnpaidRazorpayOrders(db, ADMIN_CHECK_DAYS, 25)) await payments.check(o, 60e3);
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
    return { ...adminView(fresh), account };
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

  // ---------- payments ----------
  // Manually marks an order as paid via one of the two payment types ('upi' | 'card') with an optional reference.
  async function confirmPayment(ref, input, admin){
    const order = await find(ref);
    if (order.status === 'paid') return adminView(order);
    if (order.status === 'cancelled') throw conflict('state', 'This order is cancelled.');
    const raw = typeof input === 'string' ? { reference:input } : (input || {});
    const method = String(raw.method || 'upi').toLowerCase() === 'card' ? 'card' : 'upi';
    const reference = tidy(raw.reference ?? raw.utr ?? '', 80);
    log.info(`[orders] ${ref} marked paid as ${method.toUpperCase()} by ${admin.name} (₹${order.total}${reference ? `, ref ${reference}` : ''})`);
    const view = await change(ref, async t => {
      const taken = await takeStockForOrder(t, ref);
      if (!taken.ok) throw conflict('out_of_stock', `Not enough stock to fill this order: ${shortText(taken.short)}. Restock first, or cancel the order.`);
      await repo.markPaid(t, ref, { reviewed:true });
      await repo.addEvent(t, ref, 'paid', {
        via:'manual',
        method,
        ...(reference ? { reference } : {}),
        by:admin.name
      }, admin.id);
    });
    await mail(ref, o => orderConfirmedEmail({ order:o, siteUrl:mailer.siteUrl }));
    return view;
  }

  async function rejectPayment(ref, reasonInput, admin){
    const order = await find(ref);
    if (order.status !== 'verifying') throw conflict('state', 'Only orders waiting for a check can be rejected.');
    const reason = tidy(reasonInput, 200) || 'We could not confirm this payment.';
    log.info(`[orders] ${ref} payment rejected by ${admin.name}: ${reason}`);
    const view = await change(ref, async t => {
      await repo.markRejected(t, ref, reason);
      await repo.addEvent(t, ref, 'utr_rejected', { utr:order.utr, reason, by:admin.name }, admin.id);
    });
    await mail(ref, o => orderUtrRejectedEmail({ order:o, reason, siteUrl:mailer.siteUrl }));
    return view;
  }

  // ---------- delivery ----------
  // moves a paid order along its delivery steps (forward only; a step may be skipped)
  async function moveDelivery(ref, step, admin){
    const order = await find(ref);
    if (order.status !== 'paid') throw conflict('state', 'Only paid orders can be packed and shipped.');
    if (!DELIVERY_STEPS.includes(step)) throw badRequest('Unknown delivery step.');
    if (order.deliveryStep === step) return adminView(order);
    if (DELIVERY_STEPS.indexOf(step) < DELIVERY_STEPS.indexOf(order.deliveryStep)) throw conflict('state', 'This order is already further along.');
    log.info(`[orders] ${ref}: ${step.replace(/_/g, ' ')} (${admin.name})`);
    const view = await change(ref, async t => {
      await repo.saveDeliveryStep(t, ref, step);
      await repo.addEvent(t, ref, step, { by:admin.name }, admin.id);
    });
    await mail(ref, o => orderDeliveryEmail({ order:o, step, siteUrl:mailer.siteUrl }));
    return view;
  }

  // ships a paid order with the courier and its tracking number (the customer sees both in My Orders). Can be sent
  // again while it is "shipped" to correct a typing mistake.
  async function ship(ref, input, admin){
    const order = await find(ref);
    if (order.status !== 'paid') throw conflict('state', 'Only paid orders can be shipped.');
    if (![...NOT_SHIPPED, 'shipped'].includes(order.deliveryStep)) throw conflict('state', 'This order is already out for delivery.');
    const courier = tidy(input.courier, 40);
    const trackingNo = String(input.trackingNo ?? '').replace(/\s+/g, '').toUpperCase();
    if (courier.length < 2) throw badRequest('Enter the courier (for example Delhivery or India Post).');
    if (!TRACKING.test(trackingNo)) throw badRequest('Enter the tracking number (AWB) from the courier slip.');
    log.info(`[orders] ${ref}: shipped with ${courier}, ${trackingNo} (${admin.name})`);
    const firstShipment = order.deliveryStep !== 'shipped';
    const view = await change(ref, async t => {
      await repo.saveShipment(t, ref, { courier, trackingNo });
      await repo.addEvent(t, ref, 'shipped', { courier, trackingNo, by:admin.name }, admin.id);
    });
    if (firstShipment) await mail(ref, o => orderDeliveryEmail({ order:o, step:'shipped', courier, trackingNo, siteUrl:mailer.siteUrl }));
    return view;
  }

  // ---------- cancelling and refunds ----------
  // cancels an order that has not shipped. A paid one gets its units back into stock and is marked for a refund.
  async function cancel(ref, reasonInput, admin){
<<<<<<< HEAD
    const order = await find(ref);
    if (order.status === 'cancelled') return adminView(order);
    if (order.status === 'paid' && !NOT_SHIPPED.includes(order.deliveryStep)) throw conflict('state', 'This order has already shipped, so it cannot be cancelled.');
    const reason = tidy(reasonInput, 200) || 'Cancelled by TranzLife.';
    const wasPaid = order.status === 'paid';
    log.info(`[orders] ${ref} cancelled by ${admin.name}: ${reason}${wasPaid ? ` (refund ₹${order.total} due)` : ''}`);
    return change(ref, async t => {
      await repo.markCancelled(t, ref, reason);
      if (wasPaid) await returnStockForOrder(t, ref, admin);
      await repo.addEvent(t, ref, 'cancelled', { reason, refundDue:wasPaid, by:admin.name }, admin.id);
    });
=======
    return adminView(await cancelOrder(db, {
      ref, reasonInput, defaultReason:'Cancelled by TranzLife.', by:admin, mailer, log
    }));
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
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

  return { list, detail, pulse, exportCsv, confirmPayment, rejectPayment, moveDelivery, ship, cancel, recordRefund, addNote };
}

export { createOrderAdminService };
