// Orders: the list (tabs, search, dates, pages, export) and one order in full, with the next step to take on it.
import {
  ago, api, badge, confirmDialog, copyButton, date, dateTime, deliveryBadge, download, empty, fill, formDialog, h, inr,
  loading, num, pageHead, pager, PAYMENT, paymentBadge, plural, problem, STEP, table, toast, utrText
} from './lib.js';
import { returnActions } from './returns.js';
import { supportActions, supportStatusBadge } from './support.js';

const TABS = [
  ['all', 'All'], ['verifying', 'Verify UTR'], ['awaiting_payment', 'Awaiting payment'], ['to_pack', 'To pack'],
  ['to_ship', 'To ship'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['rejected', 'UTR rejected'],
  ['cancelled', 'Cancelled'], ['refund_due', 'Refund due']
];
const COURIERS = ['Delhivery', 'Blue Dart', 'DTDC', 'India Post', 'Ekart', 'Xpressbees', 'Shadowfax', 'Ecom Express'];
const NEW_FOR_MS = 2 * 3600e3; // an order placed in the last two hours shows a "New" badge

// ---------- the list ----------
function query(state){
  const p = new URLSearchParams();
  for (const k of ['status', 'q', 'from', 'to']) if (state[k] && !(k === 'status' && state[k] === 'all')) p.set(k, state[k]);
  if (state.page > 1) p.set('page', state.page);
  return p.toString();
}

function orderRow(o){
  return [
    h('a', { class:'link mono', href:`#/orders/${o.ref}` }, o.ref),
    Date.now() - new Date(o.createdAt) < NEW_FOR_MS ? [' ', badge('New', 'new')] : null
  ];
}

const COLUMNS = [
  { title:'Order', cell:orderRow },
  { title:'Placed', class:'hide-narrow nowrap', cell:o => [dateTime(o.createdAt), Date.now() - new Date(o.createdAt) < 864e5 ? h('span', { class:'sub' }, ago(o.createdAt)) : null] },
  { title:'Customer', cell:o => [o.customer.name, h('span', { class:'sub' }, `+91 ${o.customer.phone}`)] },
  { title:'Items', class:'hide-narrow right', cell:o => num(o.items.reduce((n, i) => n + i.qty, 0)) },
  { title:'Total', class:'right num', cell:o => inr(o.total) },
  { title:'Payment', cell:paymentBadge },
  { title:'Delivery', cell:o => deliveryBadge(o) || h('span', { class:'faint' }, '—') }
];

export async function renderList(view, { params, admin, go, refreshCounts }){
  const state = { status:params.get('status') || 'all', q:params.get('q') || '', from:params.get('from') || '', to:params.get('to') || '', page:Number(params.get('page')) || 1 };
  const tabs = h('nav', { class:'tabs', 'aria-label':'Order status' });
  const results = h('div', {}, loading());

  async function load(){
    history.replaceState(null, '', `#/orders${query(state) ? `?${query(state)}` : ''}`);
    let data;
    try { data = await api(`/orders?${query(state)}`); } catch(err){ fill(results, problem(err)); return; }
    fill(tabs, TABS.map(([key, label]) => h('a', {
      href:`#/orders?${query({ ...state, status:key, page:1 })}`, 'aria-current':key === state.status ? 'page' : null
    }, label, key === 'all' ? null : h('em', {}, num(data.counts[key] || 0)))));
    refreshCounts(data.counts);
    const filtered = state.q || state.from || state.to;
    fill(results,
      data.orders.length ? table(COLUMNS, data.orders, o => go(`#/orders/${o.ref}`))
        : empty(filtered ? 'No orders match this search.' : 'No orders here.'),
      h('p', { class:'pager faint' }, data.total ? plural(data.total, 'order') : null),
      pager(state.page, data.pages, page => { state.page = page; load(); view.scrollIntoView(); }));
  }

  let typing = 0;
  const set = (key, value) => { state[key] = value; state.page = 1; load(); };
  const search = h('input', { type:'search', value:state.q, placeholder:'Order number, name, phone or email',
    on:{ input:e => { clearTimeout(typing); typing = setTimeout(() => set('q', e.target.value.trim()), 350); } } });
  const from = h('input', { type:'date', value:state.from, on:{ change:e => set('from', e.target.value) } });
  const to = h('input', { type:'date', value:state.to, on:{ change:e => set('to', e.target.value) } });

  fill(view,
    pageHead('Orders', 'Every order placed on the website, newest first.',
      admin.role === 'owner' ? h('button', { class:'btn', type:'button', on:{ click:async () => {
        try { await download(`/orders/export?${query({ ...state, page:1 })}`); } catch(err){ toast(err.message, { tone:'bad' }); }
      } } }, 'Export CSV') : null),
    tabs,
    h('div', { class:'filters' },
      h('label', { class:'field' }, h('span', {}, 'Search'), search),
      h('label', { class:'field date' }, h('span', {}, 'From'), from),
      h('label', { class:'field date' }, h('span', {}, 'To'), to),
      h('button', { class:'btn ghost', type:'button', on:{ click:() => {
        search.value = from.value = to.value = ''; state.q = state.from = state.to = ''; state.page = 1; load();
      } } }, 'Clear')),
    results);
  await load();
}

// ---------- one order ----------
const EVENT = {
  placed:'Order placed', utr_submitted:'Customer sent a UTR', utr_confirmed:'Payment confirmed', utr_rejected:'UTR rejected',
  paid:'Paid through Razorpay', paid_twice:'Paid a second time', paid_after_cancel:'Paid after it was cancelled',
  packed:'Packed', shipped:'Shipped', out_for_delivery:'Out for delivery', delivered:'Delivered', cancelled:'Cancelled',
  refunded:'Refund recorded', return_requested:'Return / replacement requested', return_approved:'Return / replacement approved',
  return_rejected:'Return / replacement rejected', replacement_shipped:'Replacement shipped',
  return_completed:'Return / replacement completed', return_refunded:'Return refund recorded',
  support_opened:'Support ticket opened', support_replied:'Support reply sent',
  support_resolved:'Support ticket resolved', support_reopened:'Support ticket reopened', note:'Note'
};

function eventText(e){
  const d = e.detail || {};
  switch (e.type){
    case 'utr_submitted': case 'utr_confirmed': return d.utr ? `UTR ${utrText(d.utr)}` : null;
    case 'utr_rejected': return `UTR ${utrText(d.utr)}: ${d.reason}`;
    case 'paid': return d.paymentId ? `Razorpay ${d.paymentId}` : null;
    case 'paid_twice': case 'paid_after_cancel': return `Razorpay ${d.paymentId}: refund it from the Razorpay dashboard`;
    case 'shipped': return d.trackingNo ? `${d.courier} · ${d.trackingNo}` : null;
    case 'cancelled': return d.reason + (d.refundDue ? ' (refund due)' : '');
    case 'refunded': return [d.amount ? inr(d.amount) : null, d.note].filter(Boolean).join(' · ') || null;
    case 'return_requested': return `${d.reqRef} (${d.type}) · ${d.reasonLabel || d.reason}`;
    case 'return_approved': return [d.reqRef, d.note].filter(Boolean).join(' · ') || null;
    case 'return_rejected': return [d.reqRef, d.reason].filter(Boolean).join(' · ') || null;
    case 'replacement_shipped': return `${d.reqRef}: ${d.courier} · ${d.trackingNo}`;
    case 'return_completed': return d.reqRef || null;
    case 'return_refunded': return [d.reqRef, d.amount ? inr(d.amount) : null, d.note].filter(Boolean).join(' · ') || null;
    case 'support_opened': return [d.ticketRef, d.topicLabel || d.topic].filter(Boolean).join(' · ') || null;
    case 'support_replied': case 'support_resolved': return [d.ticketRef, d.reply].filter(Boolean).join(' · ') || null;
    case 'support_reopened': return d.ticketRef || null;
    default: return null;
  }
}

function whatsapp(o){
  const first = o.customer.name.split(' ')[0];
  const text = o.status === 'paid' && o.trackingNo ? `Hi ${first}, your TranzLife order ${o.ref} has shipped with ${o.courier}. Tracking number: ${o.trackingNo}.`
    : o.status === 'paid' ? `Hi ${first}, your TranzLife order ${o.ref} (${inr(o.total)}) is confirmed. Thank you!`
    : o.status === 'rejected' ? `Hi ${first}, we could not find your payment for TranzLife order ${o.ref} (UTR ${o.utr}). Could you check the UTR in your UPI app?`
    : `Hi ${first}, this is TranzLife about your order ${o.ref} (${inr(o.total)}).`;
  return `https://wa.me/91${o.customer.phone}?text=${encodeURIComponent(text)}`;
}

// a button that runs an admin step and redraws the order with the answer
function stepButton(label, run, after, { tone = '' } = {}){
  return h('button', { class:`btn ${tone}`, type:'button', on:{ click:async e => {
    const b = e.currentTarget;
    b.disabled = true;
    try { const updated = await run(); if (updated) after(updated); }
    catch(err){ toast(err.message, { tone:'bad' }); }
    finally { b.disabled = false; }
  } } }, label);
}

// the card at the top: what the order is waiting for, and the buttons to move it on
function nextStep(o, { admin, done }){
  const post = (path, body) => api(`/orders/${o.ref}/${path}`, body);
  const cancel = stepButton('Cancel order', () => formDialog({
    title:`Cancel ${o.ref}?`,
    text:o.status === 'paid' ? `It is paid: its items go back into stock, and you then refund ${inr(o.total)} to the customer.` : 'The customer sees the reason in My Orders.',
    fields:[{ name:'reason', label:'Reason (the customer sees it)', value:'Cancelled at your request.' }],
    submit:'Cancel order', danger:true, onSubmit:v => post('cancel', v)
  }), done, { tone:'danger' });
  const markPaid = (label, tone) => stepButton(label, () => formDialog({
    title:'Mark as paid', text:`Enter the UTR of the ${inr(o.total)} payment you found in your bank or UPI app.`,
    fields:[{ name:'utr', label:'UTR (12 digits)', value:o.utr || '', inputMode:'numeric', required:true }],
    submit:'Mark paid', onSubmit:v => post('confirm', v)
  }), done, { tone });
  const move = (step, tone = 'primary') => stepButton(`Mark ${STEP[step].toLowerCase()}`, () => post('delivery', { step }), done, { tone });
  const ship = (label, tone = 'primary') => stepButton(label, () => formDialog({
    title:`Ship ${o.ref}`, text:'The customer sees the courier and tracking number in My Orders.',
    fields:[
      { name:'courier', label:'Courier', value:o.courier || '', suggestions:COURIERS, required:true },
      { name:'trackingNo', label:'Tracking number (AWB)', value:o.trackingNo || '', required:true }
    ],
    submit:'Save and mark shipped', onSubmit:v => post('ship', v)
  }), done, { tone });

  const card = (tone, text, ...buttons) => h('section', { class:`card next-step ${tone}` },
    h('h2', {}, 'Next step'), h('p', {}, text), buttons.length ? h('div', { class:'actions' }, buttons) : null);

  if (o.status === 'verifying') return card('wait',
    `The customer sent UTR ${utrText(o.utr)} ${ago(o.utrSubmittedAt)}. Find this UTR and ${inr(o.total)} in your bank or UPI app before you confirm: a UTR typed by a customer is not proof of payment.`,
    stepButton('Confirm payment', async () => await confirmDialog({ title:'Confirm this payment?', text:`You found UTR ${utrText(o.utr)} for ${inr(o.total)} in your bank or UPI app.`, confirm:'Confirm payment' }) && post('confirm', {}), done, { tone:'primary' }),
    stepButton('Reject UTR', () => formDialog({
      title:'Reject this UTR', text:'The customer sees the reason and can send a corrected UTR.',
      fields:[{ name:'reason', label:'Reason', value:'We could not find this payment in our bank account.' }],
      submit:'Reject', danger:true, onSubmit:v => post('reject', v)
    }), done),
    cancel);
  if (o.status === 'awaiting_payment') return card('wait',
    `Waiting for the customer to pay ${inr(o.total)}. Razorpay payments confirm by themselves. If you found the money in your bank without a UTR from the customer, mark it paid.`,
    markPaid('Mark paid (enter UTR)', ''), cancel);
  if (o.status === 'rejected') return card('bad', `You rejected UTR ${utrText(o.utr)}: “${o.rejectedReason}”. The customer can send a corrected one.`,
    markPaid('Confirm anyway', ''), cancel);
  if (o.status === 'cancelled'){
    if (o.refund) return card('', `Cancelled ${dateTime(o.cancelledAt)}: “${o.cancelReason}”. Refunded ${dateTime(o.refund.at)}${o.refund.note ? ` (${o.refund.note})` : ''}.`);
    if (!o.refundDue) return card('', `Cancelled ${dateTime(o.cancelledAt)}: “${o.cancelReason}”.`);
    const how = o.payment ? `Refund it in the Razorpay dashboard (Transactions → Payments → ${o.payment.id} → Refund).` : `Send it back from your bank or UPI app (the customer paid by UTR ${utrText(o.utr)}).`;
    return card('bad', `Cancelled ${dateTime(o.cancelledAt)}: “${o.cancelReason}”. ${inr(o.total)} must go back to the customer. ${how} Then record the refund here.`,
      admin.role === 'owner' ? stepButton('Record refund', () => formDialog({
        title:'Record the refund', text:`${inr(o.total)} went back to ${o.customer.name}.`,
        fields:[{ name:'note', label:'Refund reference (optional)', placeholder:'e.g. rfnd_… or bank reference' }],
        submit:'Record refund', onSubmit:v => post('refund', v)
      }), done, { tone:'primary' }) : h('span', { class:'faint' }, 'An owner records refunds.'));
  }
  // paid
  if (!o.deliveryStep) return card('', 'Paid. Pack the order next.', move('packed'), ship('Ship…', ''), cancel);
  if (o.deliveryStep === 'packed') return card('', 'Packed. Ship it next and add the tracking number.', ship('Ship…'), cancel);
  if (o.deliveryStep === 'shipped') return card('', `Shipped${o.trackingNo ? ` with ${o.courier}, tracking number ${o.trackingNo}` : ''}.`,
    move('out_for_delivery'), move('delivered', ''), ship(o.trackingNo ? 'Edit tracking' : 'Add tracking', 'ghost'));
  if (o.deliveryStep === 'out_for_delivery') return card('', 'Out for delivery.', move('delivered'));
  return card('', `Delivered ${dateTime(o.history.findLast(e => e.type === 'delivered')?.at)}.`);
}

function itemsCard(o){
  return h('section', { class:'card' }, h('h2', {}, plural(o.items.reduce((n, i) => n + i.qty, 0), 'item')),
    h('table', { class:'lines' }, h('tbody', {}, o.items.map(i => h('tr', {},
      h('td', {}, h('b', {}, i.name), h('span', { class:'sub' }, `${num(i.qty)} × ${inr(i.price)}`)),
      h('td', { class:'right num' }, inr(i.total)))))),
    h('div', { class:'totals num' },
      h('div', {}, h('span', {}, 'Items'), h('span', {}, inr(o.subtotal))),
      h('div', {}, h('span', {}, 'Delivery'), h('span', {}, o.shipping ? inr(o.shipping) : 'Free')),
      h('div', { class:'grand' }, h('span', {}, 'Total'), h('span', {}, inr(o.total)))));
}

function historyCard(o, done){
  const text = h('textarea', { rows:2, placeholder:'A note for the team (customers never see it)', 'aria-label':'Note' });
  const add = h('button', { class:'btn', type:'submit' }, 'Add note');
  return h('section', { class:'card' }, h('h2', {}, 'History'),
    h('ol', { class:'history' }, o.history.map(e => h('li', { class:e.type === 'note' ? 'note' : '' },
      h('b', {}, EVENT[e.type] || e.type),
      h('span', { class:'when' }, `${dateTime(e.at)}${e.by ? ` · ${e.by}` : ''}`),
      e.type === 'note' ? h('p', { class:'text' }, e.detail.text) : eventText(e) ? h('span', { class:'sub' }, eventText(e)) : null))),
    h('form', { class:'note-form', on:{ submit:async e => {
      e.preventDefault();
      if (!text.value.trim()) return;
      add.disabled = true;
      try { done(await api(`/orders/${o.ref}/notes`, { text:text.value })); }
      catch(err){ toast(err.message, { tone:'bad' }); add.disabled = false; }
    } } }, text, add));
}

function sideCards(o){
  const c = o.customer, pay = o.payment;
  return h('div', { class:'stack' },
    h('section', { class:'card' }, h('h2', {}, 'Customer'),
      h('dl', { class:'kv' },
        h('dt', {}, 'Name'), h('dd', {}, c.name),
        h('dt', {}, 'Mobile'), h('dd', {}, h('a', { href:`tel:+91${c.phone}` }, `+91 ${c.phone}`)),
        h('dt', {}, 'Email'), h('dd', {}, c.email ? h('a', { href:`mailto:${c.email}` }, c.email) : '—'),
        h('dt', {}, 'Account'), h('dd', {}, o.customerId
          ? h('a', { class:'link', href:`#/customers/${o.customerId}` }, o.account ? `${plural(o.account.orders, 'order')} · ${inr(o.account.spent)} paid` : 'Open')
          : 'Guest order')),
      h('p', {}, h('a', { class:'btn small', href:whatsapp(o), target:'_blank', rel:'noopener noreferrer' }, `WhatsApp ${c.name.split(' ')[0]} ↗`))),
    h('section', { class:'card' }, h('h2', {}, 'Delivery address'),
      h('p', { class:'muted' }, c.name, h('br'), c.address, h('br'), `${c.city}, ${c.state} ${c.pincode}`, h('br'), `+91 ${c.phone}`)),
    o.trackingNo ? h('section', { class:'card' }, h('h2', {}, 'Shipment'),
      h('dl', { class:'kv' }, h('dt', {}, 'Courier'), h('dd', {}, o.courier),
        h('dt', {}, 'Tracking'), h('dd', {}, h('span', { class:'mono' }, o.trackingNo), copyButton(o.trackingNo)))) : null,
    h('section', { class:'card' }, h('h2', {}, 'Payment'),
      h('dl', { class:'kv' },
        h('dt', {}, 'Status'), h('dd', {}, paymentBadge(o)),
        pay ? [
          h('dt', {}, 'Paid by'), h('dd', {}, `${pay.method === 'card' ? 'Card' : 'UPI'} · Razorpay`),
          h('dt', {}, 'Payment ID'), h('dd', {}, h('span', { class:'mono' }, pay.id), copyButton(pay.id)),
          pay.rrn ? [h('dt', {}, 'UTR'), h('dd', {}, h('span', { class:'mono' }, utrText(pay.rrn)))] : null,
          pay.vpa ? [h('dt', {}, 'From'), h('dd', {}, pay.vpa)] : null
        ] : o.utr ? [
          h('dt', {}, 'UTR'), h('dd', {}, h('span', { class:'mono' }, utrText(o.utr)), copyButton(o.utr)),
          o.utrSubmittedAt ? [h('dt', {}, 'Sent'), h('dd', {}, dateTime(o.utrSubmittedAt))] : null
        ] : null,
        o.paidAt ? [h('dt', {}, 'Paid'), h('dd', {}, dateTime(o.paidAt))] : null),
      o.extraPayments.length ? h('p', { class:'note bad' }, `Paid twice: Razorpay payment ${o.extraPayments.map(p => p.id).join(', ')} paid ${inr(o.total)} again. Refund it from the Razorpay dashboard.`) : null),
    o.orderReview ? h('section', { class:'card' }, h('h2', {}, 'Order feedback'),
      h('p', {}, h('b', {}, `${'★'.repeat(o.orderReview.rating)}${'☆'.repeat(5 - o.orderReview.rating)} (${o.orderReview.rating}/5)`),
        h('span', { class:'sub' }, dateTime(o.orderReview.at))),
      o.orderReview.comment ? h('p', { class:'muted' }, o.orderReview.comment) : null) : null);
}

// the printable invoice (hidden on screen; Print shows only this)
function invoice(o){
  const c = o.customer;
  return h('section', { class:'invoice' },
    h('div', { class:'inv-head' },
      h('div', {}, h('h1', {}, 'TranzLife Biosciences'), h('p', {}, 'Tax invoice / packing slip')),
      h('div', {}, h('p', {}, h('b', {}, `Order ${o.ref}`)), h('p', {}, `Placed ${date(o.createdAt)}`), o.paidAt ? h('p', {}, `Paid ${date(o.paidAt)}`) : null)),
    h('div', { class:'inv-parties' },
      h('div', {}, h('b', {}, 'Ship to'), h('p', {}, c.name, h('br'), c.address, h('br'), `${c.city}, ${c.state} ${c.pincode}`, h('br'), `+91 ${c.phone}`)),
      h('div', {}, h('b', {}, 'Payment'), h('p', {}, PAYMENT[o.status].label, h('br'), o.payment ? `Razorpay ${o.payment.id}` : o.utr ? `UTR ${o.utr}` : ''))),
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', { class:'right' }, 'Qty'), h('th', { class:'right' }, 'Price'), h('th', { class:'right' }, 'Total'))),
      h('tbody', {}, o.items.map(i => h('tr', {}, h('td', {}, i.name), h('td', { class:'right' }, num(i.qty)), h('td', { class:'right' }, inr(i.price)), h('td', { class:'right' }, inr(i.total)))),
        h('tr', {}, h('td', { colSpan:3, class:'right' }, 'Delivery'), h('td', { class:'right' }, o.shipping ? inr(o.shipping) : 'Free')),
        h('tr', {}, h('td', { colSpan:3, class:'right' }, h('b', {}, 'Total (prices include taxes)')), h('td', { class:'right' }, h('b', {}, inr(o.total)))))),
    h('p', {}, 'Thank you for shopping with TranzLife.'));
}

