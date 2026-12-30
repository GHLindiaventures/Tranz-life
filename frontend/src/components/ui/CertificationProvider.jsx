'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CERTIFICATIONS } from '../../data/certifications.js';
import { gsap, hasGsap } from '../../lib/gsap.js';
import { state } from '../../site/state.js';
import { reduce } from '../../utils/media.js';

const CertificationContext = createContext(null);

export function useCertificationViewer() {
  const openCertification = useContext(CertificationContext);
  if (!openCertification) throw new Error('BadgeList must be rendered inside CertificationProvider.');
  return openCertification;
}

function CertificationViewer({ activeId, onClose, trigger, returnFocus }) {
  const modalRef = useRef(null);
  const closeRef = useRef(null);
  const viewRef = useRef(null);
  const closeActionRef = useRef(() => {});
  const [zoomed, setZoomed] = useState(false);
  const cert = activeId ? CERTIFICATIONS[activeId] : null;

  const clipOf = (element, fallback) => {
    const rect = element?.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (rect && rect.width > 0 && rect.bottom > 0 && rect.top < height) {
      return `inset(${rect.top.toFixed(0)}px ${(width - rect.right).toFixed(0)}px ${(height - rect.bottom).toFixed(0)}px ${rect.left.toFixed(0)}px round 24px)`;
    }
    return fallback;
  };

  useEffect(() => {
    if (!cert) return undefined;
    const modal = modalRef.current;
    if (!modal) return undefined;
    document.documentElement.classList.add('cv-lock');
    state.lenis?.stop();
    setZoomed(false);
    if (viewRef.current) viewRef.current.scrollTop = 0;
    if (hasGsap && !reduce) {
      gsap.killTweensOf(modal);
      gsap.fromTo(
        modal,
        { clipPath: clipOf(trigger, 'inset(8% 8% 8% 8% round 30px)') },
        { clipPath: 'inset(0px 0px 0px 0px round 0px)', duration: 0.72, ease: 'power3.inOut', clearProps: 'clipPath' }
      );
      const content = ['.cv-top', '.cv-info > *', '.cv-frame'].flatMap((selector) => [...modal.querySelectorAll(selector)]);
      gsap.fromTo(
        content,
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.46, delay: 0.22, stagger: 0.035, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    }
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.documentElement.classList.remove('cv-lock');
      if (state.lenis && !document.documentElement.classList.contains('ab-lock')) state.lenis.start();
    };
  }, [cert, trigger]);

  useEffect(() => {
    if (!cert) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeActionRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [cert, onClose]);

  const close = () => {
    if (!cert) return;
    const modal = modalRef.current;
    const finish = () => {
      setZoomed(false);
      if (modal) modal.style.clipPath = '';
      onClose();
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
    if (hasGsap && !reduce && modal) {
      gsap.killTweensOf(modal);
      gsap.to(modal, {
        clipPath: clipOf(trigger, 'inset(50% 50% 50% 50% round 30px)'),
        duration: 0.55,
        ease: 'power3.inOut',
        onComplete: finish
      });
    } else {
      finish();
    }
  };
  closeActionRef.current = close;

  return (
    <div
      ref={modalRef}
      className={`cv${zoomed ? ' is-zoomed' : ''}`}
      id="certModal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cvHeadline"
      hidden={!cert}
    >
      <div className="cv-bg" aria-hidden="true" />
      <div className="cv-ring" aria-hidden="true" />
      <header className="cv-top">
        <p className="cv-eye">
          <span>{cert?.topTag}</span>
          <span className="cv-code"><b>{cert?.code}</b></span>
        </p>
        <div className="cv-bar" aria-hidden="true"><i /></div>
        <button ref={closeRef} className="ab-x cv-x" type="button" onClick={close}>
          Close <i aria-hidden="true">×</i>
        </button>
      </header>
      <div ref={viewRef} className="cv-view" id="cvView" data-lenis-prevent>
        <div className="cv-grid">
          <div className="cv-info">
            <p className="ab-no">{cert?.no}</p>
            <h2 className="ab-h cv-h" id="cvHeadline">
              {cert?.headline} <span className="lt">{cert?.headlineLt}</span>
            </h2>
            <p className="ab-p cv-p">{cert?.summary}</p>
            <ul className="ab-list cv-facts">
              {cert?.facts.map((fact) => (
                <li key={fact.label}>
                  <b>{fact.value}</b>
                  <span>{fact.label}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="cv-doc">
            <button
              type="button"
              className={`cv-frame${cert?.landscape ? ' is-landscape' : ''}`}
              aria-label={zoomed ? 'Fit certificate image to screen' : 'Zoom certificate image'}
              onClick={() => {
                setZoomed((value) => !value);
                if (viewRef.current) viewRef.current.scrollTop = 0;
              }}
            >
              {cert && <img src={cert.img} alt={cert.alt} loading="eager" decoding="async" />}
              <span className="cv-zoom-tip">{zoomed ? 'Click to fit screen' : 'Click to zoom'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CertificationProvider({ children }) {
  const [activeId, setActiveId] = useState(null);
  const lastFocusRef = useRef(null);
  const triggerRef = useRef(null);
  const openCertification = useCallback((id, trigger) => {
    if (!CERTIFICATIONS[id]) return;
    lastFocusRef.current = document.activeElement;
    triggerRef.current = trigger;
    setActiveId(id);
  }, []);
  const closeCertification = useCallback(() => {
    setActiveId(null);
    triggerRef.current = null;
    lastFocusRef.current = null;
  }, []);

  return (
    <CertificationContext.Provider value={openCertification}>
      {children}
      <CertificationViewer
        activeId={activeId}
        trigger={triggerRef.current}
        returnFocus={lastFocusRef.current}
        onClose={closeCertification}
      />
    </CertificationContext.Provider>
  );
}
