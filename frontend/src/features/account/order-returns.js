// Return & Replacement UI inside Order Details (Flipkart style): inline per-item return status badges,
// horizontal return/refund steppers directly in the order card, replacement tracking, and a modal picker
// for creating a new return or replacement request within 7 days of delivery.
import { toast } from '../../components/toast.js';
import { calcReturnRefund, RETURN_REASONS, RETURN_STATUS_LABELS } from '../../utils/account.js';
import { $, $$ } from '../../utils/dom.js';
import { inr } from '../../utils/format.js';
import { esc } from '../../utils/html.js';
import { account } from './account-state.js';
import { day, dayDateTime, dayTime } from './order-status.js';

const RETURN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const COPY_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

let activeOrderRef = null;
let panelOpen = false;

const STATUS_TONE = {
  requested:'wait',
  approved:'ok',
  shipped:'ok',
  completed:'done',
  rejected:'bad'
};

function returnTotals(o){
  const list = (o.returns || []).filter(r => r.type === 'return' && r.status !== 'rejected');
  const refunded = list.filter(r => !!r.refundedAt).reduce((s, r) => s + Number(r.refundAmount || 0), 0);
  const processing = list.filter(r => !r.refundedAt && ['approved', 'completed'].includes(r.status)).reduce((s, r) => s + Number(r.refundAmount || 0), 0);
  const requested = list.filter(r => !r.refundedAt && r.status === 'requested').reduce((s, r) => s + Number(r.refundAmount || 0), 0);
  const refundedList = list.filter(r => !!r.refundedAt);
  return { refunded, processing, requested, lastRefundedAt:refundedList[0]?.refundedAt || null };
}

function itemReturnTag(o, productId){
  const matches = (o.returns || []).filter(r => (r.items || []).some(i => (i.productId || i.id) === productId));
  if (!matches.length) return '';
  const r = matches.find(x => x.status !== 'rejected') || matches[0];
  if (r.type === 'replacement'){
    const map = {
      completed:['done', '↻ Replaced'],
      shipped:['ok', '↻ Replacement shipped'],
      approved:['ok', '↻ Replacement approved'],
      requested:['wait', '↻ Replacement requested'],
      rejected:['bad', '↻ Replacement not approved']
    };
    const [tone, label] = map[r.status] || ['ok', '↻ Replacement'];
    return `<span class="ac-line-badge ${tone}">${esc(label)}</span>`;
  }
  if (r.refundedAt){
    const amt = (r.items || []).length === 1 ? ` · ${inr(r.refundAmount)}` : '';
    return `<span class="ac-line-badge done">↩ Returned &amp; refunded${esc(amt)}</span>`;
  }
  if (r.status === 'completed') return '<span class="ac-line-badge wait">↩ Returned · Refund processing</span>';
  if (r.status === 'approved') return '<span class="ac-line-badge wait">↩ Return approved · Refund pending</span>';
  if (r.status === 'requested') return '<span class="ac-line-badge wait">↩ Return requested</span>';
  return '<span class="ac-line-badge bad">↩ Return not approved</span>';
}

function statusChip(r){
  if (r.type === 'return' && r.refundedAt) return '<span class="ac-chip done"><i aria-hidden="true"></i>Refunded</span>';
  const label = r.type === 'return' && r.status === 'approved' ? 'Return approved' : (RETURN_STATUS_LABELS[r.status] || r.status);
  const tone = STATUS_TONE[r.status] || 'ok';
  return `<span class="ac-chip ${tone}"><i aria-hidden="true"></i>${esc(label)}</span>`;
}

