// Browser-side homepage runtime; Next renders the page and styles before this module runs.
import { initDeepLinks } from './arrival.js';
import { intro } from './intro.js';
import { resetLoad, setLoad } from './loader.js';
import { LAYOUT, initPages, pageProgress } from './page-sections.js';
import { initScroll } from './scroll-animations.js';
import { initSmooth } from './smooth-scroll.js';
import { resetState, state, thumbs } from './state.js';
import { currentSession, isCurrent, later, teardown } from './teardown.js';
import { initCart, renderCart } from '../features/cart/cart.js';
import { initHeroJar } from '../features/hero/hero-jar.js';
import { buildCurveBand } from '../features/hero/curve-band.js';
import { initReactor } from '../features/pipeline/reactor.js';
import { SHOTS } from '../features/products/product-images.js';
import { initAboutScroll } from '../features/insider/about-scroll.js';
import { initInsiderZoom } from '../features/insider/insider-zoom.js';
import { initStory } from '../features/product-story/product-story.js';
import { initAdminShortcut } from '../utils/admin-shortcut.js';
import { ScrollTrigger, gsap } from '../lib/gsap.js';
import { $ } from '../utils/dom.js';

// Boot order matters: static UI first, then the 3D scenes (studio shots feed the cards), then scroll wiring.
async function boot() {
  const visit = currentSession();
  setLoad(8);
  initCart(); initAdminShortcut();
  buildCurveBand(); renderCart();
  setLoad(20);
  setLoad(36);
  try { state.heroApi = initHeroJar(); } catch (err) { console.warn('hero jar unavailable', err); }
  const introReady = intro();
  Object.assign(thumbs, SHOTS);
  setLoad(78);
  setLoad(88);
  try { state.storyApi = initStory(); } catch (err) { console.warn('product story unavailable', err); }
  try { initPages(); LAYOUT.reactor = initReactor(() => pageProgress('process')); } catch (err) { console.warn('pipeline scene unavailable', err); }
  setLoad(96);
  initSmooth();
  initScroll();
  try { initInsiderZoom(); } catch (err) { console.warn('insider zoom unavailable', err); }
  try { initAboutScroll(); } catch (err) { console.warn('about panel unavailable', err); }
  await introReady;
  if (isCurrent(visit)) initDeepLinks();   // not if the page was left while the intro played
}

// HomeBoot loads this module after hydration; importing it does not start the runtime.
let started = false;
function start() {
  if (started) return;
  started = true;
  // never leave the loading screen up, even if a 3D scene fails
  later(() => $('#loader')?.classList.add('done'), 25000);
  boot().catch(err => { console.error(err); $('#loader')?.classList.add('done'); });
}

// classes the runtime puts on <html> while the home page is open
const HOME_CLASSES = ['flight-on', 'flight-in-air', 'ben-docked', 'ben-flying', 'ab-lock', 'cv-lock'];

// HomeBoot calls this when the home page is left: everything start() set going is stopped, so the next page starts
// clean and a later visit to the home page boots again from scratch.
function stop() {
  if (!started) return;
  started = false;
  teardown();
  // GSAP: every scroll trigger and tween the home page made (its React sections kill their own as they unmount)
  ScrollTrigger.getAll().forEach(t => t.kill());
  gsap.globalTimeline.getChildren(true, true, true).forEach(a => a.kill());
  const html = document.documentElement;
  html.classList.remove(...HOME_CLASSES);
  html.style.removeProperty('--sp');
  LAYOUT.pages = []; LAYOUT.tops = []; LAYOUT.hs = []; LAYOUT.cur = -1; LAYOUT.theme = 'green'; LAYOUT.reactor = null;
  resetState();
  resetLoad();
}

export { start, stop };
