'use client';
import { useEffect } from 'react';

// set once a home page has been shown in this tab: any later visit comes from another page of the site
let shownBefore = false;

// ask for the runtime as soon as this file runs, so it downloads while React hydrates (the effect below starts it)
const loadRuntime = () => import('../../site/home-runtime.js');
if (typeof window !== 'undefined') loadRuntime().catch(() => {});

// Load the homepage runtime after the initial page has hydrated, while the CSS intro is already playing, and stop it
// again when the home page is left (a <Link> to another page): site/home-runtime.js stop() undoes everything it set up.
export default function HomeBoot() {
  useEffect(() => {
    // coming back from another page of the site: no logo sketch, no entrance animation (as the layout's
    // BOOT script in app/(site)/layout.jsx does when the home page is opened from another page with a full load)
    try { sessionStorage.removeItem('tl.quickHome'); } catch {}   // set by links to the home page; not needed after a <Link> move
    const entry = window.__tlEntry || '/';
    if (shownBefore || !/^\/(index(\.html)?)?$/.test(entry)) document.documentElement.classList.add('quick-intro');

    let active = true;
    let runtime = null;
    loadRuntime()
      .then((mod) => {
        if (!active) return;
        runtime = mod;
        mod.start();
      })
      .catch((err) => {
        console.error('home runtime failed', err);
        document.getElementById('loader')?.classList.add('done');
      });

    return () => {
      active = false;
      if (!runtime) return;   // not started yet (also React's dev-mode double mount): nothing to undo
      shownBefore = true;
      runtime.stop();
      document.documentElement.classList.remove('quick-intro');
    };
  }, []);

  return null;
}
