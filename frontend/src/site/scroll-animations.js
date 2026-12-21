// Scroll-triggered reveals, word splits and parallax.
import { ScrollTrigger, gsap, hasGsap } from '../lib/gsap.js';
import { initProcessGrow } from '../features/pipeline/process-grow.js';
import { $, $$ } from '../utils/dom.js';

function splitWords(el){
  const walk = node => { [...node.childNodes].forEach(ch => {
    if (ch.nodeType === 3){ const frag = document.createDocumentFragment(); ch.textContent.split(/(\s+)/).forEach(w => { if (!w) return; if (!w.trim()) frag.appendChild(document.createTextNode(w)); else { const o = document.createElement('span'); o.className = 'wl'; const i = document.createElement('span'); i.className = 'w'; i.textContent = w; o.appendChild(i); frag.appendChild(o); } }); ch.replaceWith(frag); }
    else if (ch.nodeType === 1 && !ch.classList.contains('wl')) walk(ch); }); };
  walk(el);
}

function initScroll(){
  if (!hasGsap || !ScrollTrigger) return;
  $$('.rv-words').forEach(el => { splitWords(el); gsap.from($$('.w', el), { yPercent:110, duration:1, stagger:.05, ease:'power4.out', scrollTrigger:{ trigger:el, start:'top 86%', once:true } }); });
  $$('.reveal').forEach(el => gsap.from(el, { opacity:0, y:26, duration:1, ease:'power3.out', scrollTrigger:{ trigger:el, start:'top 90%', once:true } }));
  // tilted studio cards drift and turn as you pass (gentler travel on phones so cards don't overlap the story card below)
  const phone = matchMedia('(max-width: 760px)').matches;
  $$('.in-card').forEach((c, k) => gsap.fromTo(c, { y:phone ? 16 + k*8 : 60 + k*30 }, { y:phone ? -16 - k*8 : -50 - k*20, rotation:[-4, 7, -6][k], ease:'none', scrollTrigger:{ trigger:'#insider', start:'top bottom', end:'bottom top', scrub:true } }));
  // handwritten arrows draw themselves
  $$('.in-why .draw').forEach(p => { const len = p.getTotalLength(); p.style.strokeDasharray = len; gsap.fromTo(p, { strokeDashoffset:len }, { strokeDashoffset:0, duration:1.4, ease:'power2.out', scrollTrigger:{ trigger:p, start:'top 85%', once:true } }); });
  // the hero copy lifts away
  gsap.to('.st-copy', { yPercent:-18, opacity:.2, ease:'none', scrollTrigger:{ trigger:'#home', start:'top top', end:'bottom top', scrub:true } });
  // the process video starts small and grows as you scroll to it (runs after initReactor has drawn the section's markup)
  initProcessGrow();
  // lab bars fill in
  $$('.b-bar i').forEach(i => i.style.setProperty('--s', 0));
  ScrollTrigger.create({ trigger:'#board', start:'top 80%', once:true, onEnter:() => $$('.b-bar i').forEach((i, k) => setTimeout(() => i.style.setProperty('--s', 1), k*140)) });
  if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh()).catch(() => {});
}

export { initScroll };