function printInvoice(){
  document.body.classList.add('printing');
  window.addEventListener('afterprint', () => document.body.classList.remove('printing'), { once:true });
  window.print();
}

function returnsCard(o, { admin, reload }){
  const list = o.returns || [];
  if (!list.length) return null;
  const tone = { requested:'wait', approved:'info', shipped:'info', completed:'ok', rejected:'bad' };
  const label = { requested:'Pending review', approved:'Approved', shipped:'Replacement shipped', completed:'Completed', rejected:'Rejected' };
  const payMeta = { paymentId:o.payment?.id, orderUtr:o.utr };
  return h('section', { class:'card' },
    h('div', { class:'card-head' }, h('h2', {}, 'Returns & replacements'),
      h('a', { class:'link small', href:'#/returns?status=all' }, 'Open Returns →')),
    h('div', { class:'stack' }, list.map(r => h('div', { class:'note' },
      h('p', {}, h('b', { class:'mono' }, r.reqRef), ' · ',
        badge(r.type === 'replacement' ? 'Replacement' : 'Return', r.type === 'replacement' ? 'info' : ''), ' ',
        badge(label[r.status] || r.status, tone[r.status] || ''), ' ',
        r.refundDue ? badge(`Refund due ${inr(r.refundAmount)}`, 'bad') : null),
      h('p', { class:'small' }, r.items.map(i => `${num(i.qty)} × ${i.name}`).join(', '),
        ` · Reason: ${r.reasonLabel || r.reason}${r.customerNote ? ` — “${r.customerNote}”` : ''}`),
      r.trackingNo ? h('p', { class:'small' }, `Replacement tracking: ${r.courier} · `, h('span', { class:'mono' }, r.trackingNo)) : null,
      r.refundedAt ? h('p', { class:'small' }, `Refunded ${inr(r.refundAmount)} on ${dateTime(r.refundedAt)}${r.refundRef ? ` (${r.refundRef})` : ''}`) : null,
      r.adminNote ? h('p', { class:'faint small' }, `Note: ${r.adminNote}`) : null,
      h('div', { class:'actions', style:'margin-top:8px' }, ...returnActions({ ...r, ...payMeta }, { admin, onDone:reload }))))));
}

