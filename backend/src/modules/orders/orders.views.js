// What each audience sees of an order. Each function turns a whole order (orders.repo.js) into an answer.
import { computeReturnSummary } from '../../lib/shared.js';

const firstPayment = o => o.payments[0] || null;
const SHIPPED_STEPS = ['shipped', 'out_for_delivery', 'delivered'];
// an order to send: paid, or cash on delivery (status 'cod' until it is delivered and paid)
const SENDABLE = ['paid', 'cod'];

// the courier and tracking number, once the order has shipped with them
const shipment = o => o.trackingNo && SHIPPED_STEPS.includes(o.deliveryStep) ? { courier:o.courier, trackingNo:o.trackingNo } : null;

// anyone with the order number (the checkout page polling): no address or contact details
function publicStatus(o){
  const p = firstPayment(o);
  return {
    ref:o.ref, status:o.status, total:o.total, utr:o.utr || p?.rrn || null,
    reason:o.status === 'rejected' ? o.rejectedReason : null, paymentId:p?.id || null
  };
}

// the timeline in My Orders: when it was placed, paid (cash on delivery: confirmed), packed, shipped, out for delivery
// and delivered
const TIMELINE_EVENTS = ['placed', 'paid', 'utr_confirmed', 'cod_confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'];
function timeline(o){
  const steps = [];
  for (const e of o.events.filter(e => TIMELINE_EVENTS.includes(e.type))){
    const step = e.type === 'utr_confirmed' || e.type === 'cod_confirmed' ? 'paid' : e.type;
    if (!steps.some(s => s.step === step)) steps.push({ step, at:e.at });
  }
  return steps;
}

function customerPayment(o){
  // cash on delivery: nothing is paid until the courier collects it on delivery
  if (o.cod) return { method:'cod', via:'cod', utr:null, paymentId:null, reference:null, vpa:null, last4:null, brand:null,
    cardType:null, bank:null, wallet:null, amount:o.paidAt ? o.total : null, paidAt:o.paidAt, due:o.status === 'cod' ? o.total : null };
  const p = firstPayment(o);
  const paidEv = [...(o.events || [])].reverse().find(e => e.type === 'paid' || e.type === 'utr_confirmed');
  const d = paidEv?.detail || {};
  const rawMethod = p?.method || d.method || (o.utr ? 'upi' : null);
  const method = rawMethod === 'card' ? 'card' : rawMethod ? 'upi' : null;
  const last4 = d.last4 || null;
  const brand = d.brand || (d.via === 'test_card' && last4 === '1111' ? 'visa' : null);
  return {
    method,
    utr:o.utr || p?.rrn || null,
    paymentId:p?.id || d.paymentId || null,
    reference:d.reference || null,
    vpa:p?.vpa || null,
    last4,
    brand,
    cardType:d.cardType || null,
    bank:d.bank || null,
    wallet:d.wallet || null,
    // how it was paid: 'razorpay' | 'cashfree' (the gateway), 'test_card', 'upi_qr' (own QR code + UTR) or 'manual'
    via:d.via || (p?.gateway === 'test' || p?.id?.startsWith('pay_TEST') ? 'test_card' : p ? (p.gateway || 'razorpay') : (o.utr ? 'upi_qr' : o.paidAt ? 'manual' : null)),
    amount:p?.amount ? Math.round(p.amount / 100) : (o.status === 'paid' || o.paidAt ? o.total : null),
    paidAt:o.paidAt
  };
}

// the customer, in My Orders: their own order in full
function customerView(o){
  const canCancel = o.status !== 'cancelled' && (!SENDABLE.includes(o.status) || !SHIPPED_STEPS.includes(o.deliveryStep));
  const canReview = o.status === 'paid' && o.deliveryStep === 'delivered';
  const deliveredAt = o.deliveredAt || o.events.find(e => e.type === 'delivered')?.at || null;
  const ret = computeReturnSummary({
    status:o.status, deliveryStep:o.deliveryStep, deliveredAt, items:o.items, returns:o.returns || []
  });
  return {
    ref:o.ref, createdAt:o.createdAt, status:o.status, cod:o.cod, deliveryStep:o.deliveryStep, canCancel, canReview,
    deliveredAt:ret.deliveredAt, canReturn:ret.canReturn, returnDeadline:ret.returnDeadline,
    returnWindowExpired:ret.returnWindowExpired, returnableItems:ret.returnableItems,
    items:o.items, subtotal:o.subtotal, shipping:o.shipping, total:o.total,
    deliverTo:o.customer,
    payment:customerPayment(o),
    rejectedReason:o.status === 'rejected' ? o.rejectedReason : null,
    cancelledAt:o.status === 'cancelled' ? o.cancelledAt : null,
    cancelReason:o.status === 'cancelled' ? o.cancelReason : null,
    refund:o.refundedAt ? { at:o.refundedAt, note:o.refundNote } : null,
    shipment:shipment(o),
    // the courier could not deliver and is returning the parcel: we will contact them (re-ship or refund)
    deliveryFailed:SENDABLE.includes(o.status) && o.deliveryStep === 'returned' ? { at:o.deliveryFailedAt, reason:o.deliveryFailedReason } : null,
    timeline:timeline(o),
    reviews:o.reviews || [],
    returns:o.returns || [],
    supportTickets:o.supportTickets || [],
    orderReview:o.orderReview || null
  };
}

