// Post-delivery Return & Replacement service: 48-hour eligibility check, item-level selection,
// admin approval/rejection, replacement shipment tracking, stock adjustments, and refund recording.
import { randomBytes } from 'node:crypto';
import { returnUpdateEmail } from '../../lib/email-templates.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { calcReturnRefund, computeReturnSummary, orderRef as makeRef, REF_PATTERN, RETURN_REASON_LABELS } from '../../lib/shared.js';
import * as ordersRepo from '../orders/orders.repo.js';
import { customerView } from '../orders/orders.views.js';
import { restoreReturnStock, takeReplacementStock } from '../products/stock.repo.js';
import * as repo from './returns.repo.js';

const PAGE_SIZE = 30;
const REQ_PATTERN = /^RE[TP]-\d{6}-[2-9A-HJ-NP-Z]{8}$/;
const TRACKING = /^[A-Z0-9-]{4,40}$/;
const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

const fieldError = (field, message) => {
  const err = badRequest(message);
  err.field = field;
  return err;
};

function normaliseItems(rawItems){
  if (!Array.isArray(rawItems) || !rawItems.length) throw fieldError('items', 'Select at least one item to continue.');
  const byId = new Map();
  for (const row of rawItems){
    const productId = String(row?.productId ?? row?.id ?? '').trim();
    const qty = Number(row?.qty);
    if (!productId || !Number.isInteger(qty) || qty < 1 || qty > 100){
      throw fieldError('items', 'Enter a valid item and quantity.');
    }
    byId.set(productId, (byId.get(productId) || 0) + qty);
  }
  return [...byId.entries()].map(([productId, qty]) => ({ productId, qty }));
}

