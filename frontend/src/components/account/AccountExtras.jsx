'use client';
// Shared pieces of the account pages: the order tracker, the loading shapes, the leaf drawing on empty pages, and
// the small icon each notification carries.
import { useEffect, useRef, useState } from 'react';
import { dayTime } from '../../features/account/order-status.js';
import { CHECK_SVG } from './AccountIcons.jsx';

// The tracking steps as a line of dots. The line waits (paused at the first step) until the tracker is on screen,
// then draws from the start.
export function StepsOl({ steps, ariaLabel = 'Order progress' }) {
  const cls = steps.length !== 6 ? ` steps-${steps.length}` : '';
  const olRef = useRef(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const el = olRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setLive(true);
      return undefined;
    }
    let timer;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          timer = setTimeout(() => setLive(true), 250);
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer);
    };
  }, []);
  return (
    <ol ref={olRef} className={`ac-track${cls}${live ? ' live' : ''}`} aria-label={ariaLabel}>
      {steps.map((s, idx) => (
        <li
          key={idx}
          className={`${s.done ? 'done' : s.bad ? 'bad' : ''}${s.current ? ' current' : ''}`}
          style={{ '--i': idx }}
        >
          <i aria-hidden="true">{s.done ? CHECK_SVG : s.bad ? '×' : ''}</i>
          <b>{s.label}</b>
          <small>{dayTime(s.at)}</small>
        </li>
      ))}
    </ol>
  );
}

// Grey card shapes with a soft shine, shown while a page's data loads (instead of a "Loading…" line).
// kind: 'orders' (order cards), 'list' (short rows: notifications, addresses), 'detail' (one order)
export function AcSkeleton({ kind = 'list', rows = 3, label = 'Loading…' }) {
  const n = Array.from({ length: rows }, (_, i) => i);
  return (
    <div className={`ac-skel ac-skel-${kind}`} role="status" aria-live="polite">
      <span className="sr">{label}</span>
      {kind === 'detail' ? (
        <>
          <div className="ac-card ac-skel-card">
            <i className="ac-skel-bar w40" />
            <i className="ac-skel-bar w70 tall" />
            <div className="ac-skel-dots">
              {[0, 1, 2, 3, 4, 5].map((d) => <i key={d} />)}
            </div>
          </div>
          <div className="ac-card ac-skel-card">
            <div className="ac-skel-row">
              <i className="ac-skel-img" />
              <div className="ac-skel-lines"><i className="ac-skel-bar w60" /><i className="ac-skel-bar w30" /></div>
            </div>
          </div>
        </>
      ) : (
        n.map((i) => (
          <div className="ac-card ac-skel-card" key={i} style={{ '--d': `${i * 0.12}s` }}>
            {kind === 'orders' && <i className="ac-skel-bar w40" />}
            <div className="ac-skel-row">
              {kind === 'orders' && <i className="ac-skel-img" />}
              <div className="ac-skel-lines">
                <i className="ac-skel-bar w60" />
                <i className="ac-skel-bar w85" />
                {kind === 'list' && <i className="ac-skel-bar w30" />}
              </div>
              {kind === 'orders' && <i className="ac-skel-pill" />}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// The section icons: used in the side menu and each page's header.
const SECTION_ICONS = {
  orders: <><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z" /><path d="M4 7.5 12 12l8-4.5M12 12v9" /></>,
  notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  addresses: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  contact: <><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><path d="M4 14h3v5H5.5A1.5 1.5 0 0 1 4 17.5zM20 14h-3v5h1.5a1.5 1.5 0 0 0 1.5-1.5z" /><path d="M17 19c0 1.1-1.8 2-4 2" /></>,
};
export function AcIcon({ name }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{SECTION_ICONS[name]}</svg>;
}

// The header every account page starts with: its icon, title and one line about it; children go on the right (a button).
export function AcHead({ icon, title, sub, children }) {
  return (
    <div className="ac-ph">
      <span className="ac-ph-ic"><AcIcon name={icon} /></span>
      <div className="ac-ph-copy">
        <h1 className="ac-h">{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </div>
  );
}

// A small drawing of a leafy sprout over a soft round, for pages with nothing on them yet.
export function EmptyArt() {
  return (
    <svg className="ac-empty-art" viewBox="0 0 120 96" aria-hidden="true">
      <ellipse cx="60" cy="84" rx="40" ry="7" className="g" />
      <circle cx="60" cy="48" r="38" className="c" />
      <path className="s" d="M60 82V40" />
      <path className="l1" d="M60 58c-4-14-16-20-30-18 2 14 14 22 30 18z" />
      <path className="l2" d="M60 48c4-16 18-24 34-21-2 16-17 26-34 21z" />
      <path className="l3" d="M60 40c-2-9 2-17 9-22 4 8 1 18-9 22z" />
      <path className="v" d="M60 58 42 46M60 48l20-12" />
    </svg>
  );
}

const N_ICONS = {
  bag: <><path d="M6 8h12l-1 12H7z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></>,
  coin: <><circle cx="12" cy="12" r="8.5" /><path d="M9 8.5h6M9 11.5h6M10.5 8.5c3 0 3 6 0 6l4 3" /></>,
  box: <><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z" /><path d="M4 7.5 12 12l8-4.5M12 12v9" /></>,
  truck: <><path d="M1.5 5h12.5v10.5H1.5z" /><path d="M14 9h4l3.5 3.5v3H14z" /><circle cx="6" cy="17.5" r="2" /><circle cx="17.5" cy="17.5" r="2" /></>,
  tick: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12.3 2.7 2.7L16.2 9.3" /></>,
  cross: <><circle cx="12" cy="12" r="8.5" /><path d="m9 9 6 6M15 9l-6 6" /></>,
  back: <><path d="M9 7 4.5 11.5 9 16" /><path d="M5 11.5h9.5a5 5 0 0 1 0 10H12" /></>,
  alert: <><path d="M12 3.5 2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></>
};
// which icon a notification gets, from its title (backend/src/modules/orders/orders.views.js)
function notifKind(title = '') {
  const t = title.toLowerCase();
  if (t.includes('refund')) return 'coin';
  if (t.includes('cancel')) return 'cross';
  if (t.includes('unsuccessful') || t.includes('issue')) return 'alert';
  if (t.includes('replacement') || t.includes('return')) return 'back';
  if (t.includes('delivered')) return 'tick';
  if (t.includes('shipped') || t.includes('out for delivery')) return 'truck';
  if (t.includes('packed')) return 'box';
  if (t.includes('payment') || t.includes('paid')) return 'coin';
  return 'bag';
}
export function NotifIcon({ title, tone }) {
  const kind = notifKind(title);
  return (
    <span className={`ac-notif-ic ${kind} ${tone || 'ok'}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">{N_ICONS[kind]}</svg>
    </span>
  );
}
