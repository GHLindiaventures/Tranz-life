'use client';
import { useEffect, useRef, useState } from 'react';
import { ScrollTrigger, gsap, hasGsap } from '../../lib/gsap.js';
import { NEEDS } from '../../data/needs.js';
import { PRODUCTS } from '../../data/products.js';
import { STORY } from '../../data/product-story.js';
import { CUTS, SHOTS } from '../../features/products/product-images.js';
import { canBuy, isSoldOut, loadCatalogue, shopProducts } from '../../features/products/catalogue.js';
import { inr, productTitle } from '../../utils/format.js';
import { thumbs } from '../../site/state.js';
import AddToBagButton from '../cart/AddToBagButton.jsx';
import { openLightbox } from '../ui/lightbox-store.js';

const FILTERS = [
  ['all', 'All'],
  ['gummies', 'Gummies'],
  ['rollon', 'Roll-ons'],
  ['inhaler', 'Inhaler'],
  ['liquid', 'Liquid']
];

const FEW_LEFT = 5;

function ProductImage({ product, useCut = false }) {
  const src = (useCut && CUTS[product.id]) || product.image || SHOTS[product.id] || thumbs[product.id];
  if (!src) return <div className="ph" aria-hidden="true" />;
  return (
    <img
      src={src}
      width="960"
      height="960"
      alt={`${product.name}, ${product.size}`}
      loading="lazy"
      decoding="async"
    />
  );
}

