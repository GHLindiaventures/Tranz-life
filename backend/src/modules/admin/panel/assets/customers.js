// Customers: the list (search, pages, export) and one customer with their details, addresses and orders.
// Customer details are shown, never edited here: customers change them in their own account.
import {
  ago, api, date, dateTime, deliveryBadge, download, empty, fill, h, inr, loading, num, pageHead, pager, paymentBadge,
  plural, problem, table, toast
} from './lib.js';

const COLUMNS = [
  { title:'Customer', cell:c => [h('a', { class:'link', href:`#/customers/${c.id}` }, c.name || 'No name yet'), h('span', { class:'sub' }, c.phone ? `+91 ${c.phone}` : c.loginEmail)] },
  { title:'Email', class:'hide-narrow', cell:c => c.email || c.loginEmail || h('span', { class:'faint' }, '—') },
  { title:'Joined', class:'hide-narrow', cell:c => date(c.memberSince) },
  { title:'Orders', class:'right num', cell:c => num(c.orders) },
  { title:'Paid in all', class:'right num', cell:c => inr(c.spent) },
  { title:'Last order', class:'hide-narrow', cell:c => c.lastOrderAt ? ago(c.lastOrderAt) : h('span', { class:'faint' }, 'Never') }
];

export async function renderList(view, { params, admin, go }){
  const state = { q:params.get('q') || '', page:Number(params.get('page')) || 1 };
  const results = h('div', {}, loading());
  const qs = () => new URLSearchParams(Object.entries({ q:state.q, page:state.page > 1 ? state.page : '' }).filter(([, v]) => v)).toString();

  async function load(){
    history.replaceState(null, '', `#/customers${qs() ? `?${qs()}` : ''}`);
    let data;
    try { data = await api(`/customers?${qs()}`); } catch(err){ fill(results, problem(err)); return; }
    fill(results,
      data.customers.length ? table(COLUMNS, data.customers, c => go(`#/customers/${c.id}`))
        : empty(state.q ? 'No customers match this search.' : 'No customers yet. A customer account is made the first time someone logs in on the website.'),
      h('p', { class:'pager faint' }, data.total ? plural(data.total, 'customer') : null),
      pager(state.page, data.pages, page => { state.page = page; load(); }));
  }

  let typing = 0;
  fill(view,
    pageHead('Customers', 'Everyone with an account, newest first.',
      admin.role === 'owner' ? h('button', { class:'btn', type:'button', on:{ click:async () => {
        try { await download(`/customers/export${state.q ? `?q=${encodeURIComponent(state.q)}` : ''}`); } catch(err){ toast(err.message, { tone:'bad' }); }
      } } }, 'Export CSV') : null),
    h('div', { class:'filters' }, h('label', { class:'field' }, h('span', {}, 'Search'),
      h('input', { type:'search', value:state.q, placeholder:'Name, mobile number or email', on:{ input:e => {
        clearTimeout(typing); typing = setTimeout(() => { state.q = e.target.value.trim(); state.page = 1; load(); }, 350);
      } } }))),
    results);
  await load();
}

export async function renderDetail(view, { id, go }){
  const back = h('a', { class:'back', href:'#/customers' }, '← Customers');
  fill(view, back, loading());
  let data;
  try { data = await api(`/customers/${encodeURIComponent(id)}`); } catch(err){ fill(view, back, problem(err)); return; }
  const { customer:c, addresses, orders } = data;

  fill(view, back,
    pageHead(c.name || 'No name yet', `Customer since ${date(c.memberSince)}`),
    h('div', { class:'stats' },
      h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Orders'), h('span', { class:'stat-value' }, num(c.orders))),
      h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Paid in all'), h('span', { class:'stat-value' }, inr(c.spent))),
      h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Last order'), h('span', { class:'stat-value' }, c.lastOrderAt ? date(c.lastOrderAt) : '—'))),
    h('div', { class:'detail section' },
      h('section', { class:'card' }, h('h2', {}, 'Orders'),
        orders.length ? table([
          { title:'Order', cell:o => h('a', { class:'link mono', href:`#/orders/${o.ref}` }, o.ref) },
          { title:'Placed', class:'hide-narrow', cell:o => dateTime(o.createdAt) },
          { title:'Total', class:'right num', cell:o => inr(o.total) },
          { title:'Payment', cell:paymentBadge },
          { title:'Delivery', cell:o => deliveryBadge(o) || h('span', { class:'faint' }, '—') }
        ], orders, o => go(`#/orders/${o.ref}`)) : empty('No orders yet.')),
      h('div', { class:'stack' },
        h('section', { class:'card' }, h('h2', {}, 'Details'),
          h('dl', { class:'kv' },
            h('dt', {}, 'Mobile'), h('dd', {}, c.phone ? h('a', { href:`tel:+91${c.phone}` }, `+91 ${c.phone}`) : '—'),
            h('dt', {}, 'Email'), h('dd', {}, c.email ? h('a', { href:`mailto:${c.email}` }, c.email) : '—'),
            c.loginEmail && c.loginEmail !== c.email ? [h('dt', {}, 'Logs in with'), h('dd', {}, c.loginEmail)] : null,
            h('dt', {}, 'Gender'), h('dd', {}, c.gender ? c.gender[0].toUpperCase() + c.gender.slice(1) : '—'),
            h('dt', {}, 'Last login'), h('dd', {}, c.lastLoginAt ? dateTime(c.lastLoginAt) : '—'))),
        h('section', { class:'card' }, h('h2', {}, plural(addresses.length, 'saved address', 'saved addresses')),
          addresses.length ? h('ul', { class:'history' }, addresses.map(a => h('li', {},
            h('b', {}, a.name, ' ', a.isDefault ? h('span', { class:'badge ok' }, 'Default') : null, ' ', h('span', { class:'badge' }, a.label)),
            h('span', { class:'sub' }, `${a.address}${a.landmark ? `, ${a.landmark}` : ''}, ${a.city}, ${a.state} ${a.pincode} · +91 ${a.phone}`)))) : empty('None saved.')))));
}
