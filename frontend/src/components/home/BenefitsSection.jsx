'use client';
import { useEffect, useRef, useState } from 'react';
import { BENEFITS } from '../../data/benefits.js';
import { DETAILS } from '../../data/product-details.js';
import { PRODUCTS } from '../../data/products.js';
import { CUTS, SHOTS } from '../../features/products/product-images.js';
import { isSoldOut } from '../../features/products/catalogue.js';
import { productPath } from '../../seo/slugs.js';
import { state } from '../../site/state.js';
import { gsap } from '../../lib/gsap.js';
import { inr, productTitle } from '../../utils/format.js';
import { reduce } from '../../utils/media.js';
import AddToBagButton from '../cart/AddToBagButton.jsx';

const pad = (value) => String(value).padStart(2, '0');

// phones and tablets (styles/sections/benefits.css has the same test): the products stand side by side in a row that
// follows the finger; on computers they share one spot and fly in
const ROW_LAYOUT = '(max-width: 980px), (orientation: portrait) and (max-width: 1366px)';

export default function BenefitsSection() {
  const [selected, setSelected] = useState(0);
  const stageRef = useRef(null);
  const previous = useRef(-1);
  const timeline = useRef(null);
  const [row, setRow] = useState(false);
  const [, setCatalogueVersion] = useState(0);
  const count = PRODUCTS.length;
  const product = PRODUCTS[selected];

  // the live prices and stock have come in (the shop below loads them)
  useEffect(() => {
    const refresh = () => setCatalogueVersion((version) => version + 1);
    document.addEventListener('tl:catalogue', refresh);
    return () => document.removeEventListener('tl:catalogue', refresh);
  }, []);

  useEffect(() => {
    const query = window.matchMedia(ROW_LAYOUT);
    const update = () => setRow(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // the row: the product nearest the middle is the current one, and each product leans and trails a little as it moves
  useEffect(() => {
    const stage = stageRef.current;
    if (!row || !stage) return undefined;
    const items = [...stage.querySelectorAll('.bi')];
    const images = items.map((item) => item.querySelector('.bi-img img'));
    let frame = 0;
    const place = () => {
      frame = 0;
      const step = items[1].offsetLeft - items[0].offsetLeft;
      const at = stage.scrollLeft / step;
      setSelected(Math.max(0, Math.min(items.length - 1, Math.round(at))));
      if (reduce) return;
      images.forEach((image, index) => {
        const away = Math.max(-1, Math.min(1, index - at));
        image.style.transform = Math.abs(away) < 0.005 ? '' : `translateX(${(away * 46).toFixed(1)}px) rotate(${(away * 16).toFixed(2)}deg)`;
      });
    };
    const onScroll = () => { frame ||= requestAnimationFrame(place); };
    stage.scrollLeft = (items[1].offsetLeft - items[0].offsetLeft) * (state.benefitIdx || 0);
    place();
    stage.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      stage.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      images.forEach((image) => { image.style.transform = ''; });
      stage.scrollLeft = 0;
    };
  }, [row]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    const items = [...stage.querySelectorAll('.bi')];
    if (row) {   // nothing flies here: take off what the computer layout may have set
      if (previous.current !== -1) gsap.set(items, { clearProps: 'all' });
      previous.current = -1;
      state.benefitIdx = selected;
      return undefined;
    }
    const flyer = stage.querySelector('.ben-flyer');
    const flyerImg = flyer.querySelector('.bf-img');
    const flyerShadow = flyer.querySelector('.bf-shadow');
    const next = items[selected];
    const previousIndex = previous.current;
    const outgoing = previousIndex >= 0 ? items[previousIndex] : null;
    previous.current = selected;
    state.benefitIdx = selected;

    if (timeline.current) {
      timeline.current.kill();
      timeline.current = null;
    }
    gsap.set(flyer, { autoAlpha: 0, visibility: 'hidden' });
    document.documentElement.classList.remove('ben-flying');

    items.forEach((item, index) => {
      if (index !== selected) {
        gsap.set(item, { autoAlpha: 0 });
        const image = item.querySelector('.bi-img img');
        if (image) gsap.set(image, { clearProps: 'transform' });
      }
    });

    if (previousIndex < 0 || previousIndex === selected || reduce) {
      gsap.set(next, { autoAlpha: 1, scale: 1, filter: 'none' });
      gsap.set(
        [
          next.querySelector('.bi-img'),
          next.querySelector('.bi-tag'),
          next.querySelector('.bi-name'),
          next.querySelector('.th'),
          ...next.querySelectorAll('.tbl-rows .tr'),
          next.querySelector('.bi-next'),
          next.querySelector('.bi-buy')
        ],
        { clearProps: 'all' }
      );
      const nextImage = next.querySelector('.bi-img img');
      if (nextImage) gsap.set(nextImage, { autoAlpha: 1, clearProps: 'transform' });
      return undefined;
    }

    const width = stage.clientWidth || window.innerWidth;
    const mobile = width < 760;
    const gap = Math.min(width * (mobile ? 0.19 : 0.16), mobile ? 120 : 270);
    const column = mobile ? (selected < 3 ? selected - 1 : selected - 3 - 0.5) : selected - 2;
    const xLineupScreen = width * 0.5 + column * (mobile ? width * 0.3 : gap);
    const stageRect = stage.getBoundingClientRect();
    const slot = next.querySelector('.bi-img');
    const slotRect = slot?.getBoundingClientRect();
    const xTarget = slotRect ? slotRect.left - stageRect.left + slotRect.width / 2 : width * 0.25;
    const yTarget = slotRect ? slotRect.top - stageRect.top + slotRect.height / 2 : 200;
    const xStart = xLineupScreen - stageRect.left;
    const yStart = -Math.max(160, stageRect.top + 100);
    const slotHeight = slotRect?.height || 360;
    const productHeight = Math.min(slotHeight * 0.86, 340);
    const productWidth = Math.min(slotRect ? slotRect.width * 0.86 : 280, 280);
    const dx = xStart - xTarget;
    const rotationStart = Math.max(-14, Math.min(14, -(dx / width) * 24));

    document.documentElement.classList.add('ben-flying');
    const nextImage = next.querySelector('.bi-img img');
    const previousImage = outgoing?.querySelector('.bi-img img');
    const nextBody = [
      next.querySelector('.bi-tag'),
      next.querySelector('.bi-name'),
      next.querySelector('.th'),
      ...next.querySelectorAll('.tbl-rows .tr'),
      next.querySelector('.bi-next'),
      next.querySelector('.bi-buy')
    ];
    const nextCaption = next.querySelector('.bs-cap');
    const currentTimeline = gsap.timeline({
      onComplete: () => {
        if (timeline.current !== currentTimeline) return;
        timeline.current = null;
        gsap.set(flyer, { autoAlpha: 0, visibility: 'hidden' });
        if (nextImage) gsap.set(nextImage, { autoAlpha: 1 });
        document.documentElement.classList.remove('ben-flying');
        document.documentElement.classList.add('ben-docked');
      }
    });
    timeline.current = currentTimeline;

    if (outgoing) {
      const previousBody = [
        outgoing.querySelector('.bi-tag'),
        outgoing.querySelector('.bi-name'),
        ...outgoing.querySelectorAll('.tbl-rows .tr'),
        outgoing.querySelector('.bi-next'),
        outgoing.querySelector('.bi-buy')
      ];
      currentTimeline
        .to(previousImage, { y: 65, scale: 0.94, autoAlpha: 0, duration: 0.35, ease: 'power2.in' }, 0)
        .to(previousBody, { autoAlpha: 0, y: -8, duration: 0.22, stagger: 0.012, ease: 'power2.in' }, 0)
        .set(outgoing, { autoAlpha: 0 });
    }

    currentTimeline
      .set(next, { autoAlpha: 1, scale: 1, filter: 'none' }, 0.08)
      .set(nextImage, { autoAlpha: 0 }, 0.08)
      .set(nextBody, { autoAlpha: 0, y: 16 }, 0.08);
    if (nextCaption) currentTimeline.set(nextCaption, { autoAlpha: 0, y: 12 }, 0.08);

    flyerImg.src = CUTS[product.id] || SHOTS[product.id];
    flyer.style.width = `${productWidth.toFixed(0)}px`;
    flyer.style.height = `${productHeight.toFixed(0)}px`;
    currentTimeline.set(
      flyer,
      {
        x: xStart,
        y: yStart,
        scale: 0.56,
        rotation: rotationStart,
        autoAlpha: 0,
        visibility: 'visible'
      },
      0.06
    );
    currentTimeline
      .to(flyer, { y: yTarget, duration: 0.82, ease: 'power3.out' }, 0.08)
      .to(flyer, { x: xTarget, duration: 0.82, ease: 'power2.out' }, 0.08)
      .to(flyer, { scale: 1, duration: 0.82, ease: 'power2.out' }, 0.08)
      .to(flyer, { rotation: 0, duration: 0.82, ease: 'power2.out' }, 0.08)
      .to(flyer, { autoAlpha: 1, duration: 0.2, ease: 'power1.out' }, 0.08);
    if (flyerShadow) {
      currentTimeline.fromTo(flyerShadow, { opacity: 0 }, { opacity: 0.65, duration: 0.45, ease: 'power2.out' }, 0.38);
    }
    currentTimeline.to(flyer, { y: yTarget - 4, scale: 1.02, duration: 0.12, ease: 'power1.out', yoyo: true, repeat: 1 }, 0.82);
    if (nextCaption) currentTimeline.to(nextCaption, { autoAlpha: 1, y: 0, duration: 0.36, ease: 'power2.out' }, 0.42);
    currentTimeline.to(
      nextBody,
      { autoAlpha: 1, y: 0, duration: 0.42, stagger: 0.035, ease: 'power3.out', clearProps: 'transform' },
      0.42
    );

    return () => {
      currentTimeline.kill();
      if (timeline.current === currentTimeline) timeline.current = null;
      gsap.set(flyer, { autoAlpha: 0, visibility: 'hidden' });
      document.documentElement.classList.remove('ben-flying');
    };
  }, [product, selected, row]);

  const change = (amount) => {
    const to = (selected + amount + count) % count;
    if (!row) { setSelected(to); return; }
    const stage = stageRef.current, items = stage.querySelectorAll('.bi');   // the row's own scrolling picks the product
    stage.scrollTo({ left: to * (items[1].offsetLeft - items[0].offsetLeft), behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <section className="page benefits" id="benefits" data-theme="cream">
      <div className="band">
        <div className="wrap ben-head">
          <h2 className="h2 rv-words">
            <span className="lt">More of what matters.</span> See the difference.
          </h2>
          <div className="ben-ctrl">
            <p className="ben-count" aria-hidden="true">
              <b id="benNow">{pad(selected + 1)}</b> / <span id="benAll">{pad(count)}</span>
            </p>
            <button className="ben-arrow" type="button" aria-label="Previous product" onClick={() => change(-1)}>
              ←
            </button>
            <button className="ben-arrow" type="button" aria-label="Next product" onClick={() => change(1)}>
              →
            </button>
          </div>
        </div>
        <div className="wrap">
          <div
            className="ben-stage"
            id="benStage"
            ref={stageRef}
            role="region"
            aria-label="Product benefits. Click the product, or use the arrows, to see the next one."
            tabIndex={0}
            onClick={() => { if (!row) change(1); }}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;   // a key pressed on a button inside
              if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                event.preventDefault();
                change(event.key === 'ArrowRight' ? 1 : -1);
              } else if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                change(1);
              }
            }}
          >
            {PRODUCTS.map((item, index) => {
              const highlights = DETAILS[item.id]?.highlights || [];
              const benefits = BENEFITS[item.id] || [];
              const image = CUTS[item.id] || SHOTS[item.id];

              return (
                <article
                  className={`bi${selected === index ? ' on' : ''}`}
                  key={item.id}
                  aria-label={`${item.name}, ${index + 1} of ${count}`}
                  aria-hidden={selected !== index}
                  inert={selected !== index}
                >
                  <figure className="bi-img">
                    <img
                      src={image}
                      alt={item.name}
                      width="960"
                      height="960"
                      loading="lazy"
                      decoding="async"
                      draggable="false"
                    />
                    <figcaption className="bs-cap">
                      <span>{item.no} / {pad(count)}</span>
                      {item.short}
                    </figcaption>
                  </figure>
                  <div className="bi-body">
                    <div className="bi-top">
                      <p className="bi-tag">{item.tag}<span className="bi-size"> · {item.size}</span></p>
                      <h3 className="bi-name">{productTitle(item.name)}</h3>
                      {highlights.length > 0 && (
                        <ul className="bi-hl" aria-label="Key benefits">
                          {highlights.slice(0, 3).map(([title]) => <li key={title}>{title}</li>)}
                        </ul>
                      )}
                    </div>
                    <div className="tbl" role="table" aria-label={`What goes into ${item.name}`}>
                      <div className="tr th" role="row">
                        <span className="td" role="columnheader">What goes in</span>
                        <span className="td" role="columnheader"><span className="brandmark">TranzLife</span></span>
                        <span className="td" role="columnheader">Typical brand</span>
                      </div>
                      <div className="tbl-rows" role="rowgroup">
                        {benefits.map((benefit) => (
                          <div className="tr" role="row" key={benefit}>
                            <span className="td" role="cell">{benefit}</span>
                            <span className="td" role="cell"><span className="ok" aria-label="Yes">✓</span></span>
                            <span className="td" role="cell"><span className="no" aria-label="Not always">–</span></span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="bi-buy" onClick={(event) => event.stopPropagation()}>
                      <span className="bi-price">{inr(item.price)}<small>{item.size}</small></span>
                      <AddToBagButton product={item} soldOut={isSoldOut(item.id)} />
                      <a href={productPath(item.id)}>Full details</a>
                    </div>
                    <p className="bi-next" aria-hidden="true">
                      Next: {PRODUCTS[(index + 1) % count].short} <i>→</i>
                    </p>
                  </div>
                </article>
              );
            })}
            <div className="ben-flyer" aria-hidden="true">
              <img className="bf-img" alt="" decoding="async" />
              <i className="bf-shadow" aria-hidden="true" />
            </div>
          </div>
          <p className="tbl-note">“Typical” varies by brand; a dash means not always stated.</p>
        </div>
      </div>
    </section>
  );
}
