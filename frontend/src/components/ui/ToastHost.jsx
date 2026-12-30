'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  getToastServerSnapshot,
  getToastSnapshot,
  registerToastHost,
  subscribeToast
} from './toast.js';

// Global bottom toast bar supporting native top-layer popover promotion over open dialogs.
export default function ToastHost() {
  const snap = useSyncExternalStore(subscribeToast, getToastSnapshot, getToastServerSnapshot);
  const [shown, setShown] = useState(false);
  const ref = useRef(null);
  const timersRef = useRef({ t: 0, hide: 0 });

  useEffect(() => registerToastHost(), []);

  useEffect(() => {
    const el = ref.current;
    if (!el || snap.seq === 0) return;

    clearTimeout(timersRef.current.t);
    clearTimeout(timersRef.current.hide);

    if ('popover' in el && !el.hasAttribute('popover')) {
      el.setAttribute('popover', 'manual');
    }
    if (typeof el.showPopover === 'function') {
      try {
        if (el.matches(':popover-open')) el.hidePopover();
        el.showPopover();
      } catch {}
      void el.offsetWidth;
    }

    setShown(true);
    timersRef.current.t = setTimeout(() => {
      setShown(false);
      if (typeof el.hidePopover === 'function') {
        timersRef.current.hide = setTimeout(() => {
          if (!el.classList.contains('show') && el.matches(':popover-open')) {
            try {
              el.hidePopover();
            } catch {}
          }
        }, 520);
      }
    }, 2400);

    return () => {
      clearTimeout(timersRef.current.t);
      clearTimeout(timersRef.current.hide);
    };
  }, [snap.seq]);

  return (
    <div ref={ref} className={`toast${shown ? ' show' : ''}`} id="toast" role="status">
      {snap.text}
    </div>
  );
}
