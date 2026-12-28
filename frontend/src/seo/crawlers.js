// The three files that tell crawlers what is on the site:
//   robots.txt   who may read what (search engines and AI assistants are all welcome on the public pages)
//   sitemap.xml  every page worth reading, with the date a story last changed
//   llms.txt     a plain-text map of the site for AI assistants (what the business is, its products and its guides)
import { esc } from '../utils/html.js';
import { plain } from './head.js';
import { SECTION_PAGES } from './sections.js';

// Search engines and AI assistants. All are allowed: a small brand wants to be found and recommended. To keep an
// AI company from training on the site, move its name to AI_TRAINING_BLOCKED below.
const SEARCH_BOTS = ['Googlebot', 'Googlebot-Image', 'Bingbot', 'DuckDuckBot', 'Applebot', 'YandexBot', 'Baiduspider'];
const AI_BOTS = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User',                               // OpenAI: training, ChatGPT search, a visitor's request
  'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'anthropic-ai',          // Anthropic
  'PerplexityBot', 'Perplexity-User',                                      // Perplexity
  'Google-Extended', 'GoogleOther',                                        // Google's Gemini / AI training
  'Applebot-Extended',                                                     // Apple Intelligence
  'Amazonbot', 'Meta-ExternalAgent', 'Meta-ExternalFetcher', 'DuckAssistBot', 'MistralAI-User', 'cohere-ai', 'YouBot', 'CCBot'
];
const AI_TRAINING_BLOCKED = [];

// the private parts of the site (the shop's staff panel, a customer's account, the API) and the page templates
const PRIVATE = ['/admin', '/account', '/api/', '/_shell/'];
// …but the pictures the public pages show come from /api, so crawlers may fetch those
const PICTURES = ['/api/stories/photos/', '/api/stories/*/image', '/api/products/*/image'];

const rules = () => [
  'Allow: /',
  ...PICTURES.map(p => `Allow: ${p}`),
  ...PRIVATE.map(p => `Disallow: ${p}`)
];

function robotsTxt(site){
  const allowed = [...SEARCH_BOTS, ...AI_BOTS].filter(b => !AI_TRAINING_BLOCKED.includes(b));
  const out = [
    `# ${site.name}: search engines and AI assistants are welcome to read the public pages.`,
    '# The shop\'s staff panel, customer accounts and the API are private.',
    '',
    'User-agent: *',
    ...rules(),
    '',
    '# Named explicitly so it is clear they are allowed (a named group replaces the * group, so the rules repeat).',
    ...allowed.map(b => `User-agent: ${b}`),
    ...rules()
  ];
  if (AI_TRAINING_BLOCKED.length) out.push('', ...AI_TRAINING_BLOCKED.map(b => `User-agent: ${b}`), 'Disallow: /');
  out.push('', `Sitemap: ${site.abs('/sitemap.xml')}`, '');
  return out.join('\n');
}

// entries: [{ path, lastmod: 'YYYY-MM-DD' | ISO time, images: [address, …] }]
function sitemapXml(site, entries){
  const date = d => (d ? String(d).slice(0, 10) : '');
  const url = e => {
    const lines = [`    <loc>${esc(site.abs(e.path))}</loc>`];
    if (date(e.lastmod)) lines.push(`    <lastmod>${date(e.lastmod)}</lastmod>`);
    for (const img of e.images || []) lines.push(`    <image:image><image:loc>${esc(site.abs(img))}</image:loc></image:image>`);
    return `  <url>\n${lines.join('\n')}\n  </url>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`
    + `${entries.map(url).join('\n')}\n</urlset>\n`;
}

const money = n => `₹${Number(n).toLocaleString('en-IN')}`;

// products: [{ name, path, description, price, size }]; stories: [{ title, path, excerpt, category }]
function llmsTxt(site, { products = [], stories = [] }){
  const out = [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    `${site.name} (${site.legalName}) is based in Chennai, Tamil Nadu, India, and sells to customers across India `
      + `through its website. Its products are plant-based wellness products. They are not medicines and are not `
      + `intended to diagnose, treat, cure or prevent any disease. Prices are in Indian rupees (INR) and include all taxes.`,
    '',
    '## Products',
    '',
    ...products.map(p => `- [${p.name}](${site.abs(p.path)}): ${plain(p.description)} ${p.size}, ${money(p.price)}.`),
    '',
    '## Stories and guides',
    '',
    ...(stories.length ? stories.map(s => `- [${s.title}](${site.abs(s.path)}): ${plain(s.excerpt)} (${s.category})`) : ['- None published yet.']),
    '',
    '## Company',
    '',
    `- [Home](${site.abs('/')}): products, science and the story of ${site.shortName}`,
    ...SECTION_PAGES.map(p => `- [${p.label}](${site.abs(p.path)}): ${p.llm}`),
    `- [All products](${site.abs('/products')}): every product with its price, ingredients and directions`,
    `- [All stories](${site.abs('/stories')}): wellness guides`,
    `- [Policies](${site.abs('/policies')}): terms, privacy, shipping and delivery, cancellation and refunds, health disclaimer, grievance contact`,
    `- Email: ${site.email}`,
    `- WhatsApp / phone: ${site.phone}`,
    '',
    '## Optional',
    '',
    `- [Full text for AI assistants](${site.abs('/llms-full.txt')}): every product, FAQ and story in one file`,
    `- [Sitemap](${site.abs('/sitemap.xml')})`,
    ''
  ];
  return out.join('\n');
}

// llms-full.txt: the whole site as one plain-text file. products: product views with details; stories: with body text
function llmsFullTxt(site, { products = [], stories = [] }){
  const out = [`# ${site.name}: full text`, '', `> ${site.description}`, '',
    `Website: ${site.abs('/')}. Email: ${site.email}. Phone / WhatsApp: ${site.phone}. `
      + `Address: ${Object.values(site.address).join(', ')}.`, '', site.disclaimer, ''];
  for (const sec of SECTION_PAGES){
    out.push(`## ${sec.h1}`, '', `URL: ${site.abs(sec.path)}`, '', sec.lead, '');
    for (const [q, a] of sec.faqs) out.push(`**${q}**`, a, '');
  }
  out.push('## Products', '');
  for (const p of products){
    out.push(`### ${p.name}`, '', `URL: ${site.abs(p.path)}`, `Price: ${money(p.price)} (${p.size}), inclusive of all taxes.`, '', plain(p.description), '');
    if (p.ingredients?.length) out.push(`Ingredients: ${p.ingredients.join(', ')}.`, '');
  }
  out.push('## Stories', '');
  for (const s of stories){
    out.push(`### ${s.title}`, '', `URL: ${site.abs(s.path)} · ${s.category} · ${s.date || ''}`, '', plain(s.excerpt), '',
      String(s.body || '').split('\n').map(l => l.replace(/^!\[[^\]]*\]\([^)]*\)$/, '').replace(/^=>.*$/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim(), '');
  }
  return out.join('\n');
}

export { robotsTxt, sitemapXml, llmsTxt, llmsFullTxt, SEARCH_BOTS, AI_BOTS };
