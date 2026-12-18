// Checkout dialog: delivery details -> payment (one Pay button for the payment gateway's own window, or UPI / card tabs) -> receipt.
//   Hosted (order.hosted): Pay -> the gateway's window over this page (UPI, card + the bank's OTP, net banking) -> confirmed by itself.
//                          "Pay another way" (or a window that can't open) switches to the tabs below.
// The payment step mirrors a clean 3-column UPI layout (method on the left, QR/UPI apps in the middle, summary on the right):
//   UPI on a computer: "Show QR code" -> a QR code for this order -> scan it with any UPI app -> PIN in the app -> confirmed by itself.
//   UPI on a phone:    tap Google Pay, PhonePe, Paytm, BHIM or another app -> PIN in the app -> confirmed by itself.
//   Card:              card details -> Pay -> the bank's OTP page -> confirmed by itself.
//   No gateway set up: the UPI tab shows TranzLife's own QR code.
// The customer never sees which payment gateway takes the money (the server picks whichever is working).
// The payment logic is in ./gateway.js. Fires `tl:ordered` once the customer has paid (or sent a UTR).
import { state, thumbs } from '../../app/state.js';
import bhimLogo from '../../assets/payment/bhim.svg';
import gpayLogo from '../../assets/payment/gpay.svg';
import paytmLogo from '../../assets/payment/paytm.svg';
import phonepeLogo from '../../assets/payment/phonepe.svg';
import upiLogo from '../../assets/payment/upi.svg';
import { toast } from '../../components/toast.js';
import { SHIPPING, STATES } from '../../data/shipping.js';
import { $, $$ } from '../../utils/dom.js';
import { inr } from '../../utils/format.js';
import { priceOrder } from '../../utils/order.js';
import { canBuy, findProduct, refreshCatalogue, shopProducts } from '../products/catalogue.js';
import { cardBrand, cardLength, checkCustomer, formatCardNumber, formatExpiry, isDefaultCard, luhn, parseExpiry, validCvv } from '../../utils/payment.js';
import { currentUser } from '../account/account-state.js';
import { dayDateTime } from '../account/order-status.js';
import { initCheckoutAccount, recordOrder } from './checkout-account.js';
import { createGateway } from './gateway.js';
import { qrSvg } from './qr-code.js';

const LOGOS = { gpay:gpayLogo, phonepe:phonepeLogo, paytm:paytmLogo, bhim:bhimLogo, upi:upiLogo };
// crisp emblem icons shown under the QR code (avoids shrinking wide wordmark SVGs into tiny circles)
const QR_ICONS = {
  gpay:`<svg viewBox="-12 -34 304 304" aria-hidden="true"><defs><linearGradient id="tl-gp-r" gradientUnits="userSpaceOnUse" x1="166.32" y1="132.13" x2="270.06" y2="94.37" gradientTransform="matrix(1 0 0 -1 0 228.34)"><stop offset=".2" stop-color="#D93025"/><stop offset=".6" stop-color="#EA4335"/></linearGradient><linearGradient id="tl-gp-b" gradientUnits="userSpaceOnUse" x1="8.84" y1="119.91" x2="124.4" y2="77.85" gradientTransform="matrix(1 0 0 -1 0 228.34)"><stop offset=".2" stop-color="#4285F4"/><stop offset=".8" stop-color="#1B74E8"/></linearGradient></defs><path fill="url(#tl-gp-r)" d="M148.8,145.3l69.9-121.1l38.1,22c24.6,14.2,33,45.6,18.8,70.2l-39.4,68.2c-8.9,15.4-28.5,20.6-43.9,11.8l-35.3-20.4C146.3,169.7,142.6,156,148.8,145.3z"/><path fill="#FDBD00" d="M141.4,61.2L54.5,211.8l38.1,22c24.6,14.2,56,5.8,70.2-18.8l56.4-97.7c8.9-15.4,3.6-35-11.8-43.9L172,53C161.3,46.8,147.6,50.5,141.4,61.2z"/><path fill="#2DA94F" d="M218.7,24.2L191.8,8.6c-30.7-17.7-70-7.2-87.8,23.5l-50,86.6c-8.9,15.4-3.6,35,11.8,43.9l26.9,15.6c15.4,8.9,35,3.6,43.9-11.8L196.3,63l0,0c12.4-21.5,39.8-28.8,61.3-16.4"/><path fill="url(#tl-gp-b)" d="M111.8,57.5L82.1,40.4c-13.3-7.6-30.2-3.1-37.8,10.1L8.5,112.1c-17.6,30.3-7.1,69.1,23.3,86.7l22.6,13l27.5,15.8l11.9,6.9C72.7,220.3,66,192,78.9,169.7l9.2-15.9l33.8-58.4C129.6,82,125,65.1,111.8,57.5z"/></svg>`,
  phonepe:`<svg viewBox="4 4 61.75 61.75" aria-hidden="true"><circle cx="34.873" cy="34.873" r="29.873" fill="#5f259f"/><path fill="#fff" d="m48.431 27.077c0-1.168-1.001-2.17-2.169-2.17h-4.006l-9.179-10.514c-.834-1-2.169-1.335-3.504-1.001l-3.171 1c-.501.167-.668.834-.334 1.168l10.013 9.513H20.895c-.501 0-.835.334-.835.834v1.669c0 1.168 1.002 2.17 2.17 2.17h2.336v8.01c0 6.008 3.171 9.513 8.512 9.513 1.668 0 3.004-.167 4.672-.835v5.341c0 1.502 1.169 2.67 2.671 2.67h2.336c.501 0 1.001-.501 1.001-1.001V29.58h3.839c.501 0 .834-.334.834-.835zM37.75 41.429c-1.001.501-2.336.668-3.337.668-2.671 0-4.006-1.335-4.006-4.339v-8.011h7.343z"/></svg>`,
  paytm:`<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#002970"/><g transform="translate(3 14.66) scale(2.02)"><g transform="matrix(.35278 0 0 -.35278 16.777 1.561)"><path fill="#00baf2" d="M0 0c-.433 1.238-1.613 2.127-2.999 2.127h-.029c-.901 0-1.713-.375-2.291-.977-.579.602-1.391.977-2.291.977h-.029c-.792 0-1.516-.29-2.072-.77v.244c-.019.243-.219.434-.466.434h-2.126c-.26 0-.47-.21-.47-.471V-9.981c0-.261.21-.471.47-.471h2.126c.237 0 .432.177.463.406l-.001 8.288c0 .029.001.056.004.083.034.37.305.674.733.712h.392c.179-.016.33-.079.449-.174.185-.147.288-.373.288-.621l.008-8.247c0-.261.211-.472.47-.472h2.126c.251 0 .455.2.467.449l-.001 8.281c-.001.272.125.518.346.664.109.07.24.117.391.131h.392c.46-.04.738-.389.737-.795l.008-8.236c0-.261.211-.471.47-.471h2.126c.259 0 .47.21.47.471v8.858c0 .317-.068.574-.161.838"/></g><g transform="matrix(.35278 0 0 -.35278 11.7 .854)"><path fill="#00baf2" d="M0 0h-1.216v1.976c0 .237-.192.429-.429.429a.45.45 0 0 1-.081-.009C-3.074 2.026-2.804.159-5.265 0h-.239c-.036 0-.07-.005-.103-.012h-.002l.002-.001c-.21-.047-.368-.233-.368-.457v-2.126c0-.259.211-.47.471-.47h1.283l-.002-9.015c0-.257.208-.465.465-.465h2.102c.256 0 .464.208.464.465l.001 9.015H0c.259 0 .47.211.47.47v2.126C.47-.211.259 0 0 0"/></g><g transform="matrix(.35278 0 0 -.35278 9.001 .854)"><path fill="#fff" d="M0 0h-2.126c-.259 0-.469-.211-.469-.47v-4.396c-.005-.272-.225-.49-.498-.49h-.89c-.276 0-.499.222-.499.498l-.008 4.388c0 .259-.211.47-.47.47h-2.126c-.26 0-.47-.211-.47-.47v-4.818c0-1.83 1.305-3.135 3.136-3.135 0 0 1.374 0 1.416-.008.248-.028.441-.236.441-.492 0-.253-.189-.46-.434-.491l-.036-.007-3.109-.011c-.26 0-.47-.211-.47-.47v-2.125c0-.26.21-.47.47-.47h3.476c1.832 0 3.136 1.304 3.136 3.135V-.47C.47-.211.26 0 0 0"/></g><g transform="matrix(.35278 0 0 -.35278 1.742 2.228)"><path fill="#fff" d="M0 0v-1.312c0-.275-.223-.499-.498-.499l-1.349-.001v2.629h1.349c.275 0 .498-.222.498-.498zM.187 3.896H-4.46c-.255 0-.461-.207-.461-.461V1.352l.001-.012-.001-.029V-8.117c0-.256.192-.465.43-.471h2.166c.259 0 .47.21.47.47l.008 3.231h2.034c1.702 0 2.888 1.181 2.888 2.89v2.999c0 1.709-1.186 2.894-2.888 2.894"/></g><g transform="matrix(.35278 0 0 -.35278 4.854 3.989)"><path fill="#fff" d="M0 0v-.332l-.008-.078-.02-.069C-.094-.665-.28-.8-.501-.8h-.885c-.276 0-.501.21-.501.468v.401l-.001.015.001 1.067v.334l.001.003c.001.257.224.465.5.465h.885c.277 0 .5-.209.5-.468zm-.338 8.875h-2.95c-.261 0-.472-.198-.472-.441v-.827l.001-.016-.001-.018V6.44c0-.257.224-.467.5-.467h2.809c.222-.035.398-.197.423-.45v-.274c-.025-.241-.199-.417-.411-.437H-1.83c-1.85 0-3.168-1.229-3.168-2.955V-.615c0-1.716 1.133-2.937 2.97-2.937h3.855c.692 0 1.253.524 1.253 1.169v8.067c0 1.956-1.008 3.191-3.418 3.191"/></g></g></svg>`,
  bhim:`<svg viewBox="26.45 -0.35 7.0 7.0" aria-hidden="true"><path d="m0 0 4.466-8.881-9.388-8.88z" fill="#008c44" transform="matrix(.35277777 0 0 -.35277777 30.587739 .009974)"/><path d="m0 0 4.462-8.881-9.392-8.88z" fill="#f47920" transform="matrix(.35277777 0 0 -.35277777 29.48358 .009974)"/></svg>`
};
// the apps shown under the QR code, in this order
const SCAN_WITH = [['gpay', 'Google Pay'], ['phonepe', 'PhonePe'], ['paytm', 'Paytm'], ['bhim', 'BHIM']];
const METHOD_NAMES = { upi:'UPI', card:'Card' };
const TABS = {
  upi:{ label:'UPI', sub:'Pay by any UPI app' },
  card:{ label:'Debit / Credit Card', sub:'Visa, Mastercard, RuPay' }
};
const BRAND_NAMES = { visa:'Visa', mastercard:'Mastercard', rupay:'RuPay', amex:'Amex', maestro:'Maestro', diners:'Diners Club' };
const ICONS = {
  upi:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2.2"/><text x="12" y="14.7" text-anchor="middle" font-size="6.6" font-weight="800" font-family="system-ui,sans-serif" fill="currentColor" stroke="none">UPI</text></svg>',
  card:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2.2"/><path d="M2 9.5h20"/><path d="M5.5 15h4"/></svg>',
  cardChip:'<svg viewBox="0 0 28 20" aria-hidden="true"><rect x="1" y="1" width="26" height="18" rx="3" fill="#dfe6f3" stroke="#b7c3d9"/><rect x="1" y="5" width="26" height="3.2" fill="#9fb0cf"/><rect x="4" y="12" width="9" height="2.2" rx="1" fill="#fff"/></svg>',
  help:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>',
  phone:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/><path d="m10.5 7.5 3 3-3 3"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  wait:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  pin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.3-6-10.5a6 6 0 1 1 12 0C18 15.7 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.2"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l.8 12.2a1.5 1.5 0 0 0 1.5 1.3h6.4a1.5 1.5 0 0 0 1.5-1.3L17.5 7M9.5 7V4.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8V7"/></svg>'
};
// what sits blurred behind "Show QR code" (it is not a payment code)
const DECOY = 'TranzLife Biosciences. Tap Show QR code to get the real one.';
const QR_TEXT = {
  idle:'',
  loading:'Getting your QR code…',
  expired:'This QR code has expired. Show a new one to pay.'
};
const POLL_MS = 15000, PROCESSING_POLL_MS = 4000;
// after a quantity change on the payment step, wait this long for more clicks before making the order again
const REORDER_MS = 700;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const utrText = u => String(u ?? '').replace(/(\d{4})(?=\d)/g, '$1 ');

