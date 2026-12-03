// My Orders on the account page: the list of orders, and one order with its tracking steps, items, address and price.
import { thumbs } from '../../app/state.js';
import { toast } from '../../components/toast.js';
import { $, $$ } from '../../utils/dom.js';
import { inr } from '../../utils/format.js';
import { esc } from '../../utils/html.js';
import { buyAgain } from '../cart/reorder.js';
import { SHOTS } from '../products/product-images.js';
import { account } from './account-state.js';
import { filterOrders, ORDER_FILTERS, periodOptions } from './order-filters.js';
import { bindHelpDialog, handleHelpClick, handleHelpSubmit, renderHelpSection, updateHelpSection } from './order-help.js';
import {
  bindReturnDialog, handleReturnChange, handleReturnClick, handleReturnSubmit,
  itemReturnTag, renderReturnSection, returnTotals, updateReturnSection
} from './order-returns.js';
import {
  bindReviewDialog, consumeReviewScroll, handleCardReviewClick, handleCardReviewSubmit,
  handleReviewClick, handleReviewSubmit, openProductReview,
  renderCardReviewDrawer, renderCardReviewStrip, renderReviewSection, updateReviewSection
} from './order-reviews.js';
import { dayDateTime, dayTime, orderStage, trackSteps } from './order-status.js';

const SHIPPED_STEPS = ['shipped', 'out_for_delivery', 'delivered'];
const SEARCH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>';
const COPY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const TRUCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 3h14v13H1z"/><path d="M15 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/></svg>';
const PIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.4-6-10a6 6 0 1 1 12 0c0 4.6-6 10-6 10Z"/><circle cx="12" cy="11" r="2.2"/></svg>';
const CARD_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>';
const filterState = { q:'', status:'all', period:'all' };
const canCancelOrder = o => o.canCancel ?? (o.status !== 'cancelled' && (o.status !== 'paid' || !SHIPPED_STEPS.includes(o.deliveryStep)));
const thumb = id => {
  const src = thumbs[id] || SHOTS[id];
  return src ? `<img src="${esc(src)}" alt="" width="64" height="64" loading="lazy">` : '<span class="ac-noimg"></span>';
};
const chip = o => { const s = orderStage(o); return `<span class="ac-chip ${s.tone}"><i aria-hidden="true"></i>${esc(s.label)}</span>`; };
const statusPill = o => {
  const s = orderStage(o);
  return `<span class="ac-status-pill ${s.tone}">${s.tone === 'done' ? CHECK_SVG : '<i aria-hidden="true"></i>'}${esc(s.label)}</span>`;
};
const problem = err => `<div class="ac-card ac-empty"><p>${esc(err.message)}</p><button class="ac-btn ghost" type="button" data-retry>Try again</button></div>`;
async function runReorder(btn, items){
  if (!btn || btn.disabled) return;
  btn.disabled = true; btn.textContent = 'Opening…';
  try { await buyAgain(items); } finally { btn.disabled = false; btn.textContent = 'Buy again'; }
}

const RET_BADGE = {
  requested:'Return / replace requested',
  approved:'Return / replace approved',
  shipped:'Replacement shipped',
  completed:'Return / replace completed',
  rejected:'Return / replace closed'
};

