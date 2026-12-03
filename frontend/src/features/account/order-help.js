import { $ } from '../../utils/dom.js';
import { esc } from '../../utils/html.js';
import { SUPPORT_STATUS_LABELS, SUPPORT_TOPICS } from '../../utils/account.js';
import { account } from './account-state.js';
import { dayDateTime } from './order-status.js';

const HELP_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4"/><path d="M12 17.5h.01"/></svg>';
const STATUS_TONE = { open:'wait', replied:'ok', resolved:'done' };

// whether the help dialog (and its form) is open, for the order on screen (stateRef); reset when another order opens
let panelOpen = false, formOpen = false, stateRef = null;

function statusPill(status){
  const tone = STATUS_TONE[status] || 'wait';
  const label = SUPPORT_STATUS_LABELS[status] || status;
  return `<span class="ac-status-pill ${tone}"><i aria-hidden="true"></i>${esc(label)}</span>`;
}

function ticketCard(t){
  return `
    <article class="ac-ret-card ac-sup-card">
      <div class="ac-ret-card-top">
        <div class="ac-order-id-wrap">
          <b class="ac-order-id">${esc(t.ticketRef || t.id)}</b>
          <span class="ac-tag">${esc(t.topicLabel || t.topic)}</span>
          <small class="ac-order-time">Raised ${esc(dayDateTime(t.createdAt))}</small>
        </div>
        ${statusPill(t.status)}
      </div>
      <p class="ac-sup-msg">${esc(t.customerMessage)}</p>
      ${t.adminReply ? `
        <div class="ac-sup-reply">
          <div class="ac-sup-reply-head">
            <b>TranzLife Care</b>
            ${t.repliedAt ? `<small>${esc(dayDateTime(t.repliedAt))}</small>` : ''}
          </div>
          <p>${esc(t.adminReply)}</p>
        </div>` : ''}
      ${!t.adminReply && t.status === 'open'
        ? '<p class="ac-ret-meta">Waiting for our team to review and reply.</p>'
        : !t.adminReply && t.status === 'resolved'
          ? `<p class="ac-ret-note ok">Marked resolved${t.resolvedAt ? ` on ${esc(dayDateTime(t.resolvedAt))}` : ''}.</p>`
          : ''}
    </article>`;
}

function renderForm(o, expanded, canCancel){
  return `
    <form class="ac-rev-form ac-ret-form" data-help-form novalidate${expanded ? '' : ' hidden'}>
      <div class="ac-field">
        <label for="acHelpTopic-${esc(o.ref)}">What do you need help with?</label>
        <select name="topic" id="acHelpTopic-${esc(o.ref)}" required>
          <option value="" selected disabled>Choose a topic…</option>
          ${SUPPORT_TOPICS.map(([k, label]) => `<option value="${esc(k)}">${esc(label)}</option>`).join('')}
        </select>
      </div>
      <div class="ac-field">
        <label for="acHelpMsg-${esc(o.ref)}">Tell us more</label>
        <textarea name="message" id="acHelpMsg-${esc(o.ref)}" rows="4" maxlength="2000"
          placeholder="Describe what happened with this order…" required></textarea>
      </div>
      <p class="ac-form-err" data-help-err role="alert" hidden></p>
      <div class="ac-cancel-actions">
        <button class="ac-btn sm" type="submit" data-help-submit>Submit request</button>
        ${canCancel ? '<button class="ac-btn ghost sm" type="button" data-help-cancel>Cancel</button>' : ''}
      </div>
    </form>`;
}

function helpViewModel(o){
  const tickets = o.supportTickets || [];
  const hasList = tickets.length > 0;
  const latest = tickets[0] || null;
  if (!hasList && panelOpen && !formOpen) formOpen = true;
  const showForm = hasList ? formOpen : true;
  const intro = hasList
    ? 'Track replies from TranzLife Care or raise a new help request for this order.'
    : 'Ask our team about delivery, missing items, payment, or documents for this order.';
  return { tickets, hasList, latest, showForm, intro };
}

function renderHelpBarHtml({ tickets, hasList, latest }){
  if (!hasList){
    return `<div class="ac-help-top">
      <div class="ac-help-summary">
        <span class="ac-help-title">${HELP_SVG} <b>Need help with this order?</b></span>
        <span class="ac-help-meta">Ask about delivery, missing items, payment or documents.</span>
      </div>
      <div class="ac-help-btns">
        <button class="ac-btn ghost sm ac-btn-outline-green" type="button" data-help-open>Contact us</button>
      </div>
    </div>`;
  }
  return `
    <div class="ac-help-top">
      <div class="ac-help-summary">
        <span class="ac-help-title">${HELP_SVG} <b>Need help with this order?</b></span>
        ${statusPill(latest.status)}
        <span class="ac-help-meta">${esc(latest.ticketRef || latest.id)} · ${tickets.length === 1 ? esc(latest.topicLabel || latest.topic) : `${tickets.length} requests`}</span>
      </div>
      <div class="ac-help-btns">
        <button class="ac-btn ghost sm" type="button" data-help-view>View ${tickets.length === 1 ? 'request' : `${tickets.length} requests`}</button>
        <button class="ac-btn ghost sm ac-btn-outline-green" type="button" data-help-open>New request</button>
      </div>
    </div>
    <div class="ac-help-preview">
      <p class="ac-help-q"><b>You:</b> ${esc(latest.customerMessage)}</p>
      ${latest.adminReply ? `
        <div class="ac-sup-reply">
          <div class="ac-sup-reply-head">
            <b>TranzLife Care</b>
            ${latest.repliedAt ? `<small>${esc(dayDateTime(latest.repliedAt))}</small>` : ''}
          </div>
          <p>${esc(latest.adminReply)}</p>
        </div>` : '<p class="ac-ret-meta">Waiting for our team to review and reply.</p>'}
    </div>`;
}

