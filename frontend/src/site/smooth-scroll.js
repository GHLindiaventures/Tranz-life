// Lenis smooth scrolling, synced with GSAP ScrollTrigger.
import Lenis from 'lenis';
import { state } from './state.js';
import { ScrollTrigger, gsap } from '../lib/gsap.js';
import { loop, onTeardown, onTick } from './teardown.js';
import { reduce } from '../utils/media.js';

function initSmooth(){
  if (typeof Lenis === 'undefined' || reduce) return;
  const lenis = state.lenis = new Lenis({ lerp:.11, smoothWheel:true, wheelMultiplier:1 });
  // on leaving the home page: Lenis lets go of the page's scrolling and GSAP's ticker goes back to its default timing
  onTeardown(() => { lenis.destroy(); if (state.lenis === lenis) state.lenis = null; gsap.ticker.lagSmoothing(500, 33); });
  if (ScrollTrigger){ lenis.on('scroll', ScrollTrigger.update); onTick(t => lenis.raf(t*1000)); gsap.ticker.lagSmoothing(0); }
  else loop(t => lenis.raf(t));
}

export { initSmooth };
