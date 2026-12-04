// After-delivery reviews in Order Details: shows quick order stars inline, then reveals the review box
// with a toggle between combined ("For all") and per-product ("Specific") reviews right inside the card.
import { toast } from '../../components/toast.js';
import { $, $$ } from '../../utils/dom.js';
import { esc } from '../../utils/html.js';
import { account } from './account-state.js';
import { dayDateTime } from './order-status.js';

const ORDER_KEY = '__order__';
const STAR_VALUES = [1, 2, 3, 4, 5];
const CHEVRON_RIGHT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const STAR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9Z"/></svg>';
const starsText = n => '★'.repeat(n) + '☆'.repeat(5 - n);

let activeMode = 'combined';
let activeOrderRef = null;
let panelOpen = false;
let draftRating = 0;
let wantSpecificRef = null;
let scrollPending = false;

function requestSpecificReview(ref){
  wantSpecificRef = ref;
  scrollPending = true;
}

function consumeReviewScroll(){
  const scroll = scrollPending;
  scrollPending = false;
  return scroll;
}

function starButtons(selected, key, extraClass = ''){
  const cls = extraClass ? `ac-stars ${extraClass}` : 'ac-stars';
  return `<div class="${cls}" role="radiogroup" aria-label="Rating out of 5 stars" data-stars-for="${esc(key)}">
    ${STAR_VALUES.map(v => `<button class="ac-star${v <= selected ? ' on' : ''}" type="button" role="radio" aria-checked="${v === selected ? 'true' : 'false'}" aria-label="${v} star${v > 1 ? 's' : ''}" data-pick-star="${v}" data-rev-key="${esc(key)}">★</button>`).join('')}
  </div>`;
}

function reviewBlock({ key, heading, subtitle, existing, thumbHtml = '', withHead = true, withInlineStars = false, withStars = true, withTitle = true, initialRating = 0, cancelAction = 'edit', placeholder = 'Share your experience', submitLabel = 'Submit review', collapsed = false }){
  const rating = existing?.rating || initialRating || 0;
  const when = existing?.updatedAt || existing?.createdAt || existing?.at;
  const startHidden = Boolean(existing || collapsed);
  const actionBtn = existing
    ? `<button class="ac-btn ghost sm" type="button" data-rev-edit="${esc(key)}">Edit review</button>`
    : (withInlineStars ? starButtons(rating, key, 'ac-stars-sm') : (collapsed ? `<button class="ac-btn ghost sm" type="button" data-rev-open="${esc(key)}">Write review</button>` : ''));
  const cancelBtn = startHidden
    ? `<button class="ac-btn ghost sm" type="button" data-rev-cancel="${esc(key)}">Cancel</button>`
    : (cancelAction === 'clear' ? `<button class="ac-btn ghost sm" type="button" data-rev-clear>Cancel</button>` : '');
  return `
    <div class="ac-rev-item" data-rev-item="${esc(key)}">
      ${withHead ? `<div class="ac-rev-head">
        <div class="ac-item">${thumbHtml}<p><b>${esc(heading)}</b><small>${existing ? `Reviewed ${esc(dayDateTime(when))}` : esc(subtitle)}</small></p></div>
        ${actionBtn}
      </div>` : ''}
      ${existing ? `
        <div class="ac-rev-saved" data-rev-saved="${esc(key)}">
          <div class="ac-rev-saved-top">
            <span class="ac-rev-stars" aria-label="${existing.rating} out of 5 stars">${starsText(existing.rating)}</span>
            ${!withHead ? actionBtn : ''}
          </div>
          ${existing.title ? `<b>${esc(existing.title)}</b>` : ''}
          ${existing.comment ? `<p>${esc(existing.comment)}</p>` : ''}
        </div>` : ''}
      <form class="ac-rev-form" data-rev-form="${esc(key)}" novalidate${startHidden ? ' hidden' : ''}>
        <input type="hidden" name="rating" value="${rating || ''}">
        ${withStars ? `<div class="ac-rev-rate-row">
          <span>Your rating</span>
          ${starButtons(rating, key)}
        </div>` : ''}
        ${withTitle ? `<div class="ac-field">
          <label for="rev-title-${esc(key)}">Headline <small>(optional)</small></label>
          <input id="rev-title-${esc(key)}" name="title" maxlength="80" value="${esc(existing?.title || '')}" placeholder="e.g. Works well for daily wellness">
        </div>` : ''}
        <div class="ac-field">
          <label for="rev-body-${esc(key)}">Review <small>(optional)</small></label>
          <textarea id="rev-body-${esc(key)}" name="comment" maxlength="500" rows="3" placeholder="${esc(placeholder)}">${esc(existing?.comment || '')}</textarea>
        </div>
        <p class="ac-form-err" data-rev-err="${esc(key)}" role="alert" hidden></p>
        <div class="ac-cancel-actions">
          <button class="ac-btn sm" type="submit" data-rev-submit>${existing ? 'Update review' : esc(submitLabel)}</button>
          ${cancelBtn}
        </div>
      </form>
    </div>`;
}

