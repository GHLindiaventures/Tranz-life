// My Orders on the account page: the list of orders, and one order with its tracking steps, items, address and price.
import { thumbs } from '../../app/state.js';
import { toast } from '../../components/toast.js';
import { $ } from '../../utils/dom.js';
import { inr } from '../../utils/format.js';
import { esc } from '../../utils/html.js';
import { buyAgain } from '../cart/reorder.js';
import { SHOTS } from '../products/product-images.js';
import { account } from './account-state.js';
import { filterOrders, ORDER_FILTERS, periodOptions } from './order-filters.js';
import { handleReviewClick, handleReviewSubmit, renderReviewSection } from './order-reviews.js';
import { dayDateTime, dayTime, orderStage, trackSteps } from './order-status.js';

const SHIPPED_STEPS = ['shipped', 'out_for_delivery', 'delivered'];
const SEARCH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>';
const filterState = { q:'', status:'all', period:'all' };
const canCancelOrder = o => o.canCancel ?? (o.status !== 'cancelled' && (o.status !== 'paid' || !SHIPPED_STEPS.includes(o.deliveryStep)));
const thumb = id => {
  const src = thumbs[id] || SHOTS[id];
  return src ? `<img src="${esc(src)}" alt="" width="64" height="64" loading="lazy">` : '<span class="ac-noimg"></span>';
};
const chip = o => { const s = orderStage(o); return `<span class="ac-chip ${s.tone}"><i aria-hidden="true"></i>${esc(s.label)}</span>`; };
const problem = err => `<div class="ac-card ac-empty"><p>${esc(err.message)}</p><button class="ac-btn ghost" type="button" data-retry>Try again</button></div>`;
async function runReorder(btn, items){
  if (!btn || btn.disabled) return;
  btn.disabled = true; btn.textContent = 'Opening…';
  try { await buyAgain(items); } finally { btn.disabled = false; btn.textContent = 'Buy again'; }
}

function reviewBadge(o){
  const delivered = o.canReview ?? (o.status === 'paid' && o.deliveryStep === 'delivered');
  if (!delivered) return '';
  const done = !!o.orderReview || (o.reviews || []).length >= (o.items || []).length;
  return `<span class="ac-review-tag${done ? ' done' : ''}">★ ${done ? 'Reviewed' : 'Rate & review'}</span>`;
}

function orderCard(o){
  const shown = o.items.slice(0, 2), more = o.items.length - shown.length;
  return `<article class="ac-card ac-order">
    <a class="ac-order-top" href="#orders/${esc(o.ref)}">
      <div class="ac-order-id-wrap">
        <span class="ac-order-k">Order ID</span>
        <b class="ac-order-id">${esc(o.ref)}</b>
        <span class="ac-order-sep" aria-hidden="true">·</span>
        <small class="ac-order-time">Placed ${esc(dayDateTime(o.createdAt))}</small>
      </div>
      ${chip(o)}
    </a>
    <div class="ac-order-body">
      <a class="ac-order-items" href="#orders/${esc(o.ref)}">
        ${shown.map(i => `<div class="ac-item">${thumb(i.id)}<p><b>${esc(i.name)}</b><small>Qty ${i.qty} · ${inr(i.total)}</small></p></div>`).join('')}
        ${more > 0 ? `<p class="ac-more">+ ${more} more item${more > 1 ? 's' : ''}</p>` : ''}
        ${reviewBadge(o)}
      </a>
      <div class="ac-order-total">
        <div class="ac-order-amt"><span>Total</span><b>${inr(o.total)}</b></div>
        <div class="ac-order-btns">
          <a class="ac-btn ghost sm" href="#orders/${esc(o.ref)}">Details</a>
          <button class="ac-btn sm" type="button" data-reorder="${esc(o.ref)}">Buy again</button>
        </div>
      </div>
    </div>
  </article>`;
}

