// What the website tells search engines and AI assistants about the business (structured data, llms.txt, the
// sitemap). Every fact here is already public on the site (the footer, the policies page, the contact section).
// Pure code with no browser or Node calls, so the build (scripts/seo-plugin.js) and the backend (modules/seo) share it.

// The one address every page is filed under (canonical). SEO_SITE_URL changes it, for example while the domain is
// not pointed at the site yet.
const DEFAULT_URL = 'https://tranzlife.in';

const FACTS = {
  name: 'TranzLife Biosciences',
  shortName: 'TranzLife',
  legalName: 'TRANZ LIFE BIO SCIENCES PVT LTD',
  tagline: 'Innovating life beyond limits',
  description: 'TranzLife Biosciences makes plant-based wellness products rooted in Ayurveda and backed by science: '
    + 'Lung Booster gummies, a BreatheFree aromatherapy inhaler, CycleRelief and Reviva roll-ons, a Liver Booster '
    + 'tonic and an Energy Booster.',
  keywords: 'TranzLife, Ayurvedic wellness products, Lung Booster gummies, aromatherapy inhaler, herbal roll-on, '
    + 'Liver Booster, Energy Booster, plant-based wellness, India',
  email: 'info@tranzlife.in',
  phone: '+91 91503 94443',
  taxId: '33AAMCT8943N1ZJ',
  address: {
    streetAddress: '6, Flat 2D, 2nd Floor, Desk No 31, Queenscourt, Montieth Road, Egmore',
    addressLocality: 'Chennai',
    addressRegion: 'Tamil Nadu',
    postalCode: '600008',
    addressCountry: 'IN'
  },
  sameAs: [
    'https://www.linkedin.com/company/tranzlife-biosciences/',
    'https://www.facebook.com/share/19LNLf1ZV4/',
    'https://www.instagram.com/tranzlife.official/',
    'https://www.youtube.com/@tranzlifeofficial'
  ],
  // searched as "tranzlife", "tranz life" or by the full name: all one business
  alternateNames: ['TranzLife', 'Tranz Life'],
  // the logo (emblem over the wordmark, on white) for structured data; the icons are in public/ (scripts/make-seo-images.py)
  logo: '/assets/seo/logo-600.png',
  logoSize: 600,
  icons: { ico: '/favicon.ico', png96: '/favicon.png', png192: '/icon-192.png', apple: '/apple-touch-icon.png', manifest: '/site.webmanifest' },
  ogImage: '/assets/seo/og-default.jpg',
  themeColor: '#b6cba5',
  locale: 'en_IN',
  language: 'en-IN',
  currency: 'INR',
  // shown under every product: the website's own wording
  disclaimer: 'TranzLife products are plant-based wellness products and are not intended to diagnose, treat, cure or '
    + 'prevent any disease. Consult your doctor before use if you are pregnant, nursing, managing diabetes or taking medication.'
};

// site.abs('/stories') -> 'https://tranzlife.in/stories'; an address that is already complete is kept
function createSite(url = DEFAULT_URL){
  const base = String(url || DEFAULT_URL).trim().replace(/\/+$/, '');
  const abs = path => (/^https?:\/\//i.test(path) ? path : `${base}${String(path).startsWith('/') ? '' : '/'}${path}`);
  return { ...FACTS, url: base, abs };
}

export { createSite, DEFAULT_URL, FACTS };