function returnSteps(r){
  if (r.status === 'rejected'){
    return [
      { label:'Requested', done:true, bad:false, current:false, at:r.createdAt },
      { label:'Not approved', done:false, bad:true, current:true, at:r.decidedAt || r.updatedAt }
    ];
  }
  if (r.type === 'replacement'){
    const steps = [
      { label:'Requested', done:true, at:r.createdAt },
      { label:'Approved', done:['approved', 'shipped', 'completed'].includes(r.status), at:r.decidedAt },
      { label:'Shipped', done:['shipped', 'completed'].includes(r.status), at:r.shippedAt },
      { label:'Delivered', done:r.status === 'completed', at:r.completedAt }
    ];
    const currentIdx = r.status === 'completed' ? 3 : r.status === 'shipped' ? 2 : r.status === 'approved' ? 1 : 0;
    return steps.map((s, i) => ({ ...s, bad:false, current:i === currentIdx }));
  }
  const steps = [
    { label:'Return requested', done:true, at:r.createdAt },
    { label:'Approved', done:r.status !== 'requested', at:r.decidedAt },
    { label:'Returned', done:r.status === 'completed' || !!r.completedAt, at:r.completedAt },
    { label:'Refund completed', done:!!r.refundedAt, at:r.refundedAt }
  ];
  const currentIdx = r.refundedAt ? 3 : r.status === 'completed' ? 2 : r.status === 'approved' ? 1 : 0;
  return steps.map((s, i) => ({ ...s, bad:false, current:i === currentIdx }));
}

function returnStepperHtml(r){
  const steps = returnSteps(r);
  return `<ol class="ac-track ac-ret-track steps-${steps.length}" aria-label="Return progress">${steps.map(s =>
    `<li class="${s.done ? 'done' : s.bad ? 'bad' : ''}${s.current ? ' current' : ''}"><i aria-hidden="true">${s.done ? CHECK_SVG : s.bad ? '×' : ''}</i><b>${esc(s.label)}</b><small>${esc(dayTime(s.at))}</small></li>`).join('')}</ol>`;
}

function returnCard(r){
  const typeLabel = r.type === 'replacement' ? 'Replacement' : 'Return & refund';
  const refundInfo = r.type === 'return' ? (
    r.refundedAt
      ? `<p class="ac-ret-note ok">Refund of <b>${inr(r.refundAmount)}</b> credited/recorded on ${esc(dayDateTime(r.refundedAt))}${r.refundRef ? ` (Ref: ${esc(r.refundRef)})` : ''}.</p>`
      : r.status !== 'rejected'
        ? `<p class="ac-ret-note">Refund amount: <b>${inr(r.refundAmount)}</b>${['approved', 'completed'].includes(r.status) ? ' — approved, refund in progress.' : ' (processed once approved & returned).'}</p>`
        : ''
  ) : '';
  const trackInfo = r.type === 'replacement' && r.trackingNo
    ? `<div class="ac-ship"><span class="ac-ship-copy">Replacement shipped with <b>${esc(r.courier)}</b> <span class="ac-ship-sep">|</span> Tracking: <b>${esc(r.trackingNo)}</b></span><button class="ac-copy" type="button" data-copy-text="${esc(r.trackingNo)}" data-copy-msg="Replacement tracking copied" aria-label="Copy replacement tracking">${COPY_SVG} Copy</button></div>`
    : '';
  return `
    <article class="ac-ret-card">
      <div class="ac-ret-card-top">
        <div class="ac-order-id-wrap">
          <b class="ac-order-id">${esc(r.id || r.reqRef)}</b>
          <span class="ac-tag">${esc(typeLabel)}</span>
          <small class="ac-order-time">Requested ${esc(dayDateTime(r.createdAt))}</small>
        </div>
        ${statusChip(r)}
      </div>
      ${returnStepperHtml(r)}
      <ul class="ac-ret-items">
        ${(r.items || []).map(i => `<li><span>${i.qty} × ${esc(i.name)}</span><b>${inr(i.price * i.qty)}</b></li>`).join('')}
      </ul>
      <p class="ac-ret-meta"><b>Reason:</b> ${esc(r.reasonLabel || r.reason)}${r.customerNote ? ` — ${esc(r.customerNote)}` : ''}</p>
      ${r.adminNote ? `<p class="ac-ret-note${r.status === 'rejected' ? ' bad' : ''}"><b>Store update:</b> ${esc(r.adminNote)}</p>` : ''}
      ${trackInfo}
      ${refundInfo}
    </article>`;
}

function qtyOptions(max){
  return Array.from({ length:max }, (_, idx) => `<option value="${idx + 1}">${idx + 1}</option>`).join('');
}

