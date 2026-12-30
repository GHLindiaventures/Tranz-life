'use client';
import { useEffect, useRef, useState } from 'react';
import { HERBS } from '../../data/herbs.js';
import { PRODUCTS } from '../../data/products.js';
import { gsap, hasGsap } from '../../lib/gsap.js';

const PHONE_SHIFT = {
  arrowPart: 'translate(-103 -22)',
  arrowCmp: 'translate(-145 -112)',
  arrowFound: 'translate(-109 15)'
};

function FactIcon({ type }) {
  if (type === 'part') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 20A7 7 0 0 1 4 13C4 8 11 3 11 3s7 5 7 10a7 7 0 0 1-7 7Z" />
        <path d="M11 13a3 3 0 0 0 3-3" />
      </svg>
    );
  }
  if (type === 'compound') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <circle cx="19" cy="6" r="2" />
        <circle cx="5" cy="18" r="2" />
        <path d="M14 10l3.5-2.5M6.5 16.5L10 14" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function HerbSelector({ selected, onSelect }) {
  return (
    <div className="herbs reveal" id="herbs" role="group" aria-label="Botanicals">
      {HERBS.map((item, index) => (
        <button
          className={selected === index ? 'on' : ''}
          data-i={index}
          type="button"
          aria-pressed={selected === index}
          key={item.id}
          onClick={() => onSelect(index)}
        >
          <span className="herb-chip-num">{String(index + 1).padStart(2, '0')}</span>
          <span className="herb-chip-name">{item.n}</span>
        </button>
      ))}
    </div>
  );
}