function reviewHints(o, reviewedCount, itemsCount){
  const summaryParts = [];
  if (o.orderReview) summaryParts.push(`Combined ${o.orderReview.rating}★`);
  if (reviewedCount) summaryParts.push(`${reviewedCount}/${itemsCount} product${itemsCount > 1 ? 's' : ''} reviewed`);
  const summary = summaryParts.join(' · ');
  return {
    openHint: summary || 'Combined order review or individual products',
    closedHint: summary || 'Combined order review or individual products'
  };
}

function reviewViewModel(o){
  const items = o.items || [];
  const byProduct = new Map((o.reviews || []).map(r => [r.productId, r]));
  const reviewedCount = items.filter(i => byProduct.has(i.id)).length;
  const { openHint, closedHint } = reviewHints(o, reviewedCount, items.length);
  const specificLabel = items.length === 1 ? 'Specific product' : 'Specific products';
  const specificCount = reviewedCount ? `${reviewedCount}/${items.length}` : (items.length > 1 ? String(items.length) : '');
  return { items, byProduct, openHint, closedHint, specificLabel, specificCount };
}

function renderReviewToggleInner(closedHint){
  return `
    <div class="ac-toggle-copy">
      <h2 class="ac-card-title ac-icon-head">${STAR_ICON} Rate &amp; Review</h2>
      <p class="ac-rev-intro">${esc(closedHint)}</p>
    </div>
    <span class="ac-side-chev" aria-hidden="true">${CHEVRON_RIGHT_SVG}</span>`;
}

function renderReviewComposer(o, thumbFn, vm){
  const { items, byProduct, specificLabel, specificCount } = vm;
  return `
    <div class="ac-rev-composer" id="ac-rev-panel-${esc(o.ref)}" data-rev-composer>
      <div class="ac-tabs ac-rev-modes" role="tablist" aria-label="Review scope">
        <button class="ac-tab" type="button" role="tab" aria-selected="${activeMode === 'combined' ? 'true' : 'false'}" aria-pressed="${activeMode === 'combined' ? 'true' : 'false'}" data-rev-mode="combined">
          For all (Combined)${o.orderReview ? ' ✓' : ''}
        </button>
        <button class="ac-tab" type="button" role="tab" aria-selected="${activeMode === 'individual' ? 'true' : 'false'}" aria-pressed="${activeMode === 'individual' ? 'true' : 'false'}" data-rev-mode="individual">
          ${specificLabel}${specificCount ? ` <span>${esc(specificCount)}</span>` : ''}
        </button>
      </div>
      <div class="ac-rev-pane" data-rev-pane="combined"${activeMode !== 'combined' ? ' hidden' : ''}>
        <div class="ac-rev-list">
          ${reviewBlock({
            key: ORDER_KEY,
            heading: 'Combined order review',
            subtitle: 'One overall review for this order',
            existing: o.orderReview,
            withHead: false,
            withStars: true,
            withTitle: false,
            initialRating: draftRating,
            cancelAction: o.orderReview ? 'edit' : 'clear',
            placeholder: 'Share your feedback about this order',
            submitLabel: 'Submit review'
          })}
        </div>
      </div>
      <div class="ac-rev-pane" data-rev-pane="individual"${activeMode !== 'individual' ? ' hidden' : ''}>
        <div class="ac-rev-list">
          ${items.map(i => {
            const existing = byProduct.get(i.id);
            return reviewBlock({
              key: i.id,
              heading: i.name,
              subtitle: 'Delivered — tap a star to rate',
              existing,
              thumbHtml: thumbFn(i.id),
              withInlineStars: !existing,
              withStars: Boolean(existing),
              withTitle: true,
              placeholder: 'Share how this product worked for you',
              collapsed: true
            });
          }).join('')}
        </div>
      </div>
    </div>`;
}

