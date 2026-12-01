// After-delivery reviews in Order Details: lets customers leave a combined order review (stored per order only)
// and/or individual product reviews (shown on each product's details page).
import { toast } from '../../components/toast.js';
import { $, $$ } from '../../utils/dom.js';
import { esc } from '../../utils/html.js';
import { account } from './account-state.js';
import { dayDateTime } from './order-status.js';

const ORDER_KEY = '__order__';
const STAR_VALUES = [1, 2, 3, 4, 5];
const starsText = n => '★'.repeat(n) + '☆'.repeat(5 - n);

let activeMode = 'combined';
let activeOrderRef = null;

function starButtons(selected, key){
  return `<div class="ac-stars" role="radiogroup" aria-label="Rating out of 5 stars" data-stars-for="${esc(key)}">
    ${STAR_VALUES.map(v => `<button class="ac-star${v <= selected ? ' on' : ''}" type="button" role="radio" aria-checked="${v === selected ? 'true' : 'false'}" aria-label="${v} star${v > 1 ? 's' : ''}" data-pick-star="${v}" data-rev-key="${esc(key)}">★</button>`).join('')}
  </div>`;
}

function reviewBlock({ key, heading, subtitle, existing, thumbHtml = '', withTitle = true, placeholder = 'Share your experience', submitLabel = 'Submit review', collapsed = false }){
  const rating = existing?.rating || 0;
  const when = existing?.updatedAt || existing?.createdAt || existing?.at;
  const startHidden = Boolean(existing || collapsed);
  const actionBtn = existing
    ? `<button class="ac-btn ghost sm" type="button" data-rev-edit="${esc(key)}">Edit review</button>`
    : (collapsed ? `<button class="ac-btn ghost sm" type="button" data-rev-open="${esc(key)}">Write review</button>` : '');
  return `
    <div class="ac-rev-item" data-rev-item="${esc(key)}">
      <div class="ac-rev-head">
        <div class="ac-item">${thumbHtml}<p><b>${esc(heading)}</b><small>${existing ? `Reviewed ${esc(dayDateTime(when))}` : esc(subtitle)}</small></p></div>
        ${actionBtn}
      </div>
      ${existing ? `
        <div class="ac-rev-saved" data-rev-saved="${esc(key)}">
          <span class="ac-rev-stars" aria-label="${existing.rating} out of 5 stars">${starsText(existing.rating)}</span>
          ${existing.title ? `<b>${esc(existing.title)}</b>` : ''}
          ${existing.comment ? `<p>${esc(existing.comment)}</p>` : ''}
        </div>` : ''}
      <form class="ac-rev-form" data-rev-form="${esc(key)}" novalidate${startHidden ? ' hidden' : ''}>
        <input type="hidden" name="rating" value="${rating || ''}">
        <div class="ac-rev-rate-row">
          <span>Your rating</span>
          ${starButtons(rating, key)}
        </div>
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
          ${startHidden ? `<button class="ac-btn ghost sm" type="button" data-rev-cancel="${esc(key)}">Cancel</button>` : ''}
        </div>
      </form>
    </div>`;
}