function renderHelpDialogBodyHtml(o, { tickets, hasList, showForm }){
  return `
    ${hasList ? `<div class="ac-dialog-bar" data-help-new-bar${showForm ? ' hidden' : ''}>
      <button class="ac-btn ghost sm ac-btn-outline-green" type="button" data-help-open>+ New help request</button>
    </div>` : ''}
    ${renderForm(o, showForm, hasList)}
    ${hasList ? `<div class="ac-ret-list">${tickets.map(ticketCard).join('')}</div>` : ''}`;
}

function renderHelpSection(o){
  if (o.ref !== stateRef){ stateRef = o.ref; panelOpen = false; formOpen = false; }
  const vm = helpViewModel(o);
  return `
    <section class="ac-card ac-help-order${vm.hasList ? ' has-tickets' : ''}" data-help-box>
      <div class="ac-help-bar" data-help-bar>${renderHelpBarHtml(vm)}</div>
      <dialog class="ac-dialog" data-help-dialog aria-labelledby="ac-help-dlg-title-${esc(o.ref)}">
        <div class="ac-dialog-card">
          <header class="ac-dialog-head">
            <div>
              <h2 class="ac-card-title ac-icon-head" id="ac-help-dlg-title-${esc(o.ref)}">${HELP_SVG} Order help · ${esc(o.ref)}</h2>
              <p class="ac-rev-intro" data-help-dialog-intro>${esc(vm.intro)}</p>
            </div>
            <button class="ac-dialog-close" type="button" data-help-close aria-label="Close">×</button>
          </header>
          <div class="ac-dialog-body" data-help-dialog-body>
            ${renderHelpDialogBodyHtml(o, vm)}
          </div>
        </div>
      </dialog>
    </section>`;
}

function updateHelpSection(main, o){
  const box = $('[data-help-box]', main);
  if (!box) return;
  const vm = helpViewModel(o);
  box.classList.toggle('has-tickets', vm.hasList);
  const bar = $('[data-help-bar]', box);
  const introEl = $('[data-help-dialog-intro]', box);
  const bodyEl = $('[data-help-dialog-body]', box);
  if (bar) bar.innerHTML = renderHelpBarHtml(vm);
  if (introEl) introEl.textContent = vm.intro;
  if (bodyEl) bodyEl.innerHTML = renderHelpDialogBodyHtml(o, vm);
}

function syncDialog(box, hasList){
  const dlg = $('[data-help-dialog]', box), form = $('[data-help-form]', box), bar = $('[data-help-new-bar]', box);
  const showForm = hasList ? formOpen : true;
  if (form) form.hidden = !showForm;
  if (bar) bar.hidden = showForm;
  if (dlg){
    if (panelOpen && !dlg.open) dlg.showModal();
    else if (!panelOpen && dlg.open) dlg.close();
  }
}

function bindHelpDialog(main, hasList){
  const box = $('[data-help-box]', main);
  const dlg = box && $('[data-help-dialog]', box);
  if (!dlg) return;
  dlg.addEventListener('close', () => { panelOpen = false; formOpen = false; });
  syncDialog(box, hasList);
}

function handleHelpClick(main, target, o){
  const box = target.closest?.('[data-help-box]');
  if (!box) return false;
  const hasList = (o.supportTickets || []).length > 0;
  const dlg = $('[data-help-dialog]', box);

  if (dlg && (target === dlg || target.closest('[data-help-close]'))){
    panelOpen = false; formOpen = false;
    if (dlg.open) dlg.close();
    return true;
  }
  if (target.closest('[data-help-view]')){
    panelOpen = true; formOpen = false;
    syncDialog(box, hasList);
    return true;
  }
  if (target.closest('[data-help-open]')){
    panelOpen = true; formOpen = true;
    const err = $('[data-help-err]', box);
    if (err){ err.hidden = true; err.textContent = ''; }
    syncDialog(box, hasList);
    $('[name="topic"]', box)?.focus();
    return true;
  }
  if (target.closest('[data-help-cancel]')){
    formOpen = false;
    const err = $('[data-help-err]', box);
    if (err){ err.hidden = true; err.textContent = ''; }
    syncDialog(box, hasList);
    return true;
  }
  return false;
}

async function handleHelpSubmit(form, o, onDone){
  const errEl = $('[data-help-err]', form), btn = $('[data-help-submit]', form);
  const topicEl = $('[name="topic"]', form), msgEl = $('[name="message"]', form);
  const topic = topicEl?.value || '';
  const message = (msgEl?.value || '').trim();
  const fail = (msg, el) => {
    if (errEl){ errEl.textContent = msg; errEl.hidden = false; }
    el?.focus();
  };
  if (errEl){ errEl.hidden = true; errEl.textContent = ''; }
  if (!topic) return fail('Choose what you need help with.', topicEl);
  if (message.length < 8) return fail('Tell us a little more about what happened (at least 8 characters).', msgEl);

  if (btn) btn.disabled = true;
  try {
    const res = await account.requestOrderSupport(o.ref, { topic, message });
    panelOpen = true;
    formOpen = false;
    await onDone?.(res?.order || null);
  } catch(err){
    fail(err.message || 'Could not send your help request. Please try again.', err.field === 'topic' ? topicEl : msgEl);
  } finally {
    if (btn) btn.disabled = false;
  }
}

export { bindHelpDialog, renderHelpSection, updateHelpSection, handleHelpClick, handleHelpSubmit };
