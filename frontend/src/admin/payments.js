// Payments: Flipkart-style transaction ledger covering UPI & Card receipts, completed refunds (cancelled orders & returns),
// net 30-day totals, refunds still due, and recent refund history.
import { api, badge, compactInr, dateTime, empty, fill, GATEWAY, h, inr, loading, num, pageHead, pager, plural, problem, table } from './lib.js';

const KINDS = [['all', 'All'], ['upi', 'UPI'], ['card', 'Card'], ['refunded', 'Refunded'], ['failed', 'Failed'], ['disputes', 'Disputes']];
// tabs that fill once Razorpay is connected (failed attempts and disputes come from Razorpay): for now, what they will show
const SOON = {
  failed:'Failed payment attempts (for example “bank declined” or “UPI timed out”), with the reason, will show here once Razorpay is connected. They help when a customer says “I paid but there is no order”.',
  disputes:'Disputes and chargebacks (a customer complaining to their bank about a payment), with the date to respond by, will show here once Razorpay is connected.'
};
const BRAND = { visa:'Visa', mastercard:'Mastercard', rupay:'RuPay', amex:'Amex', maestro:'Maestro', diners:'Diners Club' };

function orderCell(p){
  const orderLink = h('a', { class:'link mono', href:`#/orders/${p.orderRef}` }, p.orderRef);
  if (!p.reqRef) return orderLink;
  return [orderLink, h('span', { class:'sub' }, h('a', { class:'link mono', href:`#/returns?status=all&q=${encodeURIComponent(p.reqRef)}` }, p.reqRef))];
}

function methodCell(p){
  if (p.entry === 'refund'){
    const label = p.kind === 'return_refund' ? 'Return refund' : 'Cancel refund';
    return [label, h('span', { class:'sub' }, `To ${p.method === 'card' ? 'Card' : 'UPI'}`)];
  }
  if (p.method === 'card'){
    const card = [BRAND[p.brand] || p.brand, p.last4 ? `•••• ${p.last4}` : ''].filter(Boolean).join(' ');
    return ['Card', card ? h('span', { class:'sub' }, card) : null];
  }
  const sub = p.vpa || (p.via === 'manual' ? 'Manual confirmation' : null);
  return ['UPI', sub ? h('span', { class:'sub' }, sub) : null];
}

function paymentSourceLabel(p){
  if (p.via === 'test_card' || String(p.reference || '').startsWith('pay_TEST')) return 'Test payment';
  if (p.via === 'manual') return 'Confirmed';
  return GATEWAY[p.via] ? `Captured · ${GATEWAY[p.via]}` : 'Captured';
}

function statusBadge(p){
  if (p.entry === 'refund') return badge('Refund completed', 'info');
  if (p.duplicate) return badge('Paid twice: refund', 'bad');
  if (p.refundedTotal >= p.amount && p.refundedTotal > 0){
    return [badge('Refunded', 'muted'), h('span', { class:'sub' }, paymentSourceLabel(p))];
  }
  if (p.refundedTotal > 0){
    return [badge(`Partial refund · ${inr(p.refundedTotal)}`, 'wait'), h('span', { class:'sub' }, `Net ${inr(p.amount - p.refundedTotal)}`)];
  }
  return badge(paymentSourceLabel(p), 'ok');
}

const COLUMNS = [
  { title:'Date', class:'nowrap', cell:p => dateTime(p.at) },
  { title:'Order', cell:orderCell },
  { title:'Customer', class:'hide-narrow', cell:p => p.name },
  { title:'Type', cell:methodCell },
  { title:'Reference', class:'hide-narrow', cell:p => h('span', { class:'mono' }, p.reference || p.orderRef) },
  { title:'Status', cell:statusBadge },
  { title:'Amount', class:'right num', cell:p => p.entry === 'refund' ? h('span', { class:'amt-out' }, `−${inr(p.amount)}`) : inr(p.amount) }
];

function refundList(rows, done){
  if (!rows.length) return h('p', { class:'muted' }, done ? 'No refunds recorded yet.' : 'Nothing to refund.');
  return h('ul', { class:'rows' }, rows.map(r => {
    const isRet = r.kind === 'return' && r.reqRef;
    const links = isRet
      ? [h('a', { class:'link mono', href:`#/returns?status=${done ? 'all' : 'refund_due'}&q=${encodeURIComponent(r.reqRef)}` }, r.reqRef),
          ' · ', h('a', { class:'link mono', href:`#/orders/${r.ref}` }, r.ref)]
      : h('a', { class:'link mono', href:`#/orders/${r.ref}` }, r.ref);
    const meta = done
      ? `${r.name} · ${isRet ? 'return refund ' : ''}refunded ${dateTime(r.refundedAt)}${r.note ? ` · ${r.note}` : ''}`
      : `${r.name} · ${isRet ? `return approved ${dateTime(r.at || r.cancelledAt)}` : `cancelled ${dateTime(r.cancelledAt)}`}${r.reason ? ` · ${r.reason}` : ''}`;
    return h('li', {}, h('span', {}, links, h('small', {}, meta)), h('b', { class:'num' }, inr(r.total)));
  }));
}

