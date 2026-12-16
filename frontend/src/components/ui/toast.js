// Small status message at the bottom of the screen (promoted into the top layer when open over modal dialogs).
const EMPTY_TOAST = { text: '', seq: 0 };

let seq = 0;
let snapshot = EMPTY_TOAST;
let hostCount = 0;
const listeners = new Set();

function emit(next) {
  snapshot = next;
  listeners.forEach((fn) => fn());
}

/** Displays a toast notification via the mounted ToastHost component (or #toast element if legacy DOM). */
export function toast(msg) {
  const next = { text: String(msg ?? ''), seq: ++seq };
  if (hostCount > 0) {
    emit(next);
    return;
  }
  const t = typeof document !== 'undefined' ? document.getElementById('toast') : null;
  if (!t) return;
  clearTimeout(toast._t);
  clearTimeout(toast._hide);
  if ('popover' in t && !t.hasAttribute('popover')) t.setAttribute('popover', 'manual');
  t.textContent = next.text;
  if (typeof t.showPopover === 'function') {
    try {
      if (t.matches(':popover-open')) t.hidePopover();
      t.showPopover();
    } catch {}
    void t.offsetWidth;
  }
  t.classList.add('show');
  toast._t = setTimeout(() => {
    t.classList.remove('show');
    if (typeof t.hidePopover === 'function') {
      toast._hide = setTimeout(() => {
        if (!t.classList.contains('show') && t.matches(':popover-open')) {
          try {
            t.hidePopover();
          } catch {}
        }
      }, 520);
    }
  }, 2400);
}

export function registerToastHost() {
  hostCount++;
  return () => {
    hostCount = Math.max(0, hostCount - 1);
  };
}

export function subscribeToast(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getToastSnapshot() {
  return snapshot;
}

export function getToastServerSnapshot() {
  return EMPTY_TOAST;
}
