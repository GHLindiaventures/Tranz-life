// Reviews: verified product reviews and combined order feedback left by customers from My Orders.
import {
  ago, api, badge, dateTime, empty, fill, h, num, pageHead, pager, plural, problem, shortName
} from './lib.js';

const TABS = [['all', 'All'], ['product', 'Product reviews'], ['order', 'Order feedback']];
const RATINGS = [[0, 'All ★'], [5, '5★'], [4, '4★'], [3, '3★'], [2, '2★'], [1, '1★']];
const stars = n => `${'★'.repeat(n)}${'☆'.repeat(5 - n)}`;

function reviewCard(r){
  const isProduct = r.kind === 'product';
  return h('article', { class:'card q-card' },
    h('header', { class:'q-head' },
      h('div', { class:'q-head-l' },
        h('span', { class:`q-kind${isProduct ? '' : ' info'}` }, isProduct ? 'Product' : 'Order'),
        isProduct && r.productSlug
          ? h('a', { class:'q-title', href:`#/products/${r.productSlug}`, style:'text-decoration:none' }, r.productName || r.productSlug)
          : h('strong', { class:'q-title' }, 'Overall order feedback')),
      h('div', { class:'q-head-r' },
        h('span', { class:'q-stars', title:`${r.rating} out of 5` }, stars(r.rating)),
        badge(`${r.rating}/5`, r.rating >= 4 ? 'ok' : r.rating === 3 ? 'wait' : 'bad'),
        h('span', { class:'faint small', title:dateTime(r.at) }, ago(r.at)))),

    h('div', { class:'q-grid' },
      h('div', { class:'q-body' },
        r.title ? h('p', { class:'q-item-line' }, h('b', {}, r.title)) : null,
        r.comment
          ? h('p', { class:'q-msg' }, r.comment)
          : h('p', { class:'faint small' }, 'Rating submitted with no written comment.')),
      h('div', { class:'q-meta' },
        h('div', { class:'q-kv' },
          h('small', {}, 'Customer'),
          h('div', { class:'q-kv-line' },
            r.customerId ? h('a', { href:`#/customers/${r.customerId}` }, r.customerName) : h('b', {}, r.customerName)),
          r.customerPhone ? h('span', { class:'q-kv-sub' }, `+91 ${r.customerPhone}`) : null),
        h('div', { class:'q-kv' },
          h('small', {}, 'Order'),
          h('div', { class:'q-kv-line' },
            h('a', { class:'mono', href:`#/orders/${r.orderRef}` }, r.orderRef))))));
}

export async function render(view, { params }){
  const state = {
    kind: params.get('kind') || 'all',
    rating: Number(params.get('rating')) || 0,
    product: params.get('product') || '',
    q: params.get('q') || '',
    page: Number(params.get('page')) || 1
  };
  const stats = h('div', { class:'stats' });
  const tabs = h('nav', { class:'tabs', 'aria-label':'Review type' });
  const results = h('div', { class:'stack' }, loadingState());
  const productSelect = h('select', {
    class:'inbox-select', 'aria-label':'Filter by product',
    on:{ change:e => {
      state.product = e.target.value;
      if (state.product && state.kind === 'order') state.kind = 'all';
      state.page = 1;
      load();
    } }
  }, h('option', { value:'' }, 'All products'));
  let reqSeq = 0, typing = 0;

  function loadingState(){
    return h('p', { class:'loading' }, 'Loading reviews…');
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
    placeholder:'Search product, customer, order ID or text…',
    'aria-label':'Search reviews',
    on:{ input:() => runSearch(), search:() => runSearch(true) }
  });
  const clearBtn = h('button', {
    class:'btn small ghost', type:'button', hidden:!state.q,
    on:{ click:() => { clearTimeout(typing); search.value = ''; state.q = ''; state.page = 1; clearBtn.hidden = true; load(); search.focus(); } }
  }, 'Clear');

  function syncProducts(products){
    fill(productSelect,
      h('option', { value:'', selected:!state.product }, 'All products'),
      products.map(p => h('option', { value:p.id, selected:p.id === state.product }, shortName(p.name))));
    productSelect.value = state.product;
  }

  async function load(){
    const seq = ++reqSeq;
    const qs = new URLSearchParams({
      ...(state.kind !== 'all' ? { kind:state.kind } : {}),
      ...(state.rating ? { rating:state.rating } : {}),
      ...(state.product ? { product:state.product } : {}),
      ...(state.q ? { q:state.q } : {}),
      ...(state.page > 1 ? { page:state.page } : {})
    }).toString();
    history.replaceState(null, '', `#/reviews${qs ? `?${qs}` : ''}`);
    clearBtn.hidden = !state.q && !search.value;
    productSelect.value = state.product;
    let d;
    try { d = await api(`/reviews${qs ? `?${qs}` : ''}`); }
    catch(err){ if (seq === reqSeq) fill(results, problem(err)); return; }
    if (seq !== reqSeq) return;

    fill(stats,
      h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Average rating'), h('span', { class:'stat-value' }, d.counts.all ? `${d.average}★` : '—'), h('span', { class:'stat-sub' }, plural(d.counts.all, 'review'))),
      h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Product reviews'), h('span', { class:'stat-value' }, num(d.counts.product)), h('span', { class:'stat-sub' }, 'verified purchases')),
      h('div', { class:'stat' }, h('span', { class:'stat-label' }, 'Order feedback'), h('span', { class:'stat-value' }, num(d.counts.order)), h('span', { class:'stat-sub' }, 'delivery ratings')));

    fill(tabs, TABS.map(([k, label]) => h('a', {
      href:`#/reviews${k === 'all' ? '' : `?kind=${k}`}`,
      'aria-current':state.kind === k ? 'page' : null,
      on:{ click:ev => {
        ev.preventDefault();
        state.kind = k;
        if (k === 'order') state.product = '';
        state.page = 1;
        load();
      } }
    }, label, h('em', {}, num(d.counts[k] || 0)))));

    fill(results,
      d.reviews.length ? d.reviews.map(reviewCard)
        : empty(state.q || state.rating || state.product ? 'No reviews match this filter.' : 'No customer reviews yet.'),
      d.total ? h('div', { class:'inbox-foot' },
        h('span', { class:'faint small' }, plural(d.total, 'review')),
        pager(d.page, d.pages, page => { state.page = page; load(); view.scrollIntoView(); })) : null);
  }

  fill(view,
    pageHead('Reviews', 'Verified product reviews and order feedback submitted by customers.'),
    stats,
    h('div', { class:'section' },
      tabs,
      h('div', { class:'inbox-bar' },
        h('div', { class:'inbox-filters' },
          h('div', { class:'segmented', role:'group', 'aria-label':'Rating filter' },
            RATINGS.map(([val, label]) => h('button', {
              type:'button', 'aria-pressed':String(state.rating === val),
              on:{ click:e => {
                state.rating = val; state.page = 1;
                e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
                load();
              } }
            }, label))),
          productSelect),
        h('div', { class:'inbox-search' }, search, clearBtn)),
      results));

  const productsLoad = api('/products').then(r => syncProducts(r.products || [])).catch(() => {});
  await Promise.all([load(), productsLoad]);
}
