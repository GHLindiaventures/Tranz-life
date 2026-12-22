// Deep links into the home page (used by the sitemap, sitemap.html). Plain section addresses (#shop, #science, …) work
// as before; these open a section in a particular state once the page is ready:
//   #product-<id>          the shop, scrolled to that product's card
//   #shop-<type>           the shop with that filter on: gummies | rollon | inhaler | liquid
//   #finder-<product id>   the product finder with the need that product answers selected
//   #contact-<topic>       the contact form with its topic chosen: product | retail | corporate | press
import { state } from './state.js';
import { NEEDS } from '../data/needs.js';
import { PRODUCTS } from '../data/products.js';
import { $ } from '../utils/dom.js';
import { reduce } from '../utils/media.js';
import { later, listen, track } from './teardown.js';

const TOPICS = { product:'Product question', retail:'Retail & distribution', corporate:'Corporate wellness', press:'Press' };
const NAV_SPACE = 90;   // room for the fixed header above what was scrolled to

function scrollToEl(el){
  if (!el) return;
  const y = Math.max(0, el.getBoundingClientRect().top + window.scrollY - NAV_SPACE);
  if (state.lenis) state.lenis.scrollTo(y, { duration:1.2 });
  else window.scrollTo({ top:y, behavior:reduce ? 'auto' : 'smooth' });
}

// opens what the address after # asks for; true when it was one of the deep links above
function openDeepLink(){
  const hash = decodeURIComponent(location.hash.replace(/^#/, ''));
  let m;
  if ((m = /^product-([a-z0-9-]+)$/.exec(hash))){
    const card = document.getElementById(hash);
    if (!card) return false;
    // a filter left on another type would hide the card
    $('#filters button[data-f="all"]')?.click();
    scrollToEl(card);
    return true;
  }
  if ((m = /^shop-([a-z]+)$/.exec(hash))){
    const btn = $(`#filters button[data-f="${m[1]}"]`);
    if (!btn) return false;
    btn.click();
    scrollToEl(document.getElementById('shop'));
    return true;
  }
  if ((m = /^finder-([a-z0-9-]+)$/.exec(hash))){
    const i = NEEDS.findIndex(n => PRODUCTS[n.p]?.id === m[1]);
    if (i < 0) return false;
    window.dispatchEvent(new CustomEvent('tl:selectNeed', { detail: { index: i } }));
    scrollToEl(document.getElementById('finder'));
    return true;
  }
  if ((m = /^contact-([a-z]+)$/.exec(hash))){
    const topic = TOPICS[m[1]], select = $('#f-topic');
    if (!topic || !select) return false;
    select.value = topic;
    scrollToEl(document.getElementById('contact'));
    return true;
  }
  return false;
}

// on arrival (once the page is built and the loader has gone) and whenever the address changes
function initDeepLinks(){
  const run = () => later(openDeepLink, 350);
  if ($('#loader')?.classList.contains('done')) run();
  else {
    const loader = $('#loader');
    const watch = track(new MutationObserver(() => { if (loader.classList.contains('done')){ watch.disconnect(); run(); } }));
    if (loader) watch.observe(loader, { attributes:true, attributeFilter:['class'] }); else run();
  }
  listen(window, 'hashchange', openDeepLink);
}

export { initDeepLinks };
