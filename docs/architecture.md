# Architecture

## Page flow

`frontend/index.html` holds the markup for every section, in this order:

1. hero (`#home`)
2. Why TranzLife (`#insider`)
3. product story (`#products`)
4. benefits (`#benefits`)
5. pipeline (`#process`)
6. science (`#science`)
7. R&D lab (`#lab`)
8. product finder (`#finder`)
9. shop (`#shop`)
10. contact (`#contact`)
11. footer

JavaScript only fills in and animates that markup.

## Boot order (`frontend/src/main.js`)

1. **Static UI.** Cart and contact handlers (the checkout dialog is built the first time someone opens it), marquee, the curved band at the foot of the hero, lab board, product finder buttons, dock and menu.
2. **Product images.** `features/products/product-images.js` imports the client's six product images into `thumbs`. The shop cards, finder, menu card, bag, Why TranzLife cards and benefits panel all use them. `components/lightbox.js` opens the full design board for any `[data-design]` button.
3. **Hero lineup.** `features/hero/hero-jar.js` puts the Lung Booster cut-out in the hero and flies it down the page into the product story, where all six product cut-outs line up (`features/product-story/product-story.js`).
4. **Content that needs the images.** Shop grid, finder match, molecule viewer and herb picker.
5. **Scroll scenes.** The product story (`features/product-story`) and the molecule reactor (`features/pipeline`), plus `app/page-sections.js`, which tracks the current section and dispatches `tl:page` events.
6. **Smooth scroll and reveals.** Lenis smooth scroll, the ScrollTrigger reveals, then the intro timeline hides the loader.

A 25-second fail-safe always hides the loader, even if a 3D scene fails.

## How modules share things

- **`app/state.js`** holds the mutable shared objects:
  - `thumbs` (product image URLs, by product id)
  - `cart` (Map of id to quantity)
  - `state` (the Lenis instance and scene handles)

  ES module imports are read-only, so shared values live on these objects rather than as `let` exports.
- **Content lives in `frontend/src/data/`.** Features import it and never hard-code copy.
- **Events.**
  - `tl:page` fires when the current section or theme changes. The nav and dock listen to it.
  - `tl:goStage` jumps to a pipeline stage.
  - `tl:ordered` fires when the customer has paid (UTR sent, or test card paid; `detail`: ref, total, status, method). The bag listens to it and empties.
- **Product images.** Only the client's own product images are shown. `features/products/product-images.js` exports `SHOTS` (square shots), `CUTS` (transparent cut-outs for the hero and the product story) and `DESIGNS` (full boards for the lightbox).
- **Checkout and payments.**
  - Adding a product shows the mini bag bar (`features/cart/mini-bag.js`): the item just added, the bag's thumbnails, count, subtotal and free-delivery progress, with View bag / Checkout.
  - `features/cart/cart.js` hands the bag lines (`[{ id, qty }]`) to `features/checkout/checkout.js`, the dialog: delivery details, then payment, then a receipt. The payment step has the methods (UPI, card) on the left, the chosen one beside them and the order summary on the right. UPI on a computer: "Show QR code", scan, confirmed by itself. UPI on a phone: tap a UPI app, approve, confirmed by itself. Card: details, the bank's OTP, confirmed by itself. Fallback (no Razorpay): TranzLife's own QR code, send the UTR, then a "verifying" page that turns into "confirmed".
  - `features/checkout/gateway.js` is the payment logic behind one interface (`methods`, `createOrder`, `prepare`, `showQr`, `payUpi`, `payCard`, `submitUtr`, `status`). Everything goes through Razorpay Custom Checkout (`razorpay.js`), each payment made against the order's Razorpay order: `showQr` uses the UPI QR non-redirect flow (`createPayment(..., { app:'any', flow:'qr' })`, then `payment.upi.qr` gives the QR content, drawn by `qr-code.js`, valid 10 minutes); `payUpi` opens the chosen app (`createPayment(..., { app })`); `payCard` sends the card fields (`method:'card'`) and Razorpay opens the bank's OTP page. They must run straight from the tap. If Razorpay cannot show a QR code (`qr_unavailable`, the feature is off for the account), the checkout switches to the fallback QR when there is one. The UPI app logos are in `assets/payment/`. With `VITE_PAYMENT_API` set it is the **live** provider, which calls the payment server. Without it, it is the **demo** provider, which runs the same flow in the browser.
  - Razorpay payments are reported by Razorpay, so they need no UTR (see `backend/` below).
  - Fallback QR payments go to TranzLife's own UPI ID through a QR code (`utils/payment.js` `upiUri`, `features/checkout/qr-code.js`), with the order number as the payment note. Nothing reports the payment automatically: the customer sends the UTR, and an admin confirms it after finding it in the bank app.
  - `utils/order.js` (`priceOrder`, `orderRef`) and `utils/payment.js` (field, UPI ID, UTR and card checks) are pure and shared with the server, so the browser and the server price an order the same way. The server's price is the one used.
  - `backend/` is the API (Express 5 + PostgreSQL), with its own `package.json` and `README.md`. Modules under `backend/src/modules/` (auth, customers, products, orders, payments, reports, admin) each split into routes (URLs), service (rules), repo (SQL) and views (what each audience sees); admin-panel parts are `*.admin.routes.js` / `*.admin.service.js`. Tables come from numbered SQL migrations (`backend/src/db/migrations/`). Without `DATABASE_URL` the same Postgres runs in Node (PGlite) in `backend/.data/db`. It imports the website's pure modules (`utils/order.js`, `utils/payment.js`, `utils/account.js`) through `backend/src/lib/shared.js`. Vite proxies `/api` to it in dev and preview.
  - A Razorpay order (QR code, UPI app or card) is marked paid only when Razorpay reports a captured payment for that Razorpay order and the full amount. It hears through the checkout's signed response (`POST /api/orders/:ref/razorpay`), the signed webhook (`POST /api/webhooks/razorpay`), or by asking Razorpay when the customer's page or the admin page checks an unpaid order (at most every 8 s per order). All three go through one idempotent function, so repeats are harmless, and a second payment on a paid order is recorded for a refund.
  - Order status: Razorpay: `awaiting_payment` → `paid`. Fallback QR: `awaiting_payment` → `verifying` (UTR sent) → `paid`, or → `rejected` (the customer can send a corrected UTR). Once paid, the admin moves the delivery step: `packed` → `shipped` (with courier and tracking number) → `out_for_delivery` → `delivered`. Before it ships, an admin can cancel it (`cancelled`); a paid one then gets its stock back and a refund due.
  - **Catalogue and stock.** Prices and stock live in the backend's `products` table. `features/products/catalogue.js` loads `GET /api/products` when `VITE_PAYMENT_API` is set and applies it: live prices on the built-in products (`data/products.js` stays the source of their text and 3D scenes), hidden ones leave the shop, products added on the admin panel join the shop grid, bag and checkout with their photo, and `canBuy` / `isSoldOut` limit the bag. It fires `tl:catalogue`, on which the grid and bag redraw. `utils/order.js` `priceOrder(lines, catalogue)` prices from whichever catalogue it is given (the backend passes its table).
  - **Admin panel** (`frontend/admin.html` + `frontend/src/admin/`): plain ES modules and CSS with a hash router (`#/orders/TL-…`). Vite builds it as the website's `/admin` page; the backend also serves the same files at `/api/admin` under a strict CSP (`script-src 'self'`), so there is one copy. Pages build the DOM with `h()` (text is always text). Staff sign in with their own accounts; owners vs staff is checked on the server (`requireOwner`).
    - Menu groups: Dashboard · Sell (Orders, Payments) · Catalogue (Products, Inventory, Licences & certificates) · Insights (Sales analytics) · People (Customers, Enquiries, Team) · Settings (System health, Activity log, My account). Ctrl K (or `/`) searches orders, customers, products and pages (`/api/admin/search`); the bell lists work waiting (`/api/admin/alerts`); light and dark themes.
    - Dashboard and analytics take a date range (`today`, `7d`, `30d`, `90d`, `month`, `365d`, `custom`; `backend/src/modules/reports/ranges.js`) and compare it with the period of the same length before. Charts are inline SVG (`src/admin/chart.js`).
    - Every successful change made on the panel is written to `activity_log` by one middleware (`backend/src/modules/activity/activity.middleware.js`, named from the URL); sign-ins are logged too. Passwords are never stored there.
    - The contact form posts to `POST /api/enquiries` (5 per visitor per 10 minutes) when the site has an API; the panel's Enquiries page lists them. Licences and certificates (`modules/compliance/`) keep their expiry dates and a private PDF/JPG/PNG document; the panel warns 60 days before expiry.
    - **Demo mode** (`src/admin/demo.js`): where there is no backend (the static Vercel preview), the sign-in page offers a demo that answers every endpoint from a made-up shop in the browser. Nothing is saved.
