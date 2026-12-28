// Hero product: the TranzLife Lung Booster Gummies tub, cut out of the client's pack photo (features/products/
// product-images.js, CUTS.gummies). It stands in the white arc on the first screen, sways gently and leans towards
// the mouse; then, as you scroll, it flies down the page in a zig-zag (leaning into every turn):
//   1. straight down out of the hero, then curving in from the top centre to the left and down,
//   2. onto the Lung Booster card in "You deserve the best": the card's photo slot is empty, and the tub arrives and fills
//      it, rides along with the card, then drops out below it and carries on down towards the product story,
//   3. it hands over to the product story's own first tub when that tub comes up into the bottom of the screen; the
//      story's tub is the one that comes forward and lines up with the other products,
//   4. when the story lets go, the tub lifts out of the lineup, travels down the left side and fills the empty photo slot of
//      Lung Booster in "See the difference", and stays there.
// (state.heroFlight.landed is true while the story's own tub is the one on show: features/product-story hides it otherwise.)
// The flight is driven by the scroll position through GSAP's ticker. It runs on the desktop layout (wider than 980px in
// landscape, which includes tablets in landscape) with motion allowed. On phones, tablets in portrait and with reduced
// motion the tub just stays in the hero: it tips over and settles above the ribbon as you scroll.
// (The old 3D jar model in features/products/jar-layer.js carried the previous label, so the hero uses the photo.)
import { PRODUCTS } from '../../data/products.js';
import { CUTS } from '../products/product-images.js';
import { state } from '../../site/state.js';
import { listen, onTeardown, track } from '../../site/teardown.js';
import { gsap, ScrollTrigger } from '../../lib/gsap.js';
import { $ } from '../../utils/dom.js';
import { clamp, lerp, smooth } from '../../utils/math.js';
import { reduce } from '../../utils/media.js';

// a smooth curve through values vs at positions us (cubic Hermite, flat at both ends so the tub leaves and lands gently)
function curve(us, vs) {
  const n = us.length, m = vs.map((_, k) => k === 0 || k === n - 1 ? 0 : (vs[k + 1] - vs[k - 1]) / (us[k + 1] - us[k - 1]));
  return u => {
    u = clamp(u, us[0], us[n - 1]);
    let k = 0; while (k < n - 2 && u > us[k + 1]) k++;
    const d = us[k + 1] - us[k], t = (u - us[k]) / d, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * vs[k] + (t3 - 2 * t2 + t) * d * m[k] + (-2 * t3 + 3 * t2) * vs[k + 1] + (t3 - t2) * d * m[k + 1];
  };
}

