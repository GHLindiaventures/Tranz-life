// The curved band's SVG as it is in the page's HTML (components/home/HeroSection.jsx), so the ribbon and its words are
// drawn with the first paint instead of waiting for the scripts. The numbers are what curve-band.js works out on a
// phone (they are nearly the same on every phone, since the band scales with the screen); it then measures the real
// screen and sets them exactly, on every layout.
const UNIT = 'LIVE NATURALLY  ·  LIVE HEALTHIER  ·  ';
const CURVE = 'M -714 542.8 C -583.6 483 -279.4 244 68.2 184.3 C 415.8 124.6 1002.4 116.9 1371.8 184.3 C 1741.1 251.7 2132.2 521.1 2284.3 588.4';

const BAND_TOP = 'calc(100% - 23px)';
const BAND_SVG =
  // behind the arc: the hero's green carrying on below the hero
  `<svg class="cb-back" viewBox="0 0 1440 713" aria-hidden="true" focusable="false"><rect x="-200" width="1840"/></svg>` +
  // in front: the light page under the curve, the ribbon and its words
  `<svg class="cb-front" viewBox="0 0 1440 713" aria-hidden="true" focusable="false">
      <defs><path id="cbPath" d="${CURVE}"/></defs>
      <path class="cb-fill" d="${CURVE} L 2284.3 716 L -714 716 Z"/>
      <use class="cb-ribbon" href="#cbPath" style="stroke-width:199"/>
      <text class="cb-text" dy="0.36em" style="font-size:144px"><textPath href="#cbPath" id="cbText" startOffset="-1005.7">${UNIT.repeat(6)}</textPath></text>
    </svg>`;

export { BAND_SVG, BAND_TOP };