// the admin panel: everything. history is every event, with who did it (detail.by) for the admin's own steps.
function adminView(o){
  const [first, ...extra] = o.payments;
  const pay = customerPayment(o);
  const utrHistory = o.events.filter(e => e.type.startsWith('utr_')).map(e => ({
    utr:e.detail.utr, at:e.at, result:e.type.slice(4), ...(e.detail.reason ? { reason:e.detail.reason } : {})
  }));
  const adminPayment = o.cod ? (o.paidAt ? {
    id:null, method:'cod', rawMethod:'cod', vpa:null, rrn:null, at:o.paidAt, source:'cod', via:'cod', brand:null, last4:null, reference:null
  } : null) : first ? {
    id:first.id,
    method:pay.method || 'upi',
    rawMethod:first.method,
    vpa:first.vpa,
    rrn:first.rrn,
    at:first.at,
    source:first.source,
    gateway:first.gateway === 'test' ? null : first.gateway || 'razorpay',
    via:pay.via,
    brand:pay.brand,
    last4:pay.last4
  } : (o.paidAt || pay.method ? {
    id:pay.paymentId || pay.reference || null,
    method:pay.method || 'upi',
    rawMethod:pay.method || 'upi',
    vpa:null,
    rrn:o.utr || null,
    at:o.paidAt,
    source:pay.via || 'manual',
    via:pay.via || 'manual',
    brand:pay.brand || null,
    last4:pay.last4 || null,
    reference:pay.reference || o.utr || null
  } : null);
  return {
    ref:o.ref, status:o.status, cod:o.cod, codDue:o.status === 'cod' ? o.total : 0,
    createdAt:o.createdAt, paidAt:o.paidAt, deliveredAt:o.deliveredAt || null, deliveryStep:o.deliveryStep,
    loggedIn:!!o.customerId, customerId:o.customerId,
    customer:o.customer, items:o.items, subtotal:o.subtotal, shipping:o.shipping, total:o.total,
    utr:o.utr, utrSubmittedAt:o.utrSubmittedAt, utrHistory, rejectedReason:o.rejectedReason,
    payment:adminPayment,
    extraPayments:extra.map(p => ({ id:p.id, gateway:p.gateway, at:p.at })),
    courier:o.courier, trackingNo:o.trackingNo, shipment:o.shipment, parcel:o.parcel || null,
    deliveryFailedAt:o.deliveryFailedAt, deliveryFailedReason:o.deliveryFailedReason,
    cancelledAt:o.cancelledAt, cancelReason:o.cancelReason,
    refund:o.refundedAt ? { at:o.refundedAt, note:o.refundNote } : null,
    returnRefundDue:(o.returns || []).reduce((s, r) => s + (r.refundDue ? Number(r.refundAmount || 0) : 0), 0),
    refundDue:(o.status === 'cancelled' && !!o.paidAt && !o.refundedAt) || (o.returns || []).some(r => r.refundDue),
    returns:o.returns || [],
    supportTickets:o.supportTickets || [],
    reviews:o.reviews || [],
    orderReview:o.orderReview || null,
    history:o.events.map(e => ({ type:e.type, at:e.at, by:e.detail.by || null, detail:e.detail }))
  };
}

