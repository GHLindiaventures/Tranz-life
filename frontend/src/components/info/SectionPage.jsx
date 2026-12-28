// The /about, /benefits, /process, /science and /contact pages (seo/sections.js): the home page's sections as plain,
// server-built pages that search engines can list as sitelinks and AI assistants can read without running scripts.
// The facts come from the same data files the home page draws from, so the two never disagree.
import { BENEFITS } from '../../data/benefits.js';
import { CERTIFICATIONS } from '../../data/certifications.js';
import { HERBS } from '../../data/herbs.js';
import { LAB, LAB_GROUPS } from '../../data/lab.js';
import { NEEDS } from '../../data/needs.js';
import { RX } from '../../data/pipeline.js';
import { DETAILS } from '../../data/product-details.js';
import { PRODUCTS } from '../../data/products.js';
import { createSite } from '../../seo/site.js';
import { productPath } from '../../seo/slugs.js';
import { SECTION_PAGES, sectionPage } from '../../seo/sections.js';
import JsonLd from '../seo/JsonLd.jsx';
import PagesHeader from '../layout/PagesHeader.jsx';
import SiteFooter from '../layout/SiteFooter.jsx';
import ContactSection from '../home/ContactSection.jsx';

const site = createSite();
const SHOP = PRODUCTS.filter(p => DETAILS[p.id]);
const rupees = n => `₹${Number(n).toLocaleString('en-IN')}`;

function Benefits() {
  return SHOP.map((p) => {
    const d = DETAILS[p.id];
    return (
      <article className="info-card" key={p.id} id={p.id}>
        <p className="info-eyebrow">{p.tag}</p>
        <h2><a href={productPath(p.id)}>{p.name}</a></h2>
        <p className="info-tagline">{d.tagline}</p>
        <p>{d.intro?.[0]}</p>
        <h3>{d.highlightsTitle || 'Key benefits'}</h3>
        <ul>{d.highlights.map(([t, x]) => <li key={t}><b>{t}:</b> {x}</li>)}</ul>
        {BENEFITS[p.id] && (<><h3>What goes in</h3><ul className="info-chips">{BENEFITS[p.id].map(x => <li key={x}>{x}</li>)}</ul></>)}
        <p className="info-buy"><a className="info-btn" href={productPath(p.id)}>{p.size} · {rupees(p.price)} · View product</a></p>
      </article>
    );
  });
}

function FinderTable() {
  return (
    <article className="info-card">
      <h2>Find your match</h2>
      <table className="info-table">
        <thead><tr><th>If you want…</th><th>Try</th></tr></thead>
        <tbody>
          {NEEDS.map((n) => {
            const p = PRODUCTS[n.p];
            return <tr key={n.t}><td>{n.t}</td><td><a href={productPath(p.id)}>{p.name}</a></td></tr>;
          })}
        </tbody>
      </table>
    </article>
  );
}

function Process() {
  return (
    <ol className="info-steps">
      {RX.map((r, i) => (
        <li className="info-card" key={r.t}>
          <p className="info-eyebrow">Stage {i + 1} · {r.a} → {r.p}</p>
          <h2>{r.t}</h2>
          <p>{r.d}</p>
          <ul className="info-chips">{r.s.map(x => <li key={x}>{x}</li>)}</ul>
        </li>
      ))}
    </ol>
  );
}

function Science() {
  return (
    <div className="info-grid">
      {HERBS.map(h => (
        <article className="info-card" key={h.id} id={h.id}>
          <p className="info-eyebrow">{h.part} · {h.cmp}</p>
          <h2>{h.n} <i>({h.latin})</i></h2>
          <p className="info-tagline">{h.motto}</p>
          <p>{h.txt}</p>
          <p className="info-small">Found in: {h.notes.found}</p>
        </article>
      ))}
    </div>
  );
}

