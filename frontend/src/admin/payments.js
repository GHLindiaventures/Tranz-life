// Payments: every payment received, newest first: those Razorpay reported (a second one on the same order is a
// duplicate to refund) and those to TranzLife's own UPI QR code that staff confirmed with the UTR. Beside them, the
// refunds still due and the refunds recorded.
import { api, badge, compactInr, dateTime, empty, fill, h, inr, loading, num, pageHead, pager, plural, problem, table, utrText } from './lib.js';

const KINDS = [['all', 'All payments'], ['razorpay', 'Razorpay'], ['utr', 'UPI QR (UTR)']];
const METHOD = { upi:'UPI', card:'Card', netbanking:'Net banking', wallet:'Wallet', upi_qr:'UPI QR' };

const COLUMNS = [
  { title:'Received', class:'nowrap', cell:p => dateTime(p.at) },
  { title:'Order', cell:p => h('a', { class:'link mono', href:`#/orders/${p.orderRef}` }, p.orderRef) },
  { title:'Customer', class:'hide-narrow', cell:p => p.name },
  { title:'Method', cell:p => [METHOD[p.method] || p.method, p.vpa ? h('span', { class:'sub' }, p.vpa) : null] },
  { title:'Reference', class:'hide-narrow', cell:p => [
    h('span', { class:'mono' }, p.kind === 'utr' ? utrText(p.reference) : p.reference),
    p.kind === 'razorpay' && p.rrn ? h('span', { class:'sub' }, `UTR ${utrText(p.rrn)}`) : null] },
  { title:'', cell:p => p.duplicate ? badge('Paid twice: refund', 'bad') : badge(p.kind === 'utr' ? 'Confirmed by UTR' : 'Captured', 'ok') },
  { title:'Amount', class:'right num', cell:p => inr(p.amount) }
];

function refundList(rows, done){
  if (!rows.length) return h('p', { class:'muted' }, done ? 'No refunds recorded yet.' : 'Nothing to refund.');
  return h('ul', { class:'rows' }, rows.map(r => h('li', {},
    h('span', {}, h('a', { class:'link mono', href:`#/orders/${r.ref}` }, r.ref),
      h('small', {}, `${r.name} · ${done ? `refunded ${dateTime(r.refundedAt)}${r.note ? ` · ${r.note}` : ''}` : `cancelled ${dateTime(r.cancelledAt)}${r.reason ? ` · ${r.reason}` : ''}`}`)),
    h('b', { class:'num' }, inr(r.total)))));
}

export async function render(view, { params }){
  const state = { kind:params.get('kind') || 'all', page:Number(params.get('page')) || 1 };
  const results = h('div', {}, loading());
  const tabs = h('nav', { class:'tabs', 'aria-label':'Payment type' });

  async function load(){
    const qs = new URLSearchParams({ ...(state.kind !== 'all' ? { kind:state.kind } : {}), ...(state.page > 1 ? { page:state.page } : {}) }).toString();
    history.replaceState(null, '', `#/payments${qs ? `?${qs}` : ''}`);
    let d;
    try { d = await api(`/payments${qs ? `?${qs}` : ''}`); } catch(err){ fill(results, problem(err)); return; }
    fill(tabs, KINDS.map(([k, label]) => h('a', { href:`#/payments${k === 'all' ? '' : `?kind=${k}`}`, 'aria-current':k === state.kind ? 'page' : null,
      on:{ click:e => { e.preventDefault(); state.kind = k; state.page = 1; load(); } } }, label)));
    fill(results,
      d.razorpay ? null : h('p', { class:'note' }, 'Razorpay is not connected, so customers pay to your UPI QR code and send the UTR, which staff confirm on the order. Add the Razorpay keys on the server to take UPI-app and card payments that confirm themselves.'),
      h('div', { class:'stats' },
        h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Received, last 30 days'), h('span', { class:'stat-value', title:inr(d.last30.amount) }, compactInr(d.last30.amount)), h('span', { class:'stat-sub' }, plural(d.last30.count, 'payment'))),
        h('div', { class:`stat ${d.last30.duplicates ? 'bad' : ''}` }, h('span', { class:'stat-label' }, 'Paid twice'), h('span', { class:'stat-value' }, num(d.last30.duplicates)), h('span', { class:'stat-sub' }, 'second payments to refund')),
        h('a', { class:`stat ${d.refundsDue.length ? 'bad' : ''}`, href:'#/orders?status=refund_due' }, h('span', { class:'stat-label' }, 'Refunds due'), h('span', { class:'stat-value' }, num(d.refundsDue.length)), h('span', { class:'stat-sub' }, inr(d.refundsDue.reduce((s, r) => s + r.total, 0))))),
      h('section', { class:'section' },
        d.payments.length ? table(COLUMNS, d.payments) : empty('No payments here yet.'),
        h('p', { class:'pager faint' }, d.total ? plural(d.total, 'payment') : null),
        pager(state.page, d.pages, page => { state.page = page; load(); })),
      h('div', { class:'grid-2 section' },
        h('section', { class:'card' }, h('h2', {}, 'Refunds due'), h('p', { class:'muted' }, 'Cancelled after the customer paid. Refund in the Razorpay dashboard or your bank, then record it on the order.'), refundList(d.refundsDue, false)),
        h('section', { class:'card' }, h('h2', {}, 'Recent refunds'), refundList(d.refunds, true))));
  }

  fill(view, pageHead('Payments', 'Money received for orders: by Razorpay, or to your UPI QR code confirmed with the UTR.'), tabs, results);
  await load();
}
