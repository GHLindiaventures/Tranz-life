# Search engines and AI assistants (SEO)

How TranzLife is found by Google, Bing, DuckDuckGo and the AI assistants (ChatGPT, Claude, Perplexity, Gemini, Copilot).
The canonical address of every page is **https://tranzlife.in** (set `SEO_SITE_URL` to change it).

## What the site tells them

| Thing | Where it comes from |
|---|---|
| Title, description, canonical address, Open Graph and Twitter cards, structured data (JSON-LD) on **every page** | Built into the static pages by Next.js (`frontend/src/seo/next-meta.js`, from `frontend/src/seo/pages.js`); written by the backend for stories and products |
| `/robots.txt` | Written at build (`frontend/src/seo/crawlers.js`). Every search engine and AI crawler is allowed; the admin panel, accounts, the API and the page templates are not. The pictures pages show (`/api/stories/…/image`, `/api/products/…/image`) stay allowed |
| `/sitemap.xml` | Made live by the backend (`backend/src/modules/seo`): home, products, every published story (with the date it last changed), policies |
| `/llms.txt` | Made live by the backend: a plain-text map of the business, its products and its stories, for AI assistants |
| IndexNow | A changed story is announced to Bing and the other IndexNow engines (off until `INDEXNOW_KEY` is set) |

## Section pages (sitelinks)