const NOTIFICATION_COPY = {
  placed: r => ({
    title: 'Order placed', tone: 'ok',
    message: `We received your order ${r.orderRef} for ₹${r.total}.`
  }),
  utr_submitted: r => ({
    title: 'UPI payment submitted', tone: 'wait',
    message: `UTR ${r.detail.utr} received for order ${r.orderRef}. Verification usually takes a few hours.`
  }),
  utr_confirmed: r => ({
    title: 'Payment confirmed', tone: 'done',
    message: `Payment confirmed for order ${r.orderRef} (₹${r.total}).`
  }),
  paid: r => r.detail.via === 'cod' ? {
    title: 'Paid on delivery', tone: 'done',
    message: `Cash on delivery of ₹${r.detail.amount || r.total} received for order ${r.orderRef}. Thank you!`
  } : {
    title: 'Payment confirmed', tone: 'done',
    message: `Payment confirmed for order ${r.orderRef} (₹${r.total}).`
  },
  cod_confirmed: r => ({
    title: 'Order confirmed', tone: 'ok',
    message: `Order ${r.orderRef} is confirmed for cash on delivery. Please keep ₹${r.detail.total || r.total} ready when it arrives.`
  }),
  utr_rejected: r => ({
    title: 'Payment verification issue', tone: 'bad',
    message: `Order ${r.orderRef}: ${r.detail.reason || 'We could not verify this payment in our bank account.'}`
  }),
  packed: r => ({
    title: 'Order packed', tone: 'ok',
    message: `Your order ${r.orderRef} has been packed and is getting ready for dispatch.`
  }),
  shipped: r => {
    const courier = r.detail.courier || r.courier;
    const trackingNo = r.detail.trackingNo || r.trackingNo;
    const via = [courier && `via ${courier}`, trackingNo && `Tracking ${trackingNo}`].filter(Boolean).join(' · ');
    return {
      title: 'Order shipped', tone: 'ok',
      message: `Your order ${r.orderRef} has shipped${via ? ` (${via})` : ''}.`
    };
  },
  out_for_delivery: r => ({
    title: 'Out for delivery', tone: 'ok',
    message: `Your order ${r.orderRef} is out for delivery today.`
  }),
  delivery_failed: r => ({
    title: 'Delivery unsuccessful', tone: 'bad',
    message: `We could not deliver order ${r.orderRef}${r.detail.reason ? ` (${r.detail.reason})` : ''}. It is being returned to us, and we will contact you to arrange redelivery or a refund.`
  }),
  delivered: r => ({
    title: 'Order delivered', tone: 'done',
    message: `Your order ${r.orderRef} has been delivered.`
  }),
  cancelled: r => ({
    title: 'Order cancelled', tone: 'bad',
    message: `Order ${r.orderRef} was cancelled${r.detail.reason ? `: ${r.detail.reason}` : '.'}${r.detail.refundDue ? ' Your refund will be initiated within 3–5 business days to your original payment method.' : ''}`
  }),
  refunded: r => ({
    title: 'Refund completed', tone: 'done',
    message: `Refund of ₹${r.detail.amount || r.total} recorded for order ${r.orderRef}${r.detail.note ? ` (${r.detail.note})` : ''}.`
  }),
  return_requested: r => ({
    title: r.detail.type === 'replacement' ? 'Replacement requested' : 'Return requested', tone: 'wait',
    message: `Request ${r.detail.reqRef} received for order ${r.orderRef}. We will review it shortly.`
  }),
  return_approved: r => ({
    title: r.detail.type === 'replacement' ? 'Replacement approved' : 'Return approved', tone: 'ok',
    message: `Request ${r.detail.reqRef} on order ${r.orderRef} was approved.`
  }),
  return_rejected: r => ({
    title: r.detail.type === 'replacement' ? 'Replacement not approved' : 'Return not approved', tone: 'bad',
    message: `Request ${r.detail.reqRef} on order ${r.orderRef}${r.detail.reason ? `: ${r.detail.reason}` : ' was not approved.'}`
  }),
  return_cancelled: r => ({
    title: r.detail.type === 'replacement' ? 'Replacement cancelled' : 'Return cancelled', tone: 'bad',
    message: `Your ${r.detail.type === 'replacement' ? 'replacement' : 'return'} request ${r.detail.reqRef} on order ${r.orderRef} was cancelled.`
  }),
  replacement_shipped: r => ({
    title: 'Replacement shipped', tone: 'ok',
    message: `Replacement ${r.detail.reqRef} for order ${r.orderRef} shipped via ${r.detail.courier} (Tracking ${r.detail.trackingNo}).`
  }),
  return_completed: r => ({
    title: r.detail.type === 'replacement' ? 'Replacement completed' : 'Return completed', tone: 'done',
    message: `${r.detail.type === 'replacement' ? 'Replacement' : 'Return'} ${r.detail.reqRef} for order ${r.orderRef} is complete.`
  }),
  return_refunded: r => ({
    title: 'Return refund completed', tone: 'done',
    message: `Refund of ₹${r.detail.amount || 0} recorded for return ${r.detail.reqRef} on order ${r.orderRef}${r.detail.note ? ` (${r.detail.note})` : ''}.`
  }),
  support_opened: r => ({
    title: `Help request ${r.detail.ticketRef} received`, tone: 'wait',
    message: `${r.detail.topicLabel || 'Order help'} (${r.orderRef}): our team will reply here soon.`
  }),
  support_reopened: r => ({
    title: `Support ticket ${r.detail.ticketRef} reopened`, tone: 'wait',
    message: `${r.detail.topicLabel || 'Order help'} (${r.orderRef}): our team is looking into it again.`
  }),
  support_replied: r => ({
    title: `Reply on support ticket ${r.detail.ticketRef}`, tone: 'ok',
    message: `${r.detail.topicLabel || 'Order help'} (${r.orderRef}): ${r.detail.reply || 'Our team replied to your help request.'}`
  }),
  support_resolved: r => ({
    title: `Support ticket ${r.detail.ticketRef} resolved`, tone: 'done',
    message: `${r.detail.topicLabel || 'Order help'} (${r.orderRef}): ${r.detail.reply || 'Marked resolved by TranzLife Care.'}`
  })
};

function notificationView(r){
  const build = NOTIFICATION_COPY[r.type];
  const copy = build ? build(r) : { title: 'Order update', tone: 'ok', message: `Order ${r.orderRef} was updated.` };
  return {
    id: String(r.id), orderRef: r.orderRef, type: r.type,
    title: copy.title, message: copy.message, tone: copy.tone,
    at: r.createdAt, unread: !!r.unread
  };
}

export { publicStatus, customerPayment, customerView, adminView, notificationView };