function renderReviewSection(o, thumbFn){
  const allow = o.canReview ?? (o.status === 'paid' && o.deliveryStep === 'delivered');
  if (!allow) return '';
  if (wantSpecificRef === o.ref){
    activeOrderRef = o.ref;
    activeMode = 'individual';
    panelOpen = true;
    draftRating = 0;
    wantSpecificRef = null;
  } else if (o.ref !== activeOrderRef){
    activeOrderRef = o.ref;
    activeMode = 'combined';
    panelOpen = false;
    draftRating = 0;
  }
  const vm = reviewViewModel(o);
  return `
    <section class="ac-card ac-reviews-card" data-reviews-box>
      <button class="ac-side-link-card" type="button" data-rev-toggle aria-haspopup="dialog">
        ${renderReviewToggleInner(vm.closedHint)}
      </button>
      <dialog class="ac-dialog" data-rev-dialog aria-labelledby="ac-rev-dlg-title-${esc(o.ref)}">
        <div class="ac-dialog-card">
          <header class="ac-dialog-head">
            <div>
              <h2 class="ac-card-title ac-icon-head" id="ac-rev-dlg-title-${esc(o.ref)}">${STAR_ICON} Rate &amp; Review</h2>
              <p class="ac-rev-intro" data-rev-dialog-hint>${esc(vm.openHint)}</p>
            </div>
            <button class="ac-dialog-close" type="button" data-rev-close aria-label="Close">×</button>
          </header>
          <div class="ac-dialog-body" data-rev-dialog-body>
            ${renderReviewComposer(o, thumbFn, vm)}
          </div>
        </div>
      </dialog>
    </section>`;
}

function updateReviewSection(main, o, thumbFn){
  const box = $('[data-reviews-box]', main);
  if (!box) return;
  const vm = reviewViewModel(o);
  const toggle = $('[data-rev-toggle]', box);
  const hint = $('[data-rev-dialog-hint]', box);
  const body = $('[data-rev-dialog-body]', box);
  if (toggle) toggle.innerHTML = renderReviewToggleInner(vm.closedHint);
  if (hint) hint.textContent = vm.openHint;
  if (body) body.innerHTML = renderReviewComposer(o, thumbFn, vm);
}

function syncStars(container, key, val){
  $$(`[data-pick-star][data-rev-key="${CSS.escape(key)}"]`, container).forEach(b => {
    const n = Number(b.dataset.pickStar);
    b.classList.toggle('on', val > 0 && n <= val);
    b.setAttribute('aria-checked', val > 0 && n === val ? 'true' : 'false');
  });
}

