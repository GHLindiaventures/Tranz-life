// Statement page (#statement), driven by the scroll position (nothing is pinned):
//  - the statement text drifts slightly slower than the page, the gold pill draws behind its word when it comes into
//    view, and the line-art and round icon turn and drift with --p
// Reads layout once per frame; writes transform and CSS variables only.
import { $ } from '../utils/dom.js';
import { clamp, ease } from '../utils/math.js';
import { reduce } from '../utils/media.js';
import { state } from '../app/state.js';
import { makeScheduler } from './frame-scheduler.js';

function initStatementPage() {
  const sec = $('#statement'), title = $('#stmTitle');
  if (!sec || !title) return null;

  const pill = $('.stw-hl', title);
  let lastP = -1, lastHill = -1;
  const hillsSvg = sec.querySelector('.stm-hills');   // (their grain <image> is filled by grain.js)

  function applyStatement(p) {
    sec.style.setProperty('--p', p.toFixed(4));
    // slightly slower than the page while it passes (about 60px each way at 1440)
    const ty = (0.5 - p) * 2 * innerWidth * 0.043;
    title.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0)`;
    if (pill) {
      const hl = ease.out(clamp((p - 0.36) / 0.2, 0, 1));
      pill.style.setProperty('--hl', hl.toFixed(3));
      pill.classList.toggle('on', hl > 0.25);
    }
  }

  if (reduce) {
    applyStatement(0.7);
    title.style.transform = 'none';
    return null;
  }

  // Performance (products page): dhina-dev ran this loop on every frame for the life of the page and measured layout
  // each time (and read the grain token with getComputedStyle until it existed; grain.js already hands the tile to
  // the hills' <image> itself). Here it runs only while the statement is near the screen, and
  // positions come from page offsets measured on resize (neither element is transformed or sticky), so a frame never
  // forces a layout.
  const docTop = el => { let y = 0, n = el; while (n) { y += n.offsetTop; n = n.offsetParent; } return y; };
  const geo = {};
  const measure = () => {
    geo.secTop = docTop(sec); geo.secH = sec.offsetHeight;
  };
  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('load', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  const scrollPos = () => (state.lenis ? state.lenis.scroll : window.scrollY);
  let near = false, rafId = 0;
  const schedule = makeScheduler();                     // after Lenis in the same frame (frame-scheduler.js)
  const watch = new IntersectionObserver(entries => {
    entries.forEach(e => { e.target._near = e.isIntersecting; });
    near = !!sec._near;
    if (near && !rafId) rafId = schedule(frame);
  }, { rootMargin: '30% 0px' });
  watch.observe(sec);

  function frame() {
    rafId = near ? schedule(frame) : 0;
    if (!near) return;
    const vh = innerHeight, sy = scrollPos();
    const r = { top: geo.secTop - sy, height: geo.secH }; r.bottom = r.top + r.height;
    // the hills: while the curtain rises (its top from the bottom of the screen to the top), the back hills lag a
    // little behind the page (moved down in the hills' own units, out of 240), which gives the edge depth
    if (hillsSvg && r.top < vh * 1.3 && r.bottom > 0) {
      const t = clamp((vh - r.top) / vh, 0, 1);
      if (Math.abs(t - lastHill) > 0.001) {
        lastHill = t;
        hillsSvg.style.setProperty('--hb', (t * 84).toFixed(1) + 'px');
        hillsSvg.style.setProperty('--hm', (t * 40).toFixed(1) + 'px');
      }
    }
    if (r.bottom > -vh * 0.2 && r.top < vh * 1.2) {
      const p = clamp((vh - r.top) / (vh + r.height), 0, 1);
      if (Math.abs(p - lastP) > 0.0005) { lastP = p; applyStatement(p); }
    }
  }
  return null;
}

export { initStatementPage };
