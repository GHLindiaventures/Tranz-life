// Returns & Replacements: approve/reject customer requests, ship replacements with courier tracking,
// restore/deduct stock accurately, and record refunds (owners). Shares action dialogs with orders.js.
import {
  ago, api, badge, copyButton, dateTime, empty, fill, formDialog, h, inr, loading, num, pageHead, pager, plural,
  problem, toast, utrText
} from './lib.js';

const TABS = [
  ['requested', 'Pending review'],
  ['approved', 'Approved'],
  ['shipped', 'Replacement shipped'],
  ['refund_due', 'Refund due'],
  ['completed', 'Completed'],
  ['rejected', 'Rejected'],
  ['all', 'All']
];
const TYPES = [['all', 'All'], ['return', 'Returns'], ['replacement', 'Replacements']];
const STATUS = {
  requested:['Pending review', 'wait'],
  approved:['Approved', 'info'],
  shipped:['Replacement shipped', 'info'],
  completed:['Completed', 'ok'],
  rejected:['Rejected', 'bad']
};
const COURIERS = ['Delhivery', 'Blue Dart', 'DTDC', 'India Post', 'Ekart', 'Xpressbees', 'Shadowfax', 'Ecom Express'];

function retBadge(r){
  const [label, tone] = STATUS[r.status] || [r.status, ''];
  return badge(label, tone);
}

function actionBtn(label, run, after, { tone = 'small' } = {}){
  return h('button', { class:`btn ${tone}`, type:'button', on:{ click:async e => {
    const b = e.currentTarget;
    b.disabled = true;
    try { const res = await run(); if (res) after(res.request || res); }
    catch(err){ toast(err.message, { tone:'bad' }); }
    finally { b.disabled = false; }
  } } }, label);
}

