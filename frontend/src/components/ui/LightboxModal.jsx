'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PRODUCTS } from '../../data/products.js';
import { DESIGNS } from '../../features/products/product-images.js';
import { state } from '../../site/state.js';
import { createZoomPan, ZOOM_MAX, ZOOM_MIN } from '../../utils/zoom-pan.js';
import {
  closeLightbox,
  getLightboxServerSnapshot,
  getLightboxSnapshot,
  subscribeLightbox
} from './lightbox-store.js';

const CLOSE_MS = 350;
const INITIAL_ZOOM = { zoom: ZOOM_MIN, min: ZOOM_MIN, max: ZOOM_MAX, canIn: true, canOut: false };

// Full-screen packaging design viewer with zoom (- / 100% / +), drag-to-pan, wheel/double-click zoom, and keyboard shortcuts.
export default function LightboxModal() {
  const snap = useSyncExternalStore(subscribeLightbox, getLightboxSnapshot, getLightboxServerSnapshot);

  const [mountHidden, setMountHidden] = useState(true);
  const [openClass, setOpenClass] = useState(false);
  const [zoomInfo, setZoomInfo] = useState(INITIAL_ZOOM);

  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const closeBtnRef = useRef(null);
  const zoomerRef = useRef(null);
  const lastFocusRef = useRef(null);
  const closeTimerRef = useRef(0);
  const raf1Ref = useRef(0);
  const raf2Ref = useRef(0);
  const openRef = useRef(false);

  const product = snap.productId ? PRODUCTS.find((item) => item.id === snap.productId) || null : null;
  const designSrc = snap.productId ? DESIGNS[snap.productId] || '' : '';

  // Attach drag-to-pan + wheel/double-click zoom to stage and img once mounted.
  useEffect(() => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) return undefined;
    const zoomer = createZoomPan({
      stage,
      img,
      wheel: true,
      onChange: (next) => setZoomInfo(next)
    });
    zoomerRef.current = zoomer;
    return () => {
      zoomer.destroy();
      if (zoomerRef.current === zoomer) zoomerRef.current = null;
    };
  }, []);

  const finishClose = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    setOpenClass(false);
    closeLightbox();
    if (state.lenis && !document.documentElement.classList.contains('co-open')) {
      state.lenis.start();
    }
    const back = lastFocusRef.current;
    lastFocusRef.current = null;
    if (back && back.isConnected) back.focus({ preventScroll: true });
    window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setMountHidden(true);
      zoomerRef.current?.reset();
    }, CLOSE_MS);
  }, []);

  // Open / switch design board when store session updates.
  useEffect(() => {
    if (!snap.isOpen || !product || !designSrc) return undefined;
    window.clearTimeout(closeTimerRef.current);
    cancelAnimationFrame(raf1Ref.current);
    cancelAnimationFrame(raf2Ref.current);

    openRef.current = true;
    lastFocusRef.current = snap.trigger || document.activeElement;
    setMountHidden(false);
    zoomerRef.current?.reset();
    state.lenis?.stop();

    raf1Ref.current = requestAnimationFrame(() => {
      raf2Ref.current = requestAnimationFrame(() => {
        setOpenClass(true);
        closeBtnRef.current?.focus({ preventScroll: true });
      });
    });

    return () => {
      cancelAnimationFrame(raf1Ref.current);
      cancelAnimationFrame(raf2Ref.current);
    };
  }, [snap.isOpen, snap.sessionId, snap.trigger, product, designSrc]);

  // If store closes externally (while still mounted), sync closing transition.
  useEffect(() => {
    if (!snap.isOpen && openRef.current) finishClose();
  }, [snap.isOpen, finishClose]);

  useEffect(() => {
    if (mountHidden || !snap.isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishClose();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        zoomerRef.current?.zoomIn();
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        zoomerRef.current?.zoomOut();
      } else if (event.key === '0') {
        event.preventDefault();
        zoomerRef.current?.reset();
      } else if (event.key === 'ArrowLeft') {
        zoomerRef.current?.panBy(60, 0);
      } else if (event.key === 'ArrowRight') {
        zoomerRef.current?.panBy(-60, 0);
      } else if (event.key === 'ArrowUp') {
        zoomerRef.current?.panBy(0, 60);
      } else if (event.key === 'ArrowDown') {
        zoomerRef.current?.panBy(0, -60);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mountHidden, snap.isOpen, finishClose]);

  useEffect(() => {
    return () => {
      window.clearTimeout(closeTimerRef.current);
      cancelAnimationFrame(raf1Ref.current);
      cancelAnimationFrame(raf2Ref.current);
    };
  }, []);

  return (
    <div
      className={`lb${openClass ? ' open' : ''}`}
      id="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Product design"
      hidden={mountHidden}
    >
      <div className="lb-scrim" onClick={finishClose} />
      <figure className="lb-fig">
        <div ref={stageRef} className="lb-stage">
          <img
            ref={imgRef}
            src={designSrc || undefined}
            alt={product ? `${product.name} packaging design` : ''}
            draggable={false}
            onLoad={() => zoomerRef.current?.refresh()}
          />
          <span className="lb-hint" aria-hidden="true">
            Drag to move
          </span>
        </div>
        <figcaption>
          <span className="lb-name">{product ? `${product.no} · ${product.name}` : ''}</span>
          <div className="lb-actions">
            <div className="lb-zoom" role="group" aria-label="Zoom controls">
              <button
                className="lb-zbtn"
                type="button"
                aria-label="Zoom out"
                title="Zoom out (-)"
                disabled={!zoomInfo.canOut}
                onClick={() => zoomerRef.current?.zoomOut()}
              >
                −
              </button>
              <button
                className="lb-zlvl"
                type="button"
                aria-label="Reset zoom"
                title="Reset zoom (0)"
                disabled={!zoomInfo.canOut}
                onClick={() => zoomerRef.current?.reset()}
              >
                {`${Math.round(zoomInfo.zoom * 100)}%`}
              </button>
              <button
                className="lb-zbtn"
                type="button"
                aria-label="Zoom in"
                title="Zoom in (+)"
                disabled={!zoomInfo.canIn}
                onClick={() => zoomerRef.current?.zoomIn()}
              >
                +
              </button>
            </div>
            <button ref={closeBtnRef} className="lb-x" type="button" onClick={finishClose}>
              Close <i aria-hidden="true">×</i>
            </button>
          </div>
        </figcaption>
      </figure>
    </div>
  );
}
