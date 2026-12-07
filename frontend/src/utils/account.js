// Customer account checks and order delivery steps. Pure functions, shared by the website and the backend.
import { STATES } from '../data/shipping.js';
import { normalisePhone, validEmail, validPincode } from './payment.js';

const GENDERS = ['', 'female', 'male'];
const ADDRESS_LABELS = ['home', 'work'];
// after payment, an order is packed, shipped, out for delivery, then delivered (the admin moves it along)
const DELIVERY_STEPS = ['packed', 'shipped', 'out_for_delivery', 'delivered'];
// how long after delivery a return or replacement can be requested (Shipping & Delivery Policy, section 8: report
// within 48 hours of delivery). The same for every reason for now; a longer time for defects may follow.
const RETURN_WINDOW_HOURS = 48;
const RETURN_WINDOW_MS = RETURN_WINDOW_HOURS * 60 * 60 * 1000;
const RETURN_REASONS = [
  ['damaged', 'Damaged or leaked item'],
  ['wrong_item', 'Wrong item delivered'],
  ['expired', 'Expired or near-expiry product'],
  ['missing_item', 'Missing item or seal broken'],
  ['defective', 'Product not working / defective'],
  ['not_as_described', 'Different from product description'],
  ['other', 'Other']
];
const RETURN_REASON_LABELS = Object.fromEntries(RETURN_REASONS);
const RETURN_STATUS_LABELS = {
  requested:'Requested',
  approved:'Approved',
  rejected:'Rejected',
  cancelled:'Cancelled',
  shipped:'Replacement shipped',
  completed:'Completed'
};
const SUPPORT_TOPICS = [
  ['delivery', 'Delivery or tracking update'],
  ['damaged_missing', 'Wrong, missing, or damaged item'],
  ['payment_refund', 'Payment or refund question'],
  ['invoice_docs', 'Invoice or batch / certificate'],
  ['other', 'Something else about this order']
];
const SUPPORT_TOPIC_LABELS = Object.fromEntries(SUPPORT_TOPICS);
const SUPPORT_STATUS_LABELS = {
  open:'Waiting for reply',
  replied:'Replied',
  resolved:'Resolved'
};

const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const result = (key, value, errors) => ({ [key]:value, errors:Object.keys(errors).length ? errors : null });

// name, email (optional) and gender. Returns { profile, errors } (errors is null when everything is fine).
function checkProfile(p = {}){
  const profile = { name:tidy(p.name, 80), email:tidy(p.email, 120).toLowerCase(), gender:GENDERS.includes(p.gender) ? p.gender : '' };
  const errors = {};
  if (profile.name.length < 2) errors.name = 'Please add your name.';
  if (profile.email && !validEmail(profile.email)) errors.email = 'Enter a valid email, like you@example.com.';
  return result('profile', profile, errors);
}

// a saved delivery address. Returns { address, errors }.
function checkAddress(a = {}){
  const address = {
    name:tidy(a.name, 80), phone:normalisePhone(a.phone) || '', address:tidy(a.address, 200), landmark:tidy(a.landmark, 80),
    city:tidy(a.city, 60), state:tidy(a.state, 60), pincode:tidy(a.pincode, 10), label:ADDRESS_LABELS.includes(a.label) ? a.label : 'home'
  };
  const errors = {};
  if (address.name.length < 2) errors.name = 'Please add the full name.';
  if (!address.phone) errors.phone = 'Enter a 10-digit Indian mobile number.';
  if (address.address.length < 6) errors.address = 'Add the house number, street and area.';
  if (address.city.length < 2) errors.city = 'Add the town or city.';
  if (!STATES.includes(address.state)) errors.state = 'Choose the state.';
  if (!validPincode(address.pincode)) errors.pincode = 'Enter a 6-digit PIN code.';
  return result('address', address, errors);
}

// The refund for a return request: the price of its items. The request that completes the return of the whole
// order (with the earlier returns, in one go or item by item) also gets the delivery fee back, so the customer always
// ends up refunded the full order total, however they split it. Never more than what is left of the order total.
// What a return pays back: the price of the returned items only. The delivery charge is never refunded on a
// return, even when every item of the order comes back. (Cancelling before delivery still refunds the full amount.)
// Capped so all the order's returns together never pay back more than its items cost.
const MAX_RETURN_ATTEMPTS = 2; // allows fixing an accidental request within the return window without unlimited cancel/re-open spam

function calcReturnRefund({ order, requestedItems = [], existingReturns = [] }){
  const priorReturns = existingReturns.filter(r => !['rejected', 'cancelled'].includes(r.status) && r.type === 'return');
  const alreadyRefundable = priorReturns.reduce((s, r) => s + Number(r.refundAmount || 0), 0);
  const orderItemsTotal = order?.subtotal != null
    ? Number(order.subtotal)
    : (order?.items || []).reduce((s, i) => s + Number(i.price || 0) * Number(i.qty || 0), 0);
  const remainingCap = Math.max(0, orderItemsTotal - alreadyRefundable);
  const itemsTotal = requestedItems.reduce((s, i) => s + Number(i.price || 0) * Number(i.qty || 0), 0);
  return Math.min(remainingCap, itemsTotal);
}

function computeReturnSummary({ status, deliveryStep, deliveredAt, items = [], returns = [], now = new Date() }){
  const used = new Map();
  const cancelledCount = new Map();
  for (const r of returns){
    if (r.status === 'rejected') continue;
    if (r.status === 'cancelled'){
      for (const item of r.items || []){
        const id = item.productId || item.id;
        cancelledCount.set(id, (cancelledCount.get(id) || 0) + 1);
      }
      continue;
    }
    for (const item of r.items || []){
      const id = item.productId || item.id;
      used.set(id, (used.get(id) || 0) + Number(item.qty || 0));
    }
  }
  const returnableItems = items.map(i => {
    const cancelExhausted = (cancelledCount.get(i.id) || 0) >= MAX_RETURN_ATTEMPTS;
    const remainingQty = cancelExhausted ? 0 : Math.max(0, Number(i.qty || 0) - (used.get(i.id) || 0));
    return { id:i.id, name:i.name, price:i.price, qty:i.qty, remainingQty, cancelExhausted };
  });
  const deliveredMs = deliveredAt ? new Date(deliveredAt).getTime() : NaN;
  const validDelivered = status === 'paid' && deliveryStep === 'delivered' && Number.isFinite(deliveredMs);
  const deadlineMs = validDelivered ? deliveredMs + RETURN_WINDOW_MS : NaN;
  const returnDeadline = Number.isFinite(deadlineMs) ? new Date(deadlineMs).toISOString() : null;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const inWindow = validDelivered && nowMs <= deadlineMs;
  const hasRemaining = returnableItems.some(i => i.remainingQty > 0);
  return {
    deliveredAt: validDelivered ? new Date(deliveredMs).toISOString() : null,
    returnDeadline,
    returnWindowExpired: validDelivered && !inWindow && hasRemaining,
    returnableItems,
    canReturn: inWindow && hasRemaining
  };
}

export {
  GENDERS, ADDRESS_LABELS, DELIVERY_STEPS, RETURN_WINDOW_HOURS, RETURN_REASONS, RETURN_REASON_LABELS, RETURN_STATUS_LABELS,
  SUPPORT_TOPICS, SUPPORT_TOPIC_LABELS, SUPPORT_STATUS_LABELS,
  checkProfile, checkAddress, calcReturnRefund, computeReturnSummary
};