function ProductFinder() {
  const [selected, setSelected] = useState(1);
  const matchRef = useRef(null);
  const firstRender = useRef(true);
  const need = NEEDS[selected];
  const product = PRODUCTS[need.p];
  const color = STORY[need.p].c;
  const [, setCatalogueVersion] = useState(0);

  // the live prices and stock have come in
  useEffect(() => {
    const refresh = () => setCatalogueVersion((version) => version + 1);
    document.addEventListener('tl:catalogue', refresh);
    return () => document.removeEventListener('tl:catalogue', refresh);
  }, []);

  useEffect(() => {
    const onSelectNeed = (event) => {
      const index = Number(event.detail?.index);
      if (Number.isInteger(index) && index >= 0 && index < NEEDS.length) setSelected(index);
    };
    window.addEventListener('tl:selectNeed', onSelectNeed);
    return () => window.removeEventListener('tl:selectNeed', onSelectNeed);
  }, []);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!hasGsap || !matchRef.current) return;
    // fromTo with a fixed end: if a quick second tap stops this fade halfway, the next fade still ends
    // fully visible (gsap.from would fade up only to the half-faded value and leave the card washed out)
    const tween = gsap.fromTo(
      matchRef.current.children,
      { opacity: 0, x: -14 },
      { opacity: 1, x: 0, stagger: 0.08, duration: 0.5, ease: 'power3.out', clearProps: 'opacity,transform' }
    );
    return () => tween.kill();
  }, [selected]);

  return (
    <section className="page finder" id="finder" data-theme="cream">
      <div className="band">
        <div className="wrap finder-grid">
          <div>
            <p className="eyebrow reveal">Product finder</p>
            <h2 className="h2 rv-words">
              What does your <span className="lt">day need?</span>
            </h2>
            <div className="needs" id="needs" role="group" aria-label="Choose a need">
              {NEEDS.map((item, index) => {
                const match = PRODUCTS[item.p];
                const on = index === selected;
                return (
                  <div className={`need${on ? ' on' : ''}`} key={item.t}>
                    <button className={`need-pick${on ? ' on' : ''}`} type="button" aria-pressed={on} onClick={() => setSelected(index)}>
                      {item.t}
                      <small>{match.no}</small>
                    </button>
                    {/* phones: the picked line opens into its match (computers show it in .match, at the side) */}
                    <div className="need-more" inert={!on}>
                      <div>
                        <button
                          className="need-img"
                          type="button"
                          aria-label={`View design: ${productTitle(match.name)}`}
                          onClick={(event) => openLightbox(match.id, event.currentTarget)}
                        >
                          <img
                            src={CUTS[match.id] || SHOTS[match.id]}
                            style={match.id === 'gummies' ? { '--lean': '0deg' } : undefined}   /* leaning already in its photo */
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        </button>
                        <h3>{match.short}</h3>
                        <p>{item.short}</p>
                        <div className="need-buy">
                          <span className="price">{inr(match.price)}</span>
                          <AddToBagButton product={match} soldOut={isSoldOut(match.id)} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div ref={matchRef} className="match reveal" id="match" aria-live="polite" style={{ '--c': color }}>
            <div className="m-img">
              <ProductImage product={product} />
            </div>
            <div className="m-body">
              <p className="k">
                Your match · {product.no}
              </p>
              <h3>{productTitle(product.name)}</h3>
              <p className="why">{need.why}</p>
              <div className="row">
                <span className="price">{inr(product.price)}</span>
                <AddToBagButton product={product} />
                <button
                  className="m-view"
                  type="button"
                  onClick={(event) => openLightbox(product.id, event.currentTarget)}
                >
                  View design
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProductCard({ product, index, total, hidden }) {
  const left = canBuy(product.id);
  const soldOut = isSoldOut(product.id);
  const storyIndex = PRODUCTS.indexOf(product);
  const color = (STORY[storyIndex] || STORY[index % STORY.length]).c;

  return (
    <article
      className={`pc${hidden ? ' hide' : ''}${soldOut ? ' is-sold-out' : ''}`}
      id={`product-${product.id}`}
      data-cat={product.cat}
      style={{ '--c': color }}
    >
      <div className="pc-media">
        <ProductImage product={product} useCut />
        <span className="pc-tag">{product.tag}</span>
        {!product.added && (
          <button
            className="pc-view"
            type="button"
            onClick={(event) => openLightbox(product.id, event.currentTarget)}
          >
            View design <i aria-hidden="true">↗</i>
          </button>
        )}
      </div>
      <div className="pc-body">
        <p className="pc-no">
          {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </p>
        <h3>{productTitle(product.name)}</h3>
        <p className="pc-d">{product.desc}</p>
        <div className="pc-foot">
          <span className="pc-price">
            {inr(product.price)}
            <small>{product.size}</small>
          </span>
          {left > 0 && left <= FEW_LEFT && !soldOut && <small className="pc-left">Only {left} left</small>}
          <AddToBagButton product={product} soldOut={soldOut} />
        </div>
      </div>
    </article>
  );
}

function ShopGrid() {
  const [filter, setFilter] = useState('all');
  const [catalogueVersion, setCatalogueVersion] = useState(0);
  const gridRef = useRef(null);
  const previousFilter = useRef(filter);
  const products = shopProducts();

  useEffect(() => {
    const refresh = () => setCatalogueVersion((version) => version + 1);
    document.addEventListener('tl:catalogue', refresh);
    void loadCatalogue();
    return () => document.removeEventListener('tl:catalogue', refresh);
  }, []);

  useEffect(() => {
    const filterChanged = previousFilter.current !== filter;
    previousFilter.current = filter;
    let tween;
    if (hasGsap && gridRef.current) {
      if (filterChanged) {
        const visibleCards = gridRef.current.querySelectorAll('.pc:not(.hide)');
        tween = gsap.fromTo(
          visibleCards,
          { opacity: 0 },
          { opacity: 1, stagger: 0.06, duration: 0.5, ease: 'power2.out' }
        );
      }
    }
    ScrollTrigger?.refresh();
    return () => tween?.kill();
  }, [filter, catalogueVersion]);

  return (
    <>
      <div className="filters reveal" id="filters" role="group" aria-label="Filter products">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            className={filter === value ? 'on' : ''}
            type="button"
            aria-pressed={filter === value}
            data-f={value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid" id="grid" ref={gridRef}>
        {products.map((product, index) => (
          <ProductCard
            key={product.id}
            product={product}
            index={index}
            total={products.length}
            hidden={filter !== 'all' && product.cat !== filter}
          />
        ))}
      </div>
    </>
  );
}

// Product finder and shop are rendered and controlled by React; GSAP remains a focused animation helper.
export default function ShopSection() {
  return (
    <>
      <ProductFinder />

      <section className="page" id="shop" data-theme="cream">
        <div className="band">
          <div className="wrap">
            <div className="shop-head">
              <p className="eyebrow reveal" style={{ justifyContent: 'center' }}>
                The full shelf
              </p>
              <h2 className="h2 rv-words">
                Six products. <span className="lt">One green root.</span>
              </h2>
            </div>
            <ShopGrid />
            <div className="cta reveal">
              <svg viewBox="0 0 1200 500" preserveAspectRatio="none" aria-hidden="true">
                <path d="M-40 420C180 260 420 300 520 400s300 60 380-140 220-260 360-120" />
              </svg>
              <h2>
                <span className="wh">Don&apos;t just wish for it.</span>Live it.
              </h2>
              <p>Pick a product, add it to your bag, and start tomorrow morning.</p>
              <a className="pill" href="#grid">
                <i aria-hidden="true">↗</i>
                <b>Choose your product</b>
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
