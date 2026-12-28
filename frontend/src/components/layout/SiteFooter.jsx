'use client';
import SiteLink from '../ui/SiteLink.jsx';
import BadgeList from '../ui/BadgeList.jsx';
import { markQuickHome } from '../../utils/quick-home.js';

function getFooterColumns(isHome) {
  const sec = (hash) => (isHome ? hash : `/${hash}`);
  return [
    {
      title: 'Shop',
      links: [
        { href: sec('#shop'), label: 'All products', quick: !isHome },
        { href: '/products', label: 'Product details' },
        { href: sec('#finder'), label: 'Product finder', quick: !isHome },
        { href: sec('#products'), label: 'Products', quick: !isHome }
      ]
    },
    {
      title: 'Customer policy',
      links: [
        { href: '/policies/terms', label: 'Terms & Conditions' },
        { href: '/policies/privacy', label: 'Privacy Policy' },
        { href: '/policies/shipping', label: 'Shipping & Delivery' },
        { href: '/policies/refunds', label: 'Cancellation & Refunds' },
        { href: '/policies/disclaimer', label: 'Health Disclaimer' },
        { href: '/policies/grievance', label: 'Contact & Grievance' },
        { href: '/sitemap', label: 'Sitemap' }
      ]
    },
    {
      title: 'Company',
      links: [
        { href: '/about', label: 'About TranzLife' },
        { href: '/benefits', label: 'Benefits' },
        { href: '/process', label: 'Our process' },
        { href: '/science', label: 'Science' },
        { href: '/stories', label: 'Stories' }
      ]
    },
    {
      title: 'Help',
      links: [
        { href: '/contact', label: 'Contact' },
        { href: sec('#contact'), label: 'Retail partners', quick: !isHome },
        { href: sec('#contact'), label: 'Corporate gifting', quick: !isHome }
      ]
    }
  ];
}

function SocialIcons() {
  return (
    <ul className="f-social">
      <li>
        <a
          href="https://www.linkedin.com/company/tranzlife-biosciences/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="TranzLife on LinkedIn (opens in a new tab)"
          title="LinkedIn"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M5.6 3.5a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2zM3.8 9.2h3.6v11.3H3.8zm5.8 0h3.45v1.55h.05c.48-.9 1.65-1.85 3.4-1.85 3.64 0 4.3 2.4 4.3 5.5v6.1h-3.6v-5.4c0-1.3-.02-2.95-1.8-2.95-1.8 0-2.08 1.4-2.08 2.86v5.5H9.6z" />
          </svg>
        </a>
      </li>
      <li>
        <a
          href="https://www.facebook.com/share/19LNLf1ZV4/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="TranzLife on Facebook (opens in a new tab)"
          title="Facebook"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M13.4 21.5v-8.2h2.75l.42-3.2H13.4V8.06c0-.93.26-1.56 1.59-1.56h1.7V3.64a22.6 22.6 0 0 0-2.47-.13c-2.45 0-4.12 1.5-4.12 4.24v2.36H7.33v3.2h2.77v8.2z" />
          </svg>
        </a>
      </li>
      <li>
        <a
          href="https://www.instagram.com/tranzlife.official/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="TranzLife on Instagram (opens in a new tab)"
          title="Instagram"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
          </svg>
        </a>
      </li>
      <li>
        <a
          href="https://www.youtube.com/@tranzlifeofficial"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="TranzLife on YouTube (opens in a new tab)"
          title="YouTube"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              fillRule="evenodd"
              d="M6.2 5h11.6A4.2 4.2 0 0 1 22 9.2v5.6a4.2 4.2 0 0 1-4.2 4.2H6.2A4.2 4.2 0 0 1 2 14.8V9.2A4.2 4.2 0 0 1 6.2 5zM10 8.9v6.2l5.4-3.1z"
            />
          </svg>
        </a>
      </li>
      <li>
        <a
          href="https://wa.me/919150394443"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with TranzLife on WhatsApp (opens in a new tab)"
          title="WhatsApp"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          >
            <path d="M3.5 20.5l1.4-4.3A8.4 8.4 0 1 1 8.1 19.6z" />
            <path
              fill="currentColor"
              stroke="none"
              d="M9.2 7.6c-.2-.5-.4-.5-.6-.5h-.5c-.2 0-.5.1-.7.3-.3.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.9 4.5 3.9 2.2.9 2.7.7 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.5-.3l-1.7-.8c-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.3-.1-1.1-.4-2-1.3-.8-.7-1.3-1.5-1.4-1.8-.2-.3 0-.4.1-.5l.4-.4c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5z"
            />
          </svg>
        </a>
      </li>
    </ul>
  );
}

// Shared TranzLife footer across Home and subpages (preserves layout, links, icons, registered office, and home badges).
export default function SiteFooter({
  isHome = false,
  showBadges = false,
  copyright = '© 2026 TranzLife Biosciences. All Rights Reserved.'
}) {
  const columns = getFooterColumns(isHome);
  const shopAllHref = isHome ? '#shop' : '/#shop';

  return (
    <footer>
      <div className="wrap">
        <div className="f-brand">
          <span className="logo-em" aria-hidden="true" />
          <span className="logo-word light" role="img" aria-label="TranzLife Biosciences" />
          <p className="hand">Innovating life beyond limits</p>
        </div>
        <p className="f-big">
          Live naturally.<span>Live healthier.</span>
        </p>
        <div className="f-row">
          <div>
            <SiteLink className="pill" href={shopAllHref} onClick={!isHome ? markQuickHome : undefined}>
              <i aria-hidden="true">↗</i>
              <b>Shop all products</b>
            </SiteLink>
          </div>
          {columns.map((col) => (
            <div className="f-col" key={col.title}>
              <h4>{col.title}</h4>
              {col.links.map((item) => (
                <SiteLink
                  key={`${col.title}:${item.label}`}
                  href={item.href}
                  onClick={item.quick ? markQuickHome : undefined}
                >
                  {item.label}
                </SiteLink>
              ))}
            </div>
          ))}
          <div className="f-col f-last">
            <div>
              <h4>Follow us</h4>
              <SocialIcons />
            </div>
            <div>
              <h4 className="f-addr-h">Registered office</h4>
              <address className="f-addr">
                TRANZ LIFE BIO SCIENCES PVT LTD<br />
                6, Flat 2D, 2nd Floor, Desk No 31,<br />
                Queenscourt, Montieth Road,<br />
                Egmore, Chennai - 600 008<br />
                <span className="f-addr-mail">
                  Email: <a href="mailto:info@tranzlife.in">info@tranzlife.in</a>
                </span>
              </address>
            </div>
          </div>
        </div>
        <div className="f-bot">
          {showBadges && <BadgeList className="f-badges" />}
          <span>{copyright}</span>
        </div>
      </div>
    </footer>
  );
}
