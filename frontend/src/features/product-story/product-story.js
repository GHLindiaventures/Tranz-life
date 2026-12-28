// Pinned product story: each real product (cut out of the client's design) comes forward while its card glides past,
// then they all line up.
import { PRODUCTS } from '../../data/products.js';
import { STORY } from '../../data/product-story.js';
import { $, $$ } from '../../utils/dom.js';
import { clamp, ease, lerp, seeded, smooth } from '../../utils/math.js';
import { reduce } from '../../utils/media.js';
import { state } from '../../site/state.js';

function initStory(){
  const root = $('#seq'), pin = $('#seqPin'), layer = $('#seqProds');
  if (!root || !layer) return null;
  const NP = PRODUCTS.length;
  const R = seeded(19);

  const cards = $$('.sc', root), notes = $$('.sn', root), labels = $$('.sl', root), final = $('#seqFinal'), imgs = $$('.sp', layer);
  const cta = $('.seq-cta', final), arcSvg = $('.seq-arcs', root);
  const rot = STORY.map((s, i) => (i % 2 ? 1 : -1)*(2 + R()*3));
  const title = $('#seqTitle');
  const arcs = $$('.seq-arcs path', root).map(pth => ({ pth, len:pth.getTotalLength() }));

  let W = 1, H = 1, mobile = false, tablet = false, split = false;
  // stacked layout (narrow or portrait screens): each product above a card that spans the screen. The .stacked class
  // switches the cards' styles to match (styles/responsive.css); a phone on its side keeps the side-by-side layout.
  // A tall stacked screen wider than a phone (a tablet in portrait) gets a bigger product and card (CSS: same test).
  // Split mode (.split: phones and tablets held upright) keeps the desktop's own composition in two columns: the
  // coloured card on one side gliding up past the product on the other, the sides swapping with every product, and
  // the handwritten note with its arrow above the product. (A phone on its side keeps the stacked layout.)
  const SPLIT_X = .24, SPLIT_Y = .54;   // the product's centre: from the middle towards its side (share of the width), and down
  const splitBox = () => ({ bw: W*(tablet ? .42 : .44), bh: H*(tablet ? .5 : .46) });
  const resize = () => { const r = pin.getBoundingClientRect(); W = r.width || innerWidth; H = r.height || innerHeight; mobile = W < 760 || W/H < .9; tablet = mobile && W > 640 && H >= 700;
    split = mobile && H >= 560 && W/H < 1;
    root.classList.toggle('stacked', mobile); root.classList.toggle('split', split);
    // features/hero/hero-jar.js lands the hero tub exactly where the first product stands (on the right: side +1)
    state.storyHand = split ? { x: W*(.5 + SPLIT_X), y: H*SPLIT_Y, ...splitBox(), rev: (state.storyHand?.rev || 0) + 1 } : null; };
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
  // on stacked mobile screens, card #0 starts entering right as #seq pins so there's no blank scroll pause after "Why people love it"
  const nSteps = Math.max(1, NP - 1);
  const timing = () => {
    const s0 = mobile ? -.035 : .03;
    const st = (mobile ? .58 : .592) / nSteps;
    const dur = Math.min(.25, st * 1.7);
    const fin = mobile ? .75 : .8;
    return { s0, st, dur, fin, finSpan: mobile ? .14 : .12 };
  };
  let cur = 0, last = performance.now(), playing = false;
  (function frame(now){
    requestAnimationFrame(frame);
    const rect = root.getBoundingClientRect(), vh = window.innerHeight;
    if (rect.bottom < -vh*.2 || rect.top > vh*1.2){ last = now; return; }
    const dt = Math.min(.1, (now - last)/1000); last = now;
    const target = clamp(-rect.top/Math.max(1, rect.height - vh), 0, 1);
    cur += (target - cur)*(1 - Math.exp(-dt*(reduce ? 60 : 10))); if (Math.abs(target - cur) < 1e-5) cur = target;
    const p = cur, tm = timing();
    const sOf = i => tm.s0 + i * tm.st, cOf = i => sOf(i) + tm.dur / 2, mOf = i => i < NP - 1 ? (cOf(i) + cOf(i + 1)) / 2 : 2;

    // white arcs draw in, then draw away
    arcs.forEach((a, k) => { const st = .02 + k*.3, hd = clamp((p - st)/.22, 0, 1), tl = clamp((p - st - .2)/.22, 0, 1);
      a.pth.style.strokeDasharray = `${((hd - tl)*a.len).toFixed(1)} ${a.len.toFixed(1)}`; a.pth.style.strokeDashoffset = (-tl*a.len).toFixed(1); });

    // feature cards: on wide screens they glide up past the product, beside it. On phones (stacked) the card spans the
    // screen under the product, so it rises into the space below the product, rests there and fades away as the next
    // one comes up: it never slides over the product, and only one card is on show at a time.
    cards.forEach((el, i) => { const t = clamp((p - sOf(i)) / tm.dur, 0, 1); let mv = 0;
      if (mobile && !split){
        // phones: each card shows exactly while its own product is on screen (from the previous product's hand-over to
        // its own), so only one card is ever up. It fades up from a little below, rests under the product, then fades
        // as the next product takes over. The first card is already in place as the section arrives.
        // Like the desktop glide, it rises from below the screen with a tilt that settles as it lands, and lifts away
        // as the next one arrives.
        const A = i === 0 ? -9 : mOf(i - 1) - tm.st*.1, B = i === NP - 1 ? tm.fin : mOf(i);
        const inn = i === 0 ? 1 : ease.out(clamp((p - A) / (tm.st*.42), 0, 1)), out = ease.out(clamp((B - p) / (tm.st*.24), 0, 1));
        const vis = Math.min(clamp(inn*1.8, 0, 1), out), on = vis > .004; mv = Math.min(inn, out);
        el.style.visibility = on ? 'visible' : 'hidden';
        if (on){
          const y = (.18 + (1 - inn)*.62 - (1 - out)*.1)*vh;      // card centre rests at .68vh, right below the product
          el.style.opacity = vis.toFixed(3);
          el.style.transform = `translate(0, calc(-50% + ${y.toFixed(1)}px)) rotate(${(rot[i]*(.3 + (1 - inn)*1.6 - (1 - out)*.8)).toFixed(2)}deg)`;
        }
      } else { const on = t > 0 && t < 1; el.style.visibility = on ? 'visible' : 'hidden'; }
      if ((!mobile || split) && t > 0 && t < 1){ el.style.opacity = ''; const y = lerp(.66, -.66, ease.glide(t))*vh, xs = (i % 2 ? -1 : 1)*4*(1 - t); el.style.transform = `translate(${xs.toFixed(2)}%, calc(-50% + ${y.toFixed(1)}px)) rotate(${(rot[i]*t).toFixed(2)}deg)`; }
      // the handwritten note beside the product follows its card (split mode: above the product, drifting less)
      const stackedCard = mobile && !split, n = notes[i], vis = stackedCard ? mv : smooth(.22, .38, t)*(1 - smooth(.64, .82, t));
      n.style.opacity = vis.toFixed(3); n.style.transform = `translateY(${(stackedCard ? (1 - vis)*vh*.03 : (.5 - t)*vh*(split ? .1 : .35)).toFixed(1)}px) rotate(${(i % 2 ? 4 : -4)}deg)`; });

    // the finale plays once you reach it, and rewinds if you scroll back
    const fin = ease.io(clamp((p - tm.fin) / tm.finSpan, 0, 1));
    // the white arcs make way for the finale, so they do not cut through its title and the lineup
    if (arcSvg) arcSvg.style.opacity = (1 - smooth(0, .6, fin)).toFixed(3);
    // stacked screens: the last product travels down through the title's space, so the title waits until it is past
    const playAt = tm.fin + (mobile ? tm.finSpan*.55 : .04);
    if (p > playAt && !playing){ playing = true; final.classList.add('play'); }
    if (p < playAt - .06 && playing){ playing = false; final.classList.remove('play'); }

    // products: one at a time (coming forward out of a blur), then they all line up: in one row, or on narrow screens
    // in two rows (the first one the longer)
    const gap = Math.min(W*(mobile ? .19 : .8/NP), mobile ? 120 : 1350/NP), blurMax = reduce || mobile ? 0 : 16;   // phones: no blur (costly every frame); the fade and scale carry it
    const perRow = Math.ceil(NP/2);
    PRODUCTS.forEach((pr, i) => {
      // stacked screens: the next product starts its sweep a moment before the last one has gone, so the stage is never empty
      const sweep = mobile && !split;   // the stacked layout's sweeping products (split mode moves them as the desktop does)
      const a = i === 0 ? -9 : mOf(i - 1) - (sweep ? .02 : 0), b = mOf(i);
      const grow = i === 0 ? 1 : ease.out(clamp((p - a)/.045, 0, 1)), shrink = 1 - ease.inn(clamp((p - (b - .035))/.035, 0, 1));
      const one = grow*shrink, side = i % 2 ? -1 : 1, box = split ? splitBox() : null;
      const x1 = split ? W*(.5 + side*SPLIT_X) : mobile ? W*.5 : W*.5 + side*W*.075;
      const y1 = split ? H*SPLIT_Y : mobile ? H*(tablet ? .29 : .27) : H*.52;
      const bh1 = box ? box.bh : mobile ? (tablet ? H*.36 : Math.min(H*.31, W*.64)) : H*.5, bw1 = box ? box.bw : mobile ? W*.8 : W*.27;
      const row = mobile && i >= perRow ? 1 : 0, inRow = mobile ? (row ? NP - perRow : perRow) : NP;
      const col = (row ? i - perRow : i) - (inRow - 1)/2;
      const x2 = W*.5 + col*(mobile ? W*.3 : gap), y2 = mobile ? H*(.5 + row*.24) : H*.67;
      const bh2 = mobile ? H*.17 : H*.31, bw2 = mobile ? W*.28 : gap*.92;
      let x, y, bw, bh, sc, op, bl;
      if (i === NP - 1){ x = lerp(x1, x2, fin); y = lerp(y1, y2, fin); bw = lerp(bw1, bw2, fin); bh = lerp(bh1, bh2, fin); sc = .7 + .3*one; op = one; bl = (1 - one)*blurMax; }
      else if (fin > 0){ const e = ease.back(clamp(fin*1.5 - i*.1, 0, 1)); x = x2; y = y2 + (1 - e)*H*.5; bw = bw2; bh = bh2; sc = .6 + .4*clamp(e, 0, 1.2); op = clamp(e*1.4, 0, 1); bl = (1 - clamp(e, 0, 1))*blurMax; }
      else if (sweep){
        // phones: each product sweeps in from its own side (alternating, like the desktop's left/right turns), turning
        // upright as it lands, and goes back out the way it came while the next one sweeps in from the other side, so
        // the two travel the same way, like a carousel, and never cross
        x = x1 + side*(1 - grow)*W*.7 + side*(1 - shrink)*W*.55; y = y1 + (1 - grow)*H*.05 - (1 - shrink)*H*.04;
        bw = bw1; bh = bh1; sc = .78 + .22*one; op = Math.min(1, one*1.6); bl = 0;
      }
      else { x = x1; y = y1 + (1 - grow)*H*.08 - (1 - shrink)*H*.06; bw = bw1; bh = bh1; sc = .72 + .28*one; op = one; bl = (1 - one)*blurMax; }
      const tilt = fin > 0 ? 0 : side*1.2*Math.sin((p - cOf(i))*7) + (sweep ? side*((1 - grow)*16 + (1 - shrink)*12) : 0);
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