`/about`, `/benefits`, `/process`, `/science` and `/contact` are real, server-built pages (titles, descriptions, FAQs in
`frontend/src/seo/sections.js`; layout in `frontend/src/components/info/SectionPage.jsx`, content from the same `src/data`
files as the home page). The header and footer link to them, the home page carries a `SiteNavigationElement` list, and
the sitemap and `llms.txt` list them. Google chooses sitelinks itself; these pages make them possible.
`/llms-full.txt` (backend) is the whole site (sections, products, every story's text) as one file for AI assistants.

## Launch stories

`backend/src/db/migrations/016_launch_stories.sql` publishes the 23 wellness guides that were in the code before stories
moved to the admin panel (commit 5fe4041). It only adds a story whose address is free, so it never overwrites admin edits.

## Addresses

| Address | What it is |
|---|---|
| `/stories` | the list (`/stories?category=<category>` filters it; the canonical address stays `/stories`) |
| `/stories/<story>` | one story: the story's own id, from the admin panel's Stories page |
| `/products` | every product |
| `/products/<product>` | one product, for example `/products/lung-booster-gummies`. A product added on the admin panel is filed under its id |

Old links keep working: `stories.html` goes to `/stories`, `stories.html#<story>` goes to `/stories/<story>`, `stories.html#cat-<category>` goes to
`/stories?category=<category>`, and `/products/gummies` (a built-in product's plain id) goes to `/products/lung-booster-gummies`.
`www.tranzlife.in` goes to `tranzlife.in` (the server does it itself, `canonicalHost` in `backend/src/modules/seo/seo.routes.js`; `vercel.json` does the same on Vercel).

## How a story or product page is made

Search engines can run scripts, but most AI crawlers cannot, so these pages carry their whole text in the HTML:

1. `next build` writes the stories and product pages with an empty `<main>`, and `frontend/scripts/postbuild.mjs` moves them into `frontend/out/_shell/` (they have the menu, footer, styles and scripts).
2. The backend (`modules/seo`) fills in the head tags and the `<main>` from the database and sends the result. The page is the same markup the browser would draw (`frontend/src/seo/views.js` is used by both), so nothing changes on screen.
3. The browser's scripts (`src/stories.js`, `src/product.js`) then only bring the bag and the live stock to life. The page keeps what the backend sent.
4. Pages are sent with `Cache-Control: s-maxage=300`, so a CDN in front (Vercel's, or Cloudflare if you add it) keeps them 5 minutes. With no CDN, a story edited on the admin panel shows on its public address at once.
5. If the template cannot be read (disk, then the site's own `/_shell/…` address), a bare page is sent: it still has the full text, only without styling.

On your computer, `npm run dev` shows these pages drawn by the browser (no server-filled copy). `npm start` (the unified server) sends the real thing.

## Logo and icon in search results

What Google shows beside a result is the site's **favicon**, not the Open Graph picture (that one is only for link previews on WhatsApp, Facebook, LinkedIn).

| What | Where | Notes |
|---|---|---|
| Favicon | `/favicon.ico` (16/32/48), `/favicon.png` (96), `/icon-192.png`, `/apple-touch-icon.png` (180), `/site.webmanifest` | The emblem on white, tight-cropped so it stays readable at 16 px. Google wants a square, a multiple of 48 px, the same on every page: every page head (also `/stories/…`, `/products/…`) links the same set. Made by `frontend/scripts/make-seo-images.py` |
| Site name | `WebSite` JSON-LD (`name`, `alternateName`: TranzLife / Tranz Life) and `application-name` | Decides the name shown above the result |
| Organization logo | `Organization.logo` = `/assets/seo/logo-600.png` (600 × 600, emblem over the wordmark) | Used for the knowledge panel and rich results. Google decides whether to show it; it cannot be forced |
| Business logo | Google Business Profile → **Photos → Logo** | What shows on the right side of a brand search (map and business card) |

Google picks up a new favicon only after it re-crawls the home page (days to a few weeks). In Search Console → **URL inspection → Request indexing** on `https://tranzlife.in/` speeds it up.
Check `https://tranzlife.in/favicon.ico` opens, and that `robots.txt` does not block it (it does not).

## Structured data

- Every page: `Organization` (name, other names, logo, address, GSTIN, email, phone, social profiles).
- Home: `WebSite`, `ItemList` of the products.
- Product page: `Product` (price in INR, in stock or sold out, pack barcode as GTIN-13), `BreadcrumbList`, `FAQPage` (questions answered from the page's own facts, including "Is it a medicine?" → no).
- Story page: `BlogPosting` (dates, section, word count), `BreadcrumbList`, `FAQPage` when the story has `Q:` / `A:` lines.
- Lists: `CollectionPage`, `ItemList`, `BreadcrumbList`.

No ratings or reviews are made up, and no health claims are added: the text is the website's own "supports / designed for" wording. Check pages with
Google's [Rich Results Test](https://search.google.com/test/rich-results) and the [Schema.org validator](https://validator.schema.org).

## Changing things

| To … | Edit |
|---|---|
| Change a page's title or description | `frontend/src/seo/pages.js` (static pages) or `backend/src/modules/seo/seo.service.js` (stories, products, lists) |
| Change the business facts (address, phone, social links) | `frontend/src/seo/site.js` |
| Change which crawlers are allowed (for example block AI training) | `AI_TRAINING_BLOCKED` in `frontend/src/seo/crawlers.js`, then rebuild |
| Give a new built-in product an address and a share picture | `BUILT_IN_SLUGS` in `frontend/src/seo/slugs.js`, and add it to `scripts/make-seo-images.py`, then `python scripts/make-seo-images.py` |
| Regenerate the share pictures | `python frontend/scripts/make-seo-images.py` (writes `frontend/public/assets/seo/`) |

## What you do manually

1. **Deploy this build to the live server.** On 16 Dec 2026 `https://tranzlife.in` was still the old build (generic title, no canonical, no structured data, no `/favicon.ico`, `www` not redirecting, old `sitemap.xml`). The server there is **nginx in front of the unified Node server** (`npm start`), so:
   - On the server (a Hostinger VPS): pull, then restart the Node process with `npm start`. It builds the website first (writing `frontend/out/_shell/`, which the SEO pages need) and then starts the server. The shop uses `/api` unless `NEXT_PUBLIC_PAYMENT_API` says otherwise.
   - nginx must pass **every** path to Node, not only `/api`: `/stories`, `/stories/<story>`, `/products`, `/products/<product>`, `/sitemap.xml` and `/llms.txt` are made by Node. A `try_files` that serves `frontend/out` first is fine for real files (images, css, js) but must not catch these.
   - nginx must forward the `Host` header (`proxy_set_header Host $host;`) and `X-Forwarded-For`; set `TRUST_PROXY=true` in the backend's `.env`.
   - `SEO_SITE_URL` already defaults to `https://tranzlife.in`; set `SITE_URL=https://tranzlife.in` too (payment return links).
   - If you do put the site on Vercel instead: add `tranzlife.in` and `www.tranzlife.in` under the project's Domains, and deploy from the repository root (`npx vercel --prod`, `vercel.json` has the rewrites); `npm run deploy` is static-only and would break `/api` and these pages.
2. **Check after the deploy:** the commands under "Checking it works" below.
3. **Google Search Console** ([search.google.com/search-console](https://search.google.com/search-console)): add `https://tranzlife.in` as a *Domain* property, verify it with the DNS record, then **Sitemaps → add `sitemap.xml`**. Use **URL inspection → Request indexing** on the home page, one product and one story.
4. **Bing Webmaster Tools** ([bing.com/webmasters](https://www.bing.com/webmasters)): sign in, **Import from Google Search Console** (the quickest), then check **Sitemaps** shows `sitemap.xml`. Bing is also what ChatGPT search, Copilot and DuckDuckGo read, so this matters for AI answers.
5. **IndexNow:** add `INDEXNOW_KEY=98eba8c6b23ba2cf3ba4e38e0545e540` to the backend's `.env` (Vercel → Environment Variables if it runs there) (the file `frontend/public/98eba8c6b23ba2cf3ba4e38e0545e540.txt` is that key; it is public by design) and restart. Check `https://tranzlife.in/98eba8c6b23ba2cf3ba4e38e0545e540.txt` opens.
6. **Google Business Profile** for the Chennai address, and the same name, address and phone everywhere (LinkedIn, Instagram, Facebook, YouTube, Amazon or Flipkart listings if any). The `sameAs` list in `frontend/src/seo/site.js` tells search engines these are one business.
7. **Check the three public facts** that now go into search results: the address and CIN on `policies.html` (its website line now says `tranzlife.in`), the phone number (the WhatsApp number in the footer), and the GSTIN.
8. **Content:** write stories that answer real questions (they are what AI assistants quote), give each a cover photo and a short plain summary, and link the right product. Keep to "supports" wording, never "treats" or "cures".

## Checking it works

- `https://tranzlife.in/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/favicon.ico` open and list the right pages.
- `curl -sI https://www.tranzlife.in/` answers `301` with `Location: https://tranzlife.in/`; `curl -sI https://tranzlife.in/stories.html` answers `301` to `/stories`.
- `curl -s https://tranzlife.in/ | grep -c 'rel="canonical"'` is `1`.
- The sitemap lists only **published** stories: if `/api/stories` is `{"stories":[]}`, publish some on the admin panel (no stories means no story pages for search to find).
- View source of `/stories/<a story>`: the whole article text is there, plus `<link rel="canonical">` and the JSON-LD.
- Search Console → **Pages**: indexed vs not indexed, with reasons. Bing Webmaster → **Site Explorer**.
- Ask ChatGPT / Perplexity / Gemini about "TranzLife Lung Booster Gummies" a few weeks later; AI visibility takes weeks to months and cannot be guaranteed.
- Speed: run [PageSpeed Insights](https://pagespeed.web.dev) on the home page. The 3D scenes make it heavy; Core Web Vitals (mobile) is the next thing to improve.
