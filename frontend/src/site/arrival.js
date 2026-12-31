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
import { later, listen } from './teardown.js';

const TOPICS = { product:'Product question', retail:'Retail & distribution', corporate:'Corporate wellness', press:'Press' };
const NAV_SPACE = 90;   // room for the fixed header above what was scrolled to

// jump: go there at once (arriving from another page) instead of scrolling (a link clicked on the home page itself)
function scrollToEl(el, jump = false, space = NAV_SPACE){
  if (!el) return;
  const y = Math.max(0, el.getBoundingClientRect().top + window.scrollY - space);
  if (jump){
    if (state.lenis){ state.lenis.resize(); state.lenis.scrollTo(y, { immediate:true, force:true }); }
    else window.scrollTo({ top:y, behavior:'instant' });
    landed = { el, space, y:window.scrollY };
  }
  else if (state.lenis) state.lenis.scrollTo(y, { duration:1.2 });
  else window.scrollTo({ top:y, behavior:reduce ? 'auto' : 'smooth' });
}

// where the arrival jump landed. The page above can still change height for a moment (photos, pinned sections), so the
// place is corrected, unless the visitor has scrolled since.
let landed = null;
function settle(){
  if (landed && Math.abs(window.scrollY - landed.y) < 4) scrollToEl(landed.el, true, landed.space);
}

// opens what the address after # asks for; true when it was one of the deep links above
function openDeepLink(jump = false){
  const hash = decodeURIComponent(location.hash.replace(/^#/, ''));
  let m;
  if ((m = /^product-([a-z0-9-]+)$/.exec(hash))){
    const card = document.getElementById(hash);
    if (!card) return false;
    // a filter left on another type would hide the card
    $('#filters button[data-f="all"]')?.click();
    scrollToEl(card, jump);
    return true;
  }
  if ((m = /^shop-([a-z]+)$/.exec(hash))){
    const btn = $(`#filters button[data-f="${m[1]}"]`);
    if (!btn) return false;
    btn.click();
    scrollToEl(document.getElementById('shop'), jump);
    return true;
  }
  if ((m = /^finder-([a-z0-9-]+)$/.exec(hash))){
    const i = NEEDS.findIndex(n => PRODUCTS[n.p]?.id === m[1]);
    if (i < 0) return false;
    window.dispatchEvent(new CustomEvent('tl:selectNeed', { detail: { index: i } }));
    scrollToEl(document.getElementById('finder'), jump);
    return true;
  }
  if ((m = /^contact-([a-z]+)$/.exec(hash))){
    const topic = TOPICS[m[1]], select = $('#f-topic');
    if (!topic || !select) return false;
    select.value = topic;
    scrollToEl(document.getElementById('contact'), jump);
    return true;
  }
  // a plain section (#science): the browser's own jump came before the page had its full height, so it lands short
  const section = jump && hash && hash !== 'home' && document.getElementById(hash);
  if (section){ scrollToEl(section, true, 0); return true; }
  return false;
}

// On arrival the page is already built and the loader still covers it: jump there now, so the cover lifts on the right
// place and no scrolling is seen. Later changes of the address scroll smoothly.
function initDeepLinks(){
  landed = null;
  if (openDeepLink(true)) [150, 300, 650].forEach(ms => later(settle, ms));
  listen(window, 'hashchange', () => openDeepLink());
}

export { initDeepLinks };
