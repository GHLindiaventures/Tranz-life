// Policies page (policies.html): six policies on one page, one shown at a time. The address picks which:
// #terms, #privacy, #shipping, #refunds, #disclaimer, #grievance (the footer links on every page are the way in).
// The policies are marked with data-key, not id, so the address never makes the browser jump down to one: each opens
// at the top of the page. Without JavaScript all six are shown one after another.
import { initChatbot } from './features/chat/chatbot.js';

const docs = [...document.querySelectorAll('.pol-doc')];
const title = document.getElementById('polTitle');
const crumb = document.getElementById('polCrumb');

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function show(){
  const key = location.hash.replace(/^#/, '');
  const doc = docs.find(d => d.dataset.key === key) || docs[0];
  for (const d of docs) d.hidden = d !== doc;
  title.textContent = doc.dataset.title;
  crumb.textContent = doc.dataset.title;
  document.title = `${doc.dataset.title} | TranzLife Biosciences`;
  window.scrollTo(0, 0);
}

// the page this visitor came from, when it is a page of this site (not this one)
function previousPage(){
  try {
    const ref = document.referrer && new URL(document.referrer);
    if (ref && ref.origin === location.origin && !ref.pathname.endsWith('/policies.html')) return ref;
  } catch(e){}
  return null;
}
const isHome = url => /\/(index\.html)?$/.test(url.pathname);

// Going to the home page from here opens it without its logo sketch and entrance animation (index.html reads this,
// see app/intro.js)
const quickHome = () => { try { sessionStorage.setItem('tl.quickHome', String(Date.now())); } catch(e){} };

document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="index.html"]');
  if (!a) return;
  quickHome();
  // Back, or Home when the visitor came from the home page: go back to it, so the browser shows the page as it was
  // left (same place, nothing to load again) instead of opening it afresh
  const prev = previousPage();
  const back = a.id === 'polBack' || (a.getAttribute('href') === 'index.html' && prev && isHome(prev));
  if (back && prev && history.length > 1){ e.preventDefault(); history.back(); }
});

document.documentElement.classList.add('pol-js');
window.addEventListener('hashchange', show);
show();
// the browser may scroll again once everything has loaded
window.addEventListener('load', () => window.scrollTo(0, 0), { once:true });
initChatbot();
