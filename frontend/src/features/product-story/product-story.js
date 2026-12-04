// Pinned product story: each real product (cut out of the client's design) comes forward while its card glides past,
// then they all line up.
import { PRODUCTS } from '../../data/products.js';
import { STORY } from '../../data/product-story.js';
import { CUTS } from '../products/product-images.js';
import { icon } from './icons.js';
import { $, $$ } from '../../utils/dom.js';
import { clamp, ease, lerp, seeded, smooth } from '../../utils/math.js';
import { reduce } from '../../utils/media.js';
import { state } from '../../app/state.js';

function initStory(){
  const root = $('#seq'), pin = $('#seqPin'), layer = $('#seqProds');
  if (!root || !layer) return null;
  const NP = PRODUCTS.length;
  const R = seeded(19);

  // cards, notes and finale labels
  $('#seqCards').innerHTML = STORY.map((s, i) => `<article class="sc ${i % 2 ? 'sc-r' : 'sc-l'}" data-id="${PRODUCTS[i].id}" style="--c:${s.c}" role="link" tabindex="0" aria-label="View ${PRODUCTS[i].name} 3D showcase">
      <span class="sc-st">${icon(s.ic)}</span>
      <p class="sc-k">${PRODUCTS[i].no} · ${PRODUCTS[i].name}</p>
      <h3><span>${s.t[0]}</span><span>${s.t[1]}</span></h3>
      ${s.flag ? `<p class="sc-flag">${s.flag}</p>` : ''}
      <p class="sc-d">${icon('spark', 'sc-i')}${s.d}</p>
    </article>`).join('');
  $('#seqNotes').innerHTML = STORY.map((s, i) => `<p class="sn ${i % 2 ? 'sn-l' : 'sn-r'}">${s.note}<svg viewBox="0 0 120 60" aria-hidden="true"><path d="${i % 2 ? 'M110 8C80 10 50 24 30 48m0 0l2-14m-2 14l13-5' : 'M10 8c30 2 60 16 80 40m0 0l-2-14m2 14l-13-5'}"/></svg></p>`).join('');
  $('#seqLabels').innerHTML = PRODUCTS.map((p, i) => `<span class="sl" data-id="${p.id}" data-idx="${i}">${p.short}</span>`).join('');
  layer.innerHTML = PRODUCTS.map((p, i) => `<img class="sp" src="${CUTS[p.id]}" alt="${p.name}" data-id="${p.id}" data-idx="${i}" decoding="async">`).join('');
  const cards = $$('.sc', root), notes = $$('.sn', root), labels = $$('.sl', root), final = $('#seqFinal'), imgs = $$('.sp', layer);
  const cta = $('.seq-cta', final), arcSvg = $('.seq-arcs', root);

  // Wire click to scroll to shop on homepage
  const navigateShowcase = () => {
    const el = document.querySelector('#shop');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  cards.forEach((card, i) => {
    card.addEventListener('click', () => navigateShowcase(PRODUCTS[i].id));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigateShowcase(PRODUCTS[i].id); }
    });
  });

  imgs.forEach((img, i) => {
    img.addEventListener('click', () => navigateShowcase(PRODUCTS[i].id));
    img.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigateShowcase(PRODUCTS[i].id); }
    });
    // Two-way hover connection between bottle and handwritten label
    img.addEventListener('pointerenter', () => labels[i]?.classList.add('is-hovered'));
    img.addEventListener('pointerleave', () => labels[i]?.classList.remove('is-hovered'));
  });

  labels.forEach((lb, i) => {
    lb.addEventListener('pointerenter', () => imgs[i]?.classList.add('is-hovered'));
    lb.addEventListener('pointerleave', () => imgs[i]?.classList.remove('is-hovered'));
  });
  const rot = STORY.map((s, i) => (i % 2 ? 1 : -1)*(2 + R()*3));
  // title words fly in from the centre, like a burst
  const title = $('#seqTitle');
  { let n = 0; title.querySelectorAll('[data-split]').forEach(line => { const words = line.textContent.trim().split(/\s+/); line.innerHTML = words.map(w => `<span class="w" style="--i:${n++}">${w}</span>`).join(' '); });
    const ws = $$('.w', title), mid = (ws.length - 1)/2; ws.forEach((w, k) => w.style.setProperty('--dx', ((mid - k)*42).toFixed(0) + '%')); }
  const arcs = $$('.seq-arcs path', root).map(pth => ({ pth, len:pth.getTotalLength() }));

  let W = 1, H = 1, mobile = false;
  // stacked layout (narrow or portrait screens): each product above a card that spans the screen. The .stacked class
  // switches the cards' styles to match (styles/responsive.css); a phone on its side keeps the side-by-side layout.
  const resize = () => { const r = pin.getBoundingClientRect(); W = r.width || innerWidth; H = r.height || innerHeight; mobile = W < 760 || W/H < .9; root.classList.toggle('stacked', mobile); };
  window.addEventListener('resize', resize); resize();
  // fit a product image inside a box (keeps the photo's own proportions)
  const ar = i => (imgs[i].naturalWidth || 1)/(imgs[i].naturalHeight || 1);
  function place(i, x, y, bw, bh, sc, op, blur, tilt){
    const a = ar(i); let h = bh, w = h*a; if (w > bw){ w = bw; h = w/a; }
    const el = imgs[i];
    el.style.width = w.toFixed(1) + 'px';
    el.style.transform = `translate3d(${(x - w/2).toFixed(1)}px, ${(y - h/2).toFixed(1)}px, 0) scale(${sc.toFixed(3)}) rotate(${tilt.toFixed(2)}deg)`;
    el.style.opacity = op.toFixed(3);
    el.style.filter = blur > .2 ? `blur(${blur.toFixed(1)}px) drop-shadow(0 24px 22px rgba(31,70,35,.22))` : 'drop-shadow(0 24px 22px rgba(31,70,35,.22))';
    el.style.visibility = op > .004 ? 'visible' : 'hidden';
  }

  // each product's turn: the cards are spread so the last one is centred at the same point whatever the count
  // (five products: a step of .148, each card on screen for .25 of the scroll)
  const S0 = .03, ST = .592/Math.max(1, NP - 1), DUR = Math.min(.25, ST*1.7), FIN = .8;
  const sOf = i => S0 + i*ST, cOf = i => sOf(i) + DUR/2, mOf = i => i < NP - 1 ? (cOf(i) + cOf(i + 1))/2 : 2;
  let cur = 0, last = performance.now(), playing = false;
  (function frame(now){
    requestAnimationFrame(frame);
    const rect = root.getBoundingClientRect(), vh = window.innerHeight;
    if (rect.bottom < -vh*.2 || rect.top > vh*1.2){ last = now; return; }
    const dt = Math.min(.1, (now - last)/1000); last = now;
    const target = clamp(-rect.top/Math.max(1, rect.height - vh), 0, 1);
    cur += (target - cur)*(1 - Math.exp(-dt*(reduce ? 60 : 10))); if (Math.abs(target - cur) < 1e-5) cur = target;
    const p = cur;

    // white arcs draw in, then draw away
    arcs.forEach((a, k) => { const st = .02 + k*.3, hd = clamp((p - st)/.22, 0, 1), tl = clamp((p - st - .2)/.22, 0, 1);
      a.pth.style.strokeDasharray = `${((hd - tl)*a.len).toFixed(1)} ${a.len.toFixed(1)}`; a.pth.style.strokeDashoffset = (-tl*a.len).toFixed(1); });

    // feature cards: on wide screens they glide up past the product, beside it. On phones (stacked) the card spans the
    // screen under the product, so it rises into the space below the product, rests there and fades away as the next
    // one comes up: it never slides over the product, and only one card is on show at a time.
    cards.forEach((el, i) => { const t = clamp((p - sOf(i))/DUR, 0, 1), on = t > 0 && t < 1;
      el.style.visibility = on ? 'visible' : 'hidden';
      if (on && mobile){
        const rise = ease.out(clamp(t/.35, 0, 1)), leave = smooth(.68, .98, t);
        const y = lerp(.8, .27, rise)*vh + leave*vh*.05;          // card centre: .5vh + y, resting at .77vh
        el.style.opacity = (1 - leave).toFixed(3);
        el.style.transform = `translate(0, calc(-50% + ${y.toFixed(1)}px)) rotate(${(rot[i]*.3*rise).toFixed(2)}deg)`;
      } else if (on){ el.style.opacity = ''; const y = lerp(.66, -.66, ease.glide(t))*vh, xs = (i % 2 ? -1 : 1)*4*(1 - t); el.style.transform = `translate(${xs.toFixed(2)}%, calc(-50% + ${y.toFixed(1)}px)) rotate(${(rot[i]*t).toFixed(2)}deg)`; }
      const n = notes[i], vis = smooth(.22, .38, t)*(1 - smooth(.62, .78, t));
      n.style.opacity = vis.toFixed(3); n.style.transform = `translateY(${((.5 - t)*vh*.35).toFixed(1)}px) rotate(${(i % 2 ? 4 : -4)}deg)`; });

    // the finale plays once you reach it, and rewinds if you scroll back
    const fin = ease.io(clamp((p - FIN)/.12, 0, 1));
    // the white arcs make way for the finale, so they do not cut through its title and the lineup
    if (arcSvg) arcSvg.style.opacity = (1 - smooth(0, .6, fin)).toFixed(3);
    if (p > .84 && !playing){ playing = true; final.classList.add('play'); }
    if (p < .78 && playing){ playing = false; final.classList.remove('play'); }

    // products: one at a time (coming forward out of a blur), then they all line up: in one row, or on narrow screens
    // in two rows (the first one the longer)
    const gap = Math.min(W*(mobile ? .19 : .8/NP), mobile ? 120 : 1350/NP), blurMax = reduce ? 0 : 16;
    const perRow = Math.ceil(NP/2);
    PRODUCTS.forEach((pr, i) => {
      const a = i === 0 ? -9 : mOf(i - 1), b = mOf(i);
      const grow = i === 0 ? 1 : ease.out(clamp((p - a)/.045, 0, 1)), shrink = 1 - ease.inn(clamp((p - (b - .035))/.035, 0, 1));
      const one = grow*shrink, side = i % 2 ? -1 : 1;
      const x1 = mobile ? W*.5 : W*.5 + side*W*.075, y1 = mobile ? H*.33 : H*.52;
      const bh1 = (mobile ? Math.min(H*.34, W*.66) : H*.5), bw1 = mobile ? W*.8 : W*.27;
      const row = mobile && i >= perRow ? 1 : 0, inRow = mobile ? (row ? NP - perRow : perRow) : NP;
      const col = (row ? i - perRow : i) - (inRow - 1)/2;
      const x2 = W*.5 + col*(mobile ? W*.3 : gap), y2 = mobile ? H*(.5 + row*.24) : H*.67;
      const bh2 = mobile ? H*.17 : H*.31, bw2 = mobile ? W*.28 : gap*.92;
      let x, y, bw, bh, sc, op, bl;
      if (i === NP - 1){ x = lerp(x1, x2, fin); y = lerp(y1, y2, fin); bw = lerp(bw1, bw2, fin); bh = lerp(bh1, bh2, fin); sc = .7 + .3*one; op = one; bl = (1 - one)*blurMax; }
      else if (fin > 0){ const e = ease.back(clamp(fin*1.5 - i*.1, 0, 1)); x = x2; y = y2 + (1 - e)*H*.5; bw = bw2; bh = bh2; sc = .6 + .4*clamp(e, 0, 1.2); op = clamp(e*1.4, 0, 1); bl = (1 - clamp(e, 0, 1))*blurMax; }
      else { x = x1; y = y1 + (1 - grow)*H*.08 - (1 - shrink)*H*.06; bw = bw1; bh = bh1; sc = .72 + .28*one; op = one; bl = (1 - one)*blurMax; }
      const tilt = fin > 0 ? 0 : side*1.2*Math.sin((p - cOf(i))*7);
      // the active product in flight down to benefits (or hero jar arriving): it shows here once landed
      const flying = Boolean(state.heroFlight && state.heroFlight.active && !state.heroFlight.landed && i === (state.heroFlight.flyingIdx ?? 0));
      place(i, x, y, bw, bh, sc, flying ? 0 : op, bl, tilt);
      const lb = labels[i]; if (lb){ lb.style.left = (x2/W*100).toFixed(2) + '%'; lb.style.top = ((y2 + bh2*.56)/H*100).toFixed(2) + '%'; }
    });
    // "Shop the products" goes under the lineup when there is room, else a fixed gap under the title's real bottom
    // (measured, so a title that wraps onto more lines on a small phone never runs into it)
    if (cta && fin > 0){
      const below = Math.max(...labels.map(l => l.offsetTop + l.offsetHeight)) + 18;
      const under = below + cta.offsetHeight + 16 <= H;
      cta.style.top = (under ? below : title.offsetTop + title.offsetHeight + 16).toFixed(0) + 'px';
    }
  })(performance.now());
  return { resize };
}

export { initStory };
