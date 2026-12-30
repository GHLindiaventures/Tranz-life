// The process video lives inside the sentence ("From the roots [video] of nature to the infinity of science"), already playing. As soon
// as the sentence is in view it starts to grow out of it, without waiting for the page to arrive, until it fills the whole screen, still
// playing; after a short hold (a couple of wheel clicks) the next page slides up over it.
//
// While you scroll through the section its inner stage stays stuck to the top of the screen (CSS position:sticky, see pipeline.css
// .is-scrub), so the page does not move; only the video, and the sentence fading away, change. It is scrubbed to the scroll with GSAP
// ScrollTrigger, the same as the other scroll animations (scroll-animations.js), and driven by Lenis like them.
//
//   enter  the sentence comes up the screen with the video playing in its pill; when it is about 40% of the way up the pill starts
//          to grow (ENTER), so there is never a still page with empty space under the sentence
//   grow   the pill grows out of the sentence until it fills the screen; the sentence fades; the step text fades in. The first part of
//          this happens while the page is still arriving, the rest while the stage is stuck (--grow-run in pipeline.css)
//   hold   (pure scroll distance, --hold in pipeline.css) full screen for a couple of wheel clicks
//   cover  the stage stays stuck, full screen, while the next page rises over it; the video drifts up a little and darkens, so the
//          next page feels like it lands on top of it. When the next page fills the screen the stage lets go and the page goes on.
import { ScrollTrigger, gsap } from '../../lib/gsap.js';
import { reduce } from '../../utils/media.js';
import { $ } from '../../utils/dom.js';
import { listen } from '../../site/teardown.js';

// a screen held upright (phones, tablets): the video fills the screen there too, with its own tall version (reactor.js) and its own
// step text (.process-info in pipeline.css)
const UPRIGHT = '(max-aspect-ratio: 9/10)';
const isUpright = () => !reduce && window.matchMedia(UPRIGHT).matches;

const ENTER = 40;               // the video starts to grow when the top of the section is this % down the screen
const GROW = 1;                 // length of the grow timeline (only proportions matter: it is spread over the scroll distance)
const SIZE_EASE = 'power2.out'; // quick at first, so the empty space round the small video fills up at once, then it settles

const BLEED = 4;                // px the full screen video reaches past the stage on every side, so no edge of the page's green shows while it settles

const COVER_DRIFT = -9;         // % of the screen height the full screen video drifts up while the next page covers it
const COVER_DIM = .6;           // how dark it gets under the next page

// the whole sentence (and the video pill in it) fades in together, softly, when the section first comes up the screen. Plays once.
// Only opacity is used, so the pill's place in the sentence, which the video's size is measured from, never moves.
function fadeIn(section, parts){
  const tl = gsap.timeline({ paused:true, defaults:{ ease:'power2.out' } });
  parts.forEach((el, i) => el && tl.fromTo(el, { opacity:0 }, { opacity:1, duration:1.3 }, i ? .15 : 0));
  let played = false;
  const play = () => { if (!played){ played = true; tl.play(); } };
  ScrollTrigger.create({ trigger:section, start:'top 92%', onEnter:play, onLeave:play, onEnterBack:play });
}

