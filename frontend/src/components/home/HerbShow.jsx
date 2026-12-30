'use client';
import { useEffect, useRef, useState } from 'react';
import thumbs from '../../assets/process/herb-thumbs.webp';
import { HERBS } from '../../data/herbs.js';
import { PRODUCTS } from '../../data/products.js';
import { CUTS, SHOTS } from '../../features/products/product-images.js';
import { productPath } from '../../seo/slugs.js';
import { inr } from '../../utils/format.js';
import { reduce } from '../../utils/media.js';

// The herbs on phones and tablets (styles/sections/science.css has the same test; computers use HerbPicker.jsx): round
// photos to pick from, and under them one herb a screen in a row that follows the finger. Everything about a herb is
// next to its photo: what it is, what it gives, and the products it is in.
const SMALL = '(max-width: 980px)';

function Note({ className, label, value, d }) {
  return (
    <p className={`hs-note ${className}`}>
      <span>{label}</span>
      <b>{value}</b>
      <svg viewBox="0 0 60 44" aria-hidden="true"><path d={d} pathLength="1" /></svg>
    </p>
  );
}

export default function HerbShow({ selected, onSelect }) {
  const railRef = useRef(null);
  const rowRef = useRef(null);
  const [moved, setMoved] = useState(false);
  const [, setCatalogueVersion] = useState(0);

  // the live prices have come in (the shop loads them)
  useEffect(() => {
    const refresh = () => setCatalogueVersion((version) => version + 1);
    document.addEventListener('tl:catalogue', refresh);
    return () => document.removeEventListener('tl:catalogue', refresh);
  }, []);

  // the herb nearest the middle is the current one; its photo turns and its name trails a little as they move
  useEffect(() => {
    const row = rowRef.current;
    const slides = [...row.children];
    const photos = slides.map((slide) => slide.querySelector('.hs-photo'));
    const names = slides.map((slide) => slide.querySelector('.hs-name'));
    const query = window.matchMedia(SMALL);
    let frame = 0;
    const place = () => {
      frame = 0;
      const width = row.clientWidth;
      if (!width) return;   // not shown on this screen
      const at = row.scrollLeft / width;
      onSelect(Math.max(0, Math.min(slides.length - 1, Math.round(at))));
      if (reduce) return;
      slides.forEach((slide, index) => {
        const away = Math.max(-1, Math.min(1, index - at));
        const still = Math.abs(away) < 0.004;
        photos[index].style.transform = still ? '' : `translateX(${(away * 60).toFixed(1)}px) rotate(${(away * 24).toFixed(2)}deg) scale(${(1 - Math.abs(away) * 0.22).toFixed(3)})`;
        names[index].style.transform = still ? '' : `translateX(${(away * -70).toFixed(1)}px)`;
      });
    };
    const onScroll = () => {
      if (!query.matches) return;
      setMoved(true);
      frame ||= requestAnimationFrame(place);
    };
    row.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      row.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [onSelect]);

  // a new width (the phone was turned): stay on the same herb
  const current = useRef(selected);
  current.current = selected;
  useEffect(() => {
    const row = rowRef.current;
    let width = row.clientWidth;
    const watch = new ResizeObserver(() => {
      if (row.clientWidth === width) return;
      width = row.clientWidth;
      if (width) row.scrollTo({ left: current.current * width, behavior: 'instant' });
    });
    watch.observe(row);
    return () => watch.disconnect();
  }, []);

  // keep the picked button in the middle of its own row
  useEffect(() => {
    const rail = railRef.current, button = rail.children[selected];
    if (!rail.clientWidth) return;
    rail.scrollTo({ left: button.offsetLeft - (rail.clientWidth - button.offsetWidth) / 2, behavior: reduce ? 'instant' : 'smooth' });
  }, [selected]);

  // next to the current one it glides; further away it goes straight there, not past every herb in between
  const go = (index) => {
    const row = rowRef.current;
    row.scrollTo({ left: index * row.clientWidth, behavior: reduce || Math.abs(index - selected) > 1 ? 'instant' : 'smooth' });
  };

  return (
    <div className="herb-show reveal">
      <div className="hs-rail" ref={railRef} role="group" aria-label="Choose a herb">
        {HERBS.map((herb, index) => (
          <button type="button" className={selected === index ? 'on' : ''} aria-pressed={selected === index} key={herb.id} onClick={() => go(index)}>
            <i style={{ backgroundImage: `url(${thumbs})`, backgroundPosition: `${(index / (HERBS.length - 1)) * 100}% 50%` }} />
            <span>{herb.n}</span>
          </button>
        ))}
      </div>
      <div className="hs-row" ref={rowRef}>
        {HERBS.map((herb, index) => {
          const products = herb.in.map((id) => PRODUCTS.find((product) => product.id === id)).filter(Boolean);
          return (
            <article
              className={`hs-slide${selected === index ? ' on' : ''}${herb.flat ? ' flat' : ''}`}
              style={{ '--herb': `#${herb.color.toString(16).padStart(6, '0')}`, '--wide': herb.wide }}
              aria-label={`${herb.n}, ${index + 1} of ${HERBS.length}`}
              aria-hidden={selected !== index}
              inert={selected !== index}
              key={herb.id}
            >
              <div className="hs-stage">
                <h3 className="hs-name">{herb.n}</h3>
                <div className="hs-photo">
                  <img className={herb.flip ? 'flip' : undefined} src={herb.img} alt={herb.n} loading={moved && Math.abs(index - selected) < 2 ? 'eager' : 'lazy'} decoding="async" draggable="false" />
                </div>
                <Note className="hs-has" label="Naturally has" value={herb.cmp} d="M4 40C22 38 40 26 48 6M48 6l-10 6M48 6l4 11" />
                <Note className="hs-part" label="Part we use" value={herb.part} d="M56 4C38 6 20 18 12 38M12 38l10 -6M12 38l-4 -11" />
              </div>
              <div className="hs-text">
                <h4 className="hs-gives">{herb.gives}</h4>
                <p className="hs-about">{herb.simple}</p>
                <p className="hs-in">You&apos;ll find it in</p>
                <div className={`hs-products${products.length > 2 ? ' many' : ''}`}>
                  {products.map((product) => (
                    <a href={productPath(product.id)} key={product.id}>
                      <img src={CUTS[product.id] || SHOTS[product.id]} alt="" width="40" height="40" loading="lazy" decoding="async" />
                      <span><b>{product.short}</b>{inr(product.price)}</span>
                    </a>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
