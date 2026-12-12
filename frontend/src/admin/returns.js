// Returns & Replacements: approve/reject customer requests, ship replacements with courier tracking,
// restore/deduct stock accurately, and record refunds (owners). Shares action dialogs with orders.js.
import {
  ago, api, badge, copyButton, dateTime, empty, fill, formDialog, gatewayLabel, h, inr, loading, num, pageHead, pager, plural,
  problem, toast
} from './lib.js';
import { whatsappLink } from './support.js';

const TABS = [
  ['requested', 'Pending review'],
  ['approved', 'Approved'],
  ['shipped', 'Replacement shipped'],
  ['refund_due', 'Refund due'],
  ['completed', 'Completed'],
  ['rejected', 'Rejected'],
  ['cancelled', 'Cancelled'],
  ['all', 'All']
];
const TYPES = [['all', 'All'], ['return', 'Returns'], ['replacement', 'Replacements']];
const STATUS = {
  requested:['Pending review', 'wait'],
  approved:['Approved', 'info'],
  shipped:['Replacement shipped', 'info'],
  completed:['Completed', 'ok'],
  rejected:['Rejected', 'bad'],
  cancelled:['Cancelled', '']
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
          label:'Restore returned units back into sellable stock when completed (uncheck for damaged/defective/expired items)'
        }] : []),
        { name:'adminNote', label:'Internal note (optional)', placeholder:'e.g. Pickup arranged within 2 days (staff only)' }
      ],
      submit:'Approve request',
      onSubmit:v => post('approve', v)
    }), done, { tone:'small primary' }));
  }

  if (r.status === 'approved' && r.type === 'return'){
    btns.push(actionBtn('Complete return', () => formDialog({
      title:`Complete return ${r.reqRef || r.id}`,
      text:`Confirm items were received back for ${r.orderRef}. The refund can be recorded after this.`,
      fields:[
        { name:'restoreStock', type:'checkbox', value:r.restoreStock, label:'Add good returned units back into stock (tracked items only)' }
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
        { name:'adminNote', label:'Internal note (optional)', value:r.adminNote || '' }
      ],
      submit:editing ? 'Save tracking' : 'Ship replacement',
      onSubmit:v => post('ship', v)
    }), done, { tone:editing ? 'small ghost' : 'small primary' }));
  }

  if (r.type === 'replacement' && r.status === 'shipped'){
    btns.push(actionBtn('Mark completed', () => formDialog({
      title:`Complete replacement ${r.reqRef || r.id}`,
      text:'Mark this replacement as delivered / completed.',
      fields:[],
      submit:'Mark completed',
      onSubmit:v => post('complete', v)
    }), done, { tone:'small' }));
  }

  if (r.refundDue){
    if (admin?.role === 'owner'){
      const isTestCard = String(r.paymentId || '').startsWith('pay_TEST');
      const payHint = isTestCard
        ? `Order paid via test card (${r.paymentId}). Record the refund reference below.`
        : r.paymentId
          ? `Refund ${inr(r.refundAmount)} in ${gatewayLabel(r.paymentGateway)} for payment ${r.paymentId}, then record it here.`
          : `Refund ${inr(r.refundAmount)} to the customer (${r.paymentMethod === 'card' ? 'Card' : 'UPI / bank'}) and record the reference here.`;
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
    }), done, { tone:'small ghost subtle-danger' }));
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
  const results = h('div', { class:'stack' }, loading('Loading return requests…'));
  let reqSeq = 0, typing = 0;

  const reload = () => { onChange?.(); load(); };

  function card(r){
    const c = r.customer;
    const refText = `${r.type === 'replacement' ? 'Replacement' : 'Return'} ${r.reqRef}`;
    const itemSummary = r.items.map(i => `${num(i.qty)} × ${i.name}`).join(', ');
    const returnNote = r.type === 'return'
      ? (r.refundedAt
          ? `Refunded ${inr(r.refundAmount)} on ${dateTime(r.refundedAt)}${r.refundRef ? ` (${r.refundRef})` : ''}`
          : !['rejected', 'cancelled'].includes(r.status) && r.stockUpdated ? 'Stock restored' : '')
      : '';
    const wa = whatsappLink(r, { plain:true, refText });

    return h('article', { class:`card q-card${r.status === 'requested' ? ' is-open' : r.status === 'rejected' ? ' is-muted' : ''}` },
      h('header', { class:'q-head' },
        h('div', { class:'q-head-l' },
          h('span', { class:`q-kind${r.type === 'replacement' ? ' info' : ''}` }, r.type === 'replacement' ? 'Replacement' : 'Return'),
          h('strong', { class:'q-title' }, r.reasonLabel || 'Return / Replacement'),
          h('span', { class:'mono q-ref' }, r.reqRef),
          copyButton(r.reqRef)),
        h('div', { class:'q-head-r' },
          r.refundDue ? badge(`Refund due ${inr(r.refundAmount)}`, 'bad') : null,
          retBadge(r),
          h('span', { class:'faint small', title:dateTime(r.createdAt) }, ago(r.createdAt)))),

      h('div', { class:'q-grid' },
        h('div', { class:'q-body' },
          h('p', { class:'q-item-line' }, h('b', {}, itemSummary), returnNote ? ` · ${returnNote}` : ''),
          r.customerNote ? h('p', { class:'q-msg' }, r.customerNote) : h('p', { class:'faint small' }, 'No additional note from customer.'),
          r.type === 'replacement' && (r.trackingNo || r.stockUpdated) ? h('p', { class:'q-item-line' },
            r.trackingNo ? [`Shipped via ${r.courier} · `, h('span', { class:'mono' }, r.trackingNo), ' ', copyButton(r.trackingNo)] : null,
            r.trackingNo && r.stockUpdated ? ' · ' : null,
            r.stockUpdated ? 'Stock deducted' : null) : null,
          r.adminNote ? h('div', { class:'q-reply' },
            h('div', { class:'q-reply-head' }, h('b', {}, `Team note${r.decidedBy ? ` · ${r.decidedBy}` : ''}`)),
            h('p', {}, r.adminNote)) : null),

        h('div', { class:'q-meta' },
          c ? h('div', { class:'q-kv' },
            h('small', {}, 'Customer'),
            h('div', { class:'q-kv-line' },
              r.customerId ? h('a', { href:`#/customers/${r.customerId}` }, c.name || 'Customer') : h('b', {}, c.name || 'Customer')),
            c.phone ? h('span', { class:'q-kv-sub' }, `+91 ${c.phone}`) : null) : null,
          h('div', { class:'q-kv' },
            h('small', {}, 'Order'),
            h('div', { class:'q-kv-line' },
              h('a', { class:'mono', href:`#/orders/${r.orderRef}` }, r.orderRef),
              r.type === 'return' && !['rejected', 'cancelled'].includes(r.status) ? h('span', {}, `· ${inr(r.refundAmount)}`) : null)))),

      h('footer', { class:'q-foot' },
        h('div', { class:'q-acts' }, ...returnActions(r, { admin, onDone:() => { toast('Updated.'); reload(); } })),
        h('div', { class:'q-links' },
          wa,
          h('a', { href:`#/orders/${r.orderRef}` }, 'Open order →'))));
  }

  const runSearch = (immediate = false) => {
    clearTimeout(typing);
    clearBtn.hidden = !search.value;
    const apply = () => { state.q = search.value.trim(); state.page = 1; load(); };
    if (immediate || !search.value.trim()) apply();
    else typing = setTimeout(apply, 300);
  };
  const search = h('input', {
    type:'search', value:state.q,
    placeholder:'Search request, order, customer or item…',
    'aria-label':'Search returns and replacements',
    on:{ input:() => runSearch(), search:() => runSearch(true) }
  });
  const clearBtn = h('button', {
    class:'btn small ghost', type:'button', hidden:!state.q,
    on:{ click:() => { clearTimeout(typing); search.value = ''; state.q = ''; state.page = 1; clearBtn.hidden = true; load(); search.focus(); } }
  }, 'Clear');

  async function load(){
    const seq = ++reqSeq;
    const qs = new URLSearchParams({
      status:state.status,
      ...(state.type !== 'all' ? { type:state.type } : {}),
      ...(state.q ? { q:state.q } : {}),
      ...(state.page > 1 ? { page:state.page } : {})
    }).toString();
    history.replaceState(null, '', `#/returns?${qs}`);
    clearBtn.hidden = !state.q && !search.value;
    let d;
    try { d = await api(`/returns?${qs}`); } catch(err){ if (seq === reqSeq) fill(results, problem(err)); return; }
    if (seq !== reqSeq) return;
    fill(tabs, TABS.map(([k, label]) => h('a', {
      href:`#/returns?status=${k}`,
      'aria-current':k === state.status ? 'page' : null,
      on:{ click:ev => { ev.preventDefault(); state.status = k; state.page = 1; load(); } }
    }, label, h('em', {}, num(d.counts[k] || 0)))));
    fill(results,
      d.returns.length ? d.returns.map(card)
        : empty(state.q ? 'No return or replacement requests match this search.' : 'Nothing here right now.'),
      d.total ? h('div', { class:'inbox-foot' },
        h('span', { class:'faint small' }, plural(d.total, 'request')),
        pager(state.page, d.pages, page => { state.page = page; load(); view.scrollIntoView(); })) : null);
  }

  fill(view,
    pageHead('Returns & Replacements', 'Customer requests, made within 48 hours of delivery (opened consumables do not qualify for change-of-mind returns).'),
    tabs,
    h('div', { class:'inbox-bar' },
      h('div', { class:'segmented', role:'group', 'aria-label':'Type' },
        TYPES.map(([k, label]) => h('button', { type:'button', 'aria-pressed':String(state.type === k), on:{ click:e => {
          state.type = k; state.page = 1;
          e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          load();
        } } }, label))),
      h('div', { class:'inbox-search' }, search, clearBtn)),
    results);
  await load();
}