function returnBadge(o){
  const list = o.returns || [];
  if (!list.length) return '';
  if (list.length > 1){
    const refunded = list.filter(r => r.type === 'return' && !!r.refundedAt).length;
    const approved = list.filter(r => !r.refundedAt && r.status === 'approved').length;
    const requested = list.filter(r => !r.refundedAt && r.status === 'requested').length;
    const parts = [];
    if (refunded) parts.push(`${refunded} refunded`);
    if (approved) parts.push(`${approved} approved`);
    if (requested) parts.push(`${requested} requested`);
    const summary = parts.length ? parts.join(' · ') : `${list.length} requests`;
    const allDone = refunded === list.length || list.every(r => r.status === 'completed');
    return `<a class="ac-review-tag${allDone || approved ? ' done' : ''}" href="#orders/${esc(o.ref)}">↩ ${esc(list.length)} returns · ${esc(summary)}</a>`;
  }
  const latest = list[0];
  const text = latest.type === 'replacement'
    ? ({ requested:'Replacement requested', approved:'Replacement approved', shipped:'Replacement shipped', completed:'Replacement delivered', rejected:'Replacement not approved' }[latest.status] || RET_BADGE[latest.status])
    : ({ requested:'Return requested', approved:'Return approved', completed:latest.refundedAt ? 'Return refunded' : 'Return completed', rejected:'Return not approved' }[latest.status] || RET_BADGE[latest.status]);
  return `<a class="ac-review-tag${latest.status === 'completed' || latest.status === 'approved' || latest.status === 'shipped' ? ' done' : ''}" href="#orders/${esc(o.ref)}">↩ ${esc(text)}</a>`;
}

function supportBadge(o){
  const latest = (o.supportTickets || [])[0];
  if (!latest) return '';
  const text = latest.status === 'resolved'
    ? 'Help resolved'
    : latest.status === 'replied'
      ? 'Support replied'
      : 'Support open';
  return `<a class="ac-review-tag${latest.status !== 'open' ? ' done' : ''}" href="#orders/${esc(o.ref)}">✉ ${esc(text)}</a>`;
}