export function returnActions(r, { admin, onDone }){
  const post = (action, body) => api(`/returns/${encodeURIComponent(r.reqRef || r.id)}/${action}`, body);
  const done = updated => onDone?.(updated);
  const btns = [];

  if (r.status === 'requested'){
    btns.push(actionBtn('Approve', () => formDialog({
      title:`Approve ${r.reqRef || r.id}?`,
      text:r.type === 'return'
        ? `Approve return of ${plural(r.items.reduce((n, i) => n + i.qty, 0), 'item')} (${inr(r.refundAmount)} refundable).`
        : `Approve replacement for ${r.orderRef}.`,
      fields:[
        ...(r.type === 'return' ? [{
          name:'restoreStock', type:'checkbox', value:r.restoreStock,
          label:'Restore returned units back into sellable stock when completed (uncheck for damaged/expired items)'
        }] : []),
        { name:'adminNote', label:'Note to customer (optional)', placeholder:'e.g. Pickup arranged within 2 days' }
      ],
      submit:'Approve request',
      onSubmit:v => post('approve', v)
    }), done, { tone:'small primary' }));
  }

  if (r.status === 'approved' && r.type === 'return'){
    btns.push(actionBtn('Complete return', () => formDialog({
      title:`Complete return ${r.reqRef || r.id}`,
      text:`Confirm items were received back for ${r.orderRef}.`,
      fields:[
        { name:'restoreStock', type:'checkbox', value:r.restoreStock, label:'Add good returned units back into stock (tracked items only)' },
        { name:'adminNote', label:'Update note (optional)', value:r.adminNote || '' }
      ],
      submit:'Mark completed',
      onSubmit:v => post('complete', v)
    }), done, { tone:'small primary' }));
  }

  if (r.type === 'replacement' && ['approved', 'shipped'].includes(r.status)){
    const editing = r.status === 'shipped';
    btns.push(actionBtn(editing ? 'Edit tracking' : 'Ship replacement…', () => formDialog({
      title:`${editing ? 'Update replacement tracking' : 'Ship replacement'} · ${r.reqRef || r.id}`,
      text:'The customer sees the courier and tracking number on Order Details and Notifications.',
      fields:[
        { name:'courier', label:'Courier', value:r.courier || '', suggestions:COURIERS, required:true },
        { name:'trackingNo', label:'Tracking number (AWB)', value:r.trackingNo || '', required:true },
        ...(!r.stockUpdated ? [{ name:'deductStock', type:'checkbox', value:true, label:'Deduct replacement units from stock (tracked items only)' }] : []),
        { name:'adminNote', label:'Note (optional)', value:r.adminNote || '' }
      ],
      submit:editing ? 'Save tracking' : 'Ship replacement',
      onSubmit:v => post('ship', v)
    }), done, { tone:editing ? 'small ghost' : 'small primary' }));
  }

  if (r.type === 'replacement' && r.status === 'shipped'){
    btns.push(actionBtn('Mark completed', () => formDialog({
      title:`Complete replacement ${r.reqRef || r.id}`,
      text:'Mark this replacement as delivered / completed.',
      fields:[{ name:'adminNote', label:'Note (optional)', value:r.adminNote || '' }],
      submit:'Mark completed',
      onSubmit:v => post('complete', v)
    }), done, { tone:'small' }));
  }

  if (r.refundDue){
    if (admin?.role === 'owner'){
      const payHint = r.paymentId
        ? `Refund ${inr(r.refundAmount)} in Razorpay for payment ${r.paymentId}, then record it here.`
        : r.orderUtr
          ? `Send ${inr(r.refundAmount)} back from your bank/UPI app (order UTR ${utrText(r.orderUtr)}), then record the reference here.`
          : `Refund ${inr(r.refundAmount)} to the customer and record the reference here.`;
      btns.push(actionBtn(`Record refund (${inr(r.refundAmount)})`, () => formDialog({
        title:`Record refund · ${r.reqRef || r.id}`,
        text:payHint,
        fields:[{ name:'note', label:'Refund reference (optional)', placeholder:'e.g. rfnd_… or bank reference' }],
        submit:'Record refund',
        onSubmit:v => post('refund', v)
      }), done, { tone:'small primary' }));
    } else {
      btns.push(h('span', { class:'faint small' }, 'Owner records refunds'));
    }
  }

  if (['requested', 'approved'].includes(r.status) && !r.refundedAt){
    btns.push(actionBtn('Reject', () => formDialog({
      title:`Reject ${r.reqRef || r.id}?`,
      text:'Tell the customer why this request cannot be accepted.',
      fields:[{ name:'reason', label:'Reason (required)', placeholder:'e.g. Product seal opened outside damaged claim' }],
      submit:'Reject request',
      danger:true,
      onSubmit:v => post('reject', v)
    }), done, { tone:'small ghost' }));
  }

  return btns;
}

