// Return & Replacement UI inside Order Details: lets customers select specific delivered items and
// quantities within 7 days of delivery, track request status, replacement tracking, and refund status.
import { toast } from '../../components/toast.js';
import { calcReturnRefund, RETURN_REASONS, RETURN_STATUS_LABELS } from '../../utils/account.js';
import { $, $$ } from '../../utils/dom.js';
import { inr } from '../../utils/format.js';
import { esc } from '../../utils/html.js';
import { account } from './account-state.js';
import { day, dayDateTime } from './order-status.js';

const RETURN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
let activeOrderRef = null;
let panelOpen = false;
let formOpen = false;

const STATUS_TONE = {
  requested:'wait',
  approved:'ok',
  shipped:'ok',
  completed:'done',
  rejected:'bad'
};

function statusChip(r){
  const label = RETURN_STATUS_LABELS[r.status] || r.status;
  const tone = STATUS_TONE[r.status] || 'ok';
  return `<span class="ac-chip ${tone}"><i aria-hidden="true"></i>${esc(label)}</span>`;
}

function returnCard(r){
  const typeLabel = r.type === 'replacement' ? 'Replacement' : 'Return & refund';
  const refundInfo = r.type === 'return' ? (
    r.refundedAt
      ? `<p class="ac-ret-note ok">Refund of <b>${inr(r.refundAmount)}</b> completed on ${esc(dayDateTime(r.refundedAt))}${r.refundRef ? ` (Ref: ${esc(r.refundRef)})` : ''}.</p>`
      : r.status !== 'rejected'
        ? `<p class="ac-ret-note">Refund amount: <b>${inr(r.refundAmount)}</b>${['approved', 'completed'].includes(r.status) ? ' — refund processing.' : ' (processed after approval & return pickup).'}</p>`
        : ''
  ) : '';
  const trackInfo = r.type === 'replacement' && r.trackingNo
    ? `<p class="ac-ship">Replacement shipped with <b>${esc(r.courier)}</b> · Tracking number <b>${esc(r.trackingNo)}</b></p>`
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
      <ul class="ac-ret-items">
        ${(r.items || []).map(i => `<li><span>${i.qty} × ${esc(i.name)}</span><b>${inr(i.price * i.qty)}</b></li>`).join('')}
      </ul>
      <p class="ac-ret-meta"><b>Reason:</b> ${esc(r.reasonLabel || r.reason)}${r.customerNote ? ` — ${esc(r.customerNote)}` : ''}</p>
      ${r.adminNote ? `<p class="ac-ret-note${r.status === 'rejected' ? ' bad' : ''}"><b>Update:</b> ${esc(r.adminNote)}</p>` : ''}
      ${trackInfo}
      ${refundInfo}
    </article>`;
}

function qtyOptions(max){
  return Array.from({ length:max }, (_, idx) => `<option value="${idx + 1}">${idx + 1}</option>`).join('');
}

function requestFormHtml(o, thumbFn, expanded = false){
  const items = (o.returnableItems || []).filter(i => i.remainingQty > 0);
  if (!o.canReturn || !items.length) return '';
  const autoCheck = items.length === 1;
  return `
    <form class="ac-rev-form ac-ret-form" data-ret-form novalidate${expanded ? '' : ' hidden'}>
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

function latestReturnBadge(list){
  const r = list[0];
  if (!r) return '';
  const tone = STATUS_TONE[r.status] || 'ok';
  const label = r.type === 'replacement'
    ? ({ requested:'Replacement requested', approved:'Replacement approved', shipped:'Replacement shipped', completed:'Replacement delivered', rejected:'Not approved' }[r.status] || RETURN_STATUS_LABELS[r.status])
    : ({ requested:'Return requested', approved:'Return approved', completed:r.refundedAt ? 'Refunded' : 'Completed', rejected:'Not approved' }[r.status] || RETURN_STATUS_LABELS[r.status]);
  return `<span class="ac-status-pill ${tone}"><i aria-hidden="true"></i>${esc(label)}</span>`;
}

function renderReturnSection(o, thumbFn){
  const list = o.returns || [];
  if (!o.canReturn && !o.returnWindowExpired && !list.length) return '';
  if (o.ref !== activeOrderRef){
    activeOrderRef = o.ref;
    panelOpen = false;
    formOpen = false;
  }
  const hasList = list.length > 0;
  const intro = o.canReturn
    ? (hasList ? `${list.length} request${list.length > 1 ? 's' : ''} · Eligible until ${day(o.returnDeadline)}` : `Return or replace eligible items until ${day(o.returnDeadline)} (within 7 days of delivery).`)
    : o.returnWindowExpired
      ? (hasList ? `${list.length} request${list.length > 1 ? 's' : ''} · Window closed ${day(o.returnDeadline)}` : `The 7-day return and replacement window closed on ${day(o.returnDeadline)}.`)
      : `${list.length} request${list.length > 1 ? 's' : ''}`;
  return `
    <section class="ac-card ac-returns-card" data-returns-box>
      <div class="ac-side-head">
        <h2 class="ac-card-title ac-icon-head">${RETURN_SVG} Returns &amp; Replacements</h2>
        ${latestReturnBadge(list)}
      </div>
      <p class="ac-rev-intro">${esc(intro)}</p>
      <div class="ac-ret-card-actions">
        ${o.canReturn ? '<button class="ac-btn ghost sm ac-btn-full ac-btn-outline-green" type="button" data-ret-open>Request Return / Replacement</button>' : ''}
        ${hasList ? `<button class="ac-btn ghost sm ac-btn-full" type="button" data-ret-view>View ${list.length} request${list.length > 1 ? 's' : ''}</button>` : ''}
      </div>
      <dialog class="ac-dialog" data-ret-dialog aria-labelledby="ac-ret-dlg-title-${esc(o.ref)}">
        <div class="ac-dialog-card">
          <header class="ac-dialog-head">
            <div>
              <h2 class="ac-card-title ac-icon-head" id="ac-ret-dlg-title-${esc(o.ref)}">${RETURN_SVG} Returns &amp; Replacements</h2>
              <p class="ac-rev-intro">${esc(intro)}</p>
            </div>
            <button class="ac-dialog-close" type="button" data-ret-close aria-label="Close">×</button>
          </header>
          <div class="ac-dialog-body">
            ${o.canReturn && hasList ? `<div class="ac-dialog-bar" data-ret-new-bar${formOpen ? ' hidden' : ''}>
              <button class="ac-btn ghost sm ac-btn-outline-green" type="button" data-ret-open>+ New return / replacement request</button>
            </div>` : ''}
            ${requestFormHtml(o, thumbFn, formOpen)}
            ${hasList ? `<div class="ac-ret-list">${list.map(returnCard).join('')}</div>` : ''}
          </div>
        </div>
      </dialog>
    </section>`;
}

function setReturnPanel(main, open, openForm = false){
  panelOpen = open;
  formOpen = open && openForm;
  const box = $('[data-returns-box]', main);
  if (!box) return;
  const dlg = $('[data-ret-dialog]', box), form = $('[data-ret-form]', box), newBar = $('[data-ret-new-bar]', box);
  if (form) form.hidden = !formOpen;
  if (newBar) newBar.hidden = formOpen;
  if (dlg){
    if (panelOpen && !dlg.open) dlg.showModal();
    else if (!panelOpen && dlg.open) dlg.close();
  }
}

function bindReturnDialog(main){
  const dlg = $('[data-returns-box] [data-ret-dialog]', main);
  if (!dlg) return;
  dlg.addEventListener('close', () => { panelOpen = false; formOpen = false; });
  if (panelOpen && !dlg.open) dlg.showModal();
}

function handleReturnClick(main, target, order){
  const dlg = $('[data-returns-box] [data-ret-dialog]', main);
  if (dlg && (target === dlg || target.closest('[data-ret-close]'))){
    setReturnPanel(main, false, false);
    return true;
  }

  const viewBtn = target.closest('[data-ret-view]');
  if (viewBtn){
    setReturnPanel(main, true, false);
    return true;
  }

  const openBtn = target.closest('[data-ret-open]');
  if (openBtn){
    setReturnPanel(main, true, true);
    syncRefundEstimate(main, order);
    return true;
  }

  const cancelBtn = target.closest('[data-ret-cancel]');
  if (cancelBtn){
    const hasList = (order.returns || []).length > 0;
    setReturnPanel(main, hasList, false);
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
    await account.requestOrderReturn(order.ref, { type, reason, note, items });
    formOpen = false;
    panelOpen = true;
    toast(type === 'replacement' ? 'Replacement request submitted.' : 'Return request submitted.');
    await onSaved?.();
  } catch(ex){
    err.textContent = ex.message;
    err.hidden = false;
    btn.disabled = false; btn.textContent = 'Submit request';
  }
}

export { bindReturnDialog, renderReturnSection, handleReturnClick, handleReturnChange, handleReturnSubmit };
