# TranzLife Biosciences website

Marketing and shop site for TranzLife Biosciences ("Innovating Life Beyond Limits"): six plant-based products (gummies, a calming inhaler, a period relief roll-on, the Reviva foot-care roll-on, a liver booster liquid and an energy booster oral liquid).

**Live site:** https://tranzlife.in

| Folder | What it is |
|---|---|
| [`frontend/`](frontend/) | The website and the admin panel: Next.js and React (static export) |
| [`backend/`](backend/README.md) | The API: Express + PostgreSQL for login, accounts, orders, payments and enquiries |
| [`api/`](api/) | The Vercel Function that runs the backend on Vercel |
| [`deployments/`](deployments/README.md) | Scripts that run the website and the backend together, and deploy to Vercel |
| [`docs/`](docs/) | Architecture notes and changelog |

The website is the home page (`index.html`) plus the customer account, policies, stories, sitemap and admin pages. It includes:

- the real product images from the client's designs: cut out for the hero and the product story, square shots elsewhere
- a pinned product story where each product comes forward while its feature card glides past
- a pinned benefits panel that steps through every product's benefits
- the client's product images everywhere a product is shown, with a "View design" lightbox
- a molecule "seed to shelf" pipeline
- smooth scrolling (Lenis) with GSAP ScrollTrigger animations
- a left dock menu
- a bag and a checkout where customers pay with one **Pay** button (UPI, card or net banking in Cashfree's payment window), falling back to the page's own **UPI** (a QR code on a computer, their UPI app on a phone) and **card** tabs on Razorpay when Cashfree can't take the payment, confirmed by itself; and an admin page for orders (see [Payments](#payments))
- customer accounts: log in with your mobile number (or email) and a one-time code, then My Orders (with delivery tracking), profile and saved addresses (see [Customer accounts](#customer-accounts))
- the policy pages (`policies.html`): Terms & Conditions, Privacy Policy, Shipping & Delivery, Cancellation & Refunds, Health Disclaimer, Contact & Grievance
- a contact form: messages are emailed from info@tranzlife.in and listed on the admin panel's Enquiries page
- a footer with the shop, customer policy, company and help links, and TranzLife on LinkedIn, Facebook, Instagram, YouTube and WhatsApp

## Requirements

- Node.js 20.12 or newer (22 LTS recommended)
- Python 3.10+ only if you want to regenerate the image assets in `frontend/scripts/`

## Setup and run

Run these from the repository root:

```bash
npm run frontend:install # once: the website's packages
npm run backend:install  # once: the backend's packages
npm run dev              # the website on http://localhost:5173 AND the backend on http://localhost:8787
```

`npm run dev` starts both in one terminal (lines labelled `[web]` and `[api]`; Ctrl+C stops both). The website talks
to the backend through `/api`, so login, checkout, My Orders and the **admin panel** (http://localhost:5173/admin)
all use the real database. Settings are in `backend/.env` (see backend/README.md).
The development server is optimized for editing, not remote loading, so a tunnel can feel much slower than localhost.
For a faster production-like preview, run `npm start` (it builds the site and serves it with the API on port 8787),
then run `ngrok http 8787` in a second terminal. For hot-reload development only, use `npm run dev` with
`ngrok http 5173`; port 5173 is the Next.js dev server and port 8787 is the API. Ngrok's `ngrok-free.app`,
`ngrok-free.dev` and legacy `ngrok.io` domains are allowed by the Next.js development server. Only expose a test environment and
test payment credentials through a public tunnel.

| Command | Starts |
|---|---|
| `npm run dev` | The website and the backend together |
| `npm run dev:web` | Only the website, in **test mode**: login and checkout run inside the browser, nothing is saved on a server and nothing is charged |
| `npm run backend` | Only the backend |
| `npm start` | Builds the website, then serves it and the API from one Express server |

## Build

```bash
npm run build        # static site in frontend/out/  (upload this folder to any static host)
npm run preview      # serve frontend/out/ locally to check the build
```

Open `frontend/out/` through a web server (`npm run preview` or your host), not by double-clicking.

## Deploy

The live site is **https://tranzlife.in**: nginx in front of the unified Node server (`npm start` builds `frontend/` and serves `frontend/out` and `/api` together), on a Hostinger VPS.

> **The live server is only ever deployed from `main`.** Never deploy, pull or check out `develop`, a personal branch (`*-dev`) or any other branch on the VPS. A release is: merge `develop` into `main`, push `main`, then deploy `main` on the server.

```bash
# 1. locally: release develop into main
git checkout main && git pull origin main
git merge develop && git push origin main

# 2. on the VPS: deploy main
ssh <user>@<vps>
cd /var/www/tranzlife            # the project folder on the server
git checkout main && git pull origin main
npm --prefix frontend install && npm --prefix backend install
npm run build && pm2 restart tranzlife --update-env
```


The repository can also run on Vercel (the website from `frontend/out`, `/api` as a Vercel Function, `api/index.js`). That deployment is separate from the live site, and automatic deploys are switched off in `vercel.json`, so deploy by hand from the repository root:

```bash
npm run deploy          # a Vercel production deployment (not tranzlife.in)
npm run deploy:preview  # a Vercel preview deployment
```

Details: [deployments/README.md](deployments/README.md) and [backend/README.md → Going live](backend/README.md#going-live).

## Branches

- `develop`: day-to-day work. It is **not** deployed anywhere.
- `main`: the released copy, brought up to date by merging `develop`. **The live site (tranzlife.in) is deployed from `main` only.**
- `*-dev` (personal branches): merged into `develop`, never deployed.

## Test

`npm run backend:test` (backend) runs [Vitest](https://vitest.dev). There are no test files in the repository at the moment, so it reports that none were found. Put new tests next to the code they cover, as `*.test.js`.

## Configuration

The website and the backend each have their own settings file. Everything is optional.

**Website:** copy `frontend/.env.example` to `frontend/.env.local`.

| Variable | What it does when set |
|---|---|
| `NEXT_PUBLIC_PAYMENT_API` | The backend's address. Defaults to `/api`; set a full URL when the backend runs on its own domain |
| `NEXT_PUBLIC_CONTACT_ENDPOINT` | Contact form messages are posted to this URL (as JSON) instead of the shop's API (`/api/enquiries`) |
| `PAYMENT_PORT` | The backend port that the website's dev server forwards `/api` to. `npm run dev` takes it from the backend's `PORT` (default 8787) |

Anything starting with `NEXT_PUBLIC_` ends up in the public site, so never put a secret there.

**Backend:** copy `backend/.env.example` to `backend/.env`. It holds the database address, the Twilio, Razorpay and UPI settings and the admin password, which never reach the browser. Each one is explained in [backend/README.md](backend/README.md#settings).

## Payments

The payment step has the methods on the left, the chosen one in the middle and the order summary on the right. There are two methods. Both go through Razorpay, so the order **confirms by itself** and nobody types or checks a UTR:

- **UPI.** On a computer, a **QR code** for the order, with Google Pay, PhonePe, BHIM and Paytm logos under it. On a phone, **buttons** that open Google Pay, PhonePe, Paytm, BHIM or (on Android) any other UPI app, because a phone can't scan its own screen.
- **Credit / Debit / ATM card.** Visa, Mastercard, RuPay, Amex and Maestro. The bank asks for an OTP in Razorpay's window.

Razorpay charges a fee per payment (about 2% plus GST on its standard plan; check its pricing page).

**No off-gateway fallback.** Every payment goes through Cashfree or Razorpay, so every payment confirms by itself. There is no company UPI QR code and no UTR step: if neither gateway can take a payment, the checkout says so and offers cash on delivery, rather than taking money nothing can confirm.

Why there's no picture of a company QR code: a fixed QR image can't carry the amount or the order number, and nothing tells the site it was paid. The site makes a QR code for each order through the gateway instead, which confirms it by itself.

Why no "enter your UPI ID": NPCI stopped online shops sending UPI collect requests (the customer types their UPI ID and approves a request) on Android and computers from 28 February 2026. A QR code on computers and opening the app directly (UPI intent) on phones are what replace it.

### The customer

1. **Checkout → delivery details.** This creates the order (`TL-261123-7K3QXM2A`) with their name, mobile, email and address. The order is how you know who paid.
2. **UPI.**
   - **On a computer:** they click **Show QR code**. A QR code for this order appears, valid for 10 minutes with a countdown. They scan it with any UPI app on their phone and enter their UPI PIN in that app. The page notices the payment and says **Payment confirmed**. If the QR code runs out, they click **Show new QR code**.
   - **On a phone:** they tap Google Pay, PhonePe, Paytm, BHIM or (Android only) "Other UPI app". That app opens with the amount filled in. They enter their UPI PIN and come back to the site, which says **Payment confirmed**. If the bank is slow, it says **Payment received** and changes to confirmed by itself.
   - The UPI PIN is only ever typed in the customer's UPI app. The site never asks for it.
3. **Or card.** Card number, name, expiry and CVV, then **Pay**. The details go from the browser straight to Razorpay (they never reach your server), Razorpay's window shows the bank's OTP page, and the page confirms by itself.
4. **Fallback QR (your own UPI ID).** A UPI QR for the exact amount, with the order number as the payment note, so it shows next to the payment in your bank app. Then they **send the UTR**. It's in their UPI app's payment details ("UPI transaction ID" in Google Pay, "UTR" in PhonePe, "UPI Ref. No." in Paytm). The order moves to **verifying**, and the page says "Payment submitted". It checks every 15 seconds, and changes to **Payment confirmed** when you confirm. If you reject the UTR, they see your reason and can send a corrected one.

**Two gateways, one checkout: Cashfree first, Razorpay as the fallback.** The customer never sees a gateway's name on our pages. With **Cashfree** working, the payment step is one **Pay** button that opens Cashfree's own checkout window (UPI, cards with the bank's OTP, net banking), and the order confirms by itself once Cashfree reports the payment. If Cashfree can't start (it is down, refuses, or its window can't open in the customer's browser), or the customer taps "Pay another way", the page switches to its own **UPI** and **Card** tabs, which run on **Razorpay** (the page draws the QR code itself, phones open the UPI app, the card form sends the card to Razorpay and the bank's OTP page opens). A Cashfree that failed rests for 3 minutes, so the next checkouts go straight to Razorpay. A payment through either gateway confirms the order, and the admin page shows which one took it (refund it there). Cashfree's own window shows Cashfree's name (we can't change that); our pages, emails and receipts don't.

How a Razorpay payment is confirmed (`backend/src/modules/payments/`): the server creates a Razorpay order for the exact amount it priced, and every payment (QR code, UPI app or card) is made against that order. The server marks the order paid only after **Razorpay itself** reports the payment captured, for this order and the full amount. Three things can report it, and any one is enough: the checkout's signed response, Razorpay's signed **webhook**, and the server asking Razorpay (whenever the customer's page or the admin page checks an unpaid order; the customer's page asks every few seconds while a QR code is showing). So an order is still confirmed if the customer closes the page right after paying. The browser's word alone never marks an order paid.

### You (the admin page)

Open **`/api/admin`** on the site (or `http://localhost:8787/api/admin` locally) and sign in with `ADMIN_PASSWORD`.

- **Paid:** Razorpay orders land here by themselves, showing "Paid by UPI · Razorpay" (with the UTR and the payer's UPI ID) or "Paid by card · Razorpay", and Razorpay's payment ID. If a customer somehow pays one order twice, the order shows **Paid twice** with the extra payment's ID. Refund it from the Razorpay dashboard.
- **To verify:** fallback QR orders with a UTR. Each shows the amount to look for, the UTR (with Copy), the customer's name, phone, email and address, and the items. Find the UTR and amount in your bank or UPI app, then click **Confirm payment**. If it isn't there, or the amount is short, click **Reject** and give a reason (the customer sees it).
- **Awaiting payment:** orders not paid yet (including people who showed a QR code or opened their UPI app and didn't finish). Opening the admin page also asks Razorpay about the last two days' unpaid Razorpay orders, so a payment whose webhook went missing still shows up as paid. If you find a fallback QR payment in your bank with that order number in the note, use **Mark paid** and enter the UTR from your bank app.
- **Delivery:** a paid order shows **Mark packed**, then **Mark shipped**, **Mark out for delivery** and **Mark delivered**. The customer sees each step, with its date, in My Orders.
- **WhatsApp** opens a chat with the customer, with a message for the order's status already written.
- The server refuses a UTR that is already on another order being checked or paid, and refuses a UTR you rejected if it's sent again for the same order.

A UTR typed by a customer is **not proof of payment**. Confirm only after you see the money arrive with that UTR and amount.

### Setting it up

**Razorpay (UPI QR code, UPI apps, cards):**

1. Sign up at Razorpay. **Test mode works straight away**, before KYC, with no real money.
2. Dashboard → Account & Settings → **API Keys**: generate test keys. In `backend/.env` set `RAZORPAY_KEY_ID` (`rzp_test_…`) and `RAZORPAY_KEY_SECRET`. The secret stays on the server and never reaches the browser.
3. Dashboard → **Webhooks** → Add: URL `https://tranzlife.in/api/webhooks/razorpay`, events `payment.captured`, `order.paid` and `qr_code.credited`, and a secret, which goes in `RAZORPAY_WEBHOOK_SECRET`. (Webhooks need a public HTTPS address, so set this up once the server is hosted.)
4. Keep **automatic capture** on (Payment Capture settings, the default). An order is marked paid once its payment is captured.
5. **QR code on a computer:** when the customer clicks "Show QR code", the server has Razorpay make a QR code for that order with **Razorpay QR Codes** (single use, exactly the order's amount, closes after 10 minutes, order number in its notes), and the page shows Razorpay's QR image. Its payment confirms the order like any other. Razorpay QR Codes must be enabled on the account (it is on TranzLife's). Don't put a QR code made in the Razorpay dashboard on the site: it has no amount and no order, so its payments can't confirm an order.
6. Cards are typed into the site's own form and sent straight to Razorpay by its script (Custom Checkout). Razorpay may ask for a PCI DSS self-assessment questionnaire (SAQ A-EP) for this. If you'd rather avoid it, the card tab can open Razorpay's own card window instead.
7. Complete Razorpay's KYC for live payments: PAN, bank account, GST if registered, business proof, probably an FSSAI licence for supplements. Razorpay also checks the website for **Terms, Privacy, Refund/Cancellation, Shipping and Contact pages**, which the site has on `policies.html`. When approved, swap in the `rzp_live_…` keys and a live webhook.
8. Register the website address the shop runs on (`tranzlife.in`) in Razorpay's account settings: Razorpay fails payments that come from unregistered websites.

9. Optional: ask Razorpay support to switch on **QR image content** (`qr_image_content`) for QR Codes. With it, Razorpay sends the QR code's `upi://` link and the page draws a clean QR code itself; without it, the page shows the middle of Razorpay's QR picture (the white card with the QR code), cropped so its branding stays out of view.

**Cashfree (primary gateway):**

1. Sign up at Cashfree Payments. Dashboard → Developers → **API Keys**: copy the App ID and Secret Key into `backend/.env` as `CASHFREE_CLIENT_ID` and `CASHFREE_CLIENT_SECRET` (`CASHFREE_ENV=sandbox` for the test keys, `production` for the live ones). The secret stays on the server.
2. **Whitelist the website** in Dashboard → Developers → **Whitelisting** → Add New → `https://tranzlife.in` (https only; Cashfree checks the site has Contact, Terms and Refund pages and prices in INR; most requests are reviewed within 24 hours). Production payments do not open until this is approved. Sandbox testing doesn't need it.
3. Set `SITE_URL` to the site's public https address. Each Cashfree order tells Cashfree to send its webhook to `https://tranzlife.in/api/webhooks/cashfree` (signed with the secret key, so there is no separate webhook secret). In the dashboard, under Developers → Webhooks, add the same URL (version 2023-08-01) and turn on the payment success, failed and user-dropped events.
4. `PAYMENT_GATEWAYS` is `cashfree,razorpay` by default: Cashfree first, Razorpay as the fallback. Cashfree has to be first (it is a hosted window, not a tab).
5. The server-to-server "Order Pay" API (our own QR codes and UPI links through Cashfree) is **not used**, so Cashfree doesn't need to approve it.

**Fallback QR (your own UPI ID), optional:**

1. Use a **business (merchant) UPI ID** from your bank's merchant app, PhonePe Business, Paytm for Business, BharatPe or similar (the one printed on your company QR code). Business IDs are less likely to hit the limits some apps apply to personal IDs. Their apps also notify you of each payment, which makes checking UTRs quick.
2. In `backend/.env`: `MERCHANT_UPI_ID` and `MERCHANT_NAME` (as it appears to payers).

**Both:**

1. In `backend/.env`, a long `ADMIN_PASSWORD`.
2. Host the backend with a PostgreSQL database and route `/api` on the site's domain to it ([backend/README.md → Going live](backend/README.md#going-live)). The start-up log says what is on, and whether Razorpay is in test or live mode.
3. Build the site with `NEXT_PUBLIC_PAYMENT_API=/api` (or the backend's full URL plus `ALLOWED_ORIGIN` in `backend/.env`), then deploy it.
4. With test keys, pay a test order with a Razorpay test card (for example 4100 2800 0000 1007) and check it reaches **Paid** on the admin page by itself. Test-mode QR codes and UPI links can't be paid with a real UPI app, so test those once live: a real small order by QR code on a computer and by a UPI app on a phone, each reaching **Paid** by itself (refund them from the Razorpay dashboard).

### Notes

- Orders, customers and payments are kept in PostgreSQL (see [backend/README.md](backend/README.md#the-database)). Use your database host's backups.
- The delivery fee (₹49 under ₹999) is a placeholder in `frontend/src/data/shipping.js`. The backend and the site both read it.

## Customer accounts

The person icon in the top bar (every page) logs customers in with their **mobile number and a 6-digit code by SMS**, or with **Use email instead**, their **email address and a code by email**, like the big shops: no passwords, and a new number or address gets an account straight away. A logged-out customer who adds a product to the bag sees the login window straight away (once per visit; the product is in the bag either way). Logged in, the icon shows their initial and opens a menu: **My Orders**, **My Profile**, **Saved addresses**, **Log out**. These open `account.html`:

- **My Orders:** every order placed while logged in, newest first, with its status. Opening one shows the **tracking steps** (Ordered → Payment confirmed → Packed → Shipped → Out for delivery → Delivered, with dates), the items and price, the delivery address and the payment.
- **Profile information:** name, gender and email. The mobile number is how they log in.
- **Manage addresses:** up to 10 addresses (home or work), one of them the default.

Customers can browse and fill their bag without logging in, but **checking out needs a login**: **Checkout** opens the login window first, and the checkout opens as soon as they are in (closing the login window keeps the bag). So every order belongs to an account. The delivery step shows their saved addresses with the default one filled in, or, with none saved yet, their name, mobile number and email from the account, so they only type the address. The order goes to My Orders and the address is saved to their address book. The backend refuses an order from anyone not logged in.

Codes are sent by **Twilio Verify** (emails through SendGrid). Until the backend has Twilio keys, login runs in test mode: the code shows on the login screen. Setting it up: [backend/README.md → What you do manually](backend/README.md#what-you-do-manually).

## Project structure

```
frontend/                the website (Next.js, React)
├── src/
│   ├── app/             pages (Next.js App Router): (site)/ home page, my account, policies, sitemap and the section pages (about, science, ...), (shells)/ stories and products, (admin)/admin
│   ├── components/      React components by area: home/, cart/, checkout/, account/, admin/, stories/, policies/, sitemap/, layout/ (header, footer, fonts), ui/ (toast, badges, lightbox)
│   ├── site/            browser-only homepage animation modules, started by components/home/HomeBoot.jsx: home-runtime.js, intro, loader, smooth scroll, scroll animations, state
│   ├── features/        one folder per page feature (hero, product-story, products, pipeline, science, lab, finder, cart, account, admin data and more)
│   ├── data/            content: products, product details, delivery fees and states, policies, product story cards, herbs, needs, lab, sections, pipeline stages
│   ├── assets/          images, videos and logo parts (imported by code/CSS, hashed at build)
│   ├── lib/             GSAP setup
│   ├── seo/             search engines and AI assistants: page tags, structured data, robots/sitemap/llms.txt text, the story and product page markup, shared with the backend (docs/seo.md)
│   ├── styles/          main.css (home and pages), account-page.css, admin-page.css; base/, components/, sections/, account/ parts
│   └── utils/           dom, html, math/easing, formatting, media preferences, order pricing, card/UPI checks, account checks
├── public/              files copied as-is (favicons, share pictures in assets/seo/, the IndexNow key file)
├── scripts/             postbuild.mjs (tidies the static export in out/, writes robots.txt and the page templates the backend fills in) and Python tools that regenerate the share pictures
└── next.config.mjs      static export to out/ on build; /api forwarded to the backend in dev
backend/                 the API: Express + PostgreSQL. Login, accounts, orders, payments (Razorpay, Cashfree), enquiries, admin (backend/README.md)
├── src/modules/         one folder per area: auth, customers, orders, payments, returns, products, enquiries, stories, support, admin and more
└── src/db/migrations/   the database schema, applied in order
api/index.js             runs the backend as a Vercel Function
deployments/             dev, start and deploy scripts (deployments/README.md)
docs/                    architecture notes and changelog
vercel.json              Vercel settings: headers, clean URLs, rewrites, the /api function
```

See `docs/architecture.md` for how the pieces talk to each other, and `docs/seo.md` for how the site is found by Google, Bing and AI assistants.

## Editing content

These paths are inside `frontend/`.

- Products, prices and ingredients: `src/data/products.js`
- Delivery fee, free-delivery threshold and order limits: `src/data/shipping.js`
- Product story cards: `src/data/product-story.js` (same order as products)
- Benefits panel rows for each product: `src/data/benefits.js`
- Product finder: `src/data/needs.js`
- Science herbs: `src/data/herbs.js`
- R&D board: `src/data/lab.js`
- Pipeline stages: `src/data/pipeline.js`
- Menu sections: `src/data/sections.js` (each `id` must match a section `id` in `src/components/home/`)

## Notes

- Paths in this section are inside `frontend/`; run the Python scripts from there.
- Fonts (Archivo and Caveat) are served from the site itself: `frontend/src/assets/fonts/`, made by `frontend/scripts/make-fonts.py`.
- The logo lives in `src/assets/logo/`. To replace only the emblem (the tree picture) and keep the TRANZLIFE wordmark, run `python scripts/cut-emblem.py emblem-on-white.png`, then `python scripts/make-logo-sketch.py`, and set the `aspect-ratio` it prints in `src/styles/components/logo.css` and `loader.css`. To replace the whole logo, run `python scripts/cut-logo.py new-logo-on-white.png` (or drop in your own transparent WebP files with the same names), then run `python scripts/make-logo-sketch.py` to redraw the loading-screen sketch, and rebuild.
- Product images live in `src/assets/products/`. To update them after a design changes, put the five design files (`gummies.png`, `inhaler.png`, `rollon.png`, `reviva.png`, `liver.png`) in a folder and run `python scripts/make-product-assets.py path/to/folder`. The cut-outs used in the hero and the product story come from `python scripts/make-product-cutouts.py path/to/folder` (needs `rembg`, see `scripts/requirements.txt`). The crop boxes at the top of each script match the current designs. The Energy Booster's photo and cut-out come from `python scripts/make-energy-assets.py path/to/energy-photo.png`.
- Prices in `src/data/products.js` are placeholders until the client confirms them.
- Without the backend (`npm run dev:web`), login and checkout run in test mode and contact form messages aren't sent anywhere (see Payments and Customer accounts).