function renderReviewSection(o, thumbFn){
  const allow = o.canReview ?? (o.status === 'paid' && o.deliveryStep === 'delivered');
  if (!allow) return '';
  const items = o.items || [];
  const byProduct = new Map((o.reviews || []).map(r => [r.productId, r]));
  const reviewedCount = items.filter(i => byProduct.has(i.id)).length;
  if (o.ref !== activeOrderRef){
    activeOrderRef = o.ref;
    activeMode = !o.orderReview && reviewedCount > 0 ? 'individual' : 'combined';
  }
  const collapseNew = items.length > 1;
  return `
    <section class="ac-card ac-reviews-card">
      <div class="ac-rev-topbar">
        <div>
          <h2 class="ac-sub">Rate &amp; review</h2>
          <p class="ac-rev-intro">Switch between a combined order review or individual product reviews.</p>
        </div>
        <div class="ac-tabs" role="tablist" aria-label="Review type">
          <button class="ac-tab" type="button" role="tab" aria-selected="${activeMode === 'combined' ? 'true' : 'false'}" aria-pressed="${activeMode === 'combined' ? 'true' : 'false'}" data-rev-mode="combined">
            Combined order review${o.orderReview ? ' ✓' : ''}
          </button>
          <button class="ac-tab" type="button" role="tab" aria-selected="${activeMode === 'individual' ? 'true' : 'false'}" aria-pressed="${activeMode === 'individual' ? 'true' : 'false'}" data-rev-mode="individual">
            Individual products <span>${reviewedCount}/${items.length}</span>
          </button>
        </div>
      </div>
      <div class="ac-rev-pane" data-rev-pane="combined"${activeMode !== 'combined' ? ' hidden' : ''}>
        <div class="ac-rev-list">
          ${reviewBlock({
            key: ORDER_KEY,
            heading: 'Combined order review',
            subtitle: 'One overall review for this order',
            existing: o.orderReview,
            withTitle: false,
            placeholder: 'Share your feedback about this order',
            submitLabel: 'Submit order review'
          })}
        </div>
      </div>
      <div class="ac-rev-pane" data-rev-pane="individual"${activeMode !== 'individual' ? ' hidden' : ''}>
        <div class="ac-rev-list">
          ${items.map(i => reviewBlock({
            key: i.id,
            heading: i.name,
            subtitle: 'Delivered — rate this product',
            existing: byProduct.get(i.id),
            thumbHtml: thumbFn(i.id),
            withTitle: true,
            placeholder: 'Share how this product worked for you',
            collapsed: collapseNew
          })).join('')}
        </div>
      </div>
    </section>`;
}

function handleReviewClick(main, target){
  const modeBtn = target.closest('[data-rev-mode]');
  if (modeBtn){
    activeMode = modeBtn.dataset.revMode === 'individual' ? 'individual' : 'combined';
    $$('[data-rev-mode]', main).forEach(b => {
      const on = b.dataset.revMode === activeMode;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('[data-rev-pane]', main).forEach(p => {
      p.hidden = p.dataset.revPane !== activeMode;
    });
    return true;
  }

  const star = target.closest('[data-pick-star]');
  if (star){
    const key = star.dataset.revKey, val = Number(star.dataset.pickStar);
    const form = $(`[data-rev-form="${CSS.escape(key)}"]`, main);
    if (!form) return true;
    form.elements.rating.value = String(val);
    $$('[data-pick-star]', form).forEach(b => {
      const n = Number(b.dataset.pickStar);
      b.classList.toggle('on', n <= val);
      b.setAttribute('aria-checked', n === val ? 'true' : 'false');
    });
    const err = $(`[data-rev-err="${CSS.escape(key)}"]`, form);
    if (err) err.hidden = true;
    return true;
  }

  const openBtn = target.closest('[data-rev-open], [data-rev-edit]');
  if (openBtn){
    const key = openBtn.dataset.revOpen || openBtn.dataset.revEdit;
    const escKey = CSS.escape(key);
    const wrap = $(`[data-rev-item="${escKey}"]`, main);
    if (!wrap) return true;
    const saved = $(`[data-rev-saved="${escKey}"]`, wrap);
    if (saved) saved.hidden = true;
    openBtn.hidden = true;
    $(`[data-rev-form="${escKey}"]`, wrap).hidden = false;
    return true;
  }

  const cancelBtn = target.closest('[data-rev-cancel]');
  if (cancelBtn){
    const escKey = CSS.escape(cancelBtn.dataset.revCancel);
    const wrap = $(`[data-rev-item="${escKey}"]`, main);
    if (!wrap) return true;
    $(`[data-rev-form="${escKey}"]`, wrap).hidden = true;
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
    if (key === ORDER_KEY){
      await account.saveOrderFeedback(orderRef, { rating, comment:form.elements.comment.value });
      toast('Thank you! Your combined order review is saved.');
    } else {
      await account.saveOrderReview(orderRef, {
        productId:key, rating, title:form.elements.title.value, comment:form.elements.comment.value
      });
      toast('Thank you! Your product review is saved.');
    }
    await onSaved?.();
  } catch(ex){
    err.textContent = ex.message;
    err.hidden = false;
    btn.disabled = false; btn.textContent = orig;
  }
}

export { renderReviewSection, handleReviewClick, handleReviewSubmit };
