'use client';
import SiteLink from '../ui/SiteLink.jsx';
import { useEffect, useState } from 'react';
import { NEEDS } from '../../data/needs.js';
import { PRODUCTS } from '../../data/products.js';
import { loadCatalogue, shopProducts } from '../../features/products/catalogue.js';
import { markQuickHome } from '../../utils/quick-home.js';
import { productPath, storiesPath, storyPath } from '../../seo/slugs.js';

const API = (process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
const slugify = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// Matches the home shop's filter order; "other" collects any extra admin-added categories.
const PRODUCT_TYPES = [
  ['gummies', 'Wellness Gummies'],
  ['rollon', 'Wellness Roll-Ons'],
  ['inhaler', 'Aromatherapy Inhalers'],
  ['liquid', 'Herbal Wellness Liquids'],
  ['other', 'Other products']
];

const KNOWN_TYPES = new Set(PRODUCT_TYPES.map(([k]) => k));

function buildShopColumns(products) {
  return PRODUCT_TYPES.map(([key, label]) => ({
    key,
    label,
    href: key === 'other' ? '' : `/#shop-${key}`,
    quick: key !== 'other',
    items: products
      .filter((p) => (KNOWN_TYPES.has(p.cat) ? p.cat : 'other') === key)
      .map((p) => ({ href: productPath(p.id), label: p.name }))
  })).filter((col) => col.items.length > 0);
}

const STATIC_LINK_GROUPS = [
  {
    id: 'smAboutTitle',
    title: 'About TranzLife',
    href: '/#home',
    quick: true,
    links: [
      { href: '/#insider', label: 'Why TranzLife', quick: true },
      { href: '/#benefits', label: 'Benefits', quick: true },
      { href: '/#process', label: 'Product Innovation Pipeline', quick: true },
      { href: '/#science', label: 'Science Behind Our Products', quick: true },
      { href: '/#lab', label: 'Research & Development (R&D)', quick: true }
    ]
  },
  {
    id: 'smHelpTitle',
    title: 'Help & Customer Support',
    href: '/#contact',
    quick: true,
    links: [
      { href: '/#contact-product', label: 'Product questions', quick: true },
      { href: '/#contact-retail', label: 'Retail & Distribution Partners', quick: true },
      { href: '/#contact-corporate', label: 'Corporate Wellness Enquiries', quick: true },
      { href: '/#contact-press', label: 'Press', quick: true }
    ]
  },
  {
    id: 'smAccountTitle',
    title: 'My Account',
    note: '(log in required)',
    href: '/account',
    links: [
      { href: '/account/orders', label: 'My Orders' },
      { href: '/account/notifications', label: 'Notifications' },
      { href: '/account/profile', label: 'My Profile' },
      { href: '/account/addresses', label: 'Saved addresses' }
    ]
  },
  {
    id: 'smPolicyTitle',
    title: 'Policies & Legal',
    href: '/policies',
    links: [
      { href: '/policies/terms', label: 'Terms & Conditions' },
      { href: '/policies/privacy', label: 'Privacy Policy' },
      { href: '/policies/shipping', label: 'Shipping & Delivery' },
      { href: '/policies/refunds', label: 'Cancellation & Refunds' },
      { href: '/policies/disclaimer', label: 'Product & Health Disclaimer' },
      { href: '/policies/grievance', label: 'Contact & Grievance Redressal' }
    ]
  }
];

function SitemapColumn({ col }) {
  return (
    <div className="sm-col">
      <h3>
        {col.href ? (
          <SiteLink href={col.href} onClick={col.quick ? markQuickHome : undefined}>
            {col.label}
          </SiteLink>
        ) : (
          col.label
        )}
      </h3>
      <ul>
        {col.items.map((item) => (
          <li key={item.href + item.label}>
            <SiteLink href={item.href} onClick={item.quick ? markQuickHome : undefined}>
              {item.label}
            </SiteLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Interactive category directory mapped to Home sections, live product catalogue, published stories, account, and policies.
export default function SitemapView() {
  const [shopCols, setShopCols] = useState(() => buildShopColumns(shopProducts()));
  const [storyCols, setStoryCols] = useState([]);

  const healthLinks = NEEDS.filter((n) => PRODUCTS[n.p]).map((n) => ({
    href: `/#finder-${PRODUCTS[n.p].id}`,
    label: n.t,
    quick: true
  }));

  useEffect(() => {
    let active = true;

    loadCatalogue().then((changed) => {
      if (active && changed) setShopCols(buildShopColumns(shopProducts()));
    });

    if (API) {
      fetch(`${API}/stories`, { cache: 'no-cache' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data?.stories) return;
          const byCat = new Map();
          for (const s of data.stories) {
            if (!byCat.has(s.category)) byCat.set(s.category, []);
            byCat.get(s.category).push(s);
          }
          setStoryCols(
            [...byCat].map(([cat, list]) => ({
              key: cat,
              label: cat,
              href: storiesPath(slugify(cat)),
              quick: false,
              items: list.map((s) => ({ href: storyPath(s.id), label: s.title, quick: false }))
            }))
          );
        })
        .catch(() => {
          /* heading still links to the Stories page */
        });
    }

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="pol-main sm-main">
      <h1 className="sr">Sitemap</h1>
      <div className="wrap pol-sec">
        <div className="sm-doc">
          <section className="sm-group" aria-labelledby="smShopTitle">
            <h2 id="smShopTitle">
              <SiteLink href="/#shop" onClick={markQuickHome}>
                Shop
              </SiteLink>
            </h2>
            <div className="sm-cols" id="smShop">
              {shopCols.map((col) => (
                <SitemapColumn key={col.key} col={col} />
              ))}
            </div>
          </section>

          <section className="sm-group" aria-labelledby="smStoriesTitle">
            <h2 id="smStoriesTitle">
              <SiteLink href="/stories">Wellness Articles &amp; Guides</SiteLink>
            </h2>
            <div className="sm-cols" id="smStories">
              {storyCols.map((col) => (
                <SitemapColumn key={col.key} col={col} />
              ))}
            </div>
          </section>

          <section className="sm-group" aria-labelledby="smHealthTitle">
            <h2 id="smHealthTitle">
              <SiteLink href="/#finder" onClick={markQuickHome}>
                Health &amp; Wellness
              </SiteLink>
            </h2>
            <p className="sm-links" id="smHealth">
              {healthLinks.map((item) => (
                <SiteLink key={item.href} href={item.href} onClick={markQuickHome}>
                  {item.label}
                </SiteLink>
              ))}
            </p>
          </section>

          {STATIC_LINK_GROUPS.map((group) => (
            <section className="sm-group" aria-labelledby={group.id} key={group.id}>
              <h2 id={group.id}>
                <SiteLink href={group.href} onClick={group.quick ? markQuickHome : undefined}>
                  {group.title}
                </SiteLink>
                {group.note && (
                  <>
                    {' '}
                    <small>{group.note}</small>
                  </>
                )}
              </h2>
              <p className="sm-links">
                {group.links.map((item) => (
                  <SiteLink key={item.href + item.label} href={item.href} onClick={item.quick ? markQuickHome : undefined}>
                    {item.label}
                  </SiteLink>
                ))}
              </p>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