function requestFormHtml(o, thumbFn){
  const items = (o.returnableItems || []).filter(i => i.remainingQty > 0);
  if (!o.canReturn || !items.length) return '';
  const autoCheck = items.length === 1;
  return `
    <form class="ac-rev-form ac-ret-form" data-ret-form novalidate>
      <input type="hidden" name="type" value="return">
      <div class="ac-field">
        <label>What would you like to do?</label>
        <div class="ac-tabs" role="radiogroup" aria-label="Request type">
          <button class="ac-tab" type="button" role="radio" aria-checked="true" aria-pressed="true" data-ret-type="return">Return &amp; refund</button>
          <button class="ac-tab" type="button" role="radio" aria-checked="false" aria-pressed="false" data-ret-type="replacement">Replacement</button>
        </div>
      </div>
      <div class="ac-field">
        <label>Select items &amp; quantities</label>
        <div class="ac-ret-picklist">
          ${items.map(i => `
            <label class="ac-ret-pick">
              <input type="checkbox" name="pick" value="${esc(i.id)}"${autoCheck ? ' checked' : ''}>
              ${thumbFn(i.id)}
              <span class="ac-ret-pick-info"><b>${esc(i.name)}</b><small>${inr(i.price)} each · Up to ${i.remainingQty}</small></span>
              <select class="ac-ret-qty" name="qty-${esc(i.id)}" aria-label="Quantity for ${esc(i.name)}">
                ${qtyOptions(i.remainingQty)}
              </select>
            </label>`).join('')}
        </div>
      </div>
      <div class="ac-field">
        <label for="ret-reason">Reason</label>
        <select id="ret-reason" name="reason" required>
          <option value="">Choose a reason</option>
          ${RETURN_REASONS.map(([val, label]) => `<option value="${esc(val)}">${esc(label)}</option>`).join('')}
        </select>
      </div>
      <div class="ac-field">
        <label for="ret-note">Details <small>(optional)</small></label>
        <textarea id="ret-note" name="note" maxlength="500" rows="3" placeholder="Tell us what went wrong with the item(s)"></textarea>
      </div>
      <p class="ac-ret-est" data-ret-refund${autoCheck ? '' : ' hidden'}></p>
      <p class="ac-form-err" data-ret-err role="alert" hidden></p>
      <div class="ac-cancel-actions">
        <button class="ac-btn sm" type="submit" data-ret-submit>Submit request</button>
        <button class="ac-btn ghost sm" type="button" data-ret-cancel>Cancel</button>
      </div>
    </form>`;
}

function selectedReturnItems(form, order){
  const byId = new Map((order.returnableItems || []).map(i => [i.id, i]));
  const picked = [];
  $$('input[name="pick"]:checked', form).forEach(cb => {
    const item = byId.get(cb.value);
    const sel = form.elements[`qty-${cb.value}`];
    const qty = Number(sel?.value || 1);
    if (item && qty >= 1) picked.push({ id:item.id, productId:item.id, name:item.name, price:item.price, qty });
  });
  return picked;
}

function syncRefundEstimate(main, order){
  const form = $('[data-ret-form]', main);
  if (!form) return;
  const est = $('[data-ret-refund]', form);
  if (!est) return;
  const type = form.elements.type.value;
  if (type !== 'return'){ est.hidden = true; return; }
  const picked = selectedReturnItems(form, order);
  if (!picked.length){ est.hidden = true; return; }
  const amount = calcReturnRefund({ order, requestedItems:picked, existingReturns:order.returns || [] });
  est.innerHTML = `Estimated refund after return approval: <b>${inr(amount)}</b>`;
  est.hidden = false;
}