function initProcessGrow(){
  const section = $('#process');
  if (!section || reduce) return;   // reduced motion: no scroll effect, the section just shows the sentence and the video side by side
  const pin = $('.pin', section), stage = $('#slides', section), header = $('.process-header', section),
    slot = $('#processSlot', section), grow = $('#processGrow'), card = $('#processMiniCard');
  if (!pin || !stage || !header || !slot || !grow || !card) return;
  const video = $('.process-mini-video', card), overlay = $('.process-mini-top', card);
  const info = $('#processInfo', section), scrim = $('.process-mini-scrim', card);
  const heading = $('.process-heading', section), eyebrow = $('.eyebrow', header);
  section.classList.add('is-scrub');

  // the section is (stage) + (distance the video grows over) + (the hold at full screen) + (one more stage for the next page to cover it)
  const holdRun = () => parseFloat(getComputedStyle(section).getPropertyValue('--hold')) || 0;
  const growRun = () => section.offsetHeight - 2 * pin.offsetHeight - holdRun();

  // where the video rests (the pill in the sentence) and where "full screen" is, both measured against the stage the video is
  // positioned in. The sentence and the stage always move together while the page scrolls, so this is the same at any scroll position.
  const box = () => {
    const s = stage.getBoundingClientRect(), p = slot.getBoundingClientRect();
    return { x:p.left - s.left, y:p.top - s.top, w:p.width, h:p.height, fw:s.width, fh:s.height };
  };
  const SMALL = { left:() => box().x, top:() => box().y, width:() => box().w, height:() => box().h };
  const BIG = { left:-BLEED, top:-BLEED, width:() => box().fw + 2 * BLEED, height:() => box().fh + 2 * BLEED };

  const tl = gsap.timeline({
    defaults:{ ease:'none' },
    scrollTrigger:{
      trigger:section,
      start:'top ' + ENTER + '%',         // the sentence is in view: grow, do not wait for the stage to stick
      end:() => 'top+=' + growRun() + ' top',   // full screen once the stage has been stuck for the growing distance
      scrub:.5,
      invalidateOnRefresh:true
    }
  });
  // one property group: small -> big while it grows
  const open = (target, small, big, vars) => tl.fromTo(target, { ...small }, { ...big, duration:GROW, ease:SIZE_EASE, ...vars }, 0);

  open(grow, SMALL, BIG);                                                         // the size of the video
  open(card, { borderRadius:() => box().h / 2 }, { borderRadius:0 });             // the pill's round ends square off
  if (video) open(video, { scale:() => (isUpright() ? 1.35 : 1.12) }, { scale:1 });                            // the picture settles as the frame opens up
  // the step text only shows once there is room for it
  if (overlay) tl.fromTo(overlay, { autoAlpha:0 }, { autoAlpha:1, duration:GROW * .3, ease:'power1.out' }, GROW * .6);

  // upright: the shade behind the text comes with it, so the small video is bright from edge to edge
  if (scrim) tl.fromTo(scrim, { opacity:() => (isUpright() ? 0 : 1) }, { opacity:1, duration:GROW * .35 }, GROW * .45);
  // upright: the step text slides up over the picture, one line after the other, as the video reaches full screen
  if (info) tl.fromTo([...info.children], { autoAlpha:0, y:34 }, { autoAlpha:1, y:0, duration:GROW * .3, stagger:GROW * .06, ease:'power2.out' }, GROW * .58);

  // the sentence fades before the video reaches it (opacity only: the video's start is measured against where the sentence sits)
  tl.fromTo(header, { opacity:1 }, { opacity:0, duration:GROW * .4, ease:'power1.in' }, 0);

  // the next page rises over the full screen video, which stays stuck: it drifts up a little and darkens. This follows the scroll
  // exactly (scrub:true), so the video and the page edge moving over it never drift apart.
  const cover = gsap.timeline({
    defaults:{ ease:'none' },
    scrollTrigger:{
      trigger:section,
      start:() => 'top+=' + (growRun() + holdRun()) + ' top',
      end:() => '+=' + pin.offsetHeight,
      scrub:true,
      invalidateOnRefresh:true
    }
  });
  cover.fromTo(grow, { yPercent:0 }, { yPercent:COVER_DRIFT }, 0)
    .fromTo(card, { '--dim':0 }, { '--dim':COVER_DIM }, 0);
  if (info) cover.fromTo(info, { opacity:1, yPercent:0 }, { opacity:0, yPercent:-6, duration:.35 }, 0);

  fadeIn(section, [eyebrow, heading, card]);

  // the sentence moves a little when the fonts arrive; measure again then
  ScrollTrigger.refresh();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  listen(window, 'load', () => ScrollTrigger.refresh());
}

export { initProcessGrow, isUpright };