let gw = null, box = null;
// upiView: 'qr' (computer: the order's QR code) | 'apps' (phone: UPI app buttons) | 'company' (TranzLife's own QR)
let lines = [], customer = null, order = null, view = 'details', method = 'upi', upiView = 'qr', temporaryCart = false;
// the last order this checkout made that is not paid yet: the next order replaces it (the server ends it first)
let unpaidRef = null;
// the customer left the payment step (Back, closed the checkout, left the page) without paying: that checkout ends on
// the server now. Nothing else changes for them: the products are still in their bag.
function leaveUnpaid(){
  if (!unpaidRef) return;
  const ref = unpaidRef; unpaidRef = null;
  gw?.leave?.(ref);
}
addEventListener('pagehide', leaveUnpaid);
let accountStrip = null; // login offer / saved addresses at the top of the details step (checkout-account.js)
let busy = false, payRun = 0, poll = 0, pollCheck = null, simClose = null, payCancel = null, lastFocus = null;
const QR_MINUTES = 10;   // how long a QR code stays on show (the order's last 10 minutes; TranzLife's own uses the same)
let qrPay = null, qrTimer = 0, reorderTimer = 0, reorderRun = 0;

// ---------- markup ----------
const field = (id, label, { type = 'text', auto = 'on', ph = '', full = false, mode = '' } = {}) =>
  `<div class="field${full ? ' full' : ''}"><label for="co-${id}">${label}</label><input id="co-${id}" name="${id}" type="${type}" autocomplete="${auto}" placeholder="${ph}"${mode ? ` inputmode="${mode}"` : ''} aria-describedby="co-${id}-err"><small class="co-ferr" id="co-${id}-err"></small></div>`;

const paneHead = title => `<div class="co-pane-head"><h5 class="co-pane-h">${title}</h5><img class="co-upi-mark" src="${LOGOS.upi}" alt="UPI" width="74" height="26"></div>`;
const logoRow = () => `<ul class="co-logos co-logos-clean">${SCAN_WITH.map(([k, n]) => `<li title="${n}" aria-label="${n}">${QR_ICONS[k]}</li>`).join('')}</ul>
  <p class="co-qr-any">or any other UPI app</p>`;