function returnSummaryText(o, list){
  const totals = returnTotals(o);
  const parts = [];
  if (totals.refunded > 0) parts.push(`${inr(totals.refunded)} refunded`);
  if (totals.processing > 0) parts.push(`${inr(totals.processing)} refund in progress`);
  if (totals.requested > 0) parts.push(`${inr(totals.requested)} awaiting approval`);
  if (parts.length) return parts.join(' · ');
  if (o.canReturn){
    return list.length
      ? `${list.length} request${list.length > 1 ? 's' : ''} · More items eligible until ${day(o.returnDeadline)}`
      : `Return or replace eligible items until ${day(o.returnDeadline)} (within 7 days of delivery).`;
  }
  if (o.returnWindowExpired){
    return list.length
      ? `${list.length} request${list.length > 1 ? 's' : ''} · Return window closed ${day(o.returnDeadline)}`
      : `The 7-day return and replacement window closed on ${day(o.returnDeadline)}.`;
  }
  return `${list.length} request${list.length > 1 ? 's' : ''}`;
}

function renderReturnActions(o, hasList){
  return o.canReturn
    ? `<button class="ac-btn ghost sm ac-btn-outline-green" type="button" data-ret-open>${hasList ? '+ New request' : 'Request Return / Replacement'}</button>`
    : '';
}

function renderReturnSection(o, thumbFn){
  const list = o.returns || [];
  if (!o.canReturn && !o.returnWindowExpired && !list.length) return '';
  if (o.ref !== activeOrderRef){
    activeOrderRef = o.ref;
    panelOpen = false;
  }
  const hasList = list.length > 0;
  const intro = returnSummaryText(o, list);
  const dlgSub = o.canReturn ? `Eligible until ${day(o.returnDeadline)} (7 days from delivery).` : intro;
  return `
    <section class="ac-card ac-returns-card" data-returns-box>
      <div class="ac-card-head-row">
        <div>
          <h2 class="ac-card-title ac-icon-head">${RETURN_SVG} Returns &amp; Replacements${hasList ? ` (${list.length})` : ''}</h2>
          <p class="ac-rev-intro" data-ret-intro>${esc(intro)}</p>
        </div>
        <div class="ac-line-actions" data-ret-actions>${renderReturnActions(o, hasList)}</div>
      </div>
      <div class="ac-ret-list" data-ret-inline-list${hasList ? '' : ' hidden'}>
        ${hasList ? list.map(returnCard).join('') : ''}
      </div>
      <dialog class="ac-dialog" data-ret-dialog aria-labelledby="ac-ret-dlg-title-${esc(o.ref)}">
        <div class="ac-dialog-card">
          <header class="ac-dialog-head">
            <div>
              <h2 class="ac-card-title ac-icon-head" id="ac-ret-dlg-title-${esc(o.ref)}">${RETURN_SVG} Request Return or Replacement</h2>
              <p class="ac-rev-intro" data-ret-dialog-intro>${esc(dlgSub)}</p>
            </div>
            <button class="ac-dialog-close" type="button" data-ret-close aria-label="Close">×</button>
          </header>
          <div class="ac-dialog-body" data-ret-dialog-body>
            ${requestFormHtml(o, thumbFn)}
          </div>
        </div>
      </dialog>
    </section>`;
}

function updateReturnSection(main, o, thumbFn){
  const box = $('[data-returns-box]', main);
  if (!box) return;
  const list = o.returns || [];
  const hasList = list.length > 0;
  const intro = returnSummaryText(o, list);
  const titleEl = box.querySelector('.ac-card-title');
  const introEl = $('[data-ret-intro]', box);
  const actionsEl = $('[data-ret-actions]', box);
  const inlineList = $('[data-ret-inline-list]', box);
  const dlgIntro = $('[data-ret-dialog-intro]', box);
  const dlgBody = $('[data-ret-dialog-body]', box);
  if (titleEl) titleEl.innerHTML = `${RETURN_SVG} Returns &amp; Replacements${hasList ? ` (${list.length})` : ''}`;
  if (introEl) introEl.textContent = intro;
  if (actionsEl) actionsEl.innerHTML = renderReturnActions(o, hasList);
  if (inlineList){
    inlineList.innerHTML = hasList ? list.map(returnCard).join('') : '';
    inlineList.hidden = !hasList;
  }
  if (dlgIntro) dlgIntro.textContent = o.canReturn ? `Eligible until ${day(o.returnDeadline)} (7 days from delivery).` : intro;
  if (dlgBody) dlgBody.innerHTML = requestFormHtml(o, thumbFn);
}

