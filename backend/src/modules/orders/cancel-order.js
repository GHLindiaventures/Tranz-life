// Shared order cancellation used by both customer self-cancel and admin cancel. Locks the order row first so
// concurrent shipping or payment confirmation cannot race.
import { orderCancelledEmail } from '../../lib/email-templates.js';
import { conflict, notFound } from '../../lib/errors.js';
import { REF_PATTERN } from '../../lib/shared.js';
import { returnStockForOrder } from '../products/stock.repo.js';
import * as repo from './orders.repo.js';

// not on its way to the customer: not shipped yet, or returned to us after a failed delivery
const NOT_SHIPPED = new Set([null, 'packed', 'returned']);
const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

async function cancelOrder(db, { ref, customerId = null, reasonInput = '', defaultReason, by, mailer = null, log = console }){
  const notFoundMessage = customerId ? 'We could not find that order in your account.' : 'We could not find that order.';
  if (!REF_PATTERN.test(ref || '')) throw notFound(notFoundMessage);

  const outcome = await db.tx(async t => {
    const locked = await repo.lockOrderForCancel(t, ref);
    if (!locked || (customerId && String(locked.customerId) !== String(customerId))) return null;
    if (locked.status === 'cancelled') return { alreadyCancelled:true };
    if (['paid', 'cod'].includes(locked.status) && !NOT_SHIPPED.has(locked.deliveryStep)){
      throw conflict('state', 'This order has already shipped, so it cannot be cancelled.');
    }
    const actorName = typeof by === 'string' ? by : (by?.name || 'Admin');
    const adminId = typeof by === 'object' ? (by?.id || null) : null;
    const reason = tidy(reasonInput, 200) || defaultReason;
    const wasPaid = locked.status === 'paid';
    // cash on delivery took its stock when it was confirmed, but nothing was paid: the units come back, no refund
    await repo.markCancelled(t, ref, reason);
    if (wasPaid || locked.status === 'cod') await returnStockForOrder(t, ref, by);
    await repo.addEvent(t, ref, 'cancelled', { reason, refundDue:wasPaid, by:actorName }, adminId);
    return { alreadyCancelled:false, reason, wasPaid, total:locked.total, by:actorName };
  });

  if (!outcome) throw notFound(notFoundMessage);
  if (!outcome.alreadyCancelled){
    log.info(`[orders] ${ref} cancelled by ${outcome.by}: ${outcome.reason}${outcome.wasPaid ? ` (refund ₹${outcome.total} due)` : ''}`);
  }
  const updated = await repo.getOrder(db, ref);
  // the customer gets a cancellation email (with the refund note when it was paid); never fails the cancel
  if (!outcome.alreadyCancelled && updated && mailer?.isReady){
    await mailer.notify(orderCancelledEmail({ order:updated, reason:outcome.reason, refundDue:outcome.wasPaid, siteUrl:mailer.siteUrl }));
  }
  return updated;
}

export { cancelOrder };