function createReturnService({ db, mailer = null, log = console }){
  async function findAdminReturn(reqRef){
    if (!REQ_PATTERN.test(reqRef || '')) throw notFound('That return request was not found.');
    const r = await repo.getReturn(db, reqRef);
    if (!r) throw notFound('That return request was not found.');
    return r;
  }

  // emails the customer about their request (SMTP, lib/mailer.js); a failed email never fails the action itself
  async function notifyReturn(reqRef, action){
    const req = await findAdminReturn(reqRef);
    if (mailer?.isReady) await mailer.notify(returnUpdateEmail({ request:req, action, siteUrl:mailer.siteUrl }));
    return req;
  }

  // ---------- customer ----------
  async function requestReturn(customerId, orderRef, body = {}){
    if (!REF_PATTERN.test(orderRef || '')) throw notFound('We could not find that order in your account.');
    const type = String(body.type || '').trim();
    if (!repo.RETURN_TYPES.includes(type)) throw fieldError('type', 'Choose Return or Replacement.');
    const reason = String(body.reason || '').trim();
    if (!RETURN_REASON_LABELS[reason]) throw fieldError('reason', 'Choose a reason for your request.');
    const customerNote = String(body.note ?? '').trim().replace(/\r\n?/g, '\n').slice(0, 500);
    const wanted = normaliseItems(body.items);

    const reqRef = await db.tx(async t => {
      const locked = await ordersRepo.lockOrderForCancel(t, orderRef);
      if (!locked || String(locked.customerId) !== String(customerId)) return null;
      if (locked.status !== 'paid' || locked.deliveryStep !== 'delivered'){
        throw conflict('not_delivered', 'Returns and replacements are available after delivery.');
      }

      const full = await ordersRepo.getOrder(t, orderRef);
      const deliveredAt = full.deliveredAt || full.events.find(e => e.type === 'delivered')?.at || null;
      const summary = computeReturnSummary({
        status: full.status, deliveryStep: full.deliveryStep, deliveredAt, items: full.items, returns: full.returns || []
      });
      if (summary.returnWindowExpired || !summary.deliveredAt){
        throw conflict('window_expired', 'Returns and replacements must be requested within 48 hours of delivery, and that time has passed for this order.');
      }

      const byItem = new Map(summary.returnableItems.map(i => [i.id, i]));
      const items = wanted.map(({ productId, qty }) => {
        const match = byItem.get(productId);
        if (!match) throw fieldError('items', 'One of the selected items is not in this order.');
        if (match.cancelExhausted) throw fieldError('items', `Return or replacement limit reached for ${match.name}. Contact support if you still need help.`);
        if (match.remainingQty < 1) throw fieldError('items', `${match.name} already has an active return or replacement request.`);
        if (qty > match.remainingQty) throw fieldError('items', `You can request up to ${match.remainingQty} of ${match.name}.`);
        return { productId, name: match.name, price: match.price, qty };
      });

      const refundAmount = type === 'return'
        ? calcReturnRefund({ order: full, requestedItems: items, existingReturns: full.returns || [] })
        : 0;
      const restoreStock = type === 'return' && !['damaged', 'expired', 'defective'].includes(reason);
      const prefix = type === 'return' ? 'RET' : 'REP';
      const generatedRef = makeRef(new Date(), randomBytes(8), prefix);

      await repo.insertReturn(t, {
        reqRef: generatedRef, orderId: locked.id, customerId, type, reason, customerNote, refundAmount, restoreStock, items
      });
      await ordersRepo.addEvent(t, orderRef, 'return_requested', {
        reqRef: generatedRef, type, reason, reasonLabel: RETURN_REASON_LABELS[reason],
        itemsCount: items.reduce((n, i) => n + i.qty, 0), refundAmount
      });
      return generatedRef;
    });

    if (!reqRef) throw notFound('We could not find that order in your account.');
    log.info(`[returns] ${reqRef} (${type}) requested on ${orderRef}`);
    const request = await notifyReturn(reqRef, 'requested');
    const updatedOrder = await ordersRepo.getOrder(db, orderRef);
    return { request, order: customerView(updatedOrder) };
  }

  async function cancelReturn(customerId, orderRef, reqRef){
    if (!REF_PATTERN.test(orderRef || '') || !REQ_PATTERN.test(reqRef || '')){
      throw notFound('That return request was not found.');
    }
    const outcome = await db.tx(async t => {
      const r = await repo.lockReturn(t, reqRef);
      if (!r || String(r.customerId) !== String(customerId) || r.orderRef !== orderRef) return null;
      if (r.status === 'cancelled') return { alreadyCancelled:true, type:r.type };
      if (r.refundedAt || !['requested', 'approved'].includes(r.status)){
        const msg = r.status === 'shipped'
          ? 'The replacement has already shipped, so this request can no longer be cancelled.'
          : (r.status === 'completed' || r.refundedAt)
            ? 'This request is already completed and cannot be cancelled.'
            : 'This request is already closed.';
        throw conflict('state', msg);
      }
      await repo.saveCancelled(t, reqRef, { by:'Customer' });
      await ordersRepo.addEvent(t, orderRef, 'return_cancelled', { reqRef, type:r.type, by:'Customer' });
      return { alreadyCancelled:false, type:r.type };
    });
    if (!outcome) throw notFound('That return request was not found.');
    if (!outcome.alreadyCancelled) log.info(`[returns] ${reqRef} (${outcome.type}) cancelled by customer on ${orderRef}`);
    const request = !outcome.alreadyCancelled ? await notifyReturn(reqRef, 'cancelled') : await findAdminReturn(reqRef);
    const updatedOrder = await ordersRepo.getOrder(db, orderRef);
    return { request, order: customerView(updatedOrder) };
  }

  // ---------- admin ----------
  async function list(query = {}){
    const validStatus = [...repo.RETURN_STATUSES, 'refund_due', 'all'];
    const status = validStatus.includes(query.status) ? query.status : 'requested';
    const type = [...repo.RETURN_TYPES, 'all'].includes(query.type) ? query.type : 'all';
    const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
    const { returns, total } = await repo.searchReturns(db, { status, type, q: tidy(query.q, 80) }, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
    return { returns, counts: await repo.countReturns(db), page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), total };
  }

  const detail = reqRef => findAdminReturn(reqRef);

  async function approve(reqRef, body = {}, admin){
    if (!REQ_PATTERN.test(reqRef || '')) throw notFound('That return request was not found.');
    const adminNote = tidy(body.adminNote, 300);
    await db.tx(async t => {
      const r = await repo.lockReturn(t, reqRef);
      if (!r) throw notFound('That return request was not found.');
      if (r.status !== 'requested') throw conflict('state', 'Only pending requests can be approved.');
      const restoreStock = r.type === 'return' && typeof body.restoreStock === 'boolean' ? body.restoreStock : r.restoreStock;
      await repo.saveApproval(t, reqRef, { adminNote, restoreStock, by: admin.name });
      await ordersRepo.addEvent(t, r.orderRef, 'return_approved', { reqRef, type: r.type, note: adminNote, by: admin.name }, admin.id);
    });
    log.info(`[returns] ${reqRef} approved by ${admin.name}`);
    return notifyReturn(reqRef, 'approved');
  }

  async function reject(reqRef, body = {}, admin){
    if (!REQ_PATTERN.test(reqRef || '')) throw notFound('That return request was not found.');
    const adminNote = tidy(body.reason ?? body.adminNote, 300);
    if (adminNote.length < 3) throw fieldError('reason', 'Tell the customer why this request was rejected.');
    await db.tx(async t => {
      const r = await repo.lockReturn(t, reqRef);
      if (!r) throw notFound('That return request was not found.');
      if (!['requested', 'approved'].includes(r.status)) throw conflict('state', 'This request can no longer be rejected.');
      // the money already went back to the customer: rejecting now would leave the ledger saying "refunded"
      if (r.refundedAt) throw conflict('refunded', 'The refund for this return is already recorded, so it can no longer be rejected.');
      await repo.saveRejection(t, reqRef, { adminNote, by: admin.name });
      await ordersRepo.addEvent(t, r.orderRef, 'return_rejected', { reqRef, type: r.type, reason: adminNote, by: admin.name }, admin.id);
    });
    log.info(`[returns] ${reqRef} rejected by ${admin.name}: ${adminNote}`);
    return notifyReturn(reqRef, 'rejected');
  }

  async function ship(reqRef, body = {}, admin){
    if (!REQ_PATTERN.test(reqRef || '')) throw notFound('That return request was not found.');
    const courier = tidy(body.courier, 40);
    const trackingNo = String(body.trackingNo ?? '').replace(/\s+/g, '').toUpperCase();
    const adminNote = tidy(body.adminNote, 300);
    if (courier.length < 2) throw fieldError('courier', 'Enter the courier (for example Delhivery or Blue Dart).');
    if (!TRACKING.test(trackingNo)) throw fieldError('trackingNo', 'Enter the tracking number (AWB) from the courier slip.');

    const firstShipment = await db.tx(async t => {
      const r = await repo.lockReturn(t, reqRef);
      if (!r) throw notFound('That return request was not found.');
      if (r.type !== 'replacement') throw conflict('state', 'Only replacements can be shipped.');
      if (!['approved', 'shipped'].includes(r.status)) throw conflict('state', 'Approve this replacement before shipping it.');
      const deduct = body.deductStock !== false;
      let stockUpdated = false;
      if (deduct && !r.stockUpdated){
        await takeReplacementStock(t, r.orderRef, r.items, admin, reqRef);
        stockUpdated = true;
      }
      await repo.saveReplacementShipped(t, reqRef, { courier, trackingNo, adminNote, stockUpdated });
      await ordersRepo.addEvent(t, r.orderRef, 'replacement_shipped', { reqRef, courier, trackingNo, by: admin.name }, admin.id);
      return r.status !== 'shipped';
    });
    log.info(`[returns] ${reqRef} replacement shipped with ${courier} ${trackingNo} by ${admin.name}`);
    return firstShipment ? notifyReturn(reqRef, 'replacement_shipped') : findAdminReturn(reqRef);
  }

  async function complete(reqRef, body = {}, admin){
    if (!REQ_PATTERN.test(reqRef || '')) throw notFound('That return request was not found.');
    const adminNote = tidy(body.adminNote, 300);
    const changed = await db.tx(async t => {
      const r = await repo.lockReturn(t, reqRef);
      if (!r) throw notFound('That return request was not found.');
      if (r.status === 'completed') return false;
      if (r.type === 'return' && r.status !== 'approved') throw conflict('state', 'Approve this return before marking it completed.');
      if (r.type === 'replacement' && !['approved', 'shipped'].includes(r.status)) throw conflict('state', 'Approve or ship this replacement before completing it.');
      const restoreStock = r.type === 'return' && typeof body.restoreStock === 'boolean' ? body.restoreStock : r.restoreStock;
      let stockUpdated = false;
      if (r.type === 'return' && restoreStock && !r.stockUpdated){
        await restoreReturnStock(t, r.orderRef, r.items, admin, reqRef);
        stockUpdated = true;
      }
      await repo.saveCompleted(t, reqRef, { restoreStock, adminNote, stockUpdated });
      await ordersRepo.addEvent(t, r.orderRef, 'return_completed', { reqRef, type: r.type, restoreStock, by: admin.name }, admin.id);
      return true;
    });
    log.info(`[returns] ${reqRef} completed by ${admin.name}`);
    return changed ? notifyReturn(reqRef, 'completed') : findAdminReturn(reqRef);
  }

  async function recordRefund(reqRef, body = {}, admin){
    if (!REQ_PATTERN.test(reqRef || '')) throw notFound('That return request was not found.');
    const refundRef = tidy(body.note, 200);
    const changed = await db.tx(async t => {
      const r = await repo.lockReturn(t, reqRef);
      if (!r) throw notFound('That return request was not found.');
      if (r.type !== 'return') throw conflict('state', 'Replacements do not issue a refund.');
      if (r.status !== 'completed') throw conflict('state', 'Mark this return completed (item received back) before recording the refund.');
      if (r.refundedAt) return false;
      await repo.saveReturnRefunded(t, reqRef, { refundRef });
      await ordersRepo.addEvent(t, r.orderRef, 'return_refunded', { reqRef, amount: r.refundAmount, note: refundRef, by: admin.name }, admin.id);
      return true;
    });
    log.info(`[returns] ${reqRef} refund recorded by ${admin.name}${refundRef ? ` (${refundRef})` : ''}`);
    return changed ? notifyReturn(reqRef, 'refunded') : findAdminReturn(reqRef);
  }

  return {
    requestReturn, cancelReturn, list, detail, approve, reject, ship, complete, recordRefund,
    counts: () => repo.countReturns(db)
  };
}

export { createReturnService };
