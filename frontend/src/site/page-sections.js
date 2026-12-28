// Tracks the current section and theme, and scrolls to sections.
import { onPageLoad } from '../utils/on-load.js';
import { state } from './state.js';
import { currentSession, isCurrent, listen, loop, track } from './teardown.js';
import { NSTAGE } from '../data/pipeline.js';
import { $, $$ } from '../utils/dom.js';
import { clamp } from '../utils/math.js';
import { reduce } from '../utils/media.js';

const LAYOUT = { pages:[], tops:[], hs:[], docH:1, vh:typeof window === 'undefined' ? 0 : window.innerHeight, cur:-1, theme:'green', reactor:null };

const GROUND = { green:'#112117', cream:'#eee3c6' };

function scrollToY(y){ if (state.lenis){ state.lenis.scrollTo(Math.max(0, y), { duration:1.4 }); return; } window.scrollTo({ top:Math.max(0, y), behavior: reduce ? 'auto' : 'smooth' }); }

function scrollToPage(id){ const el = document.getElementById(id); if (el) scrollToY(el.getBoundingClientRect().top + window.scrollY); }

function pageProgress(id){
  const el = document.getElementById(id); if (!el) return { p:0, visible:false };
  const r = el.getBoundingClientRect(), vh = window.innerHeight;
  return { p:clamp(-r.top/Math.max(1, r.height - vh), 0, 1), visible: r.top < vh && r.bottom > 0 };
}

function initPages(){
  const visit = currentSession();
  const pages = $$('main > .page'); LAYOUT.pages = pages;
  const first = p => p.id === 'process' ? 'cream' : p.dataset.theme, last = p => p.id === 'process' ? 'green' : p.dataset.theme;
  function measure(){
    if (!isCurrent(visit)) return;   // a late font/load callback after the home page was left
    LAYOUT.vh = window.innerHeight;
    LAYOUT.docH = document.documentElement.scrollHeight;
    LAYOUT.hs = pages.map(p => p.offsetHeight);
    LAYOUT.tops = pages.map(p => p.getBoundingClientRect().top + window.scrollY);
    // where two themes meet, the upper colour fades into the next page
    pages.forEach((p, i) => { if (i && !p.querySelector(':scope > .show, :scope > .pin')) p.style.setProperty('--prev', GROUND[last(pages[i - 1])] + ' '); });
    update();
  }
  function update(){
    const y = window.scrollY;
    let cur = 0; pages.forEach((p, i) => { if (LAYOUT.tops[i] <= y + 72) cur = i; });
    const id = pages[cur].id; let theme = pages[cur].dataset.theme;
    if (id === 'process' && LAYOUT.reactor) theme = LAYOUT.reactor.theme();
    if (cur !== LAYOUT.cur || theme !== LAYOUT.theme){ LAYOUT.cur = cur; LAYOUT.theme = theme; document.documentElement.dataset.page = id; window.dispatchEvent(new CustomEvent('tl:page', { detail:{ id, theme, index:cur, count:pages.length } })); }
    // the ring around the dock's button. --sp goes on the ring itself: set on <html>, it made the browser restyle every
    // element of the page on every scroll frame, which is what made phones stutter
    const ring = $('.dm-ring'); if (ring) ring.style.setProperty('--sp', clamp(y/Math.max(1, LAYOUT.docH - LAYOUT.vh), 0, 1).toFixed(4));
  }
  let ticking = false;
  listen(window, 'scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; update(); }); }, { passive:true });
  listen(window, 'resize', () => requestAnimationFrame(measure));
  if ('ResizeObserver' in window){ let t; track(new ResizeObserver(() => { clearTimeout(t); t = setTimeout(measure, 80); })).observe($('main')); }
  // the nav theme follows the reaction slides, which change after scrolling stops
  loop(() => { if (LAYOUT.reactor && pages[LAYOUT.cur] && pages[LAYOUT.cur].id === 'process') update(); });

  // anchors: smooth scroll to a section
  listen(document, 'click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const id = a.getAttribute('href').slice(1); if (!id || !document.getElementById(id)) return;
    e.preventDefault(); scrollToPage(id);
  });
  listen(window, 'tl:goStage', e => {
    const i = pages.findIndex(p => p.id === 'process'); if (i < 0) return;
    scrollToY(LAYOUT.tops[i] + ((e.detail + .32)/NSTAGE)*(LAYOUT.hs[i] - LAYOUT.vh));
  });
  measure();
  onPageLoad(measure);
  if (document.fonts) document.fonts.ready.then(measure);
  return { measure, update };
}

export { LAYOUT, pageProgress, initPages };
