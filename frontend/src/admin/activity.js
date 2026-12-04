// Activity log: every change made on the admin panel, who made it and when. Read-only.
import { ago, api, dateTime, empty, fill, h, loading, pageHead, pager, plural, problem, table } from './lib.js';

<<<<<<< HEAD
const FILTERS = [['', 'Everything'], ['order', 'Orders'], ['product', 'Products'], ['stock', 'Stock'], ['staff', 'Team & sign-ins'], ['enquiry', 'Enquiries'], ['certificate', 'Licences']];
=======
const FILTERS = [['', 'Everything'], ['order', 'Orders'], ['return', 'Returns'], ['support', 'Support'], ['product', 'Products'], ['stock', 'Stock'], ['staff', 'Team & sign-ins'], ['enquiry', 'Enquiries'], ['certificate', 'Licences']];
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
const ACTIONS = {
  'order.confirm':'Confirmed payment', 'order.reject':'Rejected payment', 'order.delivery':'Moved delivery step', 'order.ship':'Shipped order',
  'order.cancel':'Cancelled order', 'order.refund':'Recorded refund', 'order.notes':'Added note',
<<<<<<< HEAD
=======
  'return.approve':'Approved return/replacement', 'return.reject':'Rejected return/replacement', 'return.ship':'Shipped replacement',
  'return.complete':'Completed return/replacement', 'return.refund':'Recorded return refund',
  'support.reply':'Replied to support ticket', 'support.status':'Updated support ticket status',
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
  'product.create':'Added product', 'product.update':'Changed product', 'product.delete':'Deleted product',
  'product.image':'Changed photo', 'product.image_delete':'Removed photo',
  'stock.change':'Changed stock', 'stock.untrack':'Stopped counting stock',
  'staff.login':'Signed in', 'staff.create':'Added team member', 'staff.update':'Changed team member', 'staff.password':'Changed own password',
  'enquiry.status':'Updated enquiry',
  'certificate.create':'Added licence', 'certificate.update':'Changed licence', 'certificate.delete':'Deleted licence', 'certificate.document':'Uploaded document'
};
const STEP_WORD = { add:'added', remove:'removed', count:'counted' };

function item(r){
  if (r.entity === 'order' && r.entityId) return h('a', { class:'link mono', href:`#/orders/${r.entityId}` }, r.entityId);
<<<<<<< HEAD
=======
  if (r.entity === 'return' && r.entityId) return h('a', { class:'link mono', href:'#/returns?status=all' }, r.entityId);
  if (r.entity === 'support' && r.entityId) return h('a', { class:'link mono', href:`#/support?status=all&q=${encodeURIComponent(r.entityId)}` }, r.entityId);
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
  if ((r.entity === 'product' || r.entity === 'stock') && r.entityId) return h('a', { class:'link', href:`#/products/${r.entityId}` }, r.entityId);
  if (r.entity === 'enquiry') return h('a', { class:'link', href:'#/enquiries?status=all' }, 'enquiry');
  if (r.entity === 'certificate') return h('a', { class:'link', href:'#/compliance' }, 'licence');
  return r.entityId || '';
}

// what was sent, in a few words
function details(r){
  const d = r.detail || {};
  if (r.action === 'stock.change' && d.mode) return `${STEP_WORD[d.mode] || d.mode} ${d.qty}${d.note ? ` · ${d.note}` : ''}`;
  if (r.action === 'enquiry.status') return `→ ${d.status}`;
  const parts = Object.entries(d).filter(([, v]) => v !== '' && v !== null).map(([k, v]) => `${k}: ${v}`);
  return parts.length ? h('span', { class:'detail', title:parts.join('\n') }, parts.join(' · ')) : h('span', { class:'faint' }, '—');
}

const COLUMNS = [
  { title:'When', class:'nowrap', cell:r => [dateTime(r.at), h('span', { class:'sub' }, ago(r.at))] },
  { title:'Who', cell:r => r.by || h('span', { class:'faint' }, 'Removed account') },
  { title:'What', cell:r => ACTIONS[r.action] || r.action },
  { title:'Item', cell:item },
  { title:'Details', class:'hide-narrow', cell:details }
];

export async function render(view, { params }){
  const state = { entity:params.get('entity') || '', page:Number(params.get('page')) || 1 };
  const results = h('div', {}, loading());

  async function load(){
    const qs = new URLSearchParams({ ...(state.entity ? { entity:state.entity } : {}), ...(state.page > 1 ? { page:state.page } : {}) }).toString();
    history.replaceState(null, '', `#/activity${qs ? `?${qs}` : ''}`);
    let d;
    try { d = await api(`/activity${qs ? `?${qs}` : ''}`); } catch(err){ fill(results, problem(err)); return; }
    fill(results,
      d.rows.length ? table(COLUMNS, d.rows) : empty('Nothing here yet. Changes made on the panel appear here.'),
      h('p', { class:'pager faint' }, d.total ? plural(d.total, 'change') : null),
      pager(state.page, d.pages, page => { state.page = page; load(); }));
  }

  const select = h('select', { 'aria-label':'Show', on:{ change:e => { state.entity = e.target.value; state.page = 1; load(); } } },
    FILTERS.map(([k, label]) => h('option', { value:k, selected:k === state.entity }, label)));
  fill(view,
    pageHead('Activity log', 'Every change made on this panel, with who made it. Nothing here can be edited or deleted.'),
    h('div', { class:'filters' }, h('label', { class:'field narrow' }, h('span', {}, 'Show'), select)),
    results);
  await load();
}
