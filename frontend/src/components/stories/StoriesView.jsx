'use client';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { PRODUCTS } from '../../data/products.js';
import { thumbs } from '../../site/state.js';
import { findProduct, isSoldOut, loadCatalogue } from '../../features/products/catalogue.js';
import { CUTS, SHOTS } from '../../features/products/product-images.js';
import { markQuickHome } from '../../utils/quick-home.js';
import AddToBagButton from '../cart/AddToBagButton.jsx';
import StoryBody from './StoryBody.jsx';

const API = (process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
const PER_PAGE = 6;

const slugify = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const fmtDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

const metaLine = (s, withDate = false) =>
  `${s.category} · ${s.minutes} min read${withDate ? ` · ${fmtDate(s.date)}` : ''}`;

const altOf = (s) => s.coverAlt || s.title;

const fromApi = (s) => ({
  ...s,
  slug: s.id,
  cover: s.imageVersion ? `${API}/stories/${encodeURIComponent(s.id)}/image?v=${s.imageVersion}` : s.coverUrl
});

const photoUrl = (id) => `${API}/stories/photos/${encodeURIComponent(id)}`;

const assetUrl = (img) => (typeof img === 'string' ? img : img?.src || '');

async function getJson(path) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${API}${path}`, { cache: 'no-cache', signal: ctrl.signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function ArrowIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function Breadcrumbs({ items }) {
  return (
    <nav className="bl-crumbs" aria-label="Breadcrumb">
      {items.map(([label, href], i) => (
        <Fragment key={`${label}:${i}`}>
          {href ? (
            <a href={href} onClick={href.startsWith('index.html') ? markQuickHome : undefined}>
              {label}
            </a>
          ) : (
            <span aria-current="page">{label}</span>
          )}
          {i < items.length - 1 && <i>/</i>}
        </Fragment>
      ))}
    </nav>
  );
}

function StoryCard({ story }) {
  return (
    <a className="bl-card" href={`#${story.slug}`}>
      <span className="bl-card-img">
        <img src={story.cover} alt={altOf(story)} loading="lazy" decoding="async" />
      </span>
      <span className="bl-meta">{metaLine(story)}</span>
      <h3>{story.title}</h3>
      <p>{story.excerpt}</p>
      <span className="bl-date">{fmtDate(story.date)}</span>
    </a>
  );
}

let bagBooted = false;