function initHeroJar() {
  const box = $('#heroProd'), stage = $('#home'), arc = $('.st-arc'), seq = $('#seq');
  if (!box || !stage) return null;
  const p = PRODUCTS.find(x => x.id === 'gummies') || PRODUCTS[0];
  box.innerHTML = `<img class="hp-photo" src="${CUTS[p.id]}" alt="${p.name}" decoding="async" fetchpriority="high">`;
  const img = $('.hp-photo', box);
  const G = { cx: 0, y: 0, h: 100, lift: 0 };   // lift: how far the tub is held above the ribbon on the first screen
  const mouse = { x: 0, y: 0 }, lean = { x: 0, y: 0 };
  let ribbonTop = null;   // the ribbon's top edge under the product, from features/hero/curve-band.js

  // ---- the flight layer: a fixed layer over the page that carries the tub while it travels ----
  const hf = state.heroFlight = { active: false, landed: false };
  let layer = null, shadow = null, path = null, cur = 0, last = performance.now();
  // wide: the desktop layout (the tub stands in the arc). Otherwise styles/responsive.css's stacked layout:
  // (max-width:980px), (orientation:portrait) and (max-width:1366px). The flight runs on both; plan() picks the route
  // for the layout (on phones it travels down the middle, at a size that fits the narrow screen).
  const wide = matchMedia('(min-width: 981px) and (orientation: landscape), (min-width: 1367px)');
  // of the stacked screens, the ones held upright set the hero out like the desktop (styles/responsive.css)
  const upright = matchMedia('(orientation: portrait) and (max-width: 1366px)');
  // touch screens scroll natively, off the main thread: there the layer lies on the page (hero.css, #flight.on-page)
  // and the tub follows the scroll as it is, without the easing (which would leave it behind the card it sits on), and
  // the route keeps its screen height while the browser's address bar slides in and out (only turning the phone or a
  // real resize moves it)
  const touch = matchMedia('(hover: none) and (pointer: coarse)');
  let vw = innerWidth, vh = innerHeight;
  const viewH = () => {
    if (!touch.matches || innerWidth !== vw || Math.abs(innerHeight - vh) > 160) { vw = innerWidth; vh = innerHeight; }
    return vh;
  };
  const canFly = () => !reduce && !!arc && !!seq;
  function setFlight(on) {
    if (on === hf.active) return;
    hf.active = on; hf.landed = false;
    document.documentElement.classList.toggle('flight-on', on);   // empties the Lung Booster photo slots the tub will fill
    if (on) {
      if (!layer) { layer = document.createElement('div'); layer.id = 'flight'; layer.setAttribute('aria-hidden', 'true'); document.body.appendChild(layer); shadow = document.createElement('i'); shadow.className = 'flight-shadow'; layer.appendChild(shadow); }
      layer.classList.toggle('on-page', touch.matches);
      layer.appendChild(img); layer.style.visibility = 'visible';
      cur = scrollY;
    } else {
      box.appendChild(img); if (layer) layer.style.visibility = 'hidden';
      document.documentElement.classList.remove('ben-docked');
      img.style.filter = ''; img.style.left = img.style.top = '';
    }
  }

  // the routes, in screen pixels, by scroll position s.
  // A (hero -> story): straight down out of the arc, in from the top centre to the left, down, across to the Lung
  //   Booster card in "You deserve the best" (docked on it around sDock), then below the card and in towards the
  //   product story's first tub, which it meets at sHand, when that tub is just coming up into the screen.
  // B (story -> benefits): from sLift, where the story's lineup is complete and lets go, the tub leaves the lineup,
  //   comes down the left side and docks on the Lung Booster photo slot in "See the difference" (from sDockB on).
  let slotA = null, slotB = null, itemB = null, stops = [];
  function plan(W, Hv) {
    const ar = (img.naturalWidth || 814) / (img.naturalHeight || 1200);
    const mobile = W < 760 || W / Hv < .9;   // the same test as features/product-story's stacked lineup
    // A ends exactly on the story's first tub: on phones it stands centred, higher up, fitted to a box W*.8 x min(H*.34, W*.66)
    // (in the story's split mode, phones and tablets held upright, the first product stands where product-story.js
    // says: state.storyHand, its centre and the box it is fitted to)
    const hand = mobile ? state.storyHand : null;
    const hEnd = hand ? Math.min(hand.bh, hand.bw / ar) : mobile ? Math.min(Math.min(Hv * .31, W * .64), W * .8 / ar) : Math.min(Hv * .5, W * .27 / ar), kEnd = hEnd / G.h;
    const xEnd = hand ? hand.x : mobile ? W * .5 : W * .575;
    const sr = seq.getBoundingClientRect(), B = sr.top + scrollY;
    // in flight on a phone the tub is kept to about 42% of the screen width, so it never fills the narrow screen
    const fk = mobile ? Math.min(1, (W * .42 / ar) / (Hv * .31)) : 1;
    slotA = $('#insider .in-card:nth-child(2)');
    let sDock = 0, dockX = W * .3, kDock = fk * Hv * .32 / G.h;
    if (slotA) {
      const r = slotA.getBoundingClientRect();
      sDock = r.top + r.height / 2 + scrollY - Hv * .47;
      kDock = Math.max(.55, Math.min(1.05, (r.height - 18) * .86 / G.h));
      if (mobile) dockX = r.left + r.width / 2;
    }
    const sHand = mobile ? B : Math.max(B - Hv * .45, Hv * 1.5);
    const yHand = B + (hand ? hand.y : Hv * (mobile ? .27 : .52)) - sHand;
    let ss, xs, ys, ks; stops = [];
    const dockReady = slotA && sDock > Hv * (mobile ? .45 : 1.7) && sDock + Hv * .3 < sHand - Hv * .1;
    if (dockReady && !mobile && sDock > Hv * 1.7) {
      // desktop: straight down the page centre, through the headline, then slide across to fill the Lung Booster card
      ss = [0, Hv * .4, sDock - Hv * .7, sDock - Hv * .25, sDock, sDock + Hv * .3, sHand];
      xs = [G.cx, W * .5, W * .5, W * .5, dockX, dockX, xEnd];
      ys = [G.y - G.lift, Hv * .32, Hv * .5, Hv * .5, Hv * .5, Hv * .72, yHand];
      ks = [1, fk * Hv * .34 / G.h, fk * Hv * .32 / G.h, fk * Hv * .3 / G.h, fk * Hv * .32 / G.h, fk * Hv * .34 / G.h, kEnd];
      stops = [];
    } else if (dockReady) {
      // mobile: travel cleanly from Hero into Card #2, weave behind "Our story", and glide up with "Why people love it" right into #seq
      const s1 = sDock * .35, s2 = sDock * .68, s3 = sDock * .86;
      const dAfter = sHand - sDock, sOut1 = sDock + dAfter * .32, sOut2 = sDock + dAfter * .72;
      const yMid = clamp(G.y - G.lift - s1 * .72, Hv * .32, Hv * .52);
      ss = [0, s1, s2, s3, sDock, sOut1, sOut2, sHand];
      xs = [G.cx, W * .5, W * .5, lerp(W * .5, dockX, .7), dockX, W * .58, W * .52, xEnd];
      ys = [G.y - G.lift, yMid, Hv * .44, Hv * .47, Hv * .47, Hv * .52, Hv * .4, yHand];
      ks = [1, lerp(1, kDock, .25), lerp(1, kDock, .65), lerp(1, kDock, .92), kDock, lerp(kDock, kEnd, .35), lerp(kDock, kEnd, .75), kEnd];
      stops = [];
    } else {   // no card to dock on: just weave to the story (a gentler weave on a narrow screen)
      ss = [0, sHand * .2, sHand * .4, sHand * .6, sHand * .8, sHand];
      xs = mobile ? [G.cx, G.cx, W * .4, W * .32, W * .42, xEnd] : [G.cx, G.cx, W * .22, W * .12, W * .3, xEnd];
      ys = [G.y - G.lift, Hv * .33, Hv * .5, Hv * .55, Hv * .6, yHand];
      ks = [1, lerp(1, kEnd, .25), lerp(1, kEnd, .45), lerp(1, kEnd, .65), lerp(1, kEnd, .85), kEnd];
      slotA = null;
    }
    const A = { x: curve(ss, xs), y: curve(ss, ys), s: curve(ss, ks) };
    // B: where the story's lineup puts its active product, and the benefits photo slot
    const sLift = sr.bottom + scrollY - Hv;
    const activeIdx = state.benefitIdx || 0;
    // the story's lineup: one row on wide screens; on phones two rows, the first the longer (product-story.js)
    const NP = PRODUCTS.length, perRow = Math.ceil(NP / 2);
    const gap = Math.min(W * (mobile ? .19 : .8 / NP), mobile ? 120 : 1350 / NP);
    const row = mobile && activeIdx >= perRow ? 1 : 0, inRow = mobile ? (row ? NP - perRow : perRow) : NP;
    const col = (row ? activeIdx - perRow : activeIdx) - (inRow - 1) / 2;
    const x2 = W * .5 + col * (mobile ? W * .3 : gap);
    const y2 = mobile ? Hv * (.5 + row * .24) : Hv * .67;
    const k2 = Math.min(mobile ? Hv * .17 : Hv * .31, (mobile ? W * .28 : gap * .92) / ar) / G.h;
    itemB = $('#benStage .bi.on') || $('#benStage .bi:first-child');
    slotB = itemB && $('.bi-img', itemB);
    let Bp = null, sDockB = 0;
    if (slotB) {
      const r = slotB.getBoundingClientRect(); sDockB = r.top + r.height / 2 + scrollY - Hv * .55;
      if (sDockB > sLift + Hv * .6) {
        const cx = r.left + r.width / 2, kDock = r.height * .86 / G.h, d = sDockB - sLift;
        const bs = [sLift, sLift + d * .45, sDockB - Hv * .3, sDockB];
        const mx1 = lerp(x2, cx, 0.35), mx2 = lerp(x2, cx, 0.7);
        Bp = { x: curve(bs, [x2, mx1, mx2, cx]), y: curve(bs, [y2, Hv * .5, Hv * .68, Hv * .55]), s: curve(bs, [k2, Hv * .26 / G.h, Hv * .28 / G.h, kDock]) };
      }
    }
    path = { A, B: Bp, W, Hv, mobile, sHand, sLift, sDockB, curIdx: activeIdx, handRev: state.storyHand?.rev || 0 };
  }

  function layout() {
    // the stacked layout gives the tub its own space below the headline (.stage-space); the wide one stands it in the arc
    const W = stage.clientWidth, H = stage.clientHeight, mobile = !wide.matches, sp = $('.stage-space');
    let cx, y, h, lift = 0;
    if (mobile && arc && upright.matches) {
      // phones and tablets held upright: the tub stands in the middle of the whole white arch, its base just above the
      // ribbon, its top well out of the arch (sized so it clears the facts on the arch's line on either side)
      const sr = stage.getBoundingClientRect(), ab = arc.getBoundingClientRect(), r = ab.width / 2 * .984;
      const ar = (img.naturalWidth || 710) / (img.naturalHeight || 1074);
      cx = ab.left + ab.width / 2 - sr.left;
      h = Math.min(r * 1.64, W * .5 / ar, sp ? sp.offsetHeight - 20 : Infinity);
      const base = ribbonTop ?? (ab.top - sr.top + r);
      y = base - 8 - h / 2;
    } else if (mobile && arc) {
      // larger mobile tub resting above the ribbon so the white half-round crosses its vertical midpoint
      const sr = stage.getBoundingClientRect(), ar = arc.getBoundingClientRect(), r = ar.width / 2 * .984;
      cx = W * .5;
      h = Math.min(sp ? sp.offsetHeight * .9 : H * .44, r * 1.85, W * .5 / .6783);
      const base = ribbonTop ?? (ar.top - sr.top + r * .9);
      y = base - 8 - h / 2;
    } else if (mobile || !arc) {
      cx = W * .5;
      const cy = sp ? sp.offsetTop + sp.offsetHeight * .48 : H * .62;
      h = sp ? Math.min(sp.offsetHeight * .92, H * .44, W * .62 / .68) : H * .44;
      y = Math.min(cy, H - h / 2 - 36);
    } else {
      // centred on the white arc, its base just above the ribbon
      const sr = stage.getBoundingClientRect(), ar = arc.getBoundingClientRect(), r = ar.width / 2;
      cx = ar.left + r - sr.left;
      h = r * 1.25;   // taller than the arc is wide: the tub stands up out of the top of it
      const base = ribbonTop ?? (ar.top - sr.top + r * .9);
      y = base - 8 - h / 2;
      // the band sits below the first screen, so on the first screen the tub is held up clear of the bottom edge
      lift = Math.max(0, base - 8 - innerHeight * .9);
    }
    Object.assign(G, { cx, y, h, lift });
    setFlight(canFly());
    img.style.height = h.toFixed(0) + 'px';
    if (hf.active) {
      img.style.left = img.style.top = '0px';
      plan(W, viewH());
    } else {
      img.style.left = cx.toFixed(0) + 'px';
      img.style.top = y.toFixed(0) + 'px';
      box.style.transformOrigin = `${cx.toFixed(0)}px ${y.toFixed(0)}px`;
    }
    render();
  }

  // where the tub sits on a photo slot: the same place, size and tilt as the product's own photo would show it. The
  // photos are the square shot (the tub 86% of the height, a hair below the centre) cropped to the slot.
  function onSlot(el, inset) {
    const r = el.getBoundingClientRect();
    const m = new DOMMatrix(getComputedStyle(el).transform), th = Math.atan2(m.b, m.a);
    // sized by the slot's height: the photo is fitted inside it (the desktop slot is tall, the phone one wide)
    const boxH = inset ? (el.offsetHeight - inset) * Math.hypot(m.a, m.b) : r.height, off = boxH * .0104;
    const cy = r.top + r.height / 2;
    return { cy, x: r.left + r.width / 2 - Math.sin(th) * off, y: cy + Math.cos(th) * off, k: boxH * .86 / G.h, rot: th * 180 / Math.PI };
  }

  // while it flies: place the tub for the (smoothed) scroll position
  function flightRender() {
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
    if (touch.matches) cur = scrollY;
    else { cur += (scrollY - cur) * (1 - Math.exp(-dt * 12)); if (Math.abs(scrollY - cur) < .05) cur = scrollY; }
    const activeIdx = state.benefitIdx || 0, Hnow = viewH();
    if (!path || path.W !== stage.clientWidth || path.Hv !== Hnow || path.curIdx !== activeIdx || path.handRev !== (state.storyHand?.rev || 0)) plan(stage.clientWidth, Hnow);
    const Hv = path.Hv, sc = cur, t = now / 1000;
    // the story's own copy of the tub is the one on show between the two flights
    const story = sc >= path.sHand - 1 && (!path.B || sc < path.sLift);
    hf.landed = story;
    if (story) { layer.style.visibility = 'hidden'; return; }
    layer.style.visibility = 'visible';
    const P = sc < path.sHand ? path.A : path.B;
    if (!P) { layer.style.visibility = 'hidden'; return; }
    lean.x += (mouse.x - lean.x) * .06; lean.y += (mouse.y - lean.y) * .06;
    const home = 1 - smooth(0, Hv * .25, sc);                           // the hero's own sway fades out once it sets off
    const e = 4, dx = (P.x(sc + e) - P.x(sc - e)) / (2 * e);            // sideways speed per px scrolled: lean into every turn
    let x = P.x(sc) + home * lean.x * G.h * .04;
    let y = P.y(sc) + home * (Math.sin(t * .8) * G.h * .012 + lean.y * G.h * .03);
    let k = P.s(sc);
    let rot = clamp(dx * Hv / path.W * 12.6, -14, 14) + home * (Math.sin(t * .55) * 2.2 + lean.x * 6);
    let op = 1;
    if (P === path.A) {
      hf.flyingIdx = 0;
      if (img.dataset.curProd !== 'gummies') {
        img.src = CUTS.gummies;
        img.dataset.curProd = 'gummies';
      }
      if (sc < path.sHand * 0.4 && state.benefitIdx !== 0) {
        state.benefitIdx = 0;
      }
      // fill the empty Lung Booster card in "You deserve the best" as it comes by, and let go as it scrolls away
      // (on the narrow layout the pull starts as soon as the card comes up into the screen, so the tub sinks into it
      // and rides up with it rather than waiting above the empty card and snapping in at the last moment)
      if (slotA) {
        const d = onSlot(slotA, 18), dist = Math.abs(d.cy - Hv * .47) / Hv;
        const w = 1 - (path.mobile ? smooth(.05, .72, dist) : smooth(.1, .42, dist));
        if (w > 0) { x = lerp(x, d.x, w); y = lerp(y, d.y, w); k = lerp(k, d.k, w); rot = lerp(rot, d.rot, w); }
      }
      rot += -1.06 * smooth(path.sHand - Hv * .3, path.sHand, sc);       // meets the story's tilt
      const q = smooth(path.sHand - Hv * .5, path.sHand, sc);            // the shadow settles into the story's
      img.style.filter = `drop-shadow(0 ${lerp(30, 24, q).toFixed(1)}px ${lerp(26, 22, q).toFixed(1)}px rgba(${lerp(20, 31, q) | 0},${lerp(52, 70, q) | 0},${lerp(24, 35, q) | 0},${lerp(.32, .22, q).toFixed(3)}))`;
    } else {
      // Route B: between story lineup and benefits slot
      hf.flyingIdx = activeIdx;
      const activeProd = PRODUCTS[activeIdx] || PRODUCTS[0];
      if (img.dataset.curProd !== activeProd.id) {
        img.src = CUTS[activeProd.id];
        img.dataset.curProd = activeProd.id;
      }

      const docked = sc >= path.sDockB;
      document.documentElement.classList.toggle('ben-docked', docked);
      document.documentElement.classList.toggle('flight-in-air', !docked && sc >= path.sLift);

      if (docked) {
        // While docked in Benefits, the card slot itself renders the active product.
        // Hiding #flight completely prevents any ghosting or overlap!
        layer.style.visibility = 'hidden';
        return;
      }

      // In air between story lineup and benefits:
      layer.style.visibility = 'visible';
      if (!slotB) {
        itemB = $('#benStage .bi.on') || $('#benStage .bi:first-child');
        slotB = itemB && $('.bi-img', itemB);
      }
      const w = 1 - smooth(.1, .42, Math.abs(onSlot(slotB).cy - Hv * .55) / Hv);
      const d = onSlot(slotB);
      x = lerp(x, d.x, w); y = lerp(y, d.y, w); k = lerp(k, d.k, w); rot = lerp(rot, d.rot, w);
      op = 1;
      img.style.filter = 'drop-shadow(0 24px 22px rgba(31,70,35,.22))';
    }
    layer.style.opacity = op.toFixed(3);
    // the ground shadow: strongest while it rests at a marked stop, gone while docked or in flight between
    // a layer lying on the page (touch screens) is placed in page pixels: off by where it now sits on the screen
    const lr = layer.classList.contains('on-page') ? layer.getBoundingClientRect() : null;
    if (lr) { x -= lr.left; y -= lr.top; }
    let sh = 0;
    if (P === path.A) for (const s0 of stops) sh = Math.max(sh, 1 - smooth(0, Hv * .12, Math.abs(sc - s0)));
    if (shadow) {
      const th = G.h * k, tw = th * (img.naturalWidth || 814) / (img.naturalHeight || 1200), r = rot * Math.PI / 180;
      shadow.style.opacity = sh.toFixed(3);
      shadow.style.width = (tw * 1.05).toFixed(0) + 'px'; shadow.style.height = (th * .12).toFixed(0) + 'px';
      shadow.style.transform = `translate3d(${(x - Math.sin(r) * th * .5).toFixed(1)}px, ${(y + Math.cos(r) * th * .5 + th * .02).toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
    img.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${k.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
  }

  function render() {
    if (hf.active) return flightRender();
    const t = performance.now() / 1000, live = !reduce;
    lean.x += (mouse.x - lean.x) * .06; lean.y += (mouse.y - lean.y) * .06;
    const rot = (live ? Math.sin(t * .55) * 2.2 : 0) + lean.x * 6;            // sways about 2° each way, leans to the mouse
    const bob = (live ? Math.sin(t * .8) * G.h * .012 : 0) + lean.y * G.h * .03;
    const dx = lean.x * G.h * .04;
    img.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${bob.toFixed(1)}px)) rotate(${rot.toFixed(2)}deg)`;
  }

  listen(window, 'resize', layout);
  listen(window, 'tl:bandfit', e => { ribbonTop = e.detail.topAtArc; layout(); });
  img.addEventListener('load', layout);
  layout();

  if (!reduce && matchMedia('(pointer:fine)').matches) {
    stage.addEventListener('pointermove', e => {
      const r = stage.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) / r.width - .5; mouse.y = (e.clientY - r.top) / r.height - .5;
    });
    stage.addEventListener('pointerleave', () => { mouse.x = mouse.y = 0; });
  }

  // no flight (reduced motion / missing landmarks): over the first 60% of a screen the tub tips over and settles down onto the
  // ribbon as the band comes up
  if (!reduce && ScrollTrigger && !canFly()) {
    gsap.fromTo(box, { y: () => -G.lift, rotation: 0 }, {
      y: 0, rotation: -20, ease: 'none',
      scrollTrigger: { trigger: stage, start: 'top top', end: () => '+=' + innerHeight * .6, scrub: .9, invalidateOnRefresh: true }
    });
  }

  let running = false, started = false, seen = true;
  const play = () => { if (running || !started || reduce) return; running = true; gsap.ticker.add(render); };
  const pause = () => { if (!running) return; running = false; gsap.ticker.remove(render); };
  const sync = () => { if (hf.active || (seen && !document.hidden)) play(); else pause(); };   // the flight never stops: it follows the whole page
  gsap.set(img, { autoAlpha: 0 });
  // leaving the home page: stop the animation and take the flight layer (which lives on <body>, outside the page) away
  onTeardown(() => { started = false; pause(); layer?.remove(); layer = null; });

  return {
    start() {
      if (started) return;
      started = true;
      gsap.to(img, { autoAlpha: 1, duration: reduce ? 0 : 1.2, ease: 'power2.out' });
      render(); play();
      // in the hero only: animate while it is on screen and the tab is visible
      if ('IntersectionObserver' in window) track(new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); })).observe(stage);
      listen(document, 'visibilitychange', sync);
      listen(window, 'resize', sync);
    }
  };
}

export { initHeroJar };
