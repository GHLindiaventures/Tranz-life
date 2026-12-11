// Inventory: how many units of each product are in stock, held by unpaid orders and available to buy; adding a
// delivery, removing damaged units, counting the stock; and the history of every change.
//   in stock    units in the warehouse not sold yet
//   held        units in orders not paid yet (24 hours while waiting for payment, and while a UTR is being checked)
//   available   in stock − held: what customers can still buy. At 0 the website shows "Sold out".
import { api, dateTime, empty, fill, formDialog, h, loading, num, pageHead, problem, table, toast } from './lib.js';
import { productThumb, stockBadge } from './products.js';

const REASON = {
  count:'Counted', restock:'Delivery in', adjust:'Removed', sale:'Sold',
  cancel:'Back from a cancelled order', return:'Returned by customer', replacement:'Replacement shipped'
};

function stockDialog(p, mode){
  const setup = {
    add:{ title:`Add stock: ${p.name}`, label:'Units that arrived', submit:'Add to stock', note:'e.g. Batch B-1124 delivered' },
    remove:{ title:`Remove stock: ${p.name}`, label:'Units to remove', submit:'Remove from stock', note:'e.g. damaged in transit, expired, samples' },
    count:{ title:`Count stock: ${p.name}`, label:'Units you counted', submit:'Save the count', note:'e.g. monthly stock count',
      text:p.trackStock ? `The stock becomes exactly this number (it is ${num(p.stock)} now).` : 'From now on the stock is counted: when it runs out, the website shows "Sold out".' }
  }[mode];
  return formDialog({
    title:setup.title, text:setup.text,
    fields:[
      { name:'qty', label:setup.label, type:'number', min:mode === 'count' ? 0 : 1, step:1, required:true, inputMode:'numeric', value:mode === 'count' && p.trackStock ? p.stock : '' },
      { name:'note', label:'Note (optional)', placeholder:setup.note }
    ],
    submit:setup.submit,
    onSubmit:v => api(`/products/${p.id}/stock`, { mode, qty:Number(v.qty), note:v.note })
  });
}

export async function render(view, { admin, params }){
  fill(view, pageHead('Inventory'), loading());
  let products, movements, filter = params.get('product') || '';
  const load = async () => {
    [{ products }, { movements }] = await Promise.all([api('/products'), api(`/stock${filter ? `?product=${encodeURIComponent(filter)}` : ''}`)]);
  };
  try { await load(); } catch(err){ fill(view, pageHead('Inventory'), problem(err)); return; }

  const run = async promise => {
    const result = await promise;
    if (!result) return;
    toast('Stock saved.');
    await load(); draw();
  };

  function actions(p){
    const btn = (label, onClick, tone = 'small') => h('button', { class:`btn ${tone}`, type:'button', on:{ click:onClick } }, label);
    if (!p.trackStock) return h('div', { class:'actions' }, btn('Count stock', () => run(stockDialog(p, 'count')), 'small primary'));
    return h('div', { class:'actions' },
      btn('+ Add', () => run(stockDialog(p, 'add'))),
      btn('− Remove', () => run(stockDialog(p, 'remove'))),
      btn('Count', () => run(stockDialog(p, 'count'))),
      admin.role === 'owner' ? btn('Stop counting', () => run(formDialog({
        title:`Stop counting ${p.name}?`, text:'It will never show as sold out until you count it again. Its history is kept.',
        fields:[], submit:'Stop counting', danger:true, onSubmit:() => api(`/products/${p.id}/untrack`, {})
      })), 'small ghost') : null);
  }

  function draw(){
    const counted = products.filter(p => p.trackStock);
    const count = status => products.filter(p => p.stockStatus === status).length;
    const select = h('select', { 'aria-label':'Product', on:{ change:async e => {
      filter = e.target.value;
      history.replaceState(null, '', `#/inventory${filter ? `?product=${encodeURIComponent(filter)}` : ''}`);
      try { await load(); draw(); } catch(err){ toast(err.message, { tone:'bad' }); }
    } } }, h('option', { value:'' }, 'All products'), products.map(p => h('option', { value:p.id, selected:p.id === filter }, p.name)));

    fill(view,
      pageHead('Inventory', 'Available = in stock − held by unpaid orders. When it reaches 0 the website shows “Sold out”.'),
      h('div', { class:'stats' },
        h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Counted products'), h('span', { class:'stat-value' }, `${num(counted.length)} of ${num(products.length)}`)),
        h('div', { class:`stat ${count('low') ? 'alert' : ''}` }, h('span', { class:'stat-label' }, 'Running low'), h('span', { class:'stat-value' }, num(count('low')))),
        h('div', { class:`stat ${count('out') + count('oversold') ? 'bad' : ''}` }, h('span', { class:'stat-label' }, 'Sold out'), h('span', { class:'stat-value' }, num(count('out') + count('oversold')))),
        h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Held by unpaid orders'), h('span', { class:'stat-value' }, num(products.reduce((n, p) => n + p.held, 0))), h('span', { class:'stat-sub' }, 'units'))),
      count('untracked') ? h('p', { class:'note section' }, `${count('untracked')} product${count('untracked') === 1 ? ' is' : 's are'} not counted yet, so they never sell out. Use “Count stock” once you know how many you have.`) : null,
      h('div', { class:'section' }, table([
        { title:'', cell:productThumb },
        { title:'Product', cell:p => [h('a', { class:'link', href:`#/products/${p.id}` }, p.name), p.status === 'hidden' ? h('span', { class:'sub' }, 'Hidden from the website') : null] },
        { title:'In stock', class:'right num', cell:p => p.trackStock ? num(p.stock) : '—' },
        { title:'Held', class:'right num hide-narrow', cell:p => num(p.held) },
        { title:'Available', class:'right num', cell:p => p.trackStock ? num(p.available) : '∞' },
        { title:'Warn at', class:'right num hide-narrow', cell:p => p.trackStock ? num(p.lowStockAt) : '—' },
        { title:'Status', cell:stockBadge },
        { title:'', cell:actions }
      ], products)),
      h('section', { class:'card section' },
        h('div', { class:'card-head' }, h('h2', {}, 'Stock history'), select),
        movements.length ? table([
          { title:'When', class:'nowrap', cell:m => dateTime(m.at) },
          { title:'Product', cell:m => m.productName },
          { title:'Change', class:'right num', cell:m => h('b', {}, m.change > 0 ? `+${num(m.change)}` : num(m.change)) },
          { title:'In stock after', class:'right num hide-narrow', cell:m => num(m.stockAfter) },
          { title:'Why', cell:m => [REASON[m.reason] || m.reason, m.note ? h('span', { class:'sub' }, m.note) : null] },
          { title:'Order', class:'hide-narrow', cell:m => m.orderRef ? h('a', { class:'link mono', href:`#/orders/${m.orderRef}` }, m.orderRef) : '' },
          { title:'By', class:'hide-narrow', cell:m => m.by }
        ], movements) : empty('No stock changes yet.')));
  }
  draw();
}