// UPI, QR code. company: TranzLife's own UPI ID (shown straight away); otherwise the order's own, made on "Show QR code"
function qrPane(company){
  return `<h5 class="co-pane-h co-pane-center">Scan QR and Pay</h5>
    <div class="co-qrcard" data-qr-state="idle">
      <p class="co-qr-amt"><small>AMOUNT</small><b data-amt></b></p>
      <div class="co-qrbox">
        <div class="co-qr-img" aria-hidden="true">${qrSvg(DECOY, '')}</div>
        <div class="co-qr-cover"><button class="co-qr-show" type="button" data-qr-show>Show QR code</button><span class="co-spin" aria-hidden="true"></span></div>
      </div>
      <p class="co-qr-msg" data-qr-msg aria-live="polite"></p>
      ${logoRow()}
    </div>
    ${gw.mode === 'demo' && !company ? '<div class="co-note co-test-note co-qr-test" hidden><b>Test mode</b><span>Play the customer\'s phone:</span><button class="co-link" type="button" data-qr-sim="paid">Customer scans and pays</button><button class="co-link" type="button" data-qr-sim="declined">Bank declines</button></div>' : ''}
    ${!company && gw.mode === 'live' && order?.testPayments ? '<p class="co-note co-test-note"><b>Test mode</b><span>This QR code is for testing only. Don\'t scan it with a real UPI app; test with a test card instead.</span></p>' : ''}
    <p class="co-qr-guard">${company
      ? 'Open any UPI app, scan this code and pay.'
      : 'Do not hit back or close this screen until the transaction is complete'}</p>`;
}

// UPI on a phone: one button per app (a phone cannot scan its own screen)
function appsPane(){
  return `${paneHead('Pay with a UPI app')}
    <p class="co-amt-line">Amount <b data-amt></b></p>
    <div class="co-apps">${gw.upiApps().map(a => `<button class="co-app" type="button" data-app="${a.id}" data-app-name="${esc(a.name)}">${LOGOS[a.id]
      ? `<img src="${LOGOS[a.id]}" alt=""><b class="sr">Pay with ${esc(a.name)}</b>`
      : `<span class="co-app-any">${ICONS.phone}</span><b><span class="sr">Pay with </span>${esc(a.name)}</b>`}<i aria-hidden="true">→</i></button>`).join('')}</div>
    <p class="co-note">${ICONS.lock}<span>Your UPI app opens with the amount filled in. Enter your UPI PIN there, then come back here: your order confirms by itself. We never ask for your UPI PIN on this website.</span></p>
    ${gw.mode === 'demo' ? '<p class="co-note co-test-note"><b>Test mode</b><span>A test screen shows what happens in the UPI app and lets you pick the outcome.</span></p>' : ''}`;
}

// Card: the details go from this page straight to the payment network (never to our server); the bank's OTP page opens after "Pay"
function cardPane(){
  return `<div class="co-cardbox">
      <div class="field"><label for="co-cnum">Card Number</label><div class="co-cin co-cin-num"><input id="co-cnum" name="cnum" inputmode="numeric" autocomplete="cc-number" placeholder="XXXX XXXX XXXX XXXX" maxlength="19" aria-describedby="co-cnum-err"><span class="co-brand" data-brand aria-live="polite"></span><span class="co-cin-ic" aria-hidden="true">${ICONS.cardChip}</span></div><small class="co-ferr" id="co-cnum-err"></small></div>
      <div class="co-card-row">
        <div class="field"><label for="co-cexp">Valid Thru</label><div class="co-cin"><input id="co-cexp" name="cexp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM / YY" maxlength="5" aria-describedby="co-cexp-err"></div><small class="co-ferr" id="co-cexp-err"></small></div>
        <div class="field"><label for="co-ccvv">CVV</label><div class="co-cin"><input id="co-ccvv" name="ccvv" type="password" inputmode="numeric" autocomplete="cc-csc" placeholder="CVV" maxlength="4" aria-describedby="co-ccvv-err"><span class="co-cin-ic co-cvv-help" title="The 3-digit number on the back of your card (4 digits on the front for Amex)" aria-hidden="true">${ICONS.help}</span></div><small class="co-ferr" id="co-ccvv-err"></small></div>
      </div>
      <button class="co-paybtn" type="submit">Pay <span data-amt></span></button>
    </div>
    <p class="co-card-note"><b>Note:</b> Please ensure your card can be used for online transactions. Your card details are encrypted and sent securely to your bank; TranzLife never stores them.</p>
    ${gw.mode === 'demo' ? '<p class="co-note co-test-note"><b>Test mode</b><span>Use a test number such as 4111 1111 1111 1111 with any future expiry.</span></p>' : ''}`;
}

function template(){
  const demo = gw.mode === 'demo';
  return `
<div class="co-scrim" data-co-close></div>
<div class="co-panel">
 <div class="co-scroll" data-lenis-prevent>
  <header class="co-head">
    <div class="co-title"><p class="co-eyebrow">${ICONS.lock} Secure checkout</p><h3 id="coTitle">Checkout</h3></div>
    <ol class="co-steps" aria-label="Checkout steps"><li data-step="details"><span>1</span>Details</li><li data-step="pay"><span>2</span>Payment</li><li data-step="done"><span>3</span>Done</li></ol>
    <button class="x co-x" type="button" data-co-close aria-label="Close checkout">×</button>
  </header>
  <header class="co-done-top" data-done-top hidden>
    <div class="co-done-brand">
      <span class="co-done-pill" aria-hidden="true">${ICONS.check}</span>
      <span>Order Confirmation</span>
    </div>
    <button class="x co-x" type="button" data-co-close aria-label="Close checkout">×</button>
  </header>
  ${demo ? '<p class="co-test"><b>Test mode</b><span>No real money moves. Connect the payment server to take real payments.</span></p>' : ''}
  <div class="co-body">
    <div class="co-main">
      <form class="co-view co-details" data-view="details" novalidate>
        <h4 class="co-h" tabindex="-1">Where should we deliver?</h4>
        <div class="co-acct" data-co-acct hidden></div>
        <fieldset class="co-saved" data-co-saved hidden></fieldset>
        <div class="co-grid">
          ${field('name', 'Full name', { auto:'name', ph:'Your name', full:true })}
          ${field('phone', 'Mobile number', { type:'tel', auto:'tel-national', ph:'98765 43210', mode:'tel' })}
          ${field('email', 'Email', { type:'email', auto:'email', ph:'you@example.com' })}
          ${field('address', 'Address', { auto:'street-address', ph:'House no., street, area', full:true })}
          ${field('city', 'Town or city', { auto:'address-level2', ph:'City' })}
          ${field('pincode', 'PIN code', { auto:'postal-code', ph:'560001', mode:'numeric' })}
          <div class="field full"><label for="co-state">State</label><select id="co-state" name="state" autocomplete="address-level1" aria-describedby="co-state-err"><option value="">Choose your state</option>${STATES.map(s => `<option>${s}</option>`).join('')}</select><small class="co-ferr" id="co-state-err"></small></div>
        </div>
        <p class="co-err" role="alert" hidden></p>
        <button class="btn-cream co-cta" type="submit"><span>Continue to payment</span><i aria-hidden="true">→</i></button>
      </form>

      <div class="co-view co-pay" data-view="pay" hidden>
        <div class="co-pay-head"><h4 class="co-h" tabindex="-1">How would you like to pay?</h4><button class="co-link co-pay-back" type="button" data-co-back>${ICONS.back}<span>Change address</span></button></div>
        <p class="co-reorder" role="status"><span class="co-spin" aria-hidden="true"></span><span>Updating your order for the new amount…</span></p>
        <div class="co-paybox">
          <div class="co-methods" role="tablist" aria-label="Payment method" aria-orientation="vertical">
            ${gw.methods.map(m => `<button class="co-method" type="button" role="tab" id="coTab-${m}" aria-controls="coPane-${m}" data-m="${m}"><span class="co-method-ic">${ICONS[m]}</span><span><b>${TABS[m].label}</b><small>${TABS[m].sub}</small></span></button>`).join('')}
          </div>
          <div class="co-panes">
            <p class="co-err" role="alert" hidden></p>
            <div class="co-pane" id="coPane-upi" role="tabpanel" aria-labelledby="coTab-upi" data-pane="upi"></div>
            ${gw.methods.includes('card') ? `<form class="co-pane co-card" id="coPane-card" role="tabpanel" aria-labelledby="coTab-card" data-pane="card" novalidate hidden>${cardPane()}</form>` : ''}
            <div class="co-pane co-hosted" id="coPane-hosted" data-pane="hosted" hidden>
              <span class="co-hosted-ic" aria-hidden="true">${ICONS.lock}</span>
              <h5 class="co-pane-h">Pay <span data-amt></span> securely</h5>
              <p class="co-pane-sub">Choose UPI, a debit or credit card, or net banking in the payment window. Your bank may ask for an OTP to confirm.</p>
              <button class="btn-cream co-cta" type="button" data-hosted-pay><span>Pay <b data-amt></b></span><i aria-hidden="true">→</i></button>
              <p class="co-hosted-safe">${ICONS.lock}<span>Your card details and UPI PIN go straight to the secure payment window, never to this website.</span></p>
              <button class="co-link" type="button" data-hosted-other>Pay another way</button>
            </div>
          </div>
        </div>
      </div>

      <div class="co-view co-done" data-view="done" aria-live="polite" hidden></div>
    </div>

    <details class="co-summary">
      <summary><span>Order summary</span><b data-sum-total></b></summary>
      <details class="co-items-fold" open>
        <summary class="co-items-toggle"><span>Items (<b data-items-count></b>)</span><span class="co-items-chev" aria-hidden="true">⌄</span></summary>
        <div class="co-items"></div>
      </details>
      <dl class="co-totals"></dl>
      <p class="co-sum-ref">Order <b data-ref></b> · Deliver to <span data-to></span></p>
      <p class="co-tax">Prices include all taxes. Ships in 1–3 business days · <a href="policies.html#shipping" target="_blank" rel="noopener">Shipping Policy</a> · <a href="policies.html#refunds" target="_blank" rel="noopener">Refunds</a></p>
      <p class="sr" role="status" data-sum-live></p>
    </details>
  </div>
 </div>
  <div class="co-busy" hidden><span class="co-spin" aria-hidden="true"></span><p role="status"></p><button class="co-link" type="button" data-busy-cancel hidden>Cancel payment</button></div>
  <div class="co-sim" hidden><div class="co-sim-card" role="dialog" aria-modal="true" aria-labelledby="coSimTitle"></div></div>
</div>`;
}