export async function render(view, { params }){
  const initialKind = KINDS.some(([k]) => k === params.get('kind')) ? params.get('kind') : 'all';
  const state = { kind:initialKind, page:Number(params.get('page')) || 1 };
  const results = h('div', {}, loading());
  const tabs = h('nav', { class:'tabs', 'aria-label':'Transaction type' });
  let reqSeq = 0;

  const setKind = k => { state.kind = k; state.page = 1; load(); };

  async function load(){
    const seq = ++reqSeq;
    const soon = SOON[state.kind];
    const qs = new URLSearchParams({ ...(state.kind !== 'all' ? { kind:state.kind } : {}), ...(state.page > 1 && !soon ? { page:state.page } : {}) }).toString();
    history.replaceState(null, '', `#/payments${qs ? `?${qs}` : ''}`);
    let d;
    // Failed / Disputes: the server has nothing for them yet, so the page asks for the usual totals only
    const apiQs = soon ? '' : qs;
    try { d = await api(`/payments${apiQs ? `?${apiQs}` : ''}`); } catch(err){ if (seq === reqSeq) fill(results, problem(err)); return; }
    if (seq !== reqSeq) return;
    fill(tabs, KINDS.map(([k, label]) => h('a', { href:`#/payments${k === 'all' ? '' : `?kind=${k}`}`, 'aria-current':k === state.kind ? 'page' : null,
      on:{ click:e => { e.preventDefault(); setKind(k); } } }, label, h('em', {}, num(d.counts?.[k] ?? 0)))));
    const dueHref = d.refundsDue.length && d.refundsDue.every(r => r.kind === 'return')
      ? '#/returns?status=refund_due'
      : '#/orders?status=refund_due';
    const itemWord = state.kind === 'refunded' ? 'refund' : state.kind === 'all' ? 'transaction' : 'payment';
    fill(results,
      d.online ? null : h('p', { class:'note' }, 'No payment gateway is connected: customers can only pay with the default test card or your fallback UPI QR code, and QR payments do not confirm by themselves. Add Razorpay and/or Cashfree keys on the server for live UPI & Card confirmation.'),
      h('div', { class:'stats' },
        h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Received, last 30 days'), h('span', { class:'stat-value', title:inr(d.last30.amount) }, compactInr(d.last30.amount)),
          h('span', { class:'stat-sub' }, `${plural(d.last30.count, 'payment')} · ${num(d.last30.upi ?? 0)} UPI · ${num(d.last30.card ?? 0)} Card`)),
        h('a', { class:'stat', href:'#/payments?kind=refunded', on:{ click:e => { e.preventDefault(); setKind('refunded'); } } },
          h('span', { class:'stat-label' }, 'Refunded, last 30 days'), h('span', { class:'stat-value', title:inr(d.last30.refundedAmount ?? 0) }, compactInr(d.last30.refundedAmount ?? 0)),
          h('span', { class:'stat-sub' }, `${plural(d.last30.refundedCount ?? 0, 'refund')} · Net ${inr(d.last30.netAmount ?? d.last30.amount)}`)),
        h('div', { class:`stat ${d.last30.duplicates ? 'bad' : ''}` }, h('span', { class:'stat-label' }, 'Paid twice'), h('span', { class:'stat-value' }, num(d.last30.duplicates)), h('span', { class:'stat-sub' }, 'second payments to refund')),
        h('a', { class:`stat ${d.refundsDue.length ? 'bad' : ''}`, href:dueHref }, h('span', { class:'stat-label' }, 'Refunds due'), h('span', { class:'stat-value' }, num(d.refundsDue.length)), h('span', { class:'stat-sub' }, inr(d.refundsDue.reduce((s, r) => s + r.total, 0))))),
      h('section', { class:'section' },
        soon ? empty(soon) : [
          d.payments.length ? table(COLUMNS, d.payments) : empty(state.kind === 'refunded' ? 'No completed refunds yet.' : 'No transactions here yet.'),
          h('p', { class:'pager faint' }, d.total ? plural(d.total, itemWord) : null),
          pager(state.page, d.pages, page => { state.page = page; load(); })]),
      h('div', { class:'grid-2 section' },
        h('section', { class:'card' }, h('h2', {}, 'Refunds due'), h('p', { class:'muted' }, 'Cancelled paid orders and accepted returns waiting for refund. Refund the customer and record it on the order or return request.'), refundList(d.refundsDue, false)),
        h('section', { class:'card' }, h('h2', {}, 'Recent refunds'), refundList(d.refunds, true))));
  }

  fill(view, pageHead('Payments', 'All UPI & Card payments, completed refunds, and net settlements.'), tabs, results);
  await load();
}
