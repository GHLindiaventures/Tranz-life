'use client';
import { useEffect } from 'react';

// Load the homepage runtime after the initial page has hydrated, while the CSS intro is already playing.
export default function HomeBoot() {
  useEffect(() => {
    let active = true;
    import('../../site/home-runtime.js')
      .then(({ start }) => {
        if (active) start();
      })
      .catch((err) => {
        console.error('home runtime failed', err);
        document.getElementById('loader')?.classList.add('done');
      });

    return () => {
      active = false;
    };
  }, []);

  return null;
}