function About() {
  return (
    <>
      <article className="info-card">
        <h2>Who we are</h2>
        <p>{site.name} ({site.legalName}) is a wellness company based in Chennai, Tamil Nadu. {site.description}</p>
        <p>We bring together traditional Ayurvedic botanicals and modern formulation science: plants from traceable farm lots, gentle
          extraction, measured doses and batch testing. Our products are wellness products, not medicines, and we keep our words to what
          they are designed to support.</p>
        <p>Read how we make them on <a href="/process">our process</a>, the plants behind them on <a href="/science">the science</a>, and
          what each one is for on <a href="/benefits">benefits</a>.</p>
      </article>
      <article className="info-card">
        <h2>Our products</h2>
        <ul>{SHOP.map(p => <li key={p.id}><a href={productPath(p.id)}>{p.name}</a>: {p.tag}, {p.size}, {rupees(p.price)}</li>)}</ul>
      </article>
      <article className="info-card">
        <h2>Registrations &amp; certifications</h2>
        <ul>{Object.values(CERTIFICATIONS).map(c => <li key={c.id}><b>{c.no.replace(/^\d+\s*·\s*/, '')}</b>: {c.code}. {c.summary}</li>)}</ul>
      </article>
      <article className="info-card">
        <h2>Research &amp; development</h2>
        <p>What is growing in the TranzLife lab:</p>
        {LAB_GROUPS.map(g => (
          <div key={g.id}>
            <h3>{g.title}</h3>
            <ul>{LAB.filter(x => x.g === g.id).map(x => <li key={x.n}>{x.n}: {x.st}, expected {x.eta}</li>)}</ul>
          </div>
        ))}
      </article>
    </>
  );
}

function Contact() {
  return (
    <article className="info-card">
      <h2>Reach us</h2>
      <address className="info-address">
        <b>{site.name}</b><br />
        {site.address.streetAddress},<br />
        {site.address.addressLocality}, {site.address.addressRegion} {site.address.postalCode}, India<br />
        Email: <a href={`mailto:${site.email}`}>{site.email}</a><br />
        Phone / WhatsApp: <a href={`tel:${site.phone.replace(/\s/g, '')}`}>{site.phone}</a>
      </address>
      <p>Follow us: {site.sameAs.map((u, i) => (
        <span key={u}>{i ? ' · ' : ''}<a href={u} target="_blank" rel="noopener noreferrer">{new URL(u).hostname.replace(/^www\./, '')}</a></span>
      ))}</p>
      <p className="info-small">Orders, delivery and refunds: see our <a href="/policies#shipping">shipping</a> and <a href="/policies#refunds">refund</a> policies.</p>
    </article>
  );
}

const BODIES = { about: About, benefits: () => <><Benefits /><FinderTable /></>, process: Process, science: Science, contact: Contact };

export default function SectionPage({ which }) {
  const sec = sectionPage(which);
  const Body = BODIES[which];
  return (
    <>
      <JsonLd file={`${which}.html`} />
      <PagesHeader active={which} showBag />
      <main className="info-main" id={`page-${which}`}>
        <header className="info-hero">
          <div className="wrap">
            <nav className="pol-crumbs" aria-label="Breadcrumb"><a href="/">Home</a><i>/</i><span aria-current="page">{sec.label}</span></nav>
            <h1>{sec.h1}</h1>
            <p>{sec.lead}</p>
          </div>
        </header>
        {which === 'contact' && <ContactSection />}
        <section className="wrap info-body">
          <Body />
          <article className="info-card">
            <h2>Frequently asked questions</h2>
            {sec.faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
          </article>
          <nav className="info-more" aria-label="More about TranzLife">
            {SECTION_PAGES.filter(p => p.key !== which).map(p => <a key={p.key} href={p.path}>{p.label}</a>)}
            <a href="/products">Products</a><a href="/stories">Stories</a>
          </nav>
          <p className="info-small">{site.disclaimer}</p>
        </section>
      </main>
      <SiteFooter copyright="© 2026 TranzLife Biosciences" />
    </>
  );
}
