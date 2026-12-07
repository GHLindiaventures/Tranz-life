// Return & Replacement UI (Flipkart style): shared return/replacement stepper + refund/cancel details
// rendered inside the top Tracking card, plus the modal picker for new requests.
import { toast } from '../../components/toast.js';
import { calcReturnRefund, RETURN_REASONS } from '../../utils/account.js';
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

const canCancelReturn = r => ['requested', 'approved'].includes(r.status) && !r.refundedAt;

// A refund reference that only repeats a status word ("completed", "done", "ok") tells the customer nothing.
const FILLER = new Set(['completed', 'complete', 'done', 'ok', 'okay', 'approved', 'refunded', 'refund', 'returned', 'yes', 'na', 'n/a', '-', '.']);
const meaningful = text => {
  const t = String(text || '').trim();
  return t && !FILLER.has(t.toLowerCase()) ? t : '';
};

// Where the money stands across the order's returns. A refund starts only once the item is back (status completed,
// the same rule the backend enforces); an approved return is still waiting for the item.
function returnTotals(o){
  const list = (o.returns || []).filter(r => r.type === 'return' && !['rejected', 'cancelled'].includes(r.status));
  const sum = rows => rows.reduce((s, r) => s + Number(r.refundAmount || 0), 0);
  return {
    refunded:sum(list.filter(r => !!r.refundedAt)),
    processing:sum(list.filter(r => !r.refundedAt && r.status === 'completed')),
    approved:sum(list.filter(r => !r.refundedAt && r.status === 'approved')),
    requested:sum(list.filter(r => !r.refundedAt && r.status === 'requested'))
  };
}

function itemReturnBadgeMeta(r){
  if (r.type === 'replacement'){
    const map = {
      completed:['done', '↻ Replaced'],
      shipped:['ok', '↻ Replacement shipped'],
      approved:['ok', '↻ Replacement approved'],
      requested:['wait', '↻ Replacement requested'],
      cancelled:['', '↻ Replacement cancelled'],
      rejected:['bad', '↻ Replacement not approved']
    };
    return map[r.status] || ['ok', '↻ Replacement'];
  }
  if (r.refundedAt){
    return ['done', `↩ Refunded ${inr(r.refundAmount)}`];
  }
  if (r.status === 'completed') return ['wait', `↩ Returned · Refund of ${inr(r.refundAmount)} initiated`];
  if (r.status === 'approved') return ['wait', '↩ Return approved · Item to be picked up'];
  if (r.status === 'requested') return ['wait', `↩ Return requested`];
  if (r.status === 'cancelled') return ['', '↩ Return cancelled'];
  return ['bad', '↩ Return not approved'];
}