// ---------- small helpers ----------
const els = sel => $$(sel, box);
// covers the dialog while something is happening; `cancellable` adds a Cancel button (waiting for a UPI app or the bank)
function setBusy(msg, cancellable = false){
  busy = !!msg; const b = $('.co-busy', box), x = $('[data-busy-cancel]', b);
  b.hidden = !msg; $('p', b).textContent = msg || '';
  x.hidden = !cancellable; if (cancellable) x.focus({ preventScroll:true });
}
function showErr(msg){ const e = $(`[data-view="${view}"] .co-err`, box); if (!e) return; e.hidden = !msg; e.textContent = msg || ''; }
function setFieldErr(id, msg){
  const input = $(`#co-${id}`, box), out = $(`#co-${id}-err`, box);
  if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  if (out) out.textContent = msg || '';
}
const setText = (sel, text) => els(sel).forEach(el => { el.textContent = text; });

function setView(v){
  view = v;
  const isPay = v === 'pay', isDone = v === 'done';
  els('[data-view]').forEach(el => { el.hidden = el.dataset.view !== v; });
  const steps = ['details', 'pay', 'done'];
  els('.co-steps li').forEach(li => {
    const i = steps.indexOf(li.dataset.step), at = steps.indexOf(v);
    li.classList.toggle('on', i === at); li.classList.toggle('past', i < at);
    if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  $('.co-head', box).hidden = isDone;
  $('[data-done-top]', box).hidden = !isDone;
  const fold = $('.co-items-fold', box);
  if (fold) fold.open = true;
  box.classList.toggle('co-is-pay', isPay);
  box.classList.toggle('co-is-done', isDone);
  const h = $(`[data-view="${v}"] .co-h`, box);
  if (h) h.focus({ preventScroll:true });
  $('.co-scroll', box).scrollTop = 0;
}

// The order summary. Each item has − n + (hidden on the receipt, which shows "n × price" instead). − on the last one of a
// product is a bin that takes it out of the order, except for the only product left. `focus` = { id, d }: the button that
// was just clicked, which keeps the focus after the redraw.
function renderSummary(p, focus){
  const only = p.items.length === 1;
  $('.co-items', box).innerHTML = p.items.map(i => {
    const name = esc(i.name), last = i.qty === 1;
    return `<div class="co-item">${thumbs[i.id] ? `<img src="${thumbs[i.id]}" alt="">` : '<span></span>'}
      <div><b>${name}</b><small><span class="co-q">${i.qty} × </span>${inr(i.price)}<span class="co-each"> each</span></small>
        <div class="co-qty" role="group" aria-label="${name}: ${i.qty}">
          <button type="button" data-qty="-1" data-id="${i.id}" aria-label="${last ? `Remove ${name} from the order` : `One less ${name}`}"${last && only ? ' disabled title="Your order needs at least one product"' : ''}>${last && !only ? ICONS.trash : '−'}</button>
          <output>${i.qty}</output>
          <button type="button" data-qty="1" data-id="${i.id}" aria-label="One more ${name}"${i.qty >= SHIPPING.maxQty ? ` disabled title="Up to ${SHIPPING.maxQty} of each product"` : ''}>+</button>
        </div>
      </div><span>${inr(i.total)}</span></div>`;
  }).join('');
  if (focus){
    const same = $(`.co-qty button[data-id="${focus.id}"][data-qty="${focus.d}"]:not(:disabled)`, box);
    (same || $(`.co-qty button[data-id="${focus.id}"]:not(:disabled)`, box) || $('.co-summary summary', box)).focus({ preventScroll:true });
  }
  const totalQty = p.items.reduce((s, i) => s + Number(i.qty || 0), 0);
  const more = p.shipping ? `<p class="co-free">Add ${inr(SHIPPING.freeFrom - p.subtotal)} more for free delivery.</p>` : '';
  $('.co-totals', box).innerHTML = `<div><dt>Subtotal (${totalQty} ${totalQty === 1 ? 'item' : 'items'})</dt><dd>${inr(p.subtotal)}</dd></div><div><dt>Delivery</dt><dd>${p.shipping ? inr(p.shipping) : 'Free'}</dd></div>${more}<div class="co-grand"><dt>Total Amount</dt><dd>${inr(p.total)}</dd></div>`;
  setText('[data-items-count]', String(totalQty));
  setText('[data-sum-total]', inr(p.total));
  setText('[data-amt]', inr(p.total));
}

// shows only the tabs this order can use and builds the UPI tab for this device; gets the payment ready ahead of the first tap
function fillPayment(o){
  setText('[data-ref]', o.ref);
  $('[data-to]', box).textContent = `${o.customer.city}, ${o.customer.pincode}`;
  els('.co-method').forEach(b => { b.hidden = !o.methods.includes(b.dataset.m); });
  upiView = o.upiMode === 'company' ? 'company' : gw.device() === 'desktop' ? 'qr' : 'apps';
  renderUpi();
  clearCard();
  gw.prepare(o);
}
function renderUpi(){
  stopQr();
  $('[data-pane="upi"]', box).innerHTML = upiView === 'apps' ? appsPane() : qrPane(upiView === 'company');
  setText('[data-amt]', inr(order.total));
  if (upiView === 'qr') setQrState('idle');
}
const shownMethods = () => els('.co-method').filter(b => !b.hidden).map(b => b.dataset.m);
// the payment step for this order: the one Pay button (hosted checkout window), or the UPI / Card tabs
function showPay(){
  const hosted = !!order.hosted;
  box.classList.toggle('co-is-hosted', hosted);
  if (!hosted) return selectMethod(order.methods.includes(method) ? method : order.methods[0], true);
  stopQr(); showErr('');
  els('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== 'hosted'; });
}

// ---------- step 1: details ----------
async function submitDetails(e){
  e.preventDefault(); if (busy) return;
  if (!currentUser()) return showErr('Please log in to place your order (the Log in link above).'); // logged out in another tab
  const checked = checkCustomer(Object.fromEntries(new FormData(e.target))), errors = checked.errors;
  ['name', 'phone', 'email', 'address', 'city', 'pincode', 'state'].forEach(k => setFieldErr(k, errors?.[k]));
  if (errors){ showErr('Please check the highlighted details.'); $(`#co-${Object.keys(errors)[0]}`, box).focus(); return; }
  customer = checked.customer; showErr('');
  setBusy('Creating your order…');
  try { order = await gw.createOrder({ lines, customer, replaces:unpaidRef }); unpaidRef = order.ref; }
  catch(err){ setBusy(''); showErr(err.message); return; }
  setBusy('');
  renderSummary(order); fillPayment(order);
  setView('pay'); showPay();
}

// ---------- quantities in the order summary ----------
// − / + in the summary: re-prices the order, keeps the bag in step (cart.js listens for `tl:qty`), and on the payment step
// makes the order again, because the order (and its QR code) is for the old amount.
function changeQty(id, d){
  if (busy || view === 'done') return;
  const line = lines.find(l => l.id === id); if (!line) return;
  const n = line.qty + d;
  if (n > canBuy(id)){
    const left = canBuy(id);
    return toast(left < SHIPPING.maxQty ? `Only ${left} of ${findProduct(id)?.name || 'this product'} left` : `You can order up to ${SHIPPING.maxQty} of each product`);
  }
  if (n < 1 && lines.length === 1) return; // an order needs a product (the button is disabled too)
  const next = n < 1 ? lines.filter(l => l.id !== id) : lines.map(l => l.id === id ? { ...l, qty:n } : l);
  let priced;
  try { priced = priceOrder(next, shopProducts()); } catch(err){ return toast(err.message); }
  lines = next;
  renderSummary(priced, { id, d });
  const name = findProduct(id)?.name || 'The product';
  $('[data-sum-live]', box).textContent = `${n < 1 ? `${name} removed.` : `${name}: ${n}.`} Total ${inr(priced.total)}.`;
  document.dispatchEvent(new CustomEvent('tl:qty', { detail:{ id, qty:Math.max(0, n), temporary:temporaryCart } }));
  if (view === 'pay') queueReorder();
}

// Payment step: nothing can be paid until the new order exists (the payment area is greyed out). Waits for the last of
// several quick clicks, then creates the order again for the same customer.
function queueReorder(){
  stopQr(); showErr('');
  order = null; payRun++;
  box.classList.add('co-reordering');
  clearTimeout(reorderTimer);
  const run = ++reorderRun;
  reorderTimer = setTimeout(async () => {
    let o;
    try { o = await gw.createOrder({ lines, customer, replaces:unpaidRef }); unpaidRef = o.ref; }
    catch(err){
      if (run !== reorderRun) return;
      box.classList.remove('co-reordering');
      setView('details'); showErr(`${err.message} Please try again.`);
      return;
    }
    if (run !== reorderRun || view !== 'pay') return;
    box.classList.remove('co-reordering');
    // the server's prices (the same maths), keeping the focus on the − / + the customer was using
    const f = document.activeElement?.closest?.('.co-qty button');
    order = o; renderSummary(order, f && box.contains(f) ? { id:f.dataset.id, d:f.dataset.qty } : null); fillPayment(order);
    showPay();
  }, REORDER_MS);
}
function cancelReorder(){ clearTimeout(reorderTimer); reorderRun++; box?.classList.remove('co-reordering'); }

// ---------- step 2: pay ----------
function selectMethod(m, force){
  if (m === method && !force) return;
  if (m !== 'upi') stopQr();
  method = m; showErr('');
  els('.co-method').forEach(b => { const on = b.dataset.m === m; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  els('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== m; });
}

// --- The checkout window (order.hosted): one Pay button opens the payment gateway's own window over this page, where the
// customer picks UPI, card (the bank's OTP step is inside it) or net banking. gw.payHosted runs straight from the tap.
function payHosted(){
  if (busy || !order?.hosted) return;
  showErr(''); const run = ++payRun;
  const pay = gw.payHosted(order, { onWaiting:() => { if (run === payRun) setBusy('Confirming your payment with your bank…'); } });
  payCancel = pay.cancel; setBusy('Complete your payment in the window that opened…', true);
  pay.done.then(r => {
    if (run !== payRun) return;
    payCancel = null; setBusy('');
    placed({ status:r.status, paymentId:r.paymentId || null, utr:null, via:'online', paidWith:'Online payment' });
  }, err => {
    if (run !== payRun) return;
    payCancel = null; setBusy('');
    if (err.code === 'cancelled') return;
    if (err.code === 'unavailable') return otherWay('unavailable');
    showErr(err.message);
  });
}

// The customer chose "Pay another way", or the window could not open (why 'unavailable'): the page's own UPI and Card tabs
// take over. If the payment had just arrived, the order is paid after all.
async function otherWay(why){
  if (busy || !order?.hosted) return;
  const was = order; showErr(''); payRun++;
  setBusy('One moment…');
  try {
    const o = await gw.otherWay(was, why);
    if (order !== was) return setBusy('');
    order = { ...was, ...o, hosted:null, upiMode:o.upiQr ? 'gateway' : 'company' };
    setBusy(''); fillPayment(order); showPay();
    if (why === 'unavailable') showErr("We couldn't open the payment window here, so you can pay with UPI or a card below instead.");
  } catch(err){
    setBusy('');
    if (err.code === 'paid'){
      try {
        const s = await gw.status(was);
        if (s.status === 'paid') return placed({ status:'paid', paymentId:s.paymentId || null, utr:null, via:'online', paidWith:'Online payment' });
      } catch(e){}
    }
    showErr(err.message);
  }
}

// --- UPI on a computer: the QR code for this order. It lasts 10 minutes; the page confirms by itself once it is paid.
function setQrState(st){
  const card = $('.co-qrcard', box); if (!card || upiView === 'apps') return;
  card.dataset.qrState = st;
  const btn = $('[data-qr-show]', card), msg = $('[data-qr-msg]', card), test = $('.co-qr-test', box), img = $('.co-qr-img', card);
  btn.textContent = st === 'expired' ? 'Show new QR code' : 'Show QR code';
  msg.innerHTML = st === 'live'
    ? '<span class="co-dot" aria-hidden="true"></span><span>Waiting for your payment</span><span class="co-qr-left" aria-hidden="true"> · <b data-qr-left></b> left</span>'
    : QR_TEXT[st];
  if (test) test.hidden = st !== 'live';
  if (st !== 'live'){
    img.innerHTML = qrSvg(DECOY, ''); img.setAttribute('aria-hidden', 'true');
    $('.co-qrbox', card).classList.remove('is-picture', 'is-framed', 'is-framed-whole');
  }
}

function showQr(){
  if (busy || !order || qrPay) return;
  showErr(''); const run = ++payRun;
  setQrState('loading');
  const pay = gw.showQr(order, { onQr:q => {
    if (run !== payRun) return;
    if (q.expired) return stopQr('expired');
    setQrState('live');
    const img = $('.co-qr-img', box), label = `UPI QR code: pay ${inr(order.total)} to TranzLife Biosciences`;
    if (q.upi || q.uri) img.innerHTML = qrSvg(q.upi || q.uri, label);
    else showQrPicture(img, q.image, label, q.framed);
    img.removeAttribute('aria-hidden');
    startQrTimer(q.expiresAt);
  } });
  qrPay = pay;
  pay.done.then(r => {
    if (run !== payRun) return;
    endQr();
    placed({ status:r.status, paymentId:r.paymentId, utr:r.utr, via:'upi', paidWith:'UPI · QR code' });
  }, err => {
    if (run !== payRun) return;
    endQr();
    // No gateway could make a QR code right now. Cards and UPI apps on a phone still confirm by themselves, so the
    // customer is sent there, not to TranzLife's own QR code: a payment to that one is never confirmed (there is no UTR
    // step any more) and the order would expire.
    setQrState('idle');
    if (err.code === 'qr_unavailable') showErr("We can't show a QR code right now. Please pay by card, or open this page on your phone and pay with your UPI app.");
    else if (err.code !== 'cancelled') showErr(err.message);
  });
}
// A gateway's picture of the QR code, when it gives no upi:// link to draw. framed: a tall card (674 × 1644: the
// gateway's name on top, then a white card with the BHIM / UPI logos, the QR code and "Scan & pay with any UPI app", then
// the business name); the box shows just that white card. A framed picture of any other size (the design changed) is
// shown whole, so the QR code is never cut off.
const FRAMED_QR = { width:674, height:1644 };
function showQrPicture(holder, src, label, framed){
  const qrBox = holder.closest('.co-qrbox');
  holder.innerHTML = `<img src="${esc(src)}" alt="${esc(label)}" decoding="async">`;
  const im = $('img', holder);
  qrBox.classList.add(framed ? 'is-framed' : 'is-picture');
  if (framed) im.addEventListener('load', () => {
    if (im.naturalWidth !== FRAMED_QR.width || im.naturalHeight !== FRAMED_QR.height) qrBox.classList.add('is-framed-whole');
  }, { once:true });
}

// TranzLife's own QR code: it is the same for every try, so "Show QR code" just uncovers it, for the same 10 minutes
// as the order's own QR code (the countdown shows under it); when the time is up it is covered again: "Show new QR code"
function revealCompanyQr(){
  if (!order?.upi) return;
  const card = $('.co-qrcard', box); if (!card) return;
  setQrState('live');
  const img = $('.co-qr-img', card);
  img.innerHTML = qrSvg(order.upi.uri, `UPI QR code: pay ${inr(order.total)} to ${order.upi.name}`);
  img.removeAttribute('aria-hidden');
  startQrTimer(Date.now() + QR_MINUTES * 60000);
}
function endQr(){ qrPay = null; clearInterval(qrTimer); qrTimer = 0; }
// stops the QR code payment that is showing (tab change, expiry, closing); `st` is what the QR card shows next
function stopQr(st = 'idle'){
  if (!qrPay){ if (qrTimer){ endQr(); setQrState(st); } return; }   // TranzLife's own QR code: stop its countdown
  const p = qrPay; payRun++; endQr(); p.cancel();
  setQrState(st);
}
function startQrTimer(until){
  clearInterval(qrTimer);
  const tick = () => {
    const left = Math.max(0, Math.ceil((until - Date.now()) / 1000)), out = $('[data-qr-left]', box);
    if (out) out.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (left) return;
    if (qrPay) stopQr('expired');
    else { endQr(); setQrState('expired'); }   // TranzLife's own QR code: nothing to cancel, just cover it again
  };
  tick(); qrTimer = setInterval(tick, 1000);
}

// --- UPI on a phone: an app button was tapped. gw.payUpi runs straight from the tap (no await before it), because a
// UPI app can only be opened by one.
function payUpi(btn){
  if (busy || !order) return;
  const app = btn.dataset.app, name = btn.dataset.appName;
  showErr(''); const run = ++payRun;
  const pay = gw.payUpi(order, { app, ask });
  if (gw.mode === 'live'){ payCancel = pay.cancel; setBusy(`Waiting for ${name}… Enter your UPI PIN in ${name}, then come back here.`, true); }
  pay.done.then(r => {
    if (run !== payRun) return;
    payCancel = null; setBusy('');
    placed({ status:r.status, paymentId:r.paymentId, utr:r.utr, via:'upi', paidWith:`UPI · ${name}` });
  }, err => {
    if (run !== payRun) return;
    payCancel = null; setBusy('');
    if (err.code !== 'cancelled') showErr(err.message);
    btn.focus({ preventScroll:true });
  });
}

// --- Card. gw.payCard runs straight from the submit (no await before it), because the bank's page opens in a window.
const CARD_FIELDS = ['cnum', 'cexp', 'ccvv'];
function clearCard(){
  const f = $('.co-card', box); if (!f) return;
  f.reset(); CARD_FIELDS.forEach(k => setFieldErr(k, '')); showBrand('');
}
function showBrand(num){
  const out = $('[data-brand]', box); if (out) out.textContent = BRAND_NAMES[cardBrand(num)] || '';
}
function payCard(e){
  e.preventDefault(); if (busy || !order) return;
  const f = e.target, v = k => f.elements[k].value.trim();
  const number = v('cnum').replace(/\D/g, ''), brand = cardBrand(number), exp = parseExpiry(v('cexp')), name = order.customer.name;
  const errors = {};
  if (number.length !== cardLength(number)) errors.cnum = `Enter all ${cardLength(number)} digits of your card number.`;
  else if (!luhn(number)) errors.cnum = 'Enter a valid card number.';
  if (!exp) errors.cexp = 'Enter a valid expiry date (MM/YY) that has not passed.';
  if (!validCvv(v('ccvv'), brand)) errors.ccvv = brand === 'amex' ? 'Enter the 4-digit CVV.' : 'Enter the 3-digit CVV.';
  CARD_FIELDS.forEach(k => setFieldErr(k, errors[k]));
  if (Object.keys(errors).length){ showErr(''); $(`#co-${Object.keys(errors)[0]}`, box).focus(); return; }
  showErr(''); const run = ++payRun;
  const card = { number, name, month:exp.month, year:exp.year, cvv:v('ccvv') };
  const pay = gw.payCard(order, { card, ask });
  f.elements.ccvv.value = ''; // never keep the CVV on the page
  if (isDefaultCard(card)) setBusy('Processing your payment…');
  else if (gw.mode === 'live'){ payCancel = pay.cancel; setBusy('Waiting for your bank… Complete the OTP check in the window that opened.', true); }
  const label = `${BRAND_NAMES[brand] || 'Card'} •••• ${number.slice(-4)}`;
  pay.done.then(r => {
    if (run !== payRun) return;
    payCancel = null; setBusy(''); clearCard();
    placed({ status:r.status, paymentId:r.paymentId, utr:null, via:'card', paidWith:`Card · ${label}`, brand, last4:number.slice(-4) });
  }, err => {
    if (run !== payRun) return;
    payCancel = null; setBusy('');
    if (err.code === 'cancelled') return;
    showErr(err.message);
    f.elements.ccvv.focus({ preventScroll:true });
  });
}

// test mode only: a panel standing in for the UPI app (UPI on a phone)
// The UPI stand-in shows what happens on the customer's phone, step by step, and lets the tester pick the outcome.
// It has no PIN box on purpose: the UPI PIN is typed only inside the UPI app, never on a website.
const simUpi = req => {
  const app = esc(req.app), amt = inr(req.amount);
  return `<p class="co-sim-tag">Test mode · inside ${app}</p>
    <h4 id="coSimTitle">Pay ${amt}</h4>
    <ol class="co-sim-steps">
      <li><span>${app} opens on the customer's phone, with the payment already filled in.</span></li>
      <li><span>${app} shows <b>Pay ${amt} to TranzLife Biosciences</b>. The customer picks their bank account and enters their <b>UPI PIN in ${app}</b>.</span></li>
      <li><span>The bank approves, the payment network tells our server, and this page confirms by itself.</span></li>
    </ol>
    <p class="co-sim-safe">${ICONS.lock}<span>The UPI PIN never reaches this website. Only the customer's bank checks it.</span></p>
    <div class="co-sim-btns">
      <button class="btn-cream" type="button" data-sim="paid"><span>Customer pays ${amt}</span><i aria-hidden="true">→</i></button>
      <div class="co-sim-alt"><button class="co-link" type="button" data-sim="declined">Bank declines</button><button class="co-link" type="button" data-sim="no">Customer backs out</button></div>
    </div>`;
};

// test mode only: a panel standing in for the bank's OTP page (card)
const simCard = req => {
  const amt = inr(req.amount);
  return `<p class="co-sim-tag">Test mode · your bank's page</p>
    <h4 id="coSimTitle">Pay ${amt}</h4>
    <ol class="co-sim-steps">
      <li><span>The bank of the card ending <b>${esc(req.last4)}</b> opens its secure page.</span></li>
      <li><span>The customer enters the <b>OTP</b> the bank sends to their phone.</span></li>
      <li><span>The bank approves, the payment network tells our server, and this page confirms by itself.</span></li>
    </ol>
    <p class="co-sim-safe">${ICONS.lock}<span>The OTP is typed on the bank's page, never on this website.</span></p>
    <div class="co-sim-btns">
      <button class="btn-cream" type="button" data-sim="paid"><span>Customer pays ${amt}</span><i aria-hidden="true">→</i></button>
      <div class="co-sim-alt"><button class="co-link" type="button" data-sim="declined">Bank declines</button><button class="co-link" type="button" data-sim="no">Customer backs out</button></div>
    </div>`;
};

// resolves with the outcome picked (UPI / card: 'paid' | 'declined'), or null when cancelled
function ask(req){
  setBusy('');
  return new Promise(resolve => {
    const sim = $('.co-sim', box), card = $('.co-sim-card', sim), back = document.activeElement;
    card.innerHTML = req.kind === 'card' ? simCard(req) : simUpi(req);
    sim.hidden = false;
    const done = v => { sim.hidden = true; sim.onclick = null; simClose = null; card.innerHTML = ''; if (back && box.contains(back)) back.focus(); setBusy(v === null ? '' : 'Confirming your payment…'); resolve(v); };
    simClose = () => done(null);
    sim.onclick = e => { const b = e.target.closest('[data-sim]'); if (b) done(b.dataset.sim === 'no' ? null : b.dataset.sim); };
    ($('[data-sim]', card)).focus();
  });
}

// ---------- step 3: submitted / confirmed ----------
// st: { status:'paid'|'processing'|'verifying', utr, paymentId, via:'upi'|'card', paidWith }
function placed(st){
  unpaidRef = null; // paid (or sent for checking): nothing left to replace
  order.placedAt ||= new Date().toISOString();
  recordOrder({ ...order, method:st.via, utr:st.utr, paymentId:st.paymentId, brand:st.brand, last4:st.last4 }, st.status);
  renderDone(st); setView('done');
  document.dispatchEvent(new CustomEvent('tl:ordered', { detail:{ ref:order.ref, total:order.total, status:st.status, method:st.via, temporary:temporaryCart } }));
  if (st.status !== 'paid') startPolling(st);
}

const DONE_TEXT = {
  paid:{ title:'Order confirmed', badge:'Confirmed', lead:(first, total) => `Thank you, ${first}. Your order for ${total} is confirmed.` },
  // the payment gateway has the payment, the bank's final word is still on its way
  processing:{ title:'Payment received', badge:'Processing', status:'Confirming your payment with your bank. This page updates by itself.',
    lead:(first, _total, phone) => `Thank you, ${first}. Your bank is finishing the payment, which usually takes under a minute. If it doesn't go through, any money taken is returned automatically, and we'll contact you on +91 ${phone}.` },
  // TranzLife's own QR code: TranzLife checks the UTR by hand
  verifying:{ title:'Order placed', badge:'Verifying', status:'Verifying your payment. This page updates by itself.',
    lead:(first, _total, phone) => `Thank you, ${first}. We're matching your UTR with the payment in our bank account. Once it's verified, your order is confirmed and we'll contact you on +91 ${phone}.` }
};

function renderDone({ status, utr, paymentId, via, paidWith }){
  const o = order, c = o.customer, first = esc(c.name.split(' ')[0]), paid = status === 'paid', demo = gw.mode === 'demo';
  const t = DONE_TEXT[status] || DONE_TEXT.verifying, showUtr = via === 'upi' && utr;
  const placedText = dayDateTime(o.placedAt || new Date().toISOString());
  const methodText = paidWith || METHOD_NAMES[via] || 'Card';
  const ordHref = `${location.protocol === 'file:' ? '' : '/'}account.html#orders/${esc(o.ref)}`;
  $('[data-view="done"]', box).innerHTML = `
    <section class="co-done-hero${paid ? '' : ' is-wait'}">
      <div class="co-done-toprow">
        <div class="co-done-mark${paid ? '' : ' wait'}">${paid ? ICONS.check : ICONS.wait}</div>
        <div class="co-done-copy">
          <span class="co-done-badge${paid ? '' : ' wait'}">${t.badge}</span>
          <h4 class="co-h" tabindex="-1">${t.title}</h4>
          <p class="co-lead">${t.lead(first, esc(inr(o.total)), esc(c.phone))}</p>
        </div>
      </div>
      ${t.status ? `<p class="co-status"><span class="co-dot" aria-hidden="true"></span>${t.status}</p>` : ''}
      <dl class="co-receipt">
        <div><dt>Order ID</dt><dd>${esc(o.ref)}</dd></div>
        <div><dt>${paid ? 'Amount paid' : 'Order total'}</dt><dd>${inr(o.total)}</dd></div>
        <div><dt>Placed on</dt><dd>${esc(placedText)}</dd></div>
        <div><dt>Paid with</dt><dd>${esc(methodText)}</dd></div>
        ${showUtr ? `<div><dt>UTR</dt><dd>${esc(utrText(utr))}</dd></div>` : ''}
        ${paymentId ? `<div${showUtr ? '' : ' class="full"'}><dt>Payment ID</dt><dd>${esc(paymentId)}</dd></div>` : ''}
      </dl>
    </section>

    <section class="co-done-card">
      <div class="co-done-card-h">${ICONS.pin}<h5>Delivery address</h5></div>
      <p class="co-done-name"><b>${esc(c.name)}</b><span>+91 ${esc(c.phone)}</span></p>
      <p class="co-done-addr">${esc(c.address)}, ${esc(c.city)}, ${esc(c.state)} ${esc(c.pincode)}</p>
      <ol class="co-done-track" aria-label="Order progress">
        <li class="on"><span aria-hidden="true">${paid ? ICONS.check : '•'}</span><div><b>${paid ? 'Order Confirmed' : 'Order Placed'}</b><small>${esc(placedText)}</small></div></li>
        <li><span aria-hidden="true">2</span><div><b>Preparing to Pack</b><small>${paid ? 'Dispatched in 1–3 business days' : 'Starts once payment confirms'}</small></div></li>
        <li><span aria-hidden="true">3</span><div><b>Delivery Updates</b><small>Metro 3–7 · urban 5–8 · remote 7–12 business days</small></div></li>
      </ol>
    </section>

    ${demo && paid ? '<p class="co-note co-test-note"><b>Test payment</b><span>No money moved.</span></p>' : ''}
    <div class="co-done-actions">
      ${currentUser()
        ? `<a class="btn-cream co-cta co-done-primary" href="${ordHref}" data-co-orders><span>View in My Orders</span><i aria-hidden="true">→</i></a>
           <button class="co-done-sec" type="button" data-co-close>Continue shopping</button>`
        : `<button class="btn-cream co-cta co-done-primary" type="button" data-co-close><span>Continue shopping</span><i aria-hidden="true">→</i></button>`}
    </div>`;
}

// asks the server every few seconds whether the payment has been confirmed (or, for a UTR, rejected)
function startPolling(st){
  stopPolling();
  pollCheck = async () => {
    if (!order || view !== 'done') return;
    let s;
    try { s = await gw.status(order); } catch(err){ return; }
    if (s.status === 'paid'){ stopPolling(); renderDone({ ...st, status:'paid', utr:s.utr || st.utr, paymentId:s.paymentId || st.paymentId }); toast('Payment confirmed. Thank you!'); }
    else if (s.status === 'rejected'){ stopPolling(); rejected(s); }
    else if (s.status === 'cancelled'){ stopPolling(); toast('This order was cancelled by TranzLife. Please contact us with your order number.'); }
  };
  poll = setInterval(pollCheck, st.status === 'processing' ? PROCESSING_POLL_MS : POLL_MS);
}
function stopPolling(){ clearInterval(poll); poll = 0; }

// back to the payment step with the reason
function rejected(s){
  setView('pay'); selectMethod('upi', true);
  showErr(`We couldn't verify your payment: ${s.reason} Please contact us with order number ${order.ref}.`);
}

// ---------- open / close ----------
function trapFocus(e){
  const layer = !$('.co-sim', box).hidden ? $('.co-sim-card', box) : $('.co-panel', box);
  const f = $$('a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex="0"]', layer).filter(el => el.tabIndex >= 0 && el.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
}

function build(){
  gw = createGateway();
  if (!gw.methods.includes(method)) method = gw.methods[0];
  box = document.createElement('div');
  box.className = 'co'; box.id = 'checkoutDialog'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'coTitle');
  box.innerHTML = template();
  document.body.appendChild(box);

  accountStrip = initCheckoutAccount($('.co-details', box));
  $('.co-details', box).addEventListener('submit', submitDetails);
  $('.co-details', box).addEventListener('input', e => { if (e.target.name) setFieldErr(e.target.name, ''); });
  const cardForm = $('.co-card', box);
  if (cardForm){
    cardForm.addEventListener('submit', payCard);
    cardForm.addEventListener('input', e => {
      const t = e.target; setFieldErr(t.name, '');
      if (t.name === 'cnum'){ t.value = formatCardNumber(t.value); showBrand(t.value); }
      else if (t.name === 'cexp' && e.inputType !== 'deleteContentBackward') t.value = formatExpiry(t.value);
      else if (t.name === 'ccvv') t.value = t.value.replace(/\D/g, '');
    });
  }

  box.addEventListener('click', e => {
    const t = e.target;
    const ord = t.closest('[data-co-orders]');
    if (ord && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0){
      e.preventDefault();
      const targetHash = `#orders/${encodeURIComponent(order?.ref || '')}`;
      if (/(?:^|\/)account(?:\.html)?\/?$/i.test(location.pathname)){
        closeCheckout();
        if (location.hash === targetHash) window.dispatchEvent(new HashChangeEvent('hashchange'));
        else location.hash = targetHash;
      } else {
        location.assign(ord.href);
      }
      return;
    }
    if (t.closest('[data-co-close]')) return closeCheckout();
    if (t.closest('[data-busy-cancel]')) return payCancel?.();
    if (t.closest('[data-co-back]')){ stopQr(); cancelReorder(); leaveUnpaid(); order = null; setView('details'); return; }
    const q = t.closest('.co-qty button'); if (q) return changeQty(q.dataset.id, +q.dataset.qty);
    if (t.closest('[data-hosted-pay]')) return payHosted();
    if (t.closest('[data-hosted-other]')) return otherWay('choice');
    const m = t.closest('.co-method'); if (m) return selectMethod(m.dataset.m);
    if (t.closest('[data-qr-show]')) return upiView === 'company' ? revealCompanyQr() : showQr();
    const s = t.closest('[data-qr-sim]');
    if (s && qrPay?.simulate){
      $('.co-qr-test', box).hidden = true;
      $('[data-qr-msg]', box).textContent = 'Confirming your payment…';
      return qrPay.simulate(s.dataset.qrSim);
    }
    const a = t.closest('[data-app]'); if (a) return payUpi(a);
  });
  // arrow keys move between the payment methods
  $('.co-methods', box).addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const ids = shownMethods(), i = ids.indexOf(method);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + ids.length) % ids.length;
    selectMethod(ids[next]); $(`#coTab-${ids[next]}`, box).focus();
  });
  box.addEventListener('keydown', e => {
    if (e.key === 'Tab') return trapFocus(e);
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (simClose) return simClose();
    if (payCancel) return payCancel();
    closeCheckout();
  });
  // check again as soon as the shopper comes back to this tab (from their UPI app, say)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && poll) pollCheck?.(); });
  // the summary is open on wide screens and folded on phones
  const wide = matchMedia('(min-width: 861px)');
  const fold = () => { $('.co-summary', box).open = wide.matches; };
  fold(); wide.addEventListener('change', fold);
}

// opens the checkout for the given bag lines [{ id, qty }]; pass { temporary: true } for isolated Buy Again checkouts
// that leave the customer's main saved bag untouched. Returns a message if checkout cannot open.
function openCheckout(bagLines, { temporary = false } = {}){
  let priced;
  try { priced = priceOrder(bagLines, shopProducts()); } catch(err){ return err.message; }
  if (!box) build();
  stopQr(); cancelReorder();
  temporaryCart = !!temporary;
  lines = bagLines.map(l => ({ ...l })); order = null; payRun++; stopPolling();
  renderSummary(priced);
  showErr(''); setView('details');
  accountStrip.refresh();
  lastFocus = document.activeElement;
  box.hidden = false; document.documentElement.classList.add('co-open');
  requestAnimationFrame(() => box.classList.add('open'));
  if (state.lenis) state.lenis.stop();
  const first = $$('.co-details input, .co-details select', box).find(el => !el.value) || $('.co-details .co-cta', box);
  setTimeout(() => first.focus({ preventScroll:true }), 60);
  return null;
}

function closeCheckout(){
  if (busy || !box || box.hidden) return;
  if (simClose) simClose();
  stopQr(); cancelReorder(); stopPolling(); payRun++; clearCard();
  leaveUnpaid();
  refreshCatalogue();   // back to the bag: it shows "Out of stock" for anything that sold out meanwhile
  box.classList.remove('open'); document.documentElement.classList.remove('co-open');
  setTimeout(() => { if (!box.classList.contains('open')) box.hidden = true; }, 350);
  if (state.lenis) state.lenis.start();
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}

export { openCheckout, closeCheckout };