function supportCard(o, { reload }){
  const list = o.supportTickets || [];
  if (!list.length) return null;
  return h('section', { class:'card' },
    h('div', { class:'card-head' }, h('h2', {}, `Order support (${list.length})`),
      h('a', { class:'link small', href:`#/support?status=all&q=${encodeURIComponent(o.ref)}` }, 'Open Support →')),
    h('div', { class:'stack' }, list.map(t => h('div', { class:'note', style:'margin-bottom:0' },
      h('div', { class:'enquiry-card-top' },
        h('div', { class:'ticket-title-row' },
          h('strong', {}, t.topicLabel || t.topic),
          h('span', { class:'mono ticket-id' }, t.ticketRef),
          supportStatusBadge(t.status)),
        h('span', { class:'faint small', title:dateTime(t.createdAt) }, ago(t.createdAt))),
      h('p', { class:'enquiry-inline-msg' }, t.customerMessage),
      t.adminReply ? h('div', { class:'support-reply' },
        h('div', { class:'support-reply-head' },
          h('b', {}, `TranzLife Care · ${t.repliedBy || 'Staff'}`),
          t.repliedAt ? h('small', { class:'faint' }, dateTime(t.repliedAt)) : null),
        h('p', {}, t.adminReply)) : null,
      h('div', { class:'actions', style:'margin-top:10px' }, ...supportActions({ ...t, customer:o.customer }, { onDone:reload }))))));
}

