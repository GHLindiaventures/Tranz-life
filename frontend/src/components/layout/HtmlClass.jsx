'use client';
import { useEffect } from 'react';

// Puts a class on <html> while the page that renders this is open (the site's pages share one document now). The
// palette classes (.t-cream, styles/base/tokens.css) only set colour variables, which <body> and everything below inherit.
// On a full load the BOOT script in app/(site)/layout.jsx sets it before the first paint; this covers <Link> moves.
export default function HtmlClass({ name }) {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add(name);
    return () => html.classList.remove(name);
  }, [name]);
  return null;
}
