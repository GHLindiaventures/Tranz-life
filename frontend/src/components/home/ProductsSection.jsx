'use client';
import { Fragment, useState } from 'react';
import BenefitsSection from './BenefitsSection.jsx';
import ProductStoryIcon from './ProductStoryIcon.jsx';
import { PRODUCTS } from '../../data/products.js';
import { STORY } from '../../data/product-story.js';
import { CUTS } from '../../features/products/product-images.js';
import { reduce } from '../../utils/media.js';

const TITLE_LINES = ['Nature, just the way you need it.', 'Which one is yours?'];
const TITLE_WORD_COUNT = TITLE_LINES.reduce((total, line) => total + line.split(/\s+/).length, 0);

function scrollToShop() {
  document.querySelector('#shop')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
}

function StoryTitle() {
  let wordIndex = 0;
  const middle = (TITLE_WORD_COUNT - 1) / 2;

  return TITLE_LINES.map((line, lineIndex) => (
    <span className={lineIndex === 1 ? 'l2' : undefined} data-split="" key={line}>
      {line.split(/\s+/).map((word, index, words) => {
        const indexForWord = wordIndex++;
        // the space sits outside the inline-block word: a trailing space inside one is dropped, which ran the words together
        return (
          <Fragment key={`${lineIndex}:${word}`}>
            <span className="w" style={{ '--i': indexForWord, '--dx': `${((middle - indexForWord) * 42).toFixed(0)}%` }}>
              {word}
            </span>
            {index < words.length - 1 ? ' ' : ''}
          </Fragment>
        );
      })}
    </span>
  ));
}

export default function ProductsSection() {
  const [hoveredIndex, setHoveredIndex] = useState(-1);

  return (
    <>
      <section className="page story" id="products" data-theme="cream">
        <div className="seq" id="seq">
          <div className="seq-pin" id="seqPin">
            <h2 className="sr">Six TranzLife products</h2>
            <svg className="seq-arcs" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <path d="M-80 760C120 560 420 520 560 640s40 320-160 300S120 700 380 520 980 300 1180 420s320 300 380 120" />
              <path d="M1520 180C1300 60 980 120 900 300s120 380 300 320 140-300-120-360S520 360 300 300-60 80-100 240" />
              <path d="M-60 300C200 120 560 140 700 330s-60 420-300 360-200-320 80-420 640-60 820 160 160 340 260 260" />
            </svg>
            <div className="seq-cards" id="seqCards">
              {STORY.map((story, index) => {
                const product = PRODUCTS[index];
                return (
                  <article
                    className={`sc ${index % 2 ? 'sc-r' : 'sc-l'}`}
                    data-id={product.id}
                    key={product.id}
                    style={{ '--c': story.c }}
                    role="link"
                    tabIndex={0}
                    aria-label={`View ${product.name} 3D showcase`}
                    onClick={scrollToShop}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        scrollToShop();
                      }
                    }}
                  >
                    <span className="sc-st"><ProductStoryIcon name={story.ic} /></span>
                    <p className="sc-k">{product.no} · {product.name}</p>
                    <h3><span>{story.t[0]}</span><span>{story.t[1]}</span></h3>
                    {story.flag && <p className="sc-flag">{story.flag}</p>}
                    <p className="sc-d"><ProductStoryIcon name="spark" className="sc-i" />{story.d}</p>
                  </article>
                );
              })}
            </div>
            <div className="seq-prods" id="seqProds" aria-hidden="true">
              {PRODUCTS.map((product, index) => (
                <img
                  className={`sp${hoveredIndex === index ? ' is-hovered' : ''}`}
                  src={CUTS[product.id]}
                  alt={product.name}
                  data-id={product.id}
                  data-idx={index}
                  loading="lazy"
                  decoding="async"
                  fetchPriority="low"
                  key={product.id}
                  onClick={scrollToShop}
                  onPointerEnter={() => setHoveredIndex(index)}
                  onPointerLeave={() => setHoveredIndex(-1)}
                />
              ))}
            </div>
            <div className="seq-notes" id="seqNotes" aria-hidden="true">
              {STORY.map((story, index) => (
                <p className={`sn ${index % 2 ? 'sn-l' : 'sn-r'}`} key={story.note}>
                  {story.note}
                  <svg viewBox="0 0 120 60" aria-hidden="true">
                    <path d={index % 2 ? 'M110 8C80 10 50 24 30 48m0 0l2-14m-2 14l13-5' : 'M10 8c30 2 60 16 80 40m0 0l-2-14m2 14l-13-5'} />
                  </svg>
                </p>
              ))}
            </div>
            <div className="seq-final" id="seqFinal">
              <h2 className="seq-title" id="seqTitle"><StoryTitle /></h2>
              <div className="seq-labels" id="seqLabels" aria-hidden="true">
                {PRODUCTS.map((product, index) => (
                  <span
                    className={`sl${hoveredIndex === index ? ' is-hovered' : ''}`}
                    data-id={product.id}
                    data-idx={index}
                    key={product.id}
                    onPointerEnter={() => setHoveredIndex(index)}
                    onPointerLeave={() => setHoveredIndex(-1)}
                  >
                    {product.short}
                  </span>
                ))}
              </div>
              <a className="pill seq-cta" href="#shop">
                <i aria-hidden="true">↗</i>
                <b>Shop the products</b>
              </a>
            </div>
          </div>
        </div>
      </section>

      <BenefitsSection />
    </>
  );
}
