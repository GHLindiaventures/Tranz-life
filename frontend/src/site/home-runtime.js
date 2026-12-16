// Browser-side homepage runtime; Next renders the page and styles before this module runs.
import { initDeepLinks } from './arrival.js';
import { intro } from './intro.js';
import { setLoad } from './loader.js';
import { LAYOUT, initPages, pageProgress } from './page-sections.js';
import { initScroll } from './scroll-animations.js';
import { initSmooth } from './smooth-scroll.js';
import { state, thumbs } from './state.js';
import { initCart, renderCart } from '../features/cart/cart.js';
import { initHeroJar } from '../features/hero/hero-jar.js';
import { buildCurveBand } from '../features/hero/curve-band.js';
import { initReactor } from '../features/pipeline/reactor.js';
import { SHOTS } from '../features/products/product-images.js';
import { initAboutScroll } from '../features/insider/about-scroll.js';
import { initInsiderZoom } from '../features/insider/insider-zoom.js';
import { initStory } from '../features/product-story/product-story.js';
import { initAdminShortcut } from '../utils/admin-shortcut.js';
import { $ } from '../utils/dom.js';

// Boot order matters: static UI first, then the 3D scenes (studio shots feed the cards), then scroll wiring.
async function boot() {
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
  initDeepLinks();
}

// HomeBoot loads this module after hydration; importing it does not start the runtime.
let started = false;
function start() {
  if (started) return;
  started = true;
  // never leave the loading screen up, even if a 3D scene fails
  const failSafe = setTimeout(() => $('#loader').classList.add('done'), 25000);
  boot().catch(err => { console.error(err); $('#loader').classList.add('done'); }).finally(() => clearTimeout(failSafe));
}

export { start };

