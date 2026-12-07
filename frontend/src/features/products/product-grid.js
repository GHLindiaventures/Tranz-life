// Shop cards, filters and product-shot slots.
// The cards come from the live catalogue (features/products/catalogue.js): live prices, "Sold out" and "Only 3 left",
// and products added on the admin panel (with their photo). They are drawn again when the catalogue arrives.
import { thumbs } from '../../app/state.js';
import { CUTS } from './product-images.js';
import { canBuy, isSoldOut, shopProducts } from './catalogue.js';
import { PRODUCTS } from '../../data/products.js';
import { STORY } from '../../data/product-story.js';
import { ScrollTrigger, gsap, hasGsap } from '../../lib/gsap.js';
import { $, $$ } from '../../utils/dom.js';
import { inr, productTitle } from '../../utils/format.js';
import { esc } from '../../utils/html.js';

const FEW_LEFT = 5; // "Only 3 left" shows from this many down

function thumbImg(p, cls = '', useCut = false){
  const src = useCut && CUTS[p.id] ? CUTS[p.id] : thumbs[p.id];
  return src ? `<img class="${cls}" src="${esc(src)}" width="960" height="960" alt="${esc(p.name)}, ${esc(p.size)}" loading="lazy">` : `<div class="ph" aria-hidden="true"></div>`;
}

// the card's colour: a built-in product's own, an added product borrows one in turn
const cardColour = (p, i) => (STORY[PRODUCTS.indexOf(p)] || STORY[i % STORY.length]).c;

function addButton(p){
  if (isSoldOut(p.id)) return `<button class="add pill sold-out" data-id="${esc(p.id)}" disabled>Sold out</button>`;
  return `<button class="add pill" data-id="${esc(p.id)}"><i aria-hidden="true">+</i>Add to bag</button>`;
}

function buildGrid(){
  const list = shopProducts();
  $('#grid').innerHTML = list.map((p, i) => {
    const left = canBuy(p.id);
    return `
    <article class="pc${isSoldOut(p.id) ? ' is-sold-out' : ''}" id="product-${esc(p.id)}" data-cat="${esc(p.cat)}" style="--c:${cardColour(p, i)}">
      <div class="pc-media">${thumbImg(p, '', true)}<span class="pc-tag">${esc(p.tag)}</span>${p.added ? '' : `<button class="pc-view" type="button" data-design="${p.id}">View design <i aria-hidden="true">↗</i></button>`}</div>
      <div class="pc-body">
        <p class="pc-no">${String(i + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}</p>
        <h3>${esc(productTitle(p.name))}</h3>
        <p class="pc-d">${esc(p.desc)}</p>
        <div class="pc-foot"><span class="pc-price">${inr(p.price)}<small>${esc(p.size)}</small></span>${left > 0 && left <= FEW_LEFT && !isSoldOut(p.id) ? `<small class="pc-left">Only ${left} left</small>` : ''}${addButton(p)}</div>
      </div>
    </article>`;
  }).join('');
}

// the filter chosen now applies to the cards drawn again
function applyFilter(f){
  $$('.pc').forEach(c => c.classList.toggle('hide', f !== 'all' && c.dataset.cat !== f));
}

function buildFilters(){
  $$('#filters button').forEach(b => b.addEventListener('click', () => {
    $$('#filters button').forEach(x => x.classList.toggle('on', x === b));
    applyFilter(b.dataset.f);
    if (hasGsap) gsap.fromTo('.pc:not(.hide)', { opacity:0 }, { opacity:1, stagger:.06, duration:.5, ease:'power2.out' });
    if (ScrollTrigger) ScrollTrigger.refresh();
  }));
}

// the live catalogue arrived: the cards again, with the filter that was chosen
function refreshGrid(){
  if (!$('#grid')) return;
  buildGrid();
  applyFilter($('#filters button.on')?.dataset.f || 'all');
  if (ScrollTrigger) ScrollTrigger.refresh();
}

function fillShots(){
  $$('[data-shot]').forEach(el => {
    const p = PRODUCTS.find(x => x.id === el.dataset.shot);
    if (p) el.innerHTML = thumbImg(p, '', el.hasAttribute('data-cut'));
  });
}

export { thumbImg, buildGrid, buildFilters, refreshGrid, fillShots };