function applyMode(box, mode){
  activeMode = mode === 'individual' ? 'individual' : 'combined';
  $$('[data-rev-mode]', box).forEach(b => {
    const on = b.dataset.revMode === activeMode;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('[data-rev-pane]', box).forEach(p => {
    p.hidden = p.dataset.revPane !== activeMode;
  });
}

function setComposerOpen(box, open){
  panelOpen = open;
  const dlg = $('[data-rev-dialog]', box);
  if (!dlg) return;
  if (open && !dlg.open) dlg.showModal();
  else if (!open && dlg.open) dlg.close();
}

function bindReviewDialog(main){
  const dlg = $('[data-reviews-box] [data-rev-dialog]', main);
  if (!dlg) return;
  dlg.addEventListener('close', () => { panelOpen = false; });
  if (panelOpen && !dlg.open) dlg.showModal();
}

function handleReviewClick(main, target){
  const box = $('[data-reviews-box]', main);
  if (!box) return false;
  const dlg = $('[data-rev-dialog]', box);
  if (dlg && (target === dlg || target.closest('[data-rev-close]'))){
    setComposerOpen(box, false);
    return true;
  }

  const toggleBtn = target.closest('[data-rev-toggle]');
  if (toggleBtn){
    setComposerOpen(box, true);
    return true;
  }

  const openSpecificBtn = target.closest('[data-rev-open-specific]');
  if (openSpecificBtn){
    setComposerOpen(box, true);
    applyMode(box, 'individual');
    return true;
  }

  const modeBtn = target.closest('[data-rev-mode]');
  if (modeBtn){
    applyMode(box, modeBtn.dataset.revMode);
    return true;
  }

  const star = target.closest('[data-pick-star]');
  if (star){
    const key = star.dataset.revKey, val = Number(star.dataset.pickStar);
    const form = $(`[data-rev-form="${CSS.escape(key)}"]`, box);
    if (!form) return true;
    const wasHidden = form.hidden;
    form.elements.rating.value = String(val);
    syncStars(box, key, val);
    const err = $(`[data-rev-err="${CSS.escape(key)}"]`, form);
    if (err) err.hidden = true;
    if (key === ORDER_KEY){
      draftRating = val;
      if (!panelOpen){
        setComposerOpen(box, true);
        applyMode(box, 'combined');
        form.elements.comment?.focus({ preventScroll: true });
      }
    } else if (wasHidden){
      form.hidden = false;
      (form.elements.title || form.elements.comment)?.focus({ preventScroll: true });
    }
    return true;
  }

  const clearBtn = target.closest('[data-rev-clear]');
  if (clearBtn){
    draftRating = 0;
    const form = $(`[data-rev-form="${CSS.escape(ORDER_KEY)}"]`, box);
    if (form){
      form.elements.rating.value = '';
      if (form.elements.comment) form.elements.comment.value = '';
      const err = $(`[data-rev-err="${CSS.escape(ORDER_KEY)}"]`, form);
      if (err) err.hidden = true;
    }
    syncStars(box, ORDER_KEY, 0);
    applyMode(box, 'combined');
    setComposerOpen(box, false);
    return true;
  }

  const openBtn = target.closest('[data-rev-open], [data-rev-edit]');
  if (openBtn){
    const key = openBtn.dataset.revOpen || openBtn.dataset.revEdit;
    const escKey = CSS.escape(key);
    const wrap = $(`[data-rev-item="${escKey}"]`, box);
    if (!wrap) return true;
    const saved = $(`[data-rev-saved="${escKey}"]`, wrap);
    if (saved) saved.hidden = true;
    openBtn.hidden = true;
    $(`[data-rev-form="${escKey}"]`, wrap).hidden = false;
    return true;
  }

  const cancelBtn = target.closest('[data-rev-cancel]');
  if (cancelBtn){
    const key = cancelBtn.dataset.revCancel;
    const escKey = CSS.escape(key);
    const wrap = $(`[data-rev-item="${escKey}"]`, box);
    if (!wrap) return true;
    const form = $(`[data-rev-form="${escKey}"]`, wrap);
    if (form){
      form.reset();
      syncStars(wrap, key, Number(form.elements.rating.value || 0));
      const err = $(`[data-rev-err="${escKey}"]`, form);
      if (err) err.hidden = true;
      form.hidden = true;
    }
    const saved = $(`[data-rev-saved="${escKey}"]`, wrap);
    if (saved) saved.hidden = false;
    const toggleBtn = $(`[data-rev-edit="${escKey}"], [data-rev-open="${escKey}"]`, wrap);
    if (toggleBtn) toggleBtn.hidden = false;
    return true;
  }
  return false;
}

async function handleReviewSubmit(form, orderRef, onSaved){
  const key = form.dataset.revForm;
  const err = $(`[data-rev-err="${CSS.escape(key)}"]`, form), btn = $('[data-rev-submit]', form);
  const rating = Number(form.elements.rating.value);
  if (!rating || rating < 1 || rating > 5){
    err.textContent = 'Pick a star rating from 1 to 5 first.';
    err.hidden = false;
    return;
  }
  err.hidden = true;
  const orig = btn.textContent;
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    let res;
    if (key === ORDER_KEY){
      res = await account.saveOrderFeedback(orderRef, { rating, comment:form.elements.comment.value });
      draftRating = 0;
      activeMode = 'combined';
      panelOpen = true;
      toast('Thank you! Your combined order review is saved.');
    } else {
      res = await account.saveOrderReview(orderRef, {
        productId:key, rating, title:form.elements.title.value, comment:form.elements.comment.value
      });
      activeMode = 'individual';
      panelOpen = true;
      toast('Thank you! Your product review is saved.');
    }
    await onSaved?.(res?.order || null);
  } catch(ex){
    err.textContent = ex.message;
    err.hidden = false;
    btn.disabled = false; btn.textContent = orig;
  }
}

function cardReviewState(o){
  const delivered = o.canReview ?? (o.status === 'paid' && o.deliveryStep === 'delivered');
  const items = o.items || [];
  const byProduct = new Map((o.reviews || []).map(r => [r.productId, r]));
  const reviewedCount = items.filter(i => byProduct.has(i.id)).length;
  const done = !!o.orderReview || (items.length > 0 && reviewedCount >= items.length);
  return { delivered, items, reviewedCount, done };
}

function renderCardReviewStrip(o){
  const { delivered, done } = cardReviewState(o);
  if (!delivered) return '';
  if (done){
    const label = o.orderReview ? `★ Reviewed (${o.orderReview.rating}★)` : '★ Reviewed';
    return `<a class="ac-review-tag done" href="#orders/${esc(o.ref)}">${label}</a>`;
  }
  return `<div class="ac-card-rate" data-card-rate="${esc(o.ref)}">
    <span class="ac-review-tag">★ Rate &amp; review</span>
    ${starButtons(0, o.ref, 'ac-stars-sm')}
  </div>`;
}

function renderCardReviewDrawer(o){
  const { delivered, items, reviewedCount, done } = cardReviewState(o);
  if (!delivered || done) return '';
  const specificLabel = items.length === 1 ? 'Specific product' : 'Specific products';
  const countSuffix = reviewedCount ? ` (${reviewedCount}/${items.length})` : '';
  return `<div class="ac-card-rev-box" data-card-rev-box="${esc(o.ref)}" hidden>
    <form class="ac-card-rev-form" data-card-rev-form="${esc(o.ref)}" novalidate>
      <input type="hidden" name="rating" value="">
      <div class="ac-field">
        <label for="card-rev-${esc(o.ref)}" data-card-rev-lbl="${esc(o.ref)}">Review <small>(optional)</small></label>
        <textarea id="card-rev-${esc(o.ref)}" name="comment" maxlength="500" rows="2" placeholder="Write your review about this order…"></textarea>
      </div>
      <p class="ac-form-err" data-card-rev-err="${esc(o.ref)}" role="alert" hidden></p>
      <div class="ac-card-rev-bar">
        <div class="ac-tabs" role="group" aria-label="Review option">
          <button class="ac-tab" type="button" aria-pressed="true" data-card-rev-all="${esc(o.ref)}">For all (Combined)</button>
          <button class="ac-tab" type="button" aria-pressed="false" data-card-rev-specific="${esc(o.ref)}">${specificLabel}${countSuffix} →</button>
        </div>
        <div class="ac-cancel-actions">
          <button class="ac-btn sm" type="submit" data-card-rev-submit>Submit review</button>
          <button class="ac-btn ghost sm" type="button" data-card-rev-cancel="${esc(o.ref)}">Cancel</button>
        </div>
      </div>
    </form>
  </div>`;
}

function handleCardReviewClick(main, target){
  const star = target.closest('[data-card-rate] [data-pick-star]');
  if (star){
    const ref = star.dataset.revKey, val = Number(star.dataset.pickStar);
    const card = star.closest('[data-order-card]');
    const drawer = card && $(`[data-card-rev-box="${CSS.escape(ref)}"]`, card);
    const form = drawer && $(`[data-card-rev-form="${CSS.escape(ref)}"]`, drawer);
    if (!card || !drawer || !form) return true;
    form.elements.rating.value = String(val);
    syncStars(card, ref, val);
    const err = $(`[data-card-rev-err="${CSS.escape(ref)}"]`, form);
    if (err) err.hidden = true;
    const lbl = $(`[data-card-rev-lbl="${CSS.escape(ref)}"]`, form);
    if (lbl) lbl.innerHTML = `${val} of 5 star${val > 1 ? 's' : ''} — add your review <small>(optional)</small>`;
    drawer.hidden = false;
    form.elements.comment?.focus({ preventScroll: true });
    return true;
  }

  const allBtn = target.closest('[data-card-rev-all]');
  if (allBtn){
    const ref = allBtn.dataset.cardRevAll;
    const form = $(`[data-card-rev-form="${CSS.escape(ref)}"]`, main);
    form?.elements.comment?.focus({ preventScroll: true });
    return true;
  }

  const specificBtn = target.closest('[data-card-rev-specific]');
  if (specificBtn){
    const ref = specificBtn.dataset.cardRevSpecific;
    requestSpecificReview(ref);
    window.location.hash = `#orders/${encodeURIComponent(ref)}`;
    return true;
  }

  const cancelBtn = target.closest('[data-card-rev-cancel]');
  if (cancelBtn){
    const ref = cancelBtn.dataset.cardRevCancel;
    const escRef = CSS.escape(ref);
    const card = cancelBtn.closest('[data-order-card]');
    if (!card) return true;
    const form = $(`[data-card-rev-form="${escRef}"]`, card);
    if (form){
      form.reset();
      form.elements.rating.value = '';
      const err = $(`[data-card-rev-err="${escRef}"]`, form);
      if (err) err.hidden = true;
    }
    syncStars(card, ref, 0);
    const drawer = $(`[data-card-rev-box="${escRef}"]`, card);
    if (drawer) drawer.hidden = true;
    return true;
  }
  return false;
}

async function handleCardReviewSubmit(form, orders, onSaved){
  const ref = form.dataset.cardRevForm;
  const escRef = CSS.escape(ref);
  const err = $(`[data-card-rev-err="${escRef}"]`, form), btn = $('[data-card-rev-submit]', form);
  const rating = Number(form.elements.rating.value);
  if (!rating || rating < 1 || rating > 5){
    err.textContent = 'Pick a star rating from 1 to 5 first.';
    err.hidden = false;
    return;
  }
  err.hidden = true;
  const orig = btn.textContent;
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    const comment = form.elements.comment.value;
    const res = await account.saveOrderFeedback(ref, { rating, comment });
    const targetOrder = orders.find(x => x.ref === ref);
    if (targetOrder){
      if (res?.order) Object.assign(targetOrder, res.order);
      else targetOrder.orderReview = res?.orderReview || { rating, comment:comment.trim(), at:new Date().toISOString() };
    }
    toast('Thank you! Your combined order review is saved.');
    await onSaved?.(targetOrder || null);
  } catch(ex){
    err.textContent = ex.message;
    err.hidden = false;
    btn.disabled = false; btn.textContent = orig;
  }
}

function openProductReview(main, productId){
  const box = $('[data-reviews-box]', main);
  if (!box) return false;
  setComposerOpen(box, true);
  applyMode(box, 'individual');
  const escId = CSS.escape(productId);
  const wrap = $(`[data-rev-item="${escId}"]`, box);
  if (wrap){
    const editBtn = $(`[data-rev-edit="${escId}"]`, wrap);
    const saved = $(`[data-rev-saved="${escId}"]`, wrap);
    if (editBtn) editBtn.hidden = true;
    if (saved) saved.hidden = true;
    const form = $(`[data-rev-form="${escId}"]`, wrap);
    if (form){
      form.hidden = false;
      (form.elements.title || form.elements.comment)?.focus({ preventScroll:true });
    }
    wrap.scrollIntoView({ behavior:'smooth', block:'nearest' });
  } else {
    box.scrollIntoView({ behavior:'smooth', block:'start' });
  }
  return true;
}

export {
  bindReviewDialog, renderReviewSection, updateReviewSection, handleReviewClick, handleReviewSubmit, consumeReviewScroll, openProductReview,
  renderCardReviewStrip, renderCardReviewDrawer, handleCardReviewClick, handleCardReviewSubmit
};
