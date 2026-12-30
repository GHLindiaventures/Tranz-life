'use client';
import { useEffect, useRef } from 'react';
import { startProducts, startStories } from '../../features/seo-pages/shell-pages.js';

const START = { stories: startStories, product: startProducts };

// The <main> of the Stories and Products pages. The backend fills it in before the page is sent (modules/seo), so React
// must never touch what is inside: it renders the same empty markup every time, and the page scripts take it from there.
export default function ShellMain({ id }) {
  const ref = useRef(null);
  useEffect(() => START[id](ref.current), [id]);
  return (
    <main
      ref={ref}
      className="st-main"
      id={id}
      aria-live="polite"
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: '' }}
    />
  );
}