function orderCard(o){
  const shown = o.items.slice(0, 2), more = o.items.length - shown.length;
  const revStrip = renderCardReviewStrip(o), retTag = returnBadge(o), supTag = supportBadge(o);
  return `<article class="ac-card ac-order" data-order-card="${esc(o.ref)}">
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
      <div class="ac-order-left">
        <a class="ac-order-items" href="#orders/${esc(o.ref)}">
          ${shown.map(i => `<div class="ac-item">${thumb(i.id)}<p><b>${esc(i.name)}</b><small>Qty ${i.qty} · ${inr(i.total)}</small></p></div>`).join('')}
          ${more > 0 ? `<p class="ac-more">+ ${more} more item${more > 1 ? 's' : ''}</p>` : ''}
        </a>
        ${(revStrip || retTag || supTag) ? `<div class="ac-order-badges">${revStrip}${retTag}${supTag}</div>` : ''}
      </div>
      <div class="ac-order-total">
        <div class="ac-order-amt"><span>Total</span><b>${inr(o.total)}</b></div>
        <div class="ac-order-btns">
          <a class="ac-btn ghost sm" href="#orders/${esc(o.ref)}">Details</a>
          <button class="ac-btn sm" type="button" data-reorder="${esc(o.ref)}">Buy again</button>
        </div>
      </div>
    </div>
    ${renderCardReviewDrawer(o)}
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
          <input type="text" inputmode="search" autocomplete="off" value="${esc(filterState.q)}" placeholder="Search by order ID, product name or city…" aria-label="Search orders" data-order-search>
          <button class="ac-search-clear" type="button" aria-label="Clear search" data-search-clear${filterState.q ? '' : ' hidden'}>×</button>
        </div>
        <select class="ac-period" aria-label="Order time" data-order-period>
          ${periods.map(p => `<option value="${esc(p.key)}"${p.key === filterState.period ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}
        </select>
      </div>
      <div class="ac-tabs" role="group" aria-label="Order status" data-order-tabs>
        ${ORDER_FILTERS.map(f => `<button class="ac-tab" type="button" data-status="${esc(f.key)}" aria-pressed="false">${esc(f.label)} <span>(0)</span></button>`).join('')}
      </div>
    </div>
    <div class="ac-filter-meta" data-filter-meta hidden></div>`;
}

function paintFilteredOrders(main, orders, updatedRef = null){
  if (!ORDER_FILTERS.some(f => f.key === filterState.status)) filterState.status = 'all';
  const { filtered, counts, total } = filterOrders(orders, filterState);
  const meta = $('[data-filter-meta]', main), list = $('[data-orders-list]', main);
  const clearBtn = $('[data-search-clear]', main);
  if (clearBtn) clearBtn.hidden = !filterState.q;

  $$('[data-order-tabs] [data-status]', main).forEach(btn => {
    const key = btn.dataset.status, count = counts[key] || 0, active = filterState.status === key;
    btn.classList.toggle('empty', !count);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    const numEl = $('span', btn);
    if (numEl) numEl.textContent = `(${count})`;
  });

  if (updatedRef){
    const target = orders.find(x => x.ref === updatedRef);
    const cardEl = target && $(`[data-order-card="${CSS.escape(updatedRef)}"]`, list);
    if (cardEl) cardEl.outerHTML = orderCard(target);
  }

  const isFiltered = !!(filterState.q.trim() || filterState.status !== 'all' || filterState.period !== 'all');
  meta.hidden = !isFiltered;
  if (isFiltered){
    meta.innerHTML = `<span>Showing ${filtered.length} of ${total} order${total === 1 ? '' : 's'}</span><button class="ac-link" type="button" data-clear-filters>Reset filters</button>`;
  }

  const visible = new Set(filtered.map(o => o.ref));
  $$('[data-order-card]', list).forEach(card => { card.hidden = !visible.has(card.dataset.orderCard); });
  const emptyEl = $('[data-orders-empty]', list);
  if (emptyEl) emptyEl.hidden = filtered.length > 0;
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

  main.innerHTML = `
    <h1 class="ac-h">My Orders</h1>
    ${orderToolbar(orders)}
    <div class="ac-list" data-orders-list>
      ${orders.map(orderCard).join('')}
      <div class="ac-card ac-empty" data-orders-empty hidden><h2>No matching orders</h2><p>Try clearing your search or choosing another status or time filter.</p><button class="ac-btn ghost sm" type="button" data-clear-filters>Show all orders</button></div>
    </div>`;
  const search = $('[data-order-search]', main), period = $('[data-order-period]', main);
  const reset = () => {
    filterState.q = ''; filterState.status = 'all'; filterState.period = 'all';
    search.value = ''; period.value = 'all';
    paintFilteredOrders(main, orders);
  };

  search.addEventListener('input', () => { filterState.q = search.value; paintFilteredOrders(main, orders); });
  period.addEventListener('change', () => { filterState.period = period.value; paintFilteredOrders(main, orders); });
  main.onclick = async e => {
    if (handleCardReviewClick(main, e.target)) return;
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
  main.onsubmit = async e => {
    const revForm = e.target.closest('[data-card-rev-form]');
    if (!revForm) return;
    e.preventDefault();
    await handleCardReviewSubmit(revForm, orders, updated => paintFilteredOrders(main, orders, updated?.ref || null));
  };
  paintFilteredOrders(main, orders);
}

function tracking(o){
  const stage = orderStage(o);
  if (o.status !== 'paid') return `<div class="ac-note ${stage.tone}">${chip(o)}<p>${esc(stage.note)}</p></div>`;
  const ship = o.shipment
    ? `<div class="ac-ship"><span class="ac-ship-copy">${TRUCK_SVG} Shipped with <b>${esc(o.shipment.courier)}</b> <span class="ac-ship-sep">|</span> Tracking number: <b>${esc(o.shipment.trackingNo)}</b></span><button class="ac-copy" type="button" data-copy-text="${esc(o.shipment.trackingNo)}" data-copy-msg="Tracking number copied" aria-label="Copy tracking number">${COPY_SVG} Copy</button></div>` : '';
  return `<ol class="ac-track">${trackSteps(o).map(s =>
    `<li class="${s.done ? 'done' : ''}${s.current ? ' current' : ''}"><i aria-hidden="true">${s.done ? CHECK_SVG : ''}</i><b>${esc(s.label)}</b><small>${esc(dayTime(s.at))}</small></li>`).join('')}</ol>${ship}`;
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

const PAY_BRANDS = { visa:'Visa', mastercard:'Mastercard', rupay:'RuPay', amex:'Amex', diners:'Diners', maestro:'Maestro' };

function formatPaymentMethod(pay, o){
  if (pay.method === 'card'){
    const raw = String(pay.brand || '').trim();
    const brand = PAY_BRANDS[raw.toLowerCase()] || raw;
    const kind = pay.cardType ? `${pay.cardType[0].toUpperCase()}${pay.cardType.slice(1)} card` : '';
    const lead = brand ? (kind ? `${brand} ${kind}` : `${brand} Card`) : (kind || 'Card');
    return pay.last4 ? `${lead} •••• ${pay.last4}` : lead;
  }
  if (pay.method === 'upi'){
    return pay.via === 'upi_qr' || (pay.utr && !pay.paymentId) ? 'UPI QR (UTR)' : 'UPI';
  }
  if (pay.method === 'netbanking') return pay.bank ? `Net banking (${pay.bank})` : 'Net banking';
  if (pay.method === 'wallet') return pay.wallet ? `Wallet (${pay.wallet})` : 'Wallet';
  if (o.status === 'verifying') return 'UPI QR (UTR)';
  if (o.status === 'cancelled') return 'Not paid';
  return 'Awaiting payment';
}

function paymentStatusBadge(o, pay, ret){
  const paidAmt = Number(pay.amount || o.total || 0);
  if (o.status === 'paid'){
    if (ret.refunded >= paidAmt && paidAmt > 0) return { tone:'done', text:'Refunded' };
    if (ret.refunded > 0) return { tone:'done', text:'Partially refunded' };
    if (ret.processing > 0) return { tone:'wait', text:'Refund processing' };
    return { tone:'done', text:'Paid' };
  }
  if (o.status === 'cancelled' && pay.paidAt){
    return o.refund ? { tone:'done', text:'Refunded' } : { tone:'wait', text:'Refund due' };
  }
  if (o.status === 'verifying') return { tone:'wait', text:'Verifying' };
  if (o.status === 'rejected') return { tone:'bad', text:'Issue' };
  if (o.status === 'cancelled') return { tone:'bad', text:'Not paid' };
  return { tone:'wait', text:'Pending' };
}

function copyRow(label, value, copyMsg, ariaLabel){
  return `<div><dt>${label}</dt><dd><span class="ac-pay-copy"><span class="ac-pay-code">${esc(value)}</span><button class="ac-copy ac-copy-xs" type="button" data-copy-text="${esc(value)}" data-copy-msg="${copyMsg}" aria-label="${ariaLabel}">${COPY_SVG} Copy</button></span></dd></div>`;
}

function paymentCard(o){
  const pay = o.payment || {};
  const ret = returnTotals(o);
  const paidAmt = Number(pay.amount || o.total || 0);
  const badge = paymentStatusBadge(o, pay, ret);
  const pillIcon = badge.tone === 'done' ? CHECK_SVG : '<i aria-hidden="true"></i>';
  const rows = [
    `<div><dt>Payment method</dt><dd>${esc(formatPaymentMethod(pay, o))}</dd></div>`
  ];
  if (pay.paidAt) rows.push(`<div><dt>Amount paid</dt><dd>${inr(paidAmt)}</dd></div>`);
  else if (o.status === 'verifying') rows.push(`<div><dt>Submitted amount</dt><dd>${inr(o.total)}</dd></div>`);
  else if (o.status === 'awaiting_payment') rows.push(`<div><dt>Amount payable</dt><dd>${inr(o.total)}</dd></div>`);
  if (o.status === 'paid' && ret.refunded > 0){
    rows.push(`<div><dt>Refunded</dt><dd class="ac-amt-refund">−${inr(ret.refunded)}</dd></div>`);
  }
  if (o.status === 'paid' && ret.processing > 0){
    rows.push(`<div><dt>Refund pending</dt><dd>${inr(ret.processing)}</dd></div>`);
  }
  if (o.status === 'paid' && ret.refunded > 0){
    rows.push(`<div><dt>Net paid</dt><dd>${inr(Math.max(0, paidAmt - ret.refunded))}</dd></div>`);
  }
  if (pay.vpa) rows.push(`<div><dt>UPI ID</dt><dd><span class="ac-pay-code">${esc(pay.vpa)}</span></dd></div>`);
  if (pay.paymentId) rows.push(copyRow('Payment ID', pay.paymentId, 'Payment ID copied', 'Copy payment ID'));
  if (pay.utr) rows.push(copyRow('UTR', pay.utr, 'UTR copied', 'Copy UTR'));
  if (pay.paidAt) rows.push(`<div><dt>Paid on</dt><dd>${esc(dayDateTime(pay.paidAt))}</dd></div>`);
  if (o.status === 'cancelled' && pay.paidAt && o.refund?.at){
    rows.push(`<div><dt>Refunded on</dt><dd>${esc(dayDateTime(o.refund.at))}</dd></div>`);
    if (o.refund.note) rows.push(`<div><dt>Refund ref</dt><dd>${esc(o.refund.note)}</dd></div>`);
  }
  const note = o.status === 'rejected' && o.rejectedReason
    ? `<p class="ac-pay-note bad">${esc(o.rejectedReason)}</p>`
    : o.status === 'verifying'
      ? '<p class="ac-pay-note">Matching your UPI reference against our bank statement. Usually confirmed within a few hours.</p>'
      : o.status === 'cancelled' && pay.paidAt && !o.refund
        ? `<p class="ac-pay-note">Refund of <b>${inr(paidAmt)}</b> is being processed to your original payment method.</p>`
        : o.status === 'paid' && ret.processing > 0
          ? `<p class="ac-pay-note">Return refund of <b>${inr(ret.processing)}</b> is approved and being processed to your original payment method.</p>`
          : '';
  return `<section class="ac-card ac-pay-card">
    <div class="ac-side-head">
      <h2 class="ac-card-title ac-icon-head">${CARD_SVG} Payment</h2>
      <span class="ac-status-pill ${badge.tone}">${pillIcon}${badge.text}</span>
    </div>
    <dl class="ac-price ac-pay-list">${rows.join('')}</dl>
    ${note}
  </section>`;
}

function detailHeadActionsHtml(o){
  const ret = returnTotals(o);
  const retPill = ret.processing > 0
    ? `<span class="ac-status-pill wait"><i aria-hidden="true"></i>Refund ${inr(ret.processing)} pending</span>`
    : ret.refunded > 0
      ? `<span class="ac-status-pill done">${CHECK_SVG}Refunded ${inr(ret.refunded)}</span>`
      : '';
  return `${statusPill(o)}${retPill}${canCancelOrder(o) ? '<button class="ac-btn danger-ghost sm" type="button" data-cancel-open>Cancel order</button>' : ''}`;
}

function detailItemsHtml(o){
  const allowReview = o.canReview ?? (o.status === 'paid' && o.deliveryStep === 'delivered');
  const reviewedIds = new Set((o.reviews || []).map(r => r.productId));
  const returnableById = new Map((o.returnableItems || []).map(r => [r.id, r]));
  return o.items.map(i => {
    const retTag = itemReturnTag(o, i.id);
    const canRetItem = !!o.canReturn && (returnableById.get(i.id)?.remainingQty || 0) > 0;
    return `
    <li class="ac-line-row">
      <div class="ac-line-item">
        ${thumb(i.id)}
        <div class="ac-line-meta">
          <b>${esc(i.name)}</b>
          <small>Qty: ${i.qty}</small>
          <span class="ac-line-price">${inr(i.total)}</span>
          ${retTag ? `<div class="ac-line-badges">${retTag}</div>` : ''}
        </div>
      </div>
      ${(allowReview || canRetItem) ? `<div class="ac-line-actions">
        ${canRetItem ? `<button class="ac-btn ghost sm" type="button" data-ret-item="${esc(i.id)}">Return / Replace</button>` : ''}
        ${allowReview ? `<button class="ac-btn ghost sm" type="button" data-item-review="${esc(i.id)}">${reviewedIds.has(i.id) ? 'Reviewed ✓' : 'Rate &amp; Review'}</button>` : ''}
      </div>` : ''}
    </li>`;
  }).join('');
}

function detailPriceHtml(o){
  const itemUnits = o.items.reduce((n, i) => n + Number(i.qty || 0), 0);
  const ret = returnTotals(o);
  const cancelRefunded = o.status === 'cancelled' && o.refund?.at ? Number(o.payment?.amount || o.total || 0) : 0;
  const totalRefunded = cancelRefunded + ret.refunded;
  const netPaid = Math.max(0, Number(o.total || 0) - totalRefunded);
  return `
    <div><dt>Items (${itemUnits})</dt><dd>${inr(o.subtotal)}</dd></div>
    <div><dt>Delivery</dt><dd class="${o.shipping ? '' : 'ac-free'}">${o.shipping ? inr(o.shipping) : 'Free'}</dd></div>
    <div class="total"><dt>${o.status === 'paid' || o.payment?.paidAt ? 'Total Paid' : 'Total'}</dt><dd>${inr(o.total)}</dd></div>
    ${totalRefunded > 0 ? `<div><dt>Refunded</dt><dd class="ac-amt-refund">−${inr(totalRefunded)}</dd></div>` : ''}
    ${ret.processing > 0 ? `<div><dt>Refund processing</dt><dd>${inr(ret.processing)}</dd></div>` : ''}
    ${totalRefunded > 0 ? `<div class="total"><dt>Net Paid</dt><dd>${inr(netPaid)}</dd></div>` : ''}`;
}

async function renderOrderDetail(main, ref, opts = {}){
  main.onclick = main.onsubmit = null;
  main.innerHTML = '<a class="ac-back" href="#orders">← All Orders</a><p class="ac-loading">Loading the order…</p>';
  let o;
  try { o = await account.order(ref); } catch(err){ main.innerHTML = `<a class="ac-back" href="#orders">← All Orders</a>${problem(err)}`; return; }
  const to = o.deliverTo;
  main.innerHTML = `
    <a class="ac-back" href="#orders">← All Orders</a>
    <div class="ac-detail-layout">
      <div class="ac-detail-main">
        <header class="ac-order-head">
          <div class="ac-order-title">
            <div class="ac-order-id-line">
              <h1 class="ac-h">Order <span class="ac-order-id ac-order-id-lg">${esc(o.ref)}</span></h1>
              <button class="ac-copy" type="button" data-copy-text="${esc(o.ref)}" data-copy-msg="Order ID copied" aria-label="Copy order ID">${COPY_SVG} Copy</button>
            </div>
            <p class="ac-order-placed">Placed on ${esc(dayDateTime(o.createdAt))}</p>
          </div>
          <div class="ac-order-head-actions" data-detail-head-actions>
            ${detailHeadActionsHtml(o)}
          </div>
        </header>
        <div class="ac-detail-slot" data-detail-cancel>${cancelBox(o)}</div>
        <section class="ac-card"><h2 class="ac-card-title">Order Tracking</h2><div data-detail-tracking>${tracking(o)}</div></section>
        <section class="ac-card">
          <div class="ac-card-head-row">
            <h2 class="ac-card-title">Items (${o.items.length})</h2>
            <button class="ac-btn ghost sm ac-btn-outline-green" type="button" data-reorder="${esc(o.ref)}">Buy again</button>
          </div>
          <ul class="ac-lines ac-lines-divided" data-detail-items>${detailItemsHtml(o)}</ul>
        </section>
        ${renderReturnSection(o, thumb)}
        ${renderHelpSection(o)}
      </div>
      <aside class="ac-detail-side">
        <section class="ac-card">
          <h2 class="ac-card-title">Price Details</h2>
          <dl class="ac-price" data-detail-price>${detailPriceHtml(o)}</dl>
        </section>
        <section class="ac-card">
          <h2 class="ac-card-title ac-icon-head">${PIN_SVG} Delivery Address</h2>
          <p class="ac-addr"><b>${esc(to.name)}</b><span>${esc(to.address)}</span><span>${esc(to.city)}, ${esc(to.state)} - ${esc(to.pincode)}</span><span>Phone: +91 ${esc(to.phone)}</span>${to.email ? `<span>Email: ${esc(to.email)}</span>` : ''}</p>
        </section>
        <div class="ac-detail-slot" data-detail-payment>${paymentCard(o)}</div>
        ${renderReviewSection(o, thumb)}
      </aside>
    </div>`;
  consumeReviewScroll();
  bindReturnDialog(main);
  bindReviewDialog(main);
  bindHelpDialog(main, (o.supportTickets || []).length > 0);

  async function applyOrderUpdate(next){
    o = next || await account.order(o.ref);
    const headActions = $('[data-detail-head-actions]', main);
    const cancelSlot = $('[data-detail-cancel]', main);
    const trackEl = $('[data-detail-tracking]', main);
    const itemsEl = $('[data-detail-items]', main);
    const priceEl = $('[data-detail-price]', main);
    const paySlot = $('[data-detail-payment]', main);
    if (headActions) headActions.innerHTML = detailHeadActionsHtml(o);
    if (cancelSlot) cancelSlot.innerHTML = cancelBox(o);
    if (trackEl) trackEl.innerHTML = tracking(o);
    if (itemsEl) itemsEl.innerHTML = detailItemsHtml(o);
    if (priceEl) priceEl.innerHTML = detailPriceHtml(o);
    if (paySlot) paySlot.innerHTML = paymentCard(o);
    updateReturnSection(main, o, thumb);
    updateReviewSection(main, o, thumb);
    updateHelpSection(main, o);
  }

  main.onclick = async e => {
    if (handleReturnClick(main, e.target, o)) return;
    if (handleReviewClick(main, e.target)) return;
    if (handleHelpClick(main, e.target, o)) return;
    const copyBtn = e.target.closest('[data-copy-text], [data-copy-ref]');
    if (copyBtn){
      const value = copyBtn.dataset.copyText || copyBtn.dataset.copyRef;
      try { await navigator.clipboard.writeText(value); toast(copyBtn.dataset.copyMsg || 'Copied'); }
      catch(err){ toast(value); }
      return;
    }
    const itemRevBtn = e.target.closest('[data-item-review]');
    if (itemRevBtn){ openProductReview(main, itemRevBtn.dataset.itemReview); return; }
    const reorderBtn = e.target.closest('[data-reorder]');
    if (reorderBtn){ await runReorder(reorderBtn, o.items); return; }
    if (!canCancelOrder(o)) return;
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
  main.onchange = e => handleReturnChange(main, e.target, o);
  main.onsubmit = async e => {
    const retForm = e.target.closest('[data-ret-form]');
    if (retForm){
      e.preventDefault();
      await handleReturnSubmit(retForm, o, updated => { opts.onChange?.(); return applyOrderUpdate(updated); });
      return;
    }
    const revForm = e.target.closest('[data-rev-form]');
    if (revForm){
      e.preventDefault();
      await handleReviewSubmit(revForm, o.ref, updated => applyOrderUpdate(updated));
      return;
    }
    const helpForm = e.target.closest('[data-help-form]');
    if (helpForm){
      e.preventDefault();
      await handleHelpSubmit(helpForm, o, updated => { opts.onChange?.(); return applyOrderUpdate(updated); });
      return;
    }
    if (!canCancelOrder(o)) return;
    const form = e.target.closest('[data-cancel-form]');
    if (!form) return;
    e.preventDefault();
    const btn = $('[data-cancel-submit]', form), err = $('[data-cancel-err]', form);
    btn.disabled = true; btn.textContent = 'Cancelling…';
    err.hidden = true; err.textContent = '';
    try {
      const updated = await account.cancelOrder(o.ref, $('#ac-cancel-reason', form).value);
      toast('Order cancelled');
      opts.onChange?.();
      await applyOrderUpdate(updated);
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
