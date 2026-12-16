'use client';
import { Fragment, useEffect, useState } from 'react';
import { POLICIES } from '../../data/policies.js';
import { onPageLoad } from '../../utils/on-load.js';
import { markQuickHome } from '../../utils/quick-home.js';

// the page this visitor came from, when it is a page of this site (not this one)
function previousPage() {
  try {
    const ref = document.referrer && new URL(document.referrer);
    if (ref && ref.origin === location.origin && !/\/policies(\.html)?$/.test(ref.pathname)) return ref;
  } catch {}
  return null;
}
const isHome = (url) => /\/(index\.html)?$/.test(url.pathname);

function resolvePolicy(hash) {
  const key = (hash || '').replace(/^#/, '');
  return POLICIES.find((p) => p.key === key) || POLICIES[0];
}

function renderParts(parts) {
  return parts.map((part, idx) => {
    if (typeof part === 'string') return <Fragment key={idx}>{part}</Fragment>;
    if (part.b) return <b key={idx}>{part.b}</b>;
    if (part.a) {
      return (
        <a key={idx} href={part.href} onClick={part.quick ? markQuickHome : undefined}>
          {part.a}
        </a>
      );
    }
    return null;
  });
}

function PolicyBlock({ block }) {
  if (block.t === 'h3') return <h3>{block.text}</h3>;
  if (block.t === 'h4') return <h4>{block.text}</h4>;
  if (block.t === 'p') return <p>{block.parts ? renderParts(block.parts) : block.text}</p>;
  if (block.t === 'sign') return <p className="pol-sign">{block.text}</p>;
  if (block.t === 'ul') {
    return (
      <ul>
        {block.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    );
  }
  if (block.t === 'ol') {
    return (
      <ol>
        {block.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ol>
    );
  }
  if (block.t === 'address') {
    return (
      <address className="pol-contact">
        {block.lines.map((line, i) => (
          <Fragment key={i}>
            {renderParts(line)}
            {i < block.lines.length - 1 && <br />}
          </Fragment>
        ))}
      </address>
    );
  }
  return null;
}

// Interactive single-policy view (#terms, #shipping, #refunds, #disclaimer, #grievance, #privacy).
// Keeps all six articles in static HTML for SEO/no-JS, then filters by hash via hidden + .pol-js once mounted.
export default function PoliciesView() {
  const [activeKey, setActiveKey] = useState(null);
  const activeDoc = activeKey ? POLICIES.find((p) => p.key === activeKey) || POLICIES[0] : null;
  const heading = activeDoc ? activeDoc.title : 'Policies';

  useEffect(() => {
    document.documentElement.classList.add('pol-js');
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

    const show = () => {
      const doc = resolvePolicy(location.hash);
      setActiveKey(doc.key);
      document.title = `${doc.title} | TranzLife Biosciences`;
      window.scrollTo(0, 0);
    };

    window.addEventListener('hashchange', show);
    show();
    const scrollTop = () => window.scrollTo(0, 0);
    onPageLoad(scrollTop, { once: true });

    return () => {
      window.removeEventListener('hashchange', show);
      window.removeEventListener('load', scrollTop);
      document.documentElement.classList.remove('pol-js');
    };
  }, []);

  const handleHomeNav = (e, isBackBtn) => {
    markQuickHome();
    // Back: return to whichever page of the site the visitor came from. Home: go back only when that page was Home.
    const prev = previousPage();
    if (prev && (isBackBtn || isHome(prev)) && history.length > 1) {
      e.preventDefault();
      history.back();
    }
  };

  return (
    <main className="pol-main">
      <section className="pol-hero">
        <div className="wrap">
          <a className="pol-back" href="index.html" id="polBack" onClick={(e) => handleHomeNav(e, true)}>
            <span aria-hidden="true">←</span> Back
          </a>
          <nav className="pol-crumbs" aria-label="Breadcrumb">
            <a href="index.html" onClick={(e) => handleHomeNav(e, false)}>
              Home
            </a>
            <i>/</i>
            <span aria-current="page" id="polCrumb">
              {heading}
            </span>
          </nav>
          <h1 id="polTitle">{heading}</h1>
        </div>
      </section>

      <div className="wrap pol-sec">
        {POLICIES.map((doc) => (
          <article
            key={doc.key}
            className="pol-doc"
            data-key={doc.key}
            data-title={doc.title}
            hidden={activeKey !== null ? doc.key !== activeKey : false}
          >
            <h2 className="pol-name">{doc.title}</h2>
            {doc.blocks.map((block, i) => (
              <PolicyBlock key={i} block={block} />
            ))}
          </article>
        ))}
      </div>
    </main>
  );
}
