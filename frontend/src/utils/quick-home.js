// Marks that navigating back to Home from a subpage should skip Home's intro loader sketch (read by src/site/intro.js).
export function markQuickHome() {
  try {
    sessionStorage.setItem('tl.quickHome', String(Date.now()));
  } catch {}
}

export function onQuickHomeClick(e) {
  const a = e.target?.closest?.('a[href="/"], a[href^="/#"]');
  if (a) markQuickHome();
}
