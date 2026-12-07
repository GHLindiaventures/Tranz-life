// Entry point: boots every feature in order. Styles load from index.html, before the page paints.
import { initDeepLinks } from './app/arrival.js';
import { intro } from './app/intro.js';
import { setLoad } from './app/loader.js';
import { LAYOUT, initPages, pageProgress } from './app/page-sections.js';
import { initScroll } from './app/scroll-animations.js';
import { initSmooth } from './app/smooth-scroll.js';
import { state, thumbs } from './app/state.js';
import { initAccountMenu } from './features/account/account-menu.js';
import { initCart, renderCart } from './features/cart/cart.js';
import { initContactForm } from './features/contact/contact-form.js';
import { buildNeeds, selectNeed } from './features/finder/product-finder.js';
import { initHeroJar } from './features/hero/hero-jar.js';
import { buildCurveBand } from './features/hero/curve-band.js';
import { buildLab } from './features/lab/lab-board.js';
import { initNav } from './features/navigation/navigation.js';
import { initReactor } from './features/pipeline/reactor.js';
import { loadCatalogue } from './features/products/catalogue.js';
import { buildFilters, buildGrid, fillShots, refreshGrid } from './features/products/product-grid.js';
import { SHOTS } from './features/products/product-images.js';
import { initLightbox } from './components/lightbox.js';
import { initBenefits } from './features/benefits/benefit-slides.js';
import { initAboutScroll } from './features/insider/about-scroll.js';
import { initChatbot } from './features/chat/chatbot.js';
import { initInsiderZoom } from './features/insider/insider-zoom.js';
import { initStory } from './features/product-story/product-story.js';
import { buildHerbs } from './features/science/herb-picker.js';
import { initMolecule } from './features/science/molecule-viewer.js';
import { initCertViewer } from './features/certifications/cert-viewer.js';
import { initAdminShortcut } from './utils/admin-shortcut.js';
import { $ } from './utils/dom.js';

// Boot order matters: static UI first, then the 3D scenes (studio shots feed the cards), then scroll wiring.
async function boot() {
  setLoad(8);
  initCart(); initContactForm(); initCertViewer(); initAdminShortcut();
  buildCurveBand(); buildLab(); buildNeeds(); renderCart(); initNav(); initAccountMenu();
  setLoad(20);
  try { if (document.fonts) await Promise.race([Promise.all(['850 40px Archivo', '600 20px Archivo', '600 24px Caveat'].map(f => document.fonts.load(f))).then(() => document.fonts.ready), new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
  setLoad(36);
  try { state.heroApi = initHeroJar(); } catch (err) { console.warn('hero jar unavailable', err); }
  Object.assign(thumbs, SHOTS); initLightbox();
  setLoad(78);
  fillShots(); buildGrid(); buildFilters(); selectNeed(1, true);
  // live prices, stock and products added on the admin panel (when the backend is set): the shop cards and the bag follow
  document.addEventListener('tl:catalogue', () => { refreshGrid(); renderCart(); });
  loadCatalogue();
  try { initBenefits(); } catch (err) { console.warn('benefit slides unavailable', err); }
  try { state.mol = initMolecule(); } catch (err) { console.warn('molecule viewer unavailable', err); }
  buildHerbs();
  setLoad(88);
  try { state.storyApi = initStory(); } catch (err) { console.warn('product story unavailable', err); }
  try { initPages(); LAYOUT.reactor = initReactor(() => pageProgress('process')); } catch (err) { console.warn('pipeline scene unavailable', err); }
  setLoad(96);
  initSmooth();
  initScroll();
  try { initInsiderZoom(); } catch (err) { console.warn('insider zoom unavailable', err); }
  try { initAboutScroll(); } catch (err) { console.warn('about panel unavailable', err); }
  intro();
  initDeepLinks();
  initChatbot();
}

// never leave the loading screen up, even if a 3D scene fails
const failSafe = setTimeout(() => $('#loader').classList.add('done'), 25000);

boot().catch(err => { console.error(err); $('#loader').classList.add('done'); }).finally(() => clearTimeout(failSafe));

