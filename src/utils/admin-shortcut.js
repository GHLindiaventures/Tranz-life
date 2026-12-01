// Global shortcut for fast admin access from anywhere on the live website:
// Press Ctrl+Shift+A (or Cmd+Shift+A on Mac) to jump directly to the TranzLife Admin panel.
export function initAdminShortcut() {
  if (typeof window === 'undefined') return;
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
      e.preventDefault();
      window.location.href = '/admin';
    }
  });
}