function returnSteps(r){
  if (r.status === 'rejected' || r.status === 'cancelled'){
    return [
      { label: r.type === 'replacement' ? 'Replacement requested' : 'Return requested', done:true, bad:false, current:false, at:r.createdAt },
      { label: r.status === 'cancelled' ? 'Cancelled by you' : 'Not approved', done:false, bad:true, current:true, at:r.decidedAt || r.updatedAt }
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

function returnDetailBodyHtml(r){
  const steps = returnSteps(r);
  const stepper = `<ol class="ac-track ac-ret-track steps-${steps.length}" aria-label="Return progress">${steps.map(s =>
    `<li class="${s.done ? 'done' : s.bad ? 'bad' : ''}${s.current ? ' current' : ''}"><i aria-hidden="true">${s.done ? CHECK_SVG : s.bad ? '×' : ''}</i><b>${esc(s.label)}</b><small>${esc(dayTime(s.at))}</small></li>`).join('')}</ol>`;
  const amt = `<b>${inr(r.refundAmount)}</b>`;
  const ref = meaningful(r.refundRef);
  const refundInfo = r.type !== 'return' || ['rejected', 'cancelled'].includes(r.status) ? ''
    : r.refundedAt
      ? `<p class="ac-ret-note ok">Refund of ${amt} credited to your original payment method on ${esc(dayDateTime(r.refundedAt))}.${ref ? ` Refund reference: ${esc(ref)}.` : ''}</p>`
      : r.status === 'completed'
        ? `<p class="ac-ret-note">We received the item. Refund of ${amt} is initiated within 3–5 business days after approval to your original payment method (bank credit depends on your payment provider).</p>`
        : r.status === 'approved'
          ? `<p class="ac-ret-note">Your return is approved. Refund of ${amt} is initiated within 3–5 business days after we receive and verify the item.</p>`
          : `<p class="ac-ret-note">Refund amount: ${amt}, initiated within 3–5 business days after return approval and item verification.</p>`;
  const trackInfo = r.type === 'replacement' && r.trackingNo
    ? `<div class="ac-ship"><span class="ac-ship-copy">Replacement shipped via <b>${esc(r.courier)}</b> · <b>${esc(r.trackingNo)}</b></span><button class="ac-copy" type="button" data-copy-text="${esc(r.trackingNo)}" data-copy-msg="Tracking copied" aria-label="Copy replacement tracking">${COPY_SVG} Copy</button></div>`
    : '';
  const reqId = esc(r.reqRef || r.id);
  const reqKind = r.type === 'replacement' ? 'replacement' : 'return';
  const cancelBar = canCancelReturn(r) ? `
    <div class="ac-ret-cancel-wrap" data-ret-cancel-wrap="${reqId}">
      <button class="ac-btn danger-ghost sm" type="button" data-ret-cancel-ask="${reqId}">Cancel ${reqKind} request</button>
      <div class="ac-ret-cancel-confirm" data-ret-cancel-confirm hidden>
        <span>Cancel this ${reqKind} request?</span>
        <div class="ac-cancel-actions">
          <button class="ac-btn danger sm" type="button" data-ret-cancel-do="${reqId}">Yes, cancel</button>
          <button class="ac-btn ghost sm" type="button" data-ret-cancel-keep>Keep request</button>
        </div>
      </div>
      <p class="ac-form-err" data-ret-cancel-err role="alert" hidden></p>
    </div>` : '';
  return `
    ${stepper}
    <p class="ac-ret-meta"><b>Reason:</b> ${esc(r.reasonLabel || r.reason)}${r.customerNote ? ` — ${esc(r.customerNote)}` : ''}</p>
    ${r.status === 'rejected' && r.adminNote ? `<p class="ac-ret-note bad"><b>Not approved:</b> ${esc(r.adminNote)}</p>` : ''}
    ${trackInfo}
    ${refundInfo}
    ${cancelBar}`;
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
      <p class="ac-ret-meta">Return and replacement requests must be made within <b>48 hours</b> of delivery. Opened, used, or tampered consumables do not qualify for change-of-mind returns. Please email photos/supporting evidence to <a href="mailto:info@tranzlife.in">info@tranzlife.in</a> with your order ID. See <a href="policies.html#shipping" target="_blank" rel="noopener">Shipping</a> &amp; <a href="policies.html#refunds" target="_blank" rel="noopener">Cancellation &amp; Refunds</a>.</p>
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
  est.innerHTML = `Estimated refund after the item is returned: <b>${inr(amount)}</b><br><small>Refund covers the item price only. Delivery charges are not refunded.</small>`;
  est.hidden = false;
}

// Dialog host for submitting new return / replacement requests (item status itself lives inside each item row).
function renderReturnSection(o, thumbFn){
  if (o.ref !== activeOrderRef){
    activeOrderRef = o.ref;
    panelOpen = false;
  }
  const dlgSub = o.canReturn ? `Eligible until ${dayDateTime(o.returnDeadline)} (48 hours from delivery).` : '';
  return `
    <div data-returns-box>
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
    </div>`;
}

function updateReturnSection(main, o, thumbFn){
  const box = $('[data-returns-box]', main);
  if (!box) return;
  const dlgIntro = $('[data-ret-dialog-intro]', box);
  const dlgBody = $('[data-ret-dialog-body]', box);
  if (dlgIntro) dlgIntro.textContent = o.canReturn ? `Eligible until ${dayDateTime(o.returnDeadline)} (48 hours from delivery).` : '';
  if (dlgBody) dlgBody.innerHTML = requestFormHtml(o, thumbFn);
}

function setReturnPanel(main, open, preselectProductId = null){
  panelOpen = !!open;
  const box = $('[data-returns-box]', main);
  if (!box) return;
  const dlg = $('[data-ret-dialog]', box);
  const form = $('[data-ret-form]', box);
  if (form && open){
    const checkboxes = $$('input[name="pick"]', form);
    if (preselectProductId){
      checkboxes.forEach(cb => { cb.checked = cb.value === preselectProductId; });
    } else {
      const auto = checkboxes.length === 1;
      checkboxes.forEach(cb => { cb.checked = auto; });
    }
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

async function handleCancelReturnAction(wrap, order, onSaved){
  const reqRef = wrap?.dataset.retCancelWrap;
  const doBtn = $('[data-ret-cancel-do]', wrap);
  const err = $('[data-ret-cancel-err]', wrap);
  if (!reqRef || !doBtn || doBtn.disabled) return;
  if (err){ err.hidden = true; err.textContent = ''; }
  doBtn.disabled = true;
  doBtn.textContent = 'Cancelling…';
  try {
    const res = await account.cancelOrderReturn(order.ref, reqRef);
    const kind = res?.request?.type === 'replacement' ? 'Replacement' : 'Return';
    toast(`${kind} request cancelled.`);
    await onSaved?.(res?.order || null);
  } catch(ex){
    if (err){ err.textContent = ex.message; err.hidden = false; }
    doBtn.disabled = false;
    doBtn.textContent = 'Yes, cancel';
  }
}

function handleReturnClick(main, target, order, onSaved){
  const askBtn = target.closest('[data-ret-cancel-ask]');
  if (askBtn){
    const wrap = askBtn.closest('[data-ret-cancel-wrap]');
    $$('[data-ret-cancel-confirm]', main).forEach(el => { el.hidden = true; });
    $$('[data-ret-cancel-ask]', main).forEach(el => { el.hidden = false; });
    if (wrap){
      askBtn.hidden = true;
      const box = $('[data-ret-cancel-confirm]', wrap);
      if (box) box.hidden = false;
      const err = $('[data-ret-cancel-err]', wrap);
      if (err) err.hidden = true;
    }
    return true;
  }

  const keepBtn = target.closest('[data-ret-cancel-keep]');
  if (keepBtn){
    const wrap = keepBtn.closest('[data-ret-cancel-wrap]');
    if (wrap){
      const box = $('[data-ret-cancel-confirm]', wrap);
      const ask = $('[data-ret-cancel-ask]', wrap);
      const err = $('[data-ret-cancel-err]', wrap);
      if (box) box.hidden = true;
      if (ask) ask.hidden = false;
      if (err) err.hidden = true;
    }
    return true;
  }

  const doBtn = target.closest('[data-ret-cancel-do]');
  if (doBtn){
    handleCancelReturnAction(doBtn.closest('[data-ret-cancel-wrap]'), order, onSaved);
    return true;
  }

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
  handleReturnSubmit, itemReturnBadgeMeta, returnDetailBodyHtml, returnTotals
};