export async function renderDetail(view, { ref, admin, refreshCounts, onChange }){
  fill(view, h('a', { class:'back', href:'#/orders' }, '← Orders'), loading('Loading the order…'));
  const reload = async () => {
    try { const fresh = await api(`/orders/${encodeURIComponent(ref)}`); draw(fresh); toast('Saved.'); refreshCounts(); onChange?.(); }
    catch(err){ toast(err.message, { tone:'bad' }); }
  };
  let o;
  try { o = await api(`/orders/${encodeURIComponent(ref)}`); }
  catch(err){ fill(view, h('a', { class:'back', href:'#/orders' }, '← Orders'), problem(err)); return; }

  const draw = order => {
    o = { ...o, ...order };
    fill(view,
      h('a', { class:'back', href:'#/orders' }, '← Orders'),
      pageHead([h('span', { class:'mono' }, o.ref), ' ', copyButton(o.ref)], [`Placed ${dateTime(o.createdAt)} · `, paymentBadge(o), ' ', deliveryBadge(o)],
        h('button', { class:'btn', type:'button', on:{ click:printInvoice } }, 'Print invoice')),
      h('div', { class:'detail' },
        h('div', { class:'stack' }, nextStep(o, { admin, done:updated => { draw(updated); toast('Saved.'); refreshCounts(); } }),
          returnsCard(o, { admin, reload }), supportCard(o, { reload }), itemsCard(o), historyCard(o, draw)),
        sideCards(o)),
      invoice(o));
  };
  draw(o);
}