- **Customer accounts.**
  - `features/account/account-api.js` is the account behind one interface (`me`, `requestCode`, `verifyCode`, `logout`, `saveProfile`, address calls, `orders`, `order`), with a **live** provider (the backend, login cookie sent with `credentials:'include'`) and a **demo** provider (everything in `localStorage`, the code shown on screen), picked by `VITE_PAYMENT_API` like the payment gateway.
  - `features/account/account-state.js` holds who is logged in for the whole page (`ready`, `currentUser`, `onUser`, `setUser`). The account menu, the checkout strip and the account page all follow it.
  - `features/account/account-menu.js` adds the person icon to `#nav .nav-act` on every page; `login-dialog.js` is the login window (`openLogin()` → the customer, or null).
  - `frontend/account.html` + `frontend/src/account-page.js`: the account page, with the view picked by the hash (`#orders`, `#orders/<ref>`, `#profile`, `#addresses`): `orders-view.js`, `profile-view.js`, `addresses-view.js`.
  - `features/checkout/checkout-account.js`: the strip at the top of the checkout's delivery step (log in, or pick a saved address). Logged-in orders are linked to the account by the backend; in test mode `recordOrder` keeps them in the browser.
- **3D.** Three.js is used only for the molecule scenes (science viewer and pipeline reactor).
  - `lib/environment.js` provides the reflection cube maps.

## Styles

`frontend/src/styles/main.css` imports the files in cascade order:

1. tokens
2. global base
3. components (logo, loader, nav, dock, menu, drawer, lightbox, checkout, mini bag)
4. sections
5. `responsive.css`

Colour themes are CSS custom properties. Adding `.t-green` or `.t-cream` to any element switches its palette.

## Assets

| File | Source |
|---|---|
| `frontend/src/assets/products/*` | Made by `frontend/scripts/make-product-assets.py` from the client's five product designs (Nov 2026): square product images and full design boards (Energy Booster: `frontend/scripts/make-energy-assets.py`); `*-cut.webp` cut-outs by `frontend/scripts/make-product-cutouts.py` |
| `frontend/src/assets/logo/*` | Made by `frontend/scripts/cut-logo.py` from the client's banyan-tree logo (Nov 2026) |
| `frontend/src/assets/images/botanical-background.jpg` | Original image made by `frontend/scripts/make-botanical-background.py` |
| `frontend/src/assets/images/dna-helix.webp` | Client-supplied DNA reference image, cut out and upscaled. **Confirm usage rights before launch.** |
