# TranzLife Biosciences website

Marketing and shop site for TranzLife Biosciences ("Innovating Life Beyond Limits"): six plant-based products (gummies, a calming inhaler, a period relief roll-on, the Reviva foot-care roll-on, a liver booster liquid and an energy booster oral liquid).

**Live site:** https://tranzlife.in

| Folder | What it is |
|---|---|
| [`frontend/`](frontend/) | The website and the admin panel: Vite and plain JavaScript (ES modules) |
| [`backend/`](backend/README.md) | The API: Express + PostgreSQL for login, accounts, orders, payments and enquiries |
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
- a bag and a checkout where customers pay by **UPI** (a QR code on a computer, their UPI app on a phone) or **card**, through Razorpay with Cashfree as a second gateway, confirmed by itself; a fallback QR code to TranzLife's own UPI ID with a UTR; and an admin page for orders (see [Payments](#payments))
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
to the backend through `/api`, so login, checkout, My Orders and the **admin panel** (http://localhost:8787/api/admin,
or http://localhost:5173/api/admin) all use the real database. Settings are in `backend/.env` (see backend/README.md).

| Command | Starts |
|---|---|
| `npm run dev` | The website and the backend together |
| `npm run dev:web` | Only the website, in **test mode**: login and checkout run inside the browser, nothing is saved on a server and nothing is charged |
| `npm run backend` | Only the backend |
| `npm start` | Builds the website, then serves it and the API from one Express server |

## Build

```bash
npm run build        # static site in frontend/dist/  (upload this folder to any static host)
npm run preview      # serve frontend/dist/ locally to check the build
npm run build:single # one self-contained file: frontend/dist-single/index.html (works from disk, easy to email)
```

`frontend/dist/` uses ES modules, so open it through a web server (`npm run preview` or your host), not by double-clicking. Use `build:single` when you need a file that opens straight from disk.

## Deploy

The live site runs on Vercel: the website from `frontend/dist`, and `/api` as a Vercel Function (`api/index.js`) on a PostgreSQL database. Pushing to GitHub does **not** deploy (automatic deploys are switched off in `vercel.json`), so deploy by hand from the repository root:

```bash
npm run deploy          # production: https://tranz-life.vercel.app
npm run deploy:preview  # a preview deployment
```

Details: [deployments/README.md](deployments/README.md) and [backend/README.md → Going live](backend/README.md#going-live).

## Branches

- `develop`: day-to-day work, and what the live site is deployed from.
- `main`: the released copy, brought up to date by merging `develop`.

## Test

`npm test` (website) and `npm run backend:test` (backend) run [Vitest](https://vitest.dev). There are no test files in the repository at the moment, so both report that none were found. Put new tests next to the code they cover, as `*.test.js`.

## Configuration

The website and the backend each have their own settings file. Everything is optional.

**Website:** copy `frontend/.env.example` to `frontend/.env`.

| Variable | What it does when set |
|---|---|
| `VITE_PAYMENT_API` | The backend's address (e.g. `/api`). Empty means login and checkout run in test mode in the browser. `npm run dev` uses `/api` unless this is set |
| `VITE_CONTACT_ENDPOINT` | Contact form messages are posted to this URL (as JSON) instead of the shop's API (`/api/enquiries`) |
| `PAYMENT_PORT` | The backend port that the website's dev server forwards `/api` to. `npm run dev` takes it from the backend's `PORT` (default 8787) |

Anything starting with `VITE_` ends up in the public site, so never put a secret there.

**Backend:** copy `backend/.env.example` to `backend/.env`. It holds the database address, the Twilio, Razorpay and UPI settings and the admin password, which never reach the browser. Each one is explained in [backend/README.md](backend/README.md#settings).



