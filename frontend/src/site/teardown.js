// Clean-up for the home page's runtime. The runtime (site/home-runtime.js and the features it starts) wires things up
// outside React: window/document listeners, animation loops, observers, timers, GSAP ticker callbacks, elements added
// to <body>. Each of those is registered here when it starts, and teardown() stops them all when the home page is left
// (HomeBoot unmounts), so moving to another page with <Link> leaves nothing running behind and coming back starts clean.
//
// Listeners on elements inside the home page itself do not need registering: React removes those elements, and their
// listeners go with them.
import { gsap } from '../lib/gsap.js';

let jobs = [];
let session = 0;

// a number that changes on every teardown: async work started by one visit checks it before touching the page again
export const currentSession = () => session;
export const isCurrent = (id) => id === session;

// run fn when the home page is left
export function onTeardown(fn) {
  jobs.push(fn);
}

// addEventListener that is undone on teardown
export function listen(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  jobs.push(() => target.removeEventListener(type, fn, opts));
}

// an observer (Resize/Intersection/Mutation) that is disconnected on teardown
export function track(observer) {
  jobs.push(() => observer.disconnect());
  return observer;
}

// a requestAnimationFrame loop: fn(now) runs every frame until teardown
export function loop(fn) {
  let id = 0;
  const run = (now) => { id = requestAnimationFrame(run); fn(now); };
  id = requestAnimationFrame(run);
  jobs.push(() => cancelAnimationFrame(id));
}

// a GSAP ticker callback that is removed on teardown
export function onTick(fn) {
  gsap.ticker.add(fn);
  jobs.push(() => gsap.ticker.remove(fn));
}

// setTimeout that is cancelled on teardown
export function later(fn, ms) {
  const id = setTimeout(fn, ms);
  jobs.push(() => clearTimeout(id));
  return id;
}

// stop everything registered, newest first
export function teardown() {
  session++;
  const list = jobs;
  jobs = [];
  for (let i = list.length - 1; i >= 0; i--) {
    try { list[i](); } catch (err) { console.warn('home clean-up step failed', err); }
  }
}