// Dual-view TranzLife wellness journal (#cat-... filtered list + #<slug> full article + bag sidebar).
export default function StoriesView() {
  const [stories, setStories] = useState(null);
  const [activeStory, setActiveStory] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [view, setView] = useState({ cat: 'all', page: 1 });
  const [, setCatTick] = useState(0);

  const storiesRef = useRef(null);
  const fullCacheRef = useRef(new Map());
  const routingTurnRef = useRef(0);
  const secRef = useRef(null);

  const route = useCallback(async () => {
    const turn = ++routingTurnRef.current;
    const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
    const c = /^cat-(.+)$/.exec(slug);

    try {
      let list = storiesRef.current;
      if (!list) {
        if (!API) throw new Error('no backend');
        const data = await getJson('/stories');
        list = (data?.stories || []).map(fromApi);
        storiesRef.current = list;
      }

      let s = null;
      if (slug && !c && list.some((x) => x.slug === slug)) {
        if (fullCacheRef.current.has(slug)) {
          s = fullCacheRef.current.get(slug);
        } else {
          const data = await getJson(`/stories/${encodeURIComponent(slug)}`);
          s = data ? fromApi(data) : null;
          if (s) fullCacheRef.current.set(slug, s);
        }
      }

      if (turn !== routingTurnRef.current) return;

      setStories(list);
      setHasError(false);
      if (s) {
        setActiveStory(s);
        document.title = `${s.title} | TranzLife Stories`;
      } else {
        setActiveStory(null);
        setView({ cat: c ? c[1] : 'all', page: 1 });
        document.title = 'Stories | TranzLife Biosciences';
      }
      window.scrollTo(0, 0);
    } catch {
      if (turn !== routingTurnRef.current) return;
      setHasError(true);
      setActiveStory(null);
      document.title = 'Stories | TranzLife Biosciences';
      window.scrollTo(0, 0);
    }
  }, []);

  useEffect(() => {
    const onCatalogue = () => setCatTick((n) => n + 1);
    window.addEventListener('hashchange', route);
    document.addEventListener('tl:catalogue', onCatalogue);
    route();

    let active = true;
    import('../../features/cart/cart.js')
      .then(({ initCart, renderCart }) => {
        if (!active) return;
        if (!bagBooted) {
          bagBooted = true;
          Object.assign(thumbs, SHOTS);
          initCart();
        }
        renderCart();
        loadCatalogue().then((changed) => {
          if (active && changed) renderCart();
        });
      })
      .catch((err) => console.warn('Bag unavailable:', err));

    return () => {
      active = false;
      window.removeEventListener('hashchange', route);
      document.removeEventListener('tl:catalogue', onCatalogue);
    };
  }, [route]);

  if (hasError) {
    return (
      <main className="st-main" id="stories" aria-live="polite">
        <section className="bl-hero">
          <div className="wrap">
            <Breadcrumbs items={[['Home', 'index.html'], ['Stories']]} />
            <h1>Stories</h1>
            <p>Stories could not be loaded right now. Please check your connection and try again.</p>
          </div>
        </section>
        <section className="wrap bl-sec">
          <button type="button" className="pill bl-retry" onClick={route}>
            <b>Try again</b>
          </button>
        </section>
      </main>
    );
  }

  if (!stories) {
    return <main className="st-main" id="stories" aria-live="polite" />;
  }

  if (activeStory) {
    const s = activeStory;
    const key = s.productId;
    const prod = key && (findProduct(key) || PRODUCTS.find((p) => p.id === key));
    const prodImg = key && (assetUrl(CUTS[key]) || thumbs[key]);
    const more = stories
      .filter((x) => x.slug !== s.slug)
      .sort((a, b) => Number(b.category === s.category) - Number(a.category === s.category))
      .slice(0, 3);

    return (
      <main className="st-main" id="stories" aria-live="polite">
        <article>
          <header className="wrap bl-head">
            <Breadcrumbs items={[['Home', 'index.html'], ['Stories', 'stories.html'], [s.category]]} />
            <p className="bl-meta">{metaLine(s, true)}</p>
            <h1>{s.title}</h1>
            <p className="bl-lead">{s.excerpt}</p>
          </header>

          <div className="wrap">
            <div className="bl-hero-img">
              <img src={s.cover} alt={altOf(s)} decoding="async" />
            </div>
          </div>

          <div className="wrap bl-layout">
            <StoryBody body={s.body} photoUrl={photoUrl} />
            <aside className="bl-aside">
              <a className="bl-aside-card" href={`#cat-${slugify(s.category)}`}>
                <small>Full guide</small>
                <strong>{s.category}</strong>
                <span className="bl-link">
                  Read guide <ArrowIcon />
                </span>
              </a>
              {prod && (
                <article className="bl-prod">
                  <div className="bl-prod-img">{prodImg && <img src={prodImg} alt={prod.name} loading="lazy" />}</div>
                  <div className="bl-prod-body">
                    <p className="bl-prod-fmt">
                      {prod.tag} · {prod.size}
                    </p>
                    <h3>{prod.name}</h3>
                    <p className="bl-prod-price">₹{prod.price}</p>
                    <AddToBagButton
                      key={prod.id}
                      product={prod}
                      soldOut={isSoldOut(prod.id)}
                      className="bl-prod-btn"
                    />
                  </div>
                </article>
              )}
            </aside>
          </div>

          {more.length > 0 && (
            <section className="bl-more">
              <div className="wrap">
                <div className="bl-more-head">
                  <div>
                    <p className="bl-eyebrow">Keep reading</p>
                    <h2>More stories</h2>
                  </div>
                  <a className="bl-link" href="stories.html">
                    All stories <ArrowIcon />
                  </a>
                </div>
                <div className="bl-grid">
                  {more.map((item) => (
                    <StoryCard key={item.slug} story={item} />
                  ))}
                </div>
              </div>
            </section>
          )}
        </article>
      </main>
    );
  }

  const cats = [...new Set(stories.map((s) => s.category))];
  const list = stories.filter((s) => view.cat === 'all' || slugify(s.category) === view.cat);
  const [feature, ...rest] = list;
  const pages = Math.max(1, Math.ceil(rest.length / PER_PAGE));
  const currentPage = Math.min(Math.max(1, view.page), pages);
  const shown = rest.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  const selectPage = (n) => {
    setView((prev) => ({ ...prev, page: n }));
    secRef.current?.scrollIntoView();
  };

  return (
    <main className="st-main" id="stories" aria-live="polite">
      <section className="bl-hero">
        <div className="wrap">
          <Breadcrumbs items={[['Home', 'index.html'], ['Stories']]} />
          <h1>Stories</h1>
          <p>
            Our wellness journal: practical, easy-to-read guides on how your body works and the small habits that help
            it.
          </p>
        </div>
      </section>

      <section className="wrap bl-sec" ref={secRef}>
        <div className="bl-tabs" role="tablist">
          {[['all', 'All'], ...cats.map((c) => [slugify(c), c])].map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              className={view.cat === k ? 'is-active' : undefined}
              aria-selected={view.cat === k}
              onClick={() => setView({ cat: k, page: 1 })}
            >
              {label}
            </button>
          ))}
        </div>

        {feature && currentPage === 1 && (
          <a className="bl-feature" href={`#${feature.slug}`}>
            <span className="bl-feature-img">
              <img src={feature.cover} alt={altOf(feature)} decoding="async" />
            </span>
            <span className="bl-feature-body">
              <span className="bl-meta">{metaLine(feature)}</span>
              <h2>{feature.title}</h2>
              <p>{feature.excerpt}</p>
              <span className="bl-link">
                Read article <ArrowIcon />
              </span>
            </span>
          </a>
        )}

        {list.length === 0 && <p className="bl-none">New stories are on their way. Please check back soon.</p>}

        <div className="bl-grid">
          {shown.map((s) => (
            <StoryCard key={s.slug} story={s} />
          ))}
        </div>

        {pages > 1 && (
          <nav className="bl-pages" aria-label="Story pages">
            {currentPage <= 1 ? (
              <span className="bl-pg off">← Previous</span>
            ) : (
              <button type="button" className="bl-pg" onClick={() => selectPage(currentPage - 1)}>
                ← Previous
              </button>
            )}
            {Array.from({ length: pages }, (_, idx) => {
              const p = idx + 1;
              const on = p === currentPage;
              return (
                <button
                  key={p}
                  type="button"
                  className={on ? 'bl-pg on' : 'bl-pg'}
                  aria-current={on ? 'page' : undefined}
                  onClick={() => selectPage(p)}
                >
                  {p}
                </button>
              );
            })}
            {currentPage >= pages ? (
              <span className="bl-pg off">Next →</span>
            ) : (
              <button type="button" className="bl-pg" onClick={() => selectPage(currentPage + 1)}>
                Next →
              </button>
            )}
          </nav>
        )}
      </section>
    </main>
  );
}
