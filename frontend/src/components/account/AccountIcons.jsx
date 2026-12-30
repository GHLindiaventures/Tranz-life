import { thumbs } from '../../site/state.js';
import { orderStage } from '../../features/account/order-status.js';
import { SHOTS } from '../../features/products/product-images.js';

export const SEARCH_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.8-3.8" />
  </svg>
);

export const CHECK_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m5 12 4.5 4.5L19 7" />
  </svg>
);

export const RETURN_CHECK_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const COPY_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const COPY_SM_SVG = (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </svg>
);

export const TRUCK_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M1 3h14v13H1z" />
    <path d="M15 8h4l3 3v5h-7z" />
    <circle cx="5.5" cy="18.5" r="2.5" />
    <circle cx="17.5" cy="18.5" r="2.5" />
  </svg>
);

export const PIN_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 21s-6-5.4-6-10a6 6 0 1 1 12 0c0 4.6-6 10-6 10Z" />
    <circle cx="12" cy="11" r="2.2" />
  </svg>
);

export const CARD_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <path d="M2 10h20" />
  </svg>
);

export const RETURN_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

export const HELP_SVG = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4" />
    <path d="M12 17.5h.01" />
  </svg>
);

export const STAR_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9Z" />
  </svg>
);

export const CHEVRON_RIGHT_SVG = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

const assetSrc = (v) => (typeof v === 'string' ? v : v?.src || '');

export function ProductThumb({ id }) {
  const src = thumbs[id] || assetSrc(SHOTS[id]);
  return src ? <img src={src} alt="" width={64} height={64} loading="lazy" /> : <span className="ac-noimg" />;
}

export function OrderChip({ order }) {
  const s = orderStage(order);
  return (
    <span className={`ac-chip ${s.tone}`}>
      <i aria-hidden="true" />
      {s.label}
    </span>
  );
}

export function OrderStatusPill({ order }) {
  const s = orderStage(order);
  return (
    <span className={`ac-status-pill ${s.tone}`}>
      {s.tone === 'done' ? CHECK_SVG : <i aria-hidden="true" />}
      {s.label}
    </span>
  );
}
