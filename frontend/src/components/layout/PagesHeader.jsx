'use client';
import { markQuickHome } from '../../utils/quick-home.js';
import BagButton from '../cart/BagButton.jsx';

const NAV_ITEMS = [
  { href: '/#home', label: 'Home', key: 'home', quick: true },
  { href: '/products', label: 'Products', key: 'products', quick: false },
  { href: '/benefits', label: 'Benefits', key: 'benefits', quick: false },
  { href: '/process', label: 'Process', key: 'process', quick: false },
  { href: '/science', label: 'Science', key: 'science', quick: false },
  { href: '/stories', label: 'Stories', key: 'stories', quick: false },
  { href: '/contact', label: 'Contact', key: 'contact', quick: false }
];

// Shared top header for subpages (Policies, Sitemap, and Stories).
export default function PagesHeader({ active = '', showBag = false }) {
  return (
    <header className="nav scrolled" id="nav">
      <a className="brand" href="/#home" aria-label="TranzLife Biosciences home" onClick={markQuickHome}>
        <span className="logo-em" aria-hidden="true" />
        <span className="logo-word" aria-hidden="true" />
      </a>
      <nav className="nav-pills" aria-label="Main">
        {NAV_ITEMS.map((item) => (
          <a
            key={item.key}
            href={item.href}
            className={active === item.key ? 'on' : undefined}
            onClick={item.quick ? markQuickHome : undefined}
          >
            {item.label}
          </a>
        ))}
      </nav>
      <div className="nav-act">
        {showBag && (
          <BagButton />
        )}
        <a className="pill" href="/#shop" onClick={markQuickHome}>
          <i aria-hidden="true">↗</i>
          <b>Shop</b>
        </a>
      </div>
    </header>
  );
}
