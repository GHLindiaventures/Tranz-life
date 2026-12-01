// Shared order cancellation used by both customer self-cancel and admin cancel. Locks the order row first so
// concurrent shipping or payment confirmation cannot race.
import { conflict, notFound } from '../../lib/errors.js';
import { REF_PATTERN } from '../../lib/shared.js';
import { returnStockForOrder } from '../products/stock.repo.js';
import * as repo from './orders.repo.js';

const NOT_SHIPPED = new Set([null, 'packed']);
const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

async function cancelOrder(db, { ref, customerId = null, reasonInput = '', defaultReason, by, log = console }){
  const notFoundMessage = customerId ? 'We could not find that order in your account.' : 'We could not find that order.';
  if (!REF_PATTERN.test(ref || '')) throw notFound(notFoundMessage);

  const outcome = await db.tx(async t => {
    const locked = await repo.lockOrderForCancel(t, ref);
    if (!locked || (customerId && locked.customerId !== customerId)) return null;
    if (locked.status === 'cancelled') return { alreadyCancelled:true };
    if (locked.status === 'paid' && !NOT_SHIPPED.has(locked.deliveryStep)){
      throw conflict('state', 'This order has already shipped, so it cannot be cancelled.');
    }
    const reason = tidy(reasonInput, 200) || defaultReason;
    const wasPaid = locked.status === 'paid';
    await repo.markCancelled(t, ref, reason);
    if (wasPaid) await returnStockForOrder(t, ref, by);
    await repo.addEvent(t, ref, 'cancelled', { reason, refundDue:wasPaid, by });
    return { alreadyCancelled:false, reason, wasPaid, total:locked.total };
  });

  if (!outcome) throw notFound(notFoundMessage);
  if (!outcome.alreadyCancelled){
    log.info(`[orders] ${ref} cancelled by ${by}: ${outcome.reason}${outcome.wasPaid ? ` (refund ₹${outcome.total} due)` : ''}`);
  }
  return repo.getOrder(db, ref);
}

export { cancelOrder };
