# TranzLife backend

The API behind the website: **customer login with a code by SMS or email**, **customer accounts** (profile, addresses, My Orders), **the product catalogue and its stock**, **orders**, **payments** (Razorpay and UPI) and the **admin panel** (dashboard, orders, customers, products, inventory, team). Data is stored in **PostgreSQL**.

- Node.js 20.12+ with [Express 5](https://expressjs.com/)
- PostgreSQL through [`pg`](https://node-postgres.com/). On your computer and in the tests, the same Postgres runs inside Node through [PGlite](https://pglite.dev/), so there is nothing to install.
- Login codes by [Twilio Verify](https://www.twilio.com/docs/verify)
- Payments by [Razorpay](https://razorpay.com/docs/api/)

## Run it on your computer

```bash
cd backend
npm install
cp .env.example .env     # then fill in what you have (everything is optional)
npm run dev              # http://localhost:8787/api, restarts when you change a file
```

The start-up message says what is on and what to set for the rest, for example:

```
TranzLife API on http://localhost:8787/api
  Database: local PostgreSQL in D:\Tranz-life\backend\.data\db
  Customer login: codes by SMS through Twilio Verify
  Payments: Razorpay test mode (no real money)
  Admin panel: http://localhost:8787/api/admin
```

From the project folder, `npm run dev` starts this backend and the website together (Vite forwards `/api` here).

**The database on your computer**, two ways:

- **Nothing to install:** leave `DATABASE_URL` empty. PostgreSQL runs inside the backend and saves to `backend/.data/db`. pgAdmin cannot open this one (it is not a server).
- **Your own PostgreSQL** (to look at the data in **pgAdmin 4**): `DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/tranzlife`. The `tranzlife` database is created the first time the backend starts, then its tables. In pgAdmin: Servers → PostgreSQL → Databases → tranzlife → Schemas → public → Tables (right-click a table → View/Edit Data). If the password has `@ # / : ?` or `%`, write them as `%40 %23 %2F %3A %3F %25`.

To try login without Twilio, set `OTP_TEST_MODE=true`: the code then shows on the login screen instead of being texted or emailed. Anyone can log in as anyone this way, so never use it on the live shop.

## Tests

```bash
npm test
```

93 tests run the whole API against a real PostgreSQL (PGlite in memory), with fake Twilio and Razorpay servers. They cover logging in and its limits, accounts and address books, the privacy of each customer's orders, placing and paying orders (UTR and Razorpay), webhooks, and the admin panel: staff accounts and roles, products and photos, stock being held, sold and returned, finding, shipping, cancelling and refunding orders, exports, the dashboard's numbers and its time ranges on Indian clocks.

## How it is organised

```
backend/
├── src/
│   ├── server.js                start: read settings, connect the database, update its tables, listen
│   ├── app.js                   the API: middleware, then every module's routes, then the error handler
│   ├── config.js                every setting, read once from backend/.env and checked
│   ├── db/
│   │   ├── index.js             the connection (hosted Postgres, or PGlite locally): query, one, exec, tx
│   │   ├── migrate.js           applies migrations/ in order, once each
│   │   └── migrations/
│   │       ├── 001_init.sql     the tables (read this file to understand the data)
│   │       ├── 002_email_login.sql
│   │       └── 003_admin_panel.sql   staff accounts, products, photos, stock history, cancelling and refunds
│   ├── lib/
│   │   ├── errors.js            the errors the API answers with: badRequest, notFound, tooMany, …
│   │   ├── http.js              security headers, CORS, cookies, rate limits, the error handler
│   │   ├── csv.js               CSV exports (safe to open in Excel)
│   │   ├── sql.js               small SQL helpers (search text)
│   │   └── shared.js            prices, order maths and form checks shared with the website (../src/utils)
│   └── modules/                 one folder per part of the business
│       ├── auth/                logging in: codes (Twilio or test mode), sessions, who is calling
│       ├── customers/           profile and address book; the admin panel's customer list
│       ├── products/            the catalogue, photos and stock (held, sold, returned, counted)
│       ├── orders/              placing orders, UTRs, My Orders; the admin panel's order steps
│       ├── payments/            Razorpay: client, confirming payments, webhook
│       ├── reports/             the dashboard: totals, the orders chart, time ranges on Indian clocks
│       ├── seo/                 the stories and products as pages for search engines and AI assistants, the sitemap, llms.txt, IndexNow (docs/seo.md)
│       └── admin/               staff accounts and sign-in, and the admin panel itself (panel/)
└── tests/                       end-to-end tests, one file per module
```

Each module is split the same way, so you always know where to look:

| File | Its job | Example |
|---|---|---|
| `*.routes.js` | The URLs. Reads the request, calls the service, sends the answer. No rules, no SQL. | `POST /api/me/addresses` → `customers.addAddress(…)` |
| `*.service.js` | The business rules. | "at most 10 addresses", "the first address is the default" |
| `*.repo.js` | The SQL. Small functions, one query each, returning plain objects. | `insertAddress(db, customerId, address)` |
| `*.views.js` | What each audience may see of a record. | the public order status has no address |
| `*.admin.routes.js`, `*.admin.service.js` | The same, for the admin panel (behind the staff sign-in). | `POST /api/admin/orders/:ref/ship` |

### What happens on a request

`app.js` runs these in order:

1. Security headers, and CORS (only when the website is on another domain)
2. The Razorpay webhook (it needs the raw body to check the signature) and the admin panel's photo upload (the body is the photo)
3. JSON body parsing. A POST that is not JSON is refused, which stops forged requests from other sites.
4. **Who is calling:** the `tl_session` cookie is looked up and `req.customer` set (or left `null`)
5. The module routes: `/api/auth/*`, `/api/me*`, `/api/products*`, `/api/orders*`, `/api/admin*`
6. The error handler: every error becomes `{ code, error }` with the right HTTP status. Unexpected errors are logged and the customer sees a plain "Something went wrong".

### The API

| | |
|---|---|
| `POST /api/auth/otp` `{ phone }` | Texts a 6-digit code |
| `POST /api/auth/verify` `{ phone, code }` | Logs in (sets the cookie). A new number becomes a new customer |
| `POST /api/auth/logout` | Logs out |
| `GET /api/me` | The logged-in customer with their addresses (`user: null` when logged out), and which login is on |
| `POST /api/me` `{ name, email, gender }` | Saves the profile |
| `POST /api/me/addresses` | Adds an address. `/:id` edits it, `/:id/delete` deletes it, `/:id/default` makes it the default |
| `GET /api/me/orders` | My Orders, newest first |
| `GET /api/me/orders/:ref` | One order with its tracking timeline (only the customer's own) |
| `GET /api/products` | What the website sells: prices, and how many of each can still be bought (`available`, at most 10) |
| `GET /api/products/:id/image` | The photo of a product added on the admin panel |
| `POST /api/orders` | Places an order for the logged-in customer (401 when nobody is logged in; 409 `out_of_stock` when too few are left) |
| `GET /api/orders/:ref` | The payment status the checkout polls |
| `POST /api/orders/:ref/razorpay`, `/utr` | Confirms a Razorpay payment / sends a UTR |
| `POST /api/webhooks/razorpay` | Razorpay reporting payments |
| `GET /api/admin` | The admin panel (its files come from `/api/admin/assets/`) |
| `POST /api/admin/login` `{ email, password }` | Staff sign-in, answered with a token the panel sends as `Authorization: Bearer …` |
| `/api/admin/me`, `/api/admin/team` | Your account and password; the team (owners only) |
| `GET /api/admin/dashboard?range=` | `hour`, `day`, `month` or `year`: today, the work waiting, the orders chart, best sellers, latest orders, low stock |
| `/api/admin/orders…` | The list (tabs, search, dates, pages), one order, `pulse` (new orders), `export` (CSV), and the steps `confirm`, `reject`, `delivery`, `ship`, `cancel`, `refund`, `notes` |
| `/api/admin/customers…` | The list, one customer, `export` |
| `/api/admin/products…`, `/api/admin/stock` | Products (add, change, hide, delete, photo), stock (`add`, `remove`, `count`, `untrack`) and its history |
| `GET /api/health` | What is switched on |

## The database

All tables are defined in [`src/db/migrations/001_init.sql`](src/db/migrations/001_init.sql). Every entity table uses a uniform numeric primary key (`id`), and every foreign key uses `<table_singular>_id` (`customer_id`, `admin_id`, `product_id`, `order_id`, `certificate_id`):

```
customers (id)
    ├── addresses            (customer_id → customers.id)
    ├── customer_sessions    (customer_id → customers.id)
    └── orders               (customer_id → customers.id, unique order_ref 'TL-...')
          ├── order_items    (order_id → orders.id, product_id → products.id)
          ├── payments       (order_id → orders.id, unique razorpay_payment_id)
          ├── order_events   (order_id → orders.id, admin_id → admins.id)
          └── stock_movements(product_id → products.id, order_id → orders.id, admin_id → admins.id)

products (id, unique slug 'gummies', ...)
    ├── product_images       (product_id → products.id)
    ├── stock_movements      (product_id → products.id)
    └── certificate_products (certificate_id → certificates.id, product_id → products.id)

admins (id)
    ├── admin_sessions       (admin_id → admins.id)
    ├── enquiries            (admin_id → admins.id)
    └── activity_log         (admin_id → admins.id)

otp_requests (id)            rate-limit log for OTP requests
otp_codes (id)               test-mode OTP codes (with Twilio, Twilio keeps the codes)
```

Some decisions worth knowing:

- **Money is whole rupees** (`integer`), the same as the product catalogue. Prices are always worked out on the server from the `products` table (which the admin panel changes), never taken from the browser. The six products with 3D scenes are copied in from `frontend/src/data/products.js` when the server starts, once: later changes on the admin panel are kept.
- **An order keeps its own copy of the delivery address**, so it never changes when the customer edits their address book later.
- **A customer logs in with a mobile number (`phone`), an email address (`login_email`), or both.** `login_email` is set only by typing a code we emailed; the profile's contact `email` is separate, so typing someone else's address into a profile can never open their account.
- **Rules the database enforces itself**: one account per phone number and per login email, every customer has at least one of them, one default address per customer, one UTR per paid order, totals equal subtotal plus shipping.
- **Customers have no passwords.** Login cookies are random 64-character tokens, and only their SHA-256 hash is in `customer_sessions` (`admin_sessions` holds staff tokens). **Staff passwords** are stored as scrypt hashes (`admins.password_hash`), never as typed.
- **Stock is a count plus a history.** `products.stock` changes only together with a `stock_movements` row, so the history always adds up. Unpaid orders *hold* units (worked out from the orders, never stored); a payment *takes* them, once; cancelling a paid order *returns* them, once.
- **Changing the tables later:** add `002_something.sql` to `migrations/`. It runs once, automatically, the next time the server starts. Never edit a migration that has already run.

## The admin panel

`https://tranzlife.in/api/admin`. Everyone signs in with their own email and password. **Owners** can do everything;
**staff** handle orders, customers and stock, but cannot change products or prices, record refunds, export data or
manage the team.

| Page | What it shows and does |
|---|---|
| **Dashboard** | Orders and revenue today; payments to verify, orders to pack and ship, refunds due; the orders chart by **hour** (today), **day** (this month), **month** (this year) or **year** (last five), as orders or as revenue, compared with the same stretch before; best sellers; the latest orders; stock to watch |
| **Orders** | Every order, newest first, with tabs (Verify UTR, Awaiting payment, To pack, To ship, Shipped, Delivered, Cancelled, Refund due…), search by order number, name, phone or email, dates, pages and CSV export. One order shows the next step to take, its items, history (who did what, and team notes), customer, address, payment and shipment, and prints as an invoice |
| **Customers** | Everyone with an account: orders, what they paid, last order; one customer with their addresses and orders. View only |
| **Products** | Add a product (name, category, price, pack size, text, photo, opening stock), change price, hide or show it, delete one never ordered. The six original products keep the website's text and 3D designs; only their price, visibility and stock settings change |
| **Inventory** | Per product: in stock, held by unpaid orders, available, the low-stock warning; add a delivery, remove damaged units, count the stock; the full stock history |
| **Team** | Add people as owner or staff, switch an account off, reset a password |

**Stock**, for a counted product: an unpaid order *holds* its units (24 hours while waiting for payment, and while a
UTR is being checked), so two customers cannot buy the last one. When the order is paid the units *leave the stock*.
Cancelling a paid order before it ships *returns* them and marks a refund due. When **available** reaches 0 the
website shows "Sold out" and the backend refuses orders for it. A product not counted yet (the six at first) never
sells out.

**New orders:** the panel asks every 20 seconds. A new order plays a short sound, shows a toast and a "new" button,
and (when allowed) a desktop notification.

## Login, step by step

1. The customer types their mobile number, or taps **Use email instead** and types their email address. `POST /api/auth/otp` checks the limits (30 seconds between codes, 5 codes per number or address per hour, 20 per visitor per hour), then Twilio Verify sends a 6-digit code by SMS or by email.
2. They type the code. `POST /api/auth/verify` asks Twilio whether it is right (Twilio allows 5 tries per code, and codes last 10 minutes).
3. If it is right: a number or address we have not seen becomes a new customer (an email customer gets that address as their contact email too), and a session starts. The browser gets the `tl_session` cookie, which is `HttpOnly` (page scripts cannot read it), `Secure`, `SameSite=Lax` and only sent to `/api`. It lasts 30 days.
4. A new customer is asked for their name (and, if they used their mobile number, an optional email). After that, every call knows who they are through the cookie.

Placing an order needs a login (the orders service refuses one without a customer, 401). Every order gets the customer's ID (`orders.customer_id`), so it shows in their My Orders, and its delivery address is saved to their address book. On the website, **Checkout** opens the login window first when nobody is logged in.

## Settings

All in `backend/.env` (copy `.env.example`). Real environment variables win over the file, which is how hosts pass settings.

| Setting | What it is |
|---|---|
| `DATABASE_URL` | Your hosted Postgres connection string. Empty: a local database in `backend/.data/db` |
| `TWILIO_ACCOUNT_SID` | Twilio Console home page, starts with `AC` |
| `TWILIO_AUTH_TOKEN` | Twilio Console home page. A secret |
| `TWILIO_VERIFY_SERVICE_SID` | Twilio Console → Verify → Services → your service, starts with `VA` |
| `TWILIO_VERIFY_EMAIL` | `true` once the Verify service can send codes by email (below). Turns on **Use email instead** on the login screen |
| `OTP_TEST_MODE` | `true` shows the code on screen instead of texting it. Only for trying it out |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay → API Keys (`rzp_test_…` first, `rzp_live_…` after KYC) |
| `RAZORPAY_WEBHOOK_SECRET` | The secret of the Razorpay webhook to `https://<site>/api/webhooks/razorpay` |
| `MERCHANT_NAME` | The payee name customers see at the gateway |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first owner of the admin panel (password 12+ characters). Used once, to create the owner at the first sign-in while there are no staff accounts; after that, passwords live in the database. `ADMIN_EMAIL` empty: the owner signs in with the password alone |
| `ADMIN_LOGIN_OTP` | The 6-digit code emailed after the password (`modules/admin/admin-login-code.js`). `true`: always (if the email cannot be sent, sign-in fails: the code is never skipped). `false`: the password alone. Empty: each person switches it on or off for their own account in Admin → My account (off until they do; always off without SMTP). The code only ever travels by email: no test mode, never shown on a page or in the console |
| `PORT` | Default 8787 |
| `TRUST_PROXY` | `true` when a host or proxy sits in front (it is on almost every host) |
| `ALLOWED_ORIGIN` | Only if the website and the API are on different domains: the website's address |
| `SEO_SITE_URL` | The one address every page is filed under in search engines. Default `https://tranzlife.in` ([docs/seo.md](../docs/seo.md)) |
| `SEO_SHELL_ORIGIN` | Where the built page templates are fetched from when they are not on disk (Vercel sets it) |
| `INDEXNOW_KEY` | Turns on IndexNow: Bing is told when a story changes. The key's file is in `frontend/public/` |

If a setting is wrong (a Twilio SID that is not `AC…`, only one of the two Razorpay keys), the server refuses to start and says exactly what to fix.

## Going live

The backend runs on Vercel next to the website: `api/index.js` (repo root) runs this API as a Vercel Function (`src/serverless.js`), and `vercel.json` sends every `/api` request to it, so the login cookie stays on the website's own domain. The only thing it needs is a **PostgreSQL database**. Until `DATABASE_URL` is set, every `/api` request answers 503 and the site shows its built-in catalogue without login.

1. **Database:** Vercel → the `tranz-life` project → **Storage** → **Create Database** → **Neon**, region **Singapore** (the functions run in Singapore, `regions` in `vercel.json`; pick the same region), and connect it to the project for Production and Preview. That sets `DATABASE_URL` for you. (Or create it at [Neon](https://neon.tech) yourself and add `DATABASE_URL` by hand; use the **pooled** connection string.) The tables are created on the first request.
2. **Settings:** Vercel → Settings → **Environment Variables**: the settings above (copy them from `backend/.env`, never `OTP_TEST_MODE=true`). `TRUST_PROXY` is not needed there.
3. **Deploy again** (push to `develop`, or Redeploy in Vercel), so the functions see the new variables.
4. **Same data as this computer:** stop `npm run dev`, then, in `backend/`, with the live connection string (Vercel → Storage → the database → `.env.local` tab):
   ```bash
   TARGET_DATABASE_URL="<live connection string>" npm run copy-data          # shows what would be copied
   TARGET_DATABASE_URL="<live connection string>" npm run copy-data -- --yes # copies it
   ```
   It **replaces** the live data (products, prices, stock, photos, staff, customers, orders, enquiries) with this computer's, so do it before the live shop takes real orders. Logins are not copied: everyone signs in again.

5. **Razorpay webhook:** `https://tranzlife.in/api/webhooks/razorpay` (see the main README, Payments).
6. Check `https://tranzlife.in/api/health`. It should say `"database":"postgres"` and `"login":"twilio"`.

A host that keeps a server running ([Render](https://render.com), [Railway](https://railway.app)) works too: root directory `backend`, start command `npm start`, `TRUST_PROXY=true`, and in `vercel.json` replace the `/api/:path*` rewrite's destination with `https://YOUR-BACKEND-ADDRESS/api/:path*`.

## What you do manually

These need your accounts, money or decisions, so they can't be done from the code.

**For customer login (Twilio):**

1. In the [Twilio Console](https://console.twilio.com): **Verify → Services → Create new**. Name it "TranzLife", tick **SMS**.
2. Copy three values into `backend/.env` (never into chat, email or git): **Account SID** (`AC…`) and **Auth Token** from the Console home page, and the service's **Service SID** (`VA…`).
3. A **trial** Twilio account only texts numbers you have verified (Console → Phone Numbers → Verified Caller IDs). **Upgrade** the account (add a card) before real customers log in. Twilio charges for each verification. See its Verify pricing page for India.
4. Test: `npm run dev` in `backend/`, log in on the website with your own phone, and check the SMS arrives. If SMS to Indian numbers don't arrive, look at Twilio Console → Monitor → Logs → Errors.

**For email login (Twilio Verify sends the code through SendGrid):**

5. Create a [SendGrid](https://sendgrid.com) account (it is Twilio's email service) and verify the address the codes come from, for example `care@tranzlife.in` (Settings → Sender Authentication; authenticating the whole domain keeps the emails out of spam).
6. SendGrid → Settings → **API Keys** → Create, with **Mail Send** access. Keep the key secret.
7. SendGrid → Email API → **Dynamic Templates** → Create a template, for example "Your TranzLife login code is {{twilio_code}}". `{{twilio_code}}` is where Twilio puts the code. Copy the template ID (`d-…`).
8. Twilio Console → Verify → **Email Integration** → Create: paste the SendGrid API key, the template ID, and the from address and name ("TranzLife Biosciences").
9. Twilio Console → Verify → Services → TranzLife → **Email**: choose that integration, and save.
10. In `backend/.env` set `TWILIO_VERIFY_EMAIL=true` and restart. The start-up message then says "codes by SMS and by email", and the login screen shows **Use email instead**. Until then the link is hidden on the live site (test mode shows it).

**For the database:**

11. Create the Neon database and put its connection string in `DATABASE_URL` (for the hosted backend; your computer can keep using the local one).
12. Check Neon's backup and restore settings (how far back your plan can restore), and keep the connection string secret: it can read every order.

**For hosting:**

13. Create the backend host account (Render or Railway), connect the GitHub repo and paste the settings (step 2 of Going live). Choose a plan that does not sleep.
14. On Vercel: set `NEXT_PUBLIC_PAYMENT_API=/api` (the default), add the `vercel.json` forward, and make sure the production branch is the one with this code (`develop`, or merge it into `main`).

**For payments** (when you are ready; see the main README → Payments → Setting it up):

15. Razorpay test keys, then the webhook, then KYC and live keys. Razorpay's KYC also checks that the site has Terms, Privacy, Refund, Shipping and Contact pages, which it does not have yet.

**Once, on the admin panel** (`https://tranzlife.in/api/admin`):

16. Set `ADMIN_EMAIL` (your email) and `ADMIN_PASSWORD` on the backend host, then sign in with them: that creates your owner account. If the password on the host was shared with anyone, change yours under **My account**.
16a. **Sign-in code by email:** set `ADMIN_LOGIN_OTP=true` on the live host. Every sign-in then asks for the 6-digit code emailed to the account's address, after the password. First make sure email works: `npm run check-email -- --send` in the backend folder logs in to the mail server and emails a test to `ADMIN_EMAIL` without needing the panel (or Admin → System health → **Send test email**), and that each staff member's address on the Team page is real: the code goes there. If email ever breaks and nobody can sign in, set `ADMIN_LOGIN_OTP=false`, restart, fix SMTP, set it back to `true`. Left empty, the password alone signs in, except for people who turned the code on for themselves in Admin → My account.
17. **Team:** add everyone who packs orders or answers customers, as **Staff** (orders, customers, stock) or **Owner** (also products, prices, refunds, exports and the team). Each person gets their own email and password.
18. **Inventory:** count the stock of each product and enter it with **Count stock**. Until a product is counted it never shows "Sold out". Set the low-stock warning per product (default 20).
19. **Products:** check the prices. Add new products with a square photo on a plain background; they show in the shop with that photo (only the six original products have 3D scenes).

**Every day, on the admin panel:**

20. Keep the panel open: new orders make a sound and show a "new" button. Click 🔔 and allow notifications for desktop alerts.
21. **Verify UTR:** find each UTR and amount in your bank or UPI app, then **Confirm payment** or **Reject UTR**.
22. **To pack, then To ship:** Mark packed, then **Ship…** with the courier and tracking number (customers see both in My Orders), then Out for delivery and Delivered.
23. **Refund due:** a cancelled order that was paid. Refund it in the Razorpay dashboard (or from your bank for a UTR payment), then **Record refund**.
24. When a delivery of stock arrives: **Inventory → + Add**. Damaged or expired units: **− Remove**, with a note.

**Legal:**

25. You now store customers' phone numbers, names, emails and addresses. India's DPDP Act expects a **privacy policy** saying what you collect and why, and a way for customers to ask for their data to be deleted. Add a Privacy page before going live.