export async function render(view, { admin, params, onChange }){
  const state = {
    status:params.get('status') || 'requested',
    type:params.get('type') || 'all',
    q:params.get('q') || '',
    page:Number(params.get('page')) || 1
  };
  const tabs = h('nav', { class:'tabs', 'aria-label':'Return status' });
  const results = h('div', {}, loading());

  const reload = () => { onChange?.(); load(); };

  function card(r){
    const c = r.customer;
    const refundLine = r.type === 'return' ? (
      r.refundedAt
        ? h('p', { class:'muted small' }, `Refunded ${inr(r.refundAmount)} · ${dateTime(r.refundedAt)}${r.refundRef ? ` (${r.refundRef})` : ''}`)
        : r.status !== 'rejected'
          ? h('p', { class:'muted small' }, `Refund amount: ${inr(r.refundAmount)}${r.refundDue ? ' · Refund due' : ''}${r.stockUpdated ? ' · Returned units added to stock' : ''}`)
          : null
    ) : (r.trackingNo
      ? h('p', { class:'muted small' }, `Replacement shipped: ${r.courier} · `, h('span', { class:'mono' }, r.trackingNo), ' ', copyButton(r.trackingNo),
          r.stockUpdated ? ' · Stock deducted' : '')
      : r.stockUpdated ? h('p', { class:'muted small' }, 'Replacement stock deducted') : null);

    return h('article', { class:`card enquiry ${r.status === 'requested' ? 'new' : r.status === 'rejected' ? 'spam' : ''}` },
      h('header', {},
        h('div', {},
          h('b', {}, h('span', { class:'mono' }, r.reqRef), ' ', copyButton(r.reqRef)),
          c ? h('span', { class:'muted small' },
            h('a', { class:'link', href:`#/orders/${r.orderRef}` }, r.orderRef), ' · ',
            r.customerId ? h('a', { class:'link', href:`#/customers/${r.customerId}` }, c.name) : c.name,
            ` · +91 ${c.phone}`) : null),
        h('div', { class:'enquiry-meta' },
          badge(r.type === 'replacement' ? 'Replacement' : 'Return', r.type === 'replacement' ? 'info' : ''),
          retBadge(r),
          r.refundDue ? badge(`Refund due ${inr(r.refundAmount)}`, 'bad') : null,
          h('span', { class:'faint', title:dateTime(r.createdAt) }, ago(r.createdAt)))),
      h('ul', { class:'plain-list' },
        r.items.map(i => h('li', {}, `${num(i.qty)} × ${i.name} (${inr(i.price * i.qty)})`))),
      h('p', { class:'enquiry-text' },
        h('b', {}, `${r.reasonLabel}: `), r.customerNote || h('span', { class:'faint' }, '(no customer note)')),
      r.adminNote ? h('p', { class:'faint small' }, `Team note: ${r.adminNote}${r.decidedBy ? ` · ${r.decidedBy}` : ''}`) : null,
      refundLine,
      h('div', { class:'actions' }, ...returnActions(r, { admin, onDone:() => { toast('Updated.'); reload(); } })));
  }

  async function load(){
    const qs = new URLSearchParams({
      status:state.status,
      ...(state.type !== 'all' ? { type:state.type } : {}),
      ...(state.q ? { q:state.q } : {}),
      ...(state.page > 1 ? { page:state.page } : {})
    }).toString();
    history.replaceState(null, '', `#/returns?${qs}`);
    let d;
    try { d = await api(`/returns?${qs}`); } catch(err){ fill(results, problem(err)); return; }
    fill(tabs, TABS.map(([k, label]) => h('a', {
      href:`#/returns?status=${k}`,
      'aria-current':k === state.status ? 'page' : null,
      on:{ click:ev => { ev.preventDefault(); state.status = k; state.page = 1; load(); } }
    }, label, h('em', {}, num(d.counts[k] || 0)))));
    fill(results,
      d.returns.length ? h('div', { class:'stack' }, d.returns.map(card))
        : empty(state.q ? 'No return or replacement requests match this search.' : 'Nothing here right now.'),
      h('p', { class:'pager faint' }, d.total ? plural(d.total, 'request') : null),
      pager(state.page, d.pages, page => { state.page = page; load(); }));
  }

  let typing = 0;
  const search = h('input', { type:'search', value:state.q, placeholder:'Request ID, order ID, customer name, phone or item',
    on:{ input:e => { clearTimeout(typing); typing = setTimeout(() => { state.q = e.target.value.trim(); state.page = 1; load(); }, 300); } } });

  fill(view,
    pageHead('Returns & Replacements', 'Customer requests submitted within 7 days of delivery.'),
    tabs,
    h('div', { class:'filters' },
      h('div', { class:'segmented', role:'group', 'aria-label':'Type' },
        TYPES.map(([k, label]) => h('button', { type:'button', 'aria-pressed':String(state.type === k), on:{ click:e => {
          state.type = k; state.page = 1;
          e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          load();
        } } }, label))),
      h('label', { class:'field' }, h('span', {}, 'Search'), search),
      h('button', { class:'btn ghost', type:'button', on:{ click:() => {
        search.value = ''; state.q = ''; state.type = 'all'; state.page = 1;
        view.querySelectorAll('.segmented button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === 0)));
        load();
      } } }, 'Clear')),
    results);
  await load();
}