function orderToolbar(orders){
  const periods = periodOptions(orders);
  if (!periods.some(p => p.key === filterState.period)) filterState.period = 'all';
  return `
    <div class="ac-toolbar" data-orders-toolbar>
      <div class="ac-search-row">
        <div class="ac-search">
          ${SEARCH_ICON}
          <input type="text" inputmode="search" autocomplete="off" value="${esc(filterState.q)}" placeholder="Search by order ID, product name, city or UTR…" aria-label="Search orders" data-order-search>
          <button class="ac-search-clear" type="button" aria-label="Clear search" data-search-clear${filterState.q ? '' : ' hidden'}>×</button>
        </div>
        <select class="ac-period" aria-label="Order time" data-order-period>
          ${periods.map(p => `<option value="${esc(p.key)}"${p.key === filterState.period ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}
        </select>
      </div>
      <div class="ac-tabs" role="group" aria-label="Order status" data-order-tabs></div>
    </div>
    <div class="ac-filter-meta" data-filter-meta hidden></div>`;
}

function paintFilteredOrders(main, orders){
  const { filtered, counts, total } = filterOrders(orders, filterState);
  const tabs = $('[data-order-tabs]', main), meta = $('[data-filter-meta]', main), list = $('[data-orders-list]', main);
  const clearBtn = $('[data-search-clear]', main);
  if (clearBtn) clearBtn.hidden = !filterState.q;

  tabs.innerHTML = ORDER_FILTERS.map(f => {
    const count = counts[f.key] || 0, active = filterState.status === f.key;
    return `<button class="ac-tab${count ? '' : ' empty'}" type="button" data-status="${esc(f.key)}" aria-pressed="${active ? 'true' : 'false'}">${esc(f.label)} <span>(${count})</span></button>`;
  }).join('');

  const isFiltered = !!(filterState.q.trim() || filterState.status !== 'all' || filterState.period !== 'all');
  meta.hidden = !isFiltered;
  if (isFiltered){
    meta.innerHTML = `<span>Showing ${filtered.length} of ${total} order${total === 1 ? '' : 's'}</span><button class="ac-link" type="button" data-clear-filters>Reset filters</button>`;
  }

  list.innerHTML = filtered.length
    ? filtered.map(orderCard).join('')
    : `<div class="ac-card ac-empty"><h2>No matching orders</h2><p>Try clearing your search or choosing another status or time filter.</p><button class="ac-btn ghost sm" type="button" data-clear-filters>Show all orders</button></div>`;
}

async function renderOrderList(main){
  main.onclick = main.onsubmit = null;
  main.innerHTML = '<h1 class="ac-h">My Orders</h1><p class="ac-loading">Loading your orders…</p>';
  let orders;
  try { orders = await account.orders(); } catch(err){ main.innerHTML = `<h1 class="ac-h">My Orders</h1>${problem(err)}`; return; }
  if (!orders.length){
    main.innerHTML = `<h1 class="ac-h">My Orders</h1><div class="ac-card ac-empty"><h2>No orders yet</h2><p>When you order while logged in, it shows up here with its delivery steps.</p><a class="ac-btn" href="index.html#shop">Shop now</a></div>`;
    return;
  }

  main.innerHTML = `<h1 class="ac-h">My Orders</h1>${orderToolbar(orders)}<div class="ac-list" data-orders-list></div>`;
  const search = $('[data-order-search]', main), period = $('[data-order-period]', main);
  const reset = () => {
    filterState.q = ''; filterState.status = 'all'; filterState.period = 'all';
    search.value = ''; period.value = 'all';
    paintFilteredOrders(main, orders);
  };

  search.addEventListener('input', () => { filterState.q = search.value; paintFilteredOrders(main, orders); });
  period.addEventListener('change', () => { filterState.period = period.value; paintFilteredOrders(main, orders); });
  main.onclick = async e => {
    const reorderBtn = e.target.closest('[data-reorder]');
    if (reorderBtn){
      const picked = orders.find(x => x.ref === reorderBtn.dataset.reorder);
      if (picked) await runReorder(reorderBtn, picked.items);
      return;
    }
    const tab = e.target.closest('[data-status]');
    if (tab){ filterState.status = tab.dataset.status; paintFilteredOrders(main, orders); return; }
    if (e.target.closest('[data-search-clear]')){ filterState.q = ''; search.value = ''; paintFilteredOrders(main, orders); search.focus(); return; }
    if (e.target.closest('[data-clear-filters]')) reset();
  };
  paintFilteredOrders(main, orders);
}

function tracking(o){
  const stage = orderStage(o);
  if (o.status !== 'paid') return `<div class="ac-note ${stage.tone}">${chip(o)}<p>${esc(stage.note)}</p></div>`;
  const ship = o.shipment
    ? `<p class="ac-ship">Shipped with <b>${esc(o.shipment.courier)}</b> · Tracking number <b>${esc(o.shipment.trackingNo)}</b></p>` : '';
  return `<ol class="ac-track">${trackSteps(o).map(s =>
    `<li class="${s.done ? 'done' : ''}${s.current ? ' current' : ''}"><i aria-hidden="true"></i><b>${esc(s.label)}</b><small>${esc(dayTime(s.at))}</small></li>`).join('')}</ol>${ship}`;
}

function cancelBox(o){
  if (!canCancelOrder(o)) return '';
  return `<section class="ac-card ac-cancel-box" data-cancel-box hidden>
    <form class="ac-cancel-form" data-cancel-form novalidate>
      <h2 class="ac-sub">Cancel this order?</h2>
      <p>${o.status === 'paid' ? 'Since payment was received, we will return the items to stock and process your refund after cancellation.' : 'This order will be cancelled immediately and no payment will be needed.'}</p>
      <div class="ac-field">
        <label for="ac-cancel-reason">Reason <small>(optional)</small></label>
        <input id="ac-cancel-reason" name="reason" maxlength="200" placeholder="e.g. Ordered by mistake or delivery address changed">
      </div>
      <p class="ac-form-err" data-cancel-err role="alert" hidden></p>
      <div class="ac-cancel-actions">
        <button class="ac-btn danger sm" type="submit" data-cancel-submit>Yes, cancel order</button>
        <button class="ac-btn ghost sm" type="button" data-cancel-keep>Keep order</button>
      </div>
    </form>
  </section>`;
}

async function renderOrderDetail(main, ref, opts = {}){
  main.onclick = main.onsubmit = null;
  main.innerHTML = '<a class="ac-back" href="#orders">← All orders</a><p class="ac-loading">Loading the order…</p>';
  let o;
  try { o = await account.order(ref); } catch(err){ main.innerHTML = `<a class="ac-back" href="#orders">← All orders</a>${problem(err)}`; return; }
  const to = o.deliverTo, pay = o.payment || {}, allowCancel = canCancelOrder(o);
  const payLabel = pay.method === 'card' ? 'Card' : pay.method === 'upi' ? 'UPI' : o.status === 'cancelled' ? 'Not paid' : 'Pending';
  main.innerHTML = `
    <a class="ac-back" href="#orders">← All orders</a>
    <header class="ac-order-head">
      <div class="ac-order-title">
        <div class="ac-order-id-line">
          <h1 class="ac-h">Order <span class="ac-order-id ac-order-id-lg">${esc(o.ref)}</span></h1>
          <button class="ac-copy" type="button" data-copy-ref="${esc(o.ref)}" aria-label="Copy order ID">Copy</button>
        </div>
        <p class="ac-order-placed">Placed on ${esc(dayDateTime(o.createdAt))}</p>
      </div>
      <div class="ac-order-head-actions">
        <button class="ac-btn sm" type="button" data-reorder="${esc(o.ref)}">Buy again</button>
        ${chip(o)}${allowCancel ? '<button class="ac-btn danger-ghost sm" type="button" data-cancel-open>Cancel order</button>' : ''}
      </div>
    </header>
    ${cancelBox(o)}
    <section class="ac-card"><h2 class="ac-sub">Tracking</h2>${tracking(o)}</section>
    <div class="ac-two">
      <section class="ac-card">
        <h2 class="ac-sub">Items</h2>
        <ul class="ac-lines">${o.items.map(i => `<li class="ac-item">${thumb(i.id)}<p><b>${esc(i.name)}</b><small>${i.qty} × ${inr(i.price)}</small></p><span>${inr(i.total)}</span></li>`).join('')}</ul>
        <dl class="ac-price">
          <div><dt>Items</dt><dd>${inr(o.subtotal)}</dd></div>
          <div><dt>Delivery</dt><dd>${o.shipping ? inr(o.shipping) : 'Free'}</dd></div>
          <div class="total"><dt>Total</dt><dd>${inr(o.total)}</dd></div>
        </dl>
      </section>
      <section class="ac-card">
        <h2 class="ac-sub">Delivery address</h2>
        <p class="ac-addr"><b>${esc(to.name)}</b><span>${esc(to.address)}</span><span>${esc(to.city)}, ${esc(to.state)} ${esc(to.pincode)}</span><span>Phone: +91 ${esc(to.phone)}</span>${to.email ? `<span>${esc(to.email)}</span>` : ''}</p>
        <h2 class="ac-sub">Payment</h2>
        <p class="ac-addr"><span>${payLabel}${pay.utr ? ` · UTR ${esc(pay.utr)}` : ''}</span>${pay.paidAt ? `<span>Paid ${esc(dayDateTime(pay.paidAt))}</span>` : ''}</p>
      </section>
    </div>
    ${renderReviewSection(o, thumb)}
    <p class="ac-help">Need help with this order? <a href="index.html#contact">Contact us</a> with your order number.</p>`;

  main.onclick = async e => {
    if (handleReviewClick(main, e.target)) return;
    const copyBtn = e.target.closest('[data-copy-ref]');
    if (copyBtn){
      try { await navigator.clipboard.writeText(copyBtn.dataset.copyRef); toast('Order ID copied'); }
      catch(err){ toast(copyBtn.dataset.copyRef); }
      return;
    }
    const reorderBtn = e.target.closest('[data-reorder]');
    if (reorderBtn){ await runReorder(reorderBtn, o.items); return; }
    if (!allowCancel) return;
    if (e.target.closest('[data-cancel-open]')){
      $('[data-cancel-box]', main).hidden = false;
      $('[data-cancel-err]', main).hidden = true;
      $('#ac-cancel-reason', main)?.focus();
    }
    if (e.target.closest('[data-cancel-keep]')){
      $('[data-cancel-box]', main).hidden = true;
      $('[data-cancel-err]', main).hidden = true;
    }
  };
  main.onsubmit = async e => {
    const revForm = e.target.closest('[data-rev-form]');
    if (revForm){
      e.preventDefault();
      await handleReviewSubmit(revForm, o.ref, () => renderOrderDetail(main, o.ref, opts));
      return;
    }
    if (!allowCancel) return;
    const form = e.target.closest('[data-cancel-form]');
    if (!form) return;
    e.preventDefault();
    const btn = $('[data-cancel-submit]', form), err = $('[data-cancel-err]', form);
    btn.disabled = true; btn.textContent = 'Cancelling…';
    err.hidden = true; err.textContent = '';
    try {
      await account.cancelOrder(o.ref, $('#ac-cancel-reason', form).value);
      toast('Order cancelled');
      opts.onChange?.();
      await renderOrderDetail(main, o.ref, opts);
    } catch(ex){
      err.textContent = ex.message; err.hidden = false;
      btn.disabled = false; btn.textContent = 'Yes, cancel order';
    }
  };
}

function renderOrders(main, ref, opts){
  return ref ? renderOrderDetail(main, ref, opts) : renderOrderList(main);
}

export { renderOrders };
