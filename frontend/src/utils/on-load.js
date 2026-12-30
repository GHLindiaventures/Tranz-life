// Runs fn once the page has fully loaded. Under Next.js the page's scripts can start after the window 'load' event
// has already fired, so a plain addEventListener('load') would never run: call fn on the next frame instead.
export function onPageLoad(fn, opts){
  if (document.readyState === 'complete') requestAnimationFrame(() => fn());
  else window.addEventListener('load', fn, opts);
}
