'use client';
import Link from 'next/link';
import { Fragment, useEffect } from 'react';
import SiteLink from '../ui/SiteLink.jsx';
import { POLICIES } from '../../data/policies.js';
import { markQuickHome } from '../../utils/quick-home.js';
import { ROUTES } from '../../utils/routes.js';

// the page this visitor came from, when it is a page of this site (not this one)
function previousPage() {
  try {
    const ref = document.referrer && new URL(document.referrer);
    if (ref && ref.origin === location.origin && !/^\/policies(\/|$)/.test(ref.pathname)) return ref;
  } catch {}
  return null;
}
const isHome = (url) => url.pathname === '/';

function renderParts(parts) {
  return parts.map((part, idx) => {
    if (typeof part === 'string') return <Fragment key={idx}>{part}</Fragment>;
    if (part.b) return <b key={idx}>{part.b}</b>;
    if (part.a) {
      return (
        <SiteLink key={idx} href={part.href} onClick={part.quick ? markQuickHome : undefined}>
          {part.a}
        </SiteLink>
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

// One policy, at /policies/<key> (terms, shipping, refunds, disclaimer, grievance, privacy).
export default function PoliciesView({ policyKey }) {
  const doc = POLICIES.find((p) => p.key === policyKey) || POLICIES[0];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [doc.key]);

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
          <Link className="pol-back" href={ROUTES.home} id="polBack" onClick={(e) => handleHomeNav(e, true)}>
            <span aria-hidden="true">←</span> Back
          </Link>
          <nav className="pol-crumbs" aria-label="Breadcrumb">
            <Link href={ROUTES.home} onClick={(e) => handleHomeNav(e, false)}>
              Home
            </Link>
            <i>/</i>
            <span aria-current="page" id="polCrumb">
              {doc.title}
            </span>
          </nav>
          <h1 id="polTitle">{doc.title}</h1>
        </div>
      </section>

      <div className="wrap pol-sec">
        <article className="pol-doc" data-key={doc.key} data-title={doc.title}>
          <h2 className="pol-name">{doc.title}</h2>
          {doc.blocks.map((block, i) => (
            <PolicyBlock key={i} block={block} />
          ))}
        </article>
      </div>
    </main>
  );
}
