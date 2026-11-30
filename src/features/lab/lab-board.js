// R&D lab board: shows 4 group rows in the pipeline table; clicking Details opens only that group with an All groups back button.
import { LAB, LAB_GROUPS } from '../../data/lab.js';
import { ScrollTrigger, gsap, hasGsap } from '../../lib/gsap.js';
import { $, $$ } from '../../utils/dom.js';
import { reduce } from '../../utils/media.js';

function buildLab(){
  const board = $('#board');
  if (!board) return;

  const metaById = Object.fromEntries(LAB_GROUPS.map(g => {
    const items = LAB.filter(l => l.g === g.id);
    const title = `${g.title}${g.tag ? ` – ${g.tag}` : ''}`;
    return [g.id, { g, items, title }];
  }));

  board.insertAdjacentHTML('afterbegin', `
    <div class="lab-detail-top is-hidden" id="labDetailTop">
      <button type="button" class="lab-back" id="labBack">← All groups</button>
      <div class="lab-group-head">
        <b id="labGroupTitle"></b>
        <small id="labGroupCount"></small>
      </div>
    </div>`);

  const groupHtml = LAB_GROUPS.map(g => {
    const { items, title } = metaById[g.id];
    const maxP = Math.max(...items.map(l => l.p));
    const stage = items[0]?.st || 'Formulation';
    const etas = [...new Set(items.map(l => l.eta))];
    const eta = etas.includes('2027–2028') || etas.length > 1 ? '2027–2028' : (etas[0] || '2028');
    return `
      <button type="button" class="b-row b-group" data-group="${g.id}">
        <div class="b-name"><b>${title}</b><small>${items.length} products · Capsule, gummies, effervescent tablets</small></div>
        <div class="b-bar" role="img" aria-label="${title}: ${stage}, ${maxP}% through the pipeline"><i style="--p:${maxP}%" data-stage="${stage}"></i></div>
        <div class="b-eta"><b>${eta}</b><span class="b-eta-line">Details <i class="b-chev" aria-hidden="true">›</i></span></div>
      </button>`;
  }).join('');

  const productHtml = LAB.map(l => `
    <div class="b-row b-prod is-hidden" data-parent="${l.g}">
      <div class="b-name"><b>${l.n}</b><small>${l.d}</small></div>
      <div class="b-bar${l.live ? ' live' : ''}" role="img" aria-label="${l.n}: ${l.st}, ${l.p}% through the pipeline"><i style="--p:${l.p}%" data-stage="${l.st}"></i></div>
      <div class="b-eta"><b>${l.eta}</b>${l.live ? 'In stores' : 'Target'}</div>
    </div>`).join('');

  board.insertAdjacentHTML('beforeend', groupHtml + productHtml);

  const detailTop = $('#labDetailTop', board);
  const backBtn = $('#labBack', board);
  const titleEl = $('#labGroupTitle', board);
  const countEl = $('#labGroupCount', board);
  const groupBtns = $$('.b-group', board);
  const prodRows = $$('.b-prod', board);

  const animateBars = els => els.forEach((row, idx) => {
    const bar = $('.b-bar i', row);
    if (!bar) return;
    bar.style.setProperty('--s', 0);
    requestAnimationFrame(() => setTimeout(() => bar.style.setProperty('--s', 1), idx * 55));
  });

  const openView = groupId => {
    const inDetail = Boolean(groupId && metaById[groupId]);
    detailTop.classList.toggle('is-hidden', !inDetail);
    groupBtns.forEach(b => b.classList.toggle('is-hidden', inDetail));

    const shownRows = [];
    prodRows.forEach(row => {
      const show = inDetail && row.dataset.parent === groupId;
      row.classList.toggle('is-hidden', !show);
      if (show) shownRows.push(row);
    });

    if (inDetail) {
      const { items, title } = metaById[groupId];
      titleEl.textContent = title;
      countEl.textContent = `${items.length} formulations`;
      if (hasGsap && !reduce) gsap.fromTo([detailTop, ...shownRows], { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: .38, stagger: .045, ease: 'power2.out', clearProps: 'transform,opacity' });
      animateBars(shownRows);
      backBtn.focus({ preventScroll: true });
    } else {
      if (hasGsap && !reduce) gsap.fromTo(groupBtns, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .34, stagger: .04, ease: 'power2.out', clearProps: 'transform,opacity' });
      animateBars(groupBtns);
    }
    if (ScrollTrigger) ScrollTrigger.refresh();
  };

  groupBtns.forEach(btn => btn.addEventListener('click', () => openView(btn.dataset.group)));
  backBtn.addEventListener('click', () => openView(null));
}

export { buildLab };