function setReturnPanel(main, open, preselectProductId = null){
  panelOpen = !!open;
  const box = $('[data-returns-box]', main);
  if (!box) return;
  const dlg = $('[data-ret-dialog]', box);
  const form = $('[data-ret-form]', box);
  if (form && open && preselectProductId){
    $$('input[name="pick"]', form).forEach(cb => { cb.checked = cb.value === preselectProductId; });
  }
  if (dlg){
    if (panelOpen && !dlg.open) dlg.showModal();
    else if (!panelOpen && dlg.open) dlg.close();
  }
}

function bindReturnDialog(main){
  const dlg = $('[data-returns-box] [data-ret-dialog]', main);
  if (!dlg) return;
  dlg.addEventListener('close', () => { panelOpen = false; });
  if (panelOpen && !dlg.open) dlg.showModal();
}

function handleReturnClick(main, target, order){
  const dlg = $('[data-returns-box] [data-ret-dialog]', main);
  if (dlg && (target === dlg || target.closest('[data-ret-close]'))){
    setReturnPanel(main, false);
    return true;
  }

  const itemBtn = target.closest('[data-ret-item]');
  if (itemBtn){
    setReturnPanel(main, true, itemBtn.dataset.retItem);
    syncRefundEstimate(main, order);
    return true;
  }

  const openBtn = target.closest('[data-ret-open]');
  if (openBtn){
    setReturnPanel(main, true);
    syncRefundEstimate(main, order);
    return true;
  }

  const cancelBtn = target.closest('[data-ret-cancel]');
  if (cancelBtn){
    setReturnPanel(main, false);
    const err = $('[data-ret-err]', main);
    if (err) err.hidden = true;
    return true;
  }

  const typeBtn = target.closest('[data-ret-type]');
  if (typeBtn){
    const form = $('[data-ret-form]', main);
    if (!form) return true;
    const type = typeBtn.dataset.retType === 'replacement' ? 'replacement' : 'return';
    form.elements.type.value = type;
    $$('[data-ret-type]', form).forEach(b => {
      const on = b.dataset.retType === type;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    syncRefundEstimate(main, order);
    return true;
  }
  return false;
}

function handleReturnChange(main, target, order){
  const form = target.closest?.('[data-ret-form]');
  if (!form) return false;
  if (target.classList.contains('ac-ret-qty')){
    const row = target.closest('.ac-ret-pick');
    const cb = row && $('input[name="pick"]', row);
    if (cb && !cb.checked) cb.checked = true;
  }
  const err = $('[data-ret-err]', form);
  if (err) err.hidden = true;
  syncRefundEstimate(main, order);
  return true;
}

async function handleReturnSubmit(form, order, onSaved){
  const err = $('[data-ret-err]', form), btn = $('[data-ret-submit]', form);
  const type = form.elements.type.value === 'replacement' ? 'replacement' : 'return';
  const reason = form.elements.reason.value;
  const note = form.elements.note.value;
  const items = selectedReturnItems(form, order).map(({ productId, qty }) => ({ productId, qty }));
  if (!items.length){
    err.textContent = 'Select at least one item to return or replace.';
    err.hidden = false;
    return;
  }
  if (!reason){
    err.textContent = 'Choose a reason for your request.';
    err.hidden = false;
    form.elements.reason.focus();
    return;
  }
  err.hidden = true;
  btn.disabled = true; btn.textContent = 'Submitting…';
  try {
    const res = await account.requestOrderReturn(order.ref, { type, reason, note, items });
    panelOpen = false;
    const dlg = form.closest('dialog');
    if (dlg?.open) dlg.close();
    toast(type === 'replacement' ? 'Replacement request submitted.' : 'Return request submitted.');
    await onSaved?.(res?.order || null);
  } catch(ex){
    err.textContent = ex.message;
    err.hidden = false;
    btn.disabled = false; btn.textContent = 'Submit request';
  }
}

export {
  bindReturnDialog, renderReturnSection, updateReturnSection, handleReturnClick, handleReturnChange,
  handleReturnSubmit, itemReturnTag, returnTotals
};