export function HerbVitrine({ selected }) {
  const [displayed, setDisplayed] = useState(0);
  const [activeFact, setActiveFact] = useState(-1);
  const [phone, setPhone] = useState(false);
  const stageRef = useRef(null);
  const photoRef = useRef(null);
  const selectedRef = useRef(selected);
  const displayedRef = useRef(selected);
  const previousSelection = useRef(selected);
  const herb = HERBS[selected];
  const displayedHerb = HERBS[displayed];
  const notes = herb.notes || {};
  const found = notes.found || (herb.p == null ? 'R&D botanical library' : PRODUCTS[herb.p].name);
  const color = `#${herb.color.toString(16).padStart(6, '0')}`;

  useEffect(() => {
    const query = window.matchMedia('(max-width:640px)');
    const sync = () => setPhone(query.matches);
    sync();
    query.addEventListener?.('change', sync);
    return () => query.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const image = photoRef.current;
    if (selected === selectedRef.current) return undefined;
    selectedRef.current = selected;
    if (!image || !hasGsap) {
      setDisplayed(selected);
      return undefined;
    }

    const tween = gsap.to(image, {
      opacity: 0,
      scale: 0.92,
      y: 10,
      duration: 0.18,
      ease: 'power2.in',
      onComplete: () => setDisplayed(selected)
    });
    return () => tween.kill();
  }, [selected]);

  useEffect(() => {
    const image = photoRef.current;
    if (displayed === displayedRef.current) return undefined;
    displayedRef.current = displayed;
    if (!image || !hasGsap) return undefined;

    const tween = gsap.fromTo(
      image,
      { opacity: 0, scale: 0.92, y: 10 },
      { opacity: 1, scale: 1, y: 0, duration: 0.4, ease: 'power3.out', clearProps: 'transform' }
    );
    return () => tween.kill();
  }, [displayed]);

  useEffect(() => {
    const stage = stageRef.current;
    const image = photoRef.current;
    if (!stage || !image) return undefined;

    let frame = 0;
    let hovered = false;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    const update = () => {
      if (!hovered && Math.abs(currentX) < 0.05 && Math.abs(currentY) < 0.05) {
        image.style.transform = '';
        stage.querySelectorAll('.herb-callout-note').forEach((card) => {
          if (!card.classList.contains('active-focus')) card.style.transform = '';
        });
        frame = 0;
        return;
      }
      currentX += (targetX - currentX) * 0.12;
      currentY += (targetY - currentY) * 0.12;
      image.style.transform = `perspective(900px) rotateX(${currentX}deg) rotateY(${currentY}deg) scale(1.02)`;
      stage.querySelectorAll('.herb-callout-note').forEach((card, index) => {
        if (!card.classList.contains('active-focus')) {
          const factor = index === 1 ? 0.35 : -0.35;
          card.style.transform = `translate3d(${currentY * factor}px, ${-currentX * factor}px, 0)`;
        }
      });
      frame = window.requestAnimationFrame(update);
    };
    const onMove = (event) => {
      hovered = true;
      const rect = stage.getBoundingClientRect();
      targetY = ((event.clientX - rect.left) / rect.width - 0.5) * 16;
      targetX = -((event.clientY - rect.top) / rect.height - 0.5) * 16;
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    const onLeave = () => {
      hovered = false;
      targetX = 0;
      targetY = 0;
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerleave', onLeave);
    return () => {
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerleave', onLeave);
      if (frame) window.cancelAnimationFrame(frame);
      image.style.transform = '';
    };
  }, []);

  useEffect(() => {
    if (selected === previousSelection.current) return;
    previousSelection.current = selected;
    if (!hasGsap) return;
    const stage = stageRef.current;
    if (!stage) return;
    gsap.from(['#sciHerbTitle', '#sciHerbLatin', '#sciHerbIndex'], {
      opacity: 0,
      y: -6,
      duration: 0.3,
      stagger: 0.04,
      ease: 'power2.out'
    });
    // same targets as the original herb picker (the description sits outside the stage)
    gsap.from('#sciHerbDesc, #sciHerbFacts > *', {
      opacity: 0,
      y: 10,
      duration: 0.35,
      stagger: 0.04,
      ease: 'power2.out'
    });
    gsap.fromTo(
      stage.querySelectorAll('.sci-arrow-path'),
      { strokeDasharray: 200, strokeDashoffset: 200 },
      { strokeDashoffset: 0, duration: 0.85, ease: 'power2.out', stagger: 0.08 }
    );
  }, [selected]);

  const facts = [
    { type: 'part', label: 'Part used', value: herb.part, arrow: 'arrowPart', className: 'note-part' },
    { type: 'compound', label: 'Key compound', value: herb.cmp, arrow: 'arrowCmp', className: 'note-cmp' },
    { type: 'found', label: 'Standardized in', value: found, arrow: 'arrowFound', className: 'note-found' }
  ];

  return (
    <>
      <div className="sci-specimen-header">
        <div>
          <span className="sci-specimen-badge" id="sciHerbIndex">SPECIMEN {String(selected + 1).padStart(2, '0')}</span>
          <h3 className="sci-herb-title" id="sciHerbTitle">{herb.n}</h3>
        </div>
        <span className="sci-herb-latin" id="sciHerbLatin">{herb.latin}</span>
      </div>
      <div className="sci-stage" id="sciStage" ref={stageRef}>
        <div
          className="sci-herb-halo"
          id="sciHerbHalo"
          style={{
            background: `radial-gradient(circle, ${color}22 0%, transparent 68%)`,
            transform: activeFact >= 0 ? 'scale(1.18)' : undefined
          }}
        />
        <img
          className="sci-herb-photo"
          id="sciHerbPhoto"
          ref={photoRef}
          src={displayedHerb.img}
          alt={displayedHerb.n}
          loading="lazy"
          decoding="async"
          style={activeFact >= 0 ? { filter: 'drop-shadow(0 26px 48px rgba(28, 48, 20, .24)) scale(1.03)' } : undefined}
        />
        <svg
          className="sci-arrow-overlay"
          id="sciArrowOverlay"
          viewBox={phone ? '0 0 360 420' : '0 0 600 440'}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path className={`sci-arrow-path${activeFact === 0 ? ' highlighted' : ''}`} id="arrowPart" d="M 215 140 C 188 132 162 114 138 90 m 0 0 l 12 3 m -12 -3 l 4 12" transform={phone ? PHONE_SHIFT.arrowPart : undefined} />
          <path className={`sci-arrow-path${activeFact === 1 ? ' highlighted' : ''}`} id="arrowCmp" d="M 395 230 C 418 220 436 206 452 188 m 0 0 l -12 2 m 12 -2 l -4 12" transform={phone ? PHONE_SHIFT.arrowCmp : undefined} />
          <path className={`sci-arrow-path${activeFact === 2 ? ' highlighted' : ''}`} id="arrowFound" d="M 235 285 C 202 300 172 322 145 348 m 0 0 l 4 -12 m -4 12 l 12 -4" transform={phone ? PHONE_SHIFT.arrowFound : undefined} />
        </svg>
        <div className="herb-callouts" id="sciHerbFacts">
          {facts.map((fact, index) => (
            <div
              className={`herb-callout-note ${fact.className}${activeFact === index ? ' active-focus' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={`${fact.label}: ${fact.value}`}
              key={fact.type}
              onPointerEnter={() => setActiveFact(index)}
              onPointerLeave={() => setActiveFact(-1)}
              onFocus={() => setActiveFact(index)}
              onBlur={() => setActiveFact(-1)}
            >
              <div className="herb-fact-head">
                <FactIcon type={fact.type} />
                <span className="herb-fact-label">{fact.label}</span>
              </div>
              <span className="herb-fact-val">{fact.value}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="sci-specimen-dossier" id="herbInfo" aria-live="polite">
        <p className="sci-herb-desc" id="sciHerbDesc">{herb.txt}</p>
      </div>
    </>
  );
}
