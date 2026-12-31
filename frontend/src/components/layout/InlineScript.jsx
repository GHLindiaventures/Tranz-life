'use client';

// A small script that has to run while the page is still being read, before the first paint. The server sends it as a
// normal script. When React draws it again in the browser it is plain text: it has already run, and React warns about
// script tags it cannot run.
export default function InlineScript({ html }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
