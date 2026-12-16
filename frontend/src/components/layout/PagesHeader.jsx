'use client';
import { markQuickHome } from '../../utils/quick-home.js';
import BagButton from '../cart/BagButton.jsx';

const NAV_ITEMS = [
  { href: 'index.html#home', label: 'Home', key: 'home', quick: true },
  { href: 'index.html#products', label: 'Products', key: 'products', quick: true },
  { href: 'index.html#benefits', label: 'Benefits', key: 'benefits', quick: true },
  { href: 'index.html#science', label: 'Science', key: 'science', quick: true },
  { href: 'stories.html', label: 'Stories', key: 'stories', quick: false }
];

// Shared top header for subpages (Policies, Sitemap, and Stories).
export default function PagesHeader({ active = '', showBag = false }) {
  return (
    <header className="nav scrolled" id="nav">
      <a className="brand" href="index.html#home" aria-label="TranzLife Biosciences home" onClick={markQuickHome}>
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
        <a className="pill" href="index.html#shop" onClick={markQuickHome}>
          <i aria-hidden="true">↗</i>
          <b>Shop</b>
        </a>
      </div>
    </header>
  );
}
