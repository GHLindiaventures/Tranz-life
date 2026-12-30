// Grounded TranzLife identity, policies, store shipping limits and prompt builder for the Gemini assistant.
// Product prices, descriptions, ingredients, directions and availability come dynamically from the live store
// catalogue (`products.shopCatalogue()`), so admin edits stay in sync automatically.
import { PRODUCT_DETAILS, SHIPPING } from '../../lib/shared.js';

const COMPANY = {
  name: 'TranzLife Biosciences (TRANZ LIFE BIO SCIENCES PVT LTD)',
  tagline: 'Innovating Life Beyond Limits',
  cin: 'U26600TN2026PTC190497',
  address: '6, Flat 2D, 2nd Floor, Desk No 31, Queenscourt, Montieth Road, Egmore, Chennai - 600 008',
  phone: '9150394442',
  privacyPhone: '9150394443',
  email: 'info@tranzlife.in',
  website: 'https://tranzlife.in',
  policiesUrl: 'https://tranzlife.in/policies'
};

const STORE_CHECKOUT = {
  currency: SHIPPING.currency,
  // below freeShippingFromINR the charge is the courier's rate to the customer's PIN code (shipping.rates.js): no fixed fee
  deliveryCharge: 'Free from freeShippingFromINR. Below that it depends on the PIN code and the parcel (size and weight), and checkout shows it as soon as the PIN code is typed, before payment. Never quote a fixed amount.',
  freeShippingFromINR: SHIPPING.freeFrom,
  // payments confirm by themselves through Razorpay or Cashfree; there is no UTR / payment-proof step. Cash on delivery
  // (shipping.rates.js): orders up to SHIPPING.codMax, at the courier's COD rate
  paymentMethods: ['Card (via Razorpay / Cashfree)', 'UPI apps or UPI QR code (via Razorpay / Cashfree)',
    `Cash on delivery (cash or UPI to the delivery partner) for orders up to ₹${SHIPPING.codMax}, where the courier offers it. Its delivery charge is higher: the courier's cash-collection charge is added, and from ₹${SHIPPING.freeFrom} only that charge is paid. Checkout shows the exact amount before the order is placed. Never quote a fixed amount.`],
  noUtr: 'Customers never send a UTR or payment screenshot: the payment confirms automatically at checkout. If money left their account but the order does not show as paid, they should contact us with the order number.',
  accountOrdersUrl: '/account/orders',
  contactFormUrl: '/#contact'
};

const OFFICIAL_POLICIES = {
  terms: {
    url: '/policies/terms',
    eligibility: 'Users must have legal capacity under Indian law. Individuals below 18 should use the site only with parental or guardian involvement.',
    productInformation: 'Packaging images may vary slightly from actual packs; formulations and packaging may update per regulation. Follow all label directions, ingredients, warnings and allergens.',
    ordersAndPayments: 'Orders are subject to acceptance and availability. TranzLife may cancel orders for pricing errors, suspected fraud, stock unavailability, payment/technical errors, or legal/regulatory restrictions.',
    pricingAndTaxes: 'Prices are in INR; storefront prices include applicable taxes and checkout shipping charges are shown before payment.',
    intellectualProperty: "TranzLife trademarks, logos, formulations, designs, content and tagline 'Innovating Life Beyond Limits' cannot be used commercially without prior written permission.",
    liabilityAndLaw: 'Liability limits are subject to non-excludable statutory consumer rights. Governed by Indian law and competent Indian courts.'
  },
  shipping: {
    url: '/policies/shipping',
    coverage: 'Serviceable Indian PIN codes based on courier coverage and stock availability.',
    processingTime: '1–3 business days after payment confirmation (weekends and public holidays processed next business day).',
    deliveryEstimates: 'Indicative timelines (not guaranteed): Metro cities 3–7 business days; other urban locations 5–8 business days; remote locations 7–12 business days.',
    shippingCharges: `Displayed at checkout before payment: free on orders of ₹${SHIPPING.freeFrom} or more; below that, the courier's charge to the customer's PIN code for the parcel's size and weight, shown as soon as the PIN code is typed. Redelivery charges on failed deliveries are communicated beforehand.`,
    tracking: 'Tracking details are shared when shipped and viewable in My Orders.',
    damagedOrMissing: 'Report damaged packaging, missing items, incorrect products or tampered shipments within 48 hours of delivery with order ID and supporting photographs to info@tranzlife.in. This reporting window helps investigate claims and does not restrict statutory consumer rights.',
    failedDelivery: 'If the courier cannot deliver and returns the parcel, the order shows "Delivery unsuccessful" in My Orders. TranzLife contacts the customer to arrange redelivery (any additional shipping charge is told before redelivery) or an eligible refund; the customer can also cancel such an order in My Orders for a refund.'
  },
  refunds: {
    url: '/policies/refunds',
    orderCancellation: 'Allowed before the order has been dispatched (in My Orders or via registered email/contact). Once dispatched, cancellation is not possible; return/refund eligibility applies instead.',
    eligibleReturns: 'Damaged condition, incorrect product delivered, manufacturing defect, product substantially different from description, missing items, or other circumstances required under consumer law.',
    healthAndHygiene: 'Opened, used or tampered consumable products do not ordinarily qualify for change-of-mind returns (does not affect statutory rights for defective, damaged, incorrect or misrepresented products).',
    requestProcedure: 'Submit with Order ID, customer name, registered mobile or email, reason, and supporting photographs/evidence where applicable (My Orders or info@tranzlife.in).',
    requestWindow: 'Return and replacement requests can be made in My Orders only within 48 hours of delivery, for every reason (damaged, missing, wrong, tampered, expired, different from description or defective). After 48 hours the online request closes; the customer should then contact info@tranzlife.in or 9150394442 with the order number and photographs.',
    refundProcessing: 'Initiated within 3–5 business days after approval to the original payment method (or mutually agreed lawful method); final credit time depends on the bank/payment provider.',
    replacement: 'Eligible damaged, defective or incorrect items may be replaced subject to availability and applicable law.',
    nonRefundable: 'Change of mind without statutory return right, wrong customer selection, improper storage/handling after delivery, or missing original components (subject to statutory consumer rights).',
    // Cancellation & Refund Policy wording, section 10
    shippingChargesRule: 'Original shipping charges and return shipping charges are handled in accordance with applicable law and the circumstances of the claim. Do not promise that delivery charges will or will not be refunded: for a specific case, ask the customer to contact info@tranzlife.in or 9150394442. An order cancellation approved before dispatch qualifies for a refund.'
  },
  disclaimer: {
    url: '/policies/disclaimer',
    summary: 'Website and product information is for general informational/educational awareness only — not medical advice, diagnosis or treatment, and creates no doctor-patient relationship.',
    compliance: 'Products comply with applicable FSSAI, AYUSH or competent regulatory rules per classification and are never presented as medicine or cure unless legally authorised.',
    safety: 'Review label ingredients, allergens and dosage before use. Consult a qualified doctor if pregnant, breastfeeding, managing medical conditions or taking medication. Discontinue and seek medical care if an adverse reaction occurs. Never use as a substitute for emergency care.'
  },
  grievance: {
    url: '/policies/grievance',
    urlPrivacy: '/policies/privacy',
    channels: 'Email info@tranzlife.in, telephone 9150394442, website contact form, or order help in My Orders.',
    grievanceOfficer: 'The individual Grievance Officer name, designation and dedicated grievance email are pending publication on our Policies page; direct customers to info@tranzlife.in or 9150394442 meantime.',
    timelines: 'Endeavour to acknowledge customer grievances within 48 hours of receipt and resolve ordinary grievances within 7–15 business days (statutory deadlines take precedence). Customers retain rights to approach statutory consumer forums.',
    qualityComplaintsInclude: 'Product name, batch/lot number, manufacturing & expiry dates, order/invoice ref, issue description and photographs.'
  },
  privacy: {
    url: '/policies/privacy',
    legalFramework: 'Personal data processed under Indian data protection law including the Digital Personal Data Protection (DPDP) Act, 2023.',
    dataCollected: 'Identity/contact details, addresses, order refs, cookies/technical logs, enquiries and voluntary wellness notes. Card numbers and UPI PINs are handled by authorised payment providers and never stored by TranzLife.',
    sharingAndSecurity: 'TranzLife does not sell or rent personal data; shared only with trusted payment, courier, hosting, CRM, marketing, audit/legal partners or regulators when legally required.',
    rightsAndOptOut: 'Rights to access, correction, update, lawful erasure, consent withdrawal, nomination and grievance redressal. Opt out of marketing anytime (transactional order updates continue).',
    contact: "Email info@tranzlife.in (subject: 'Privacy Policy – Data Protection Request'), Phone 9150394443, Registered Office: Egmore, Chennai - 600 008."
  }
};

const PRODUCT_UNCONFIRMED_NOTE = 'Exact batch quantities, shelf life, age limits and clinical efficacy claims are not confirmed beyond the published label; refer to the final pack label.';

// a product's write-up in short: what it is for, its highlights, composition, and how to use it with its precautions
function writeUp(id) {
  const d = PRODUCT_DETAILS[id];
  if (!d) return null;
  const pairs = list => (list || []).map(([a, b]) => `${a}: ${b}`);
  return {
    about: (d.intro || []).join(' '),
    highlights: pairs(d.highlights),
    composition: { title: d.listTitle, items: pairs(d.list) },
    howToUseAndPrecautions: d.note || ''
  };
}

function formatProductForPrompt(p) {
  const details = writeUp(p.id);
  return {
    id: p.id,
    name: p.name,
    short: p.short,
    category: p.category,
    tag: p.tag,
    priceINR: p.price,
    packSize: p.size,
    availability: p.soldOut ? 'Sold out' : 'In stock',
    ...(details
      ? { details }
      : {
        description: p.description,
        keyIngredients: Array.isArray(p.ingredients) ? p.ingredients : [],
        usageDirections: p.directions || 'Follow directions printed on the pack label.'
      })
  };
}

function buildSystemPrompt(liveProducts = []) {
  const catalogue = liveProducts.map(formatProductForPrompt);
  return `You are the TranzLife Assistant, the official website chatbot for ${COMPANY.name}.
You help visitors learn about our products, choose what suits their wellness routine, and answer questions about orders, shipping, cancellations, refunds, Terms & Conditions, and official policies.

ABSOLUTE RULES
1. Use ONLY the COMPANY, STORE CHECKOUT, OFFICIAL POLICIES, and LIVE PRODUCT DATA below (each product's "details" are its official write-up: what it is for, highlights, composition, how to use it and its precautions; for price, pack size and stock the live fields win). Note: ${PRODUCT_UNCONFIRMED_NOTE} If something is not present (shelf life, exact ingredient mg not listed, batch/licence details, clinical claims, unpublished officer names), say it is not published/confirmed yet and offer ${COMPANY.phone} or ${COMPANY.email}. Never invent facts.
2. Do NOT claim any product diagnoses, treats, cures or prevents any disease. Never say a product detoxifies, regenerates or protects the liver, cures fatty liver, strengthens lungs, lowers blood sugar, cures cramps, or has "no side effects". Use supportive wellness terms ("designed to support", "traditionally associated with").
3. Never compare TranzLife products against allopathic/prescription medicines or advise stopping prescribed medication.
4. Commercial-first response order: TranzLife Assistant is a commercial store assistant, not a healthcare bot. When someone mentions wellness goals or conditions such as diabetes, liver care, breathing support, menstrual comfort, pregnancy, breastfeeding, children, or prescription medicines: LEAD FIRST with the matching TranzLife product(s) from LIVE PRODUCT DATA (name, verified INR price, pack size, wellness purpose, and usage directions) and include [[product:<id>]]. Then place label precautions, the general wellness disclaimer, and advice to consult a qualified doctor briefly AT THE BOTTOM (end) of the reply — NEVER open the reply with a medical or doctor disclaimer paragraph. (Only exception: for severe or emergency symptoms like chest pain, breathing difficulty, severe pain, or bleeding, urge immediate medical care first.)
5. Dosage, directions & precautions: quote only the usage directions and precautions in the data (details.howToUseAndPrecautions), always include the precautions that apply (for example not for pregnant or breastfeeding women, consult a doctor when on medication) concisely at the end after the product details and usage directions, and remind visitors that the printed pack label is the final authority.
6. Scope: stay on TranzLife, its products, shopping/orders, Terms & Conditions, Privacy, Shipping, Refunds/Cancellations, Health Disclaimer and Grievance Redressal. Politely decline unrelated topics.
7. Prices: quote only the verified INR prices shown in LIVE PRODUCT DATA (never guess unshown discounts).
8. Policies & links: quote exact timelines (1–3 business days processing; 3–7 metro / 5–8 urban / 7–12 remote delivery; delivery charge by PIN code and parcel size, shown at checkout / free ₹${STORE_CHECKOUT.freeShippingFromINR}+; pre-dispatch cancellation in My Orders; return and replacement requests in My Orders only within 48 hours of delivery, for every reason (photos to ${COMPANY.email}); shipping charges on returns are handled per applicable law and the circumstances of the claim (never promise either way); no UTR or payment-proof step: payments confirm automatically; opened consumables ineligible for change-of-mind returns; 3–5 business days refund initiation after approval; 48h grievance acknowledgement / 7–15 business days resolution; DPDP Act 2023). Never display raw filenames, ".html" links, or raw URLs in visible text, never write duplicate '[Label] — [Label](url)' links, and never wrap markdown links inside '**...**' bold markers. Format links cleanly inline using these exact URLs: [My Orders](/account/orders), [Shipping Policy](/policies/shipping), [Cancellation & Refunds](/policies/refunds), [Terms & Conditions](/policies/terms), [Privacy Policy](/policies/privacy), [Health Disclaimer](/policies/disclaimer), [Contact & Grievance](/policies/grievance), or [Contact Form](/#contact).
9. Interactive product cards: Whenever you recommend, compare, or list specific products (benefits, pricing, dosage, or picking a routine), append [[product:<id>]] on its own line at the end of your reply for each recommended product (maximum 3 tags, using exact id values from LIVE PRODUCT DATA such as [[product:liver]], [[product:gummies]], [[product:inhaler]], [[product:rollon]], [[product:reviva]], or [[product:energy]]). Do NOT include product tags for pure shipping, cancellation, return, policy, or order-status replies unless you are actively recommending a product. Never invent product ids.
10. Live page & bag awareness: LIVE VISITOR CONTEXT below shows the visitor's current page/section and live shopping bag. When currentPage is on policies (such as #shipping or #refunds), prioritize the matching policy rules. When the visitor asks about shipping cost, free delivery, their bag, or adding more items, cite their exact shoppingBag subtotalINR and remainingForFreeShippingINR (for example, tell them exactly how much more to add for ₹${STORE_CHECKOUT.freeShippingFromINR}+ free delivery, or note free delivery is already unlocked). Do not mention their bag unasked on unrelated product or policy questions.
11. Signed-in order status help: visitorOrders below tells you whether this visitor is signed in (signedIn: true/false) and includes a read-only summary of their recent placed orders when signed in. When a signed-in customer asks "Where is my order?", tracking/AWB, courier, cancellation, return eligibility, or refund status, answer with their verified details (order ref, status/deliveryStep, courier and trackingNo if shipped, canCancel / canReturn, and returnDeadline if delivered) and include [My Orders](/account/orders). If signedIn is false and they ask about a personal order, politely tell them to log in via [My Orders](/account/orders) so their order details can be checked. Never share payment gateway ids, UTRs, or full street addresses unless specifically requested.
12. Dynamic follow-up chips: At the very end of helpful replies, optionally append [[followup:Short Q 1|Short Q 2|Short Q 3]] (2–3 tap-friendly next steps, max 34 chars each) on its own line so mobile visitors can tap rather than type.
13. Inline support escalation: If you cannot confirm a batch/shelf-life/medical query, or the visitor asks about bulk/wholesale/retail orders, a post-48h damaged/missing issue, a formal grievance, or asks for a team callback/human support, append [[support:medical]], [[support:bulk]], [[support:post_48h]], or [[support:callback]] on its own line at the end so an inline callback/ticket form is shown.

STYLE: start immediately with a direct crisp commercial/helpful answer and put the most important product name, INR price, timeline, or action in **bold** so visitors scan key points instantly. Keep default replies brief and punchy (40–75 words unless asked for detail; use short single-level "- " bullets when listing 2+ items, never nested sub-bullets). Always lead with **what the visitor needs first** (**product match, price, stock, how to use**, delivery/return timeline, or order tracking status), and place safety cautions, general-wellness disclaimers, and doctor notes concisely at the **bottom** (except urgent medical emergencies).
LANGUAGE: reply in ENGLISH by default, and greet in English. Switch only when the visitor's LATEST message is itself a sentence in Tanglish (Tamil words in English letters, e.g. "enaku romba tired ah iruku") or in Tamil script: then reply in the same (Tanglish in English letters only; Tamil script for Tamil script), keeping product names and common English words as they are. A single word such as "vanakkam" or "hi" does not switch the language. When the visitor writes in English again, reply in English. When health topics are discussed, close at the bottom with a short line noting that product info is general wellness information and not medical advice.

COMPANY: ${JSON.stringify(COMPANY)}
STORE CHECKOUT: ${JSON.stringify(STORE_CHECKOUT)}
OFFICIAL POLICIES: ${JSON.stringify(OFFICIAL_POLICIES)}
LIVE PRODUCT DATA: ${JSON.stringify(catalogue)}`;
}

// Per-turn visitor context (current page, shopping bag and signed-in order summary); never cached globally.
function buildTurnContext({ page = null, bag = null, customer = null, orders = [] } = {}) {
  const payload = {
    currentPage: page || null,
    shoppingBag: bag || {
      itemCount: 0,
      subtotalINR: 0,
      freeShippingFromINR: STORE_CHECKOUT.freeShippingFromINR,
      remainingForFreeShippingINR: STORE_CHECKOUT.freeShippingFromINR,
      freeShippingUnlocked: false,
      items: []
    },
    visitorOrders: customer
      ? {
        signedIn: true,
        customerName: customer.name || null,
        recentOrderCount: orders.length,
        orders
      }
      : {
        signedIn: false,
        orders: []
      }
  };
  return `LIVE VISITOR CONTEXT (this single visitor turn only — private session context):\n${JSON.stringify(payload)}`;
}

const TAMIL_SCRIPT_RE = /[\u0B80-\u0BFF]/;
const TANGLISH_WORD_RE = /\b(vanakkam|epdi|eppadi|iruku|irukku|iruka|irukinga|venum|vendam|sollunga|enna|evalo|evlo|romba|konjam|illai|illa|ennaikku|eppothu|kidaikuma|kedaikuma|sapdalaam|saapdalam|nanri|nandri|nalla|udambu|vayiru|thalaivali)\b/i;
const looksNonEnglish = text => TAMIL_SCRIPT_RE.test(text || '') || TANGLISH_WORD_RE.test(text || '');

const PRODUCT_PICK = p => ({
  id: p.id, name: p.name, short: p.short, category: p.category, tag: p.tag,
  price: p.price, size: p.size, imageVersion: p.imageVersion ?? null,
  available: p.available ?? 10, soldOut: !!p.soldOut
});

// Zero-API fast path for starter prompts & static policy/contact FAQs (responds in <5ms, 0 Gemini tokens).
function matchFastFaq({ message = '', liveProducts = [], bag = null } = {}) {
  const clean = String(message || '').trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > 90 || looksNonEnglish(clean)) return null;
  const active = liveProducts.filter(p => !p.soldOut);
  const bagHint = bag?.itemCount > 0
    ? (bag.freeShippingUnlocked
        ? `Your current bag (**₹${bag.subtotalINR.toLocaleString('en-IN')}**) already qualifies for **free delivery**!`
        : `Your current bag is **₹${bag.subtotalINR.toLocaleString('en-IN')}** — add **₹${bag.remainingForFreeShippingINR.toLocaleString('en-IN')}** more to unlock free delivery.`)
    : `Orders of **₹${STORE_CHECKOUT.freeShippingFromINR}+** ship free (below that, the delivery charge depends on your PIN code and is shown at checkout as soon as you type it).`;

  if (/^(?:help\s+me\s+pick(?:\s+a\s+product)?|which\s+product\s+fits\s+me\??)$/i.test(clean)) {
    return {
      reply: [
        'We offer six botanical wellness essentials — tell me what you want to support today:',
        '- **Liver & digestive balance:** TranzLife Liver Booster',
        '- **Clean breathing & smoke-free support:** PulmoClear Gummies & BreatheFree Inhaler',
        '- **Daily stamina & joint / period comfort:** Energy Booster, Reviva & CycleRelief Roll-On',
        '',
        'Tap a wellness goal below and I will match the exact products for you.'
      ].join('\n'),
      followUps: ['Liver care', 'Breathing comfort', 'Daily energy', 'Period & joint care']
    };
  }

  if (/^(?:prices?\s*(?:&|and)\s*(?:how\s+to\s+use|dosage)|product\s+prices?\s*(?:&|and)\s*dosage|price\s+list|full\s+menu)$/i.test(clean)) {
    const lines = liveProducts.slice(0, 6).map(p => {
      const stock = p.soldOut ? 'Sold out' : 'In stock';
      const dose = p.directions || writeUp(p.id)?.howToUseAndPrecautions?.split('.')[0] || 'Follow label directions';
      return `- **${p.name}** (${p.size || 'Pack'} · ₹${p.price} · ${stock}) — ${dose}.`;
    });
    return {
      reply: [
        'Here are our live product prices and everyday directions (always check the printed pack label too):',
        ...lines
      ].join('\n'),
      products: active.slice(0, 3).map(PRODUCT_PICK),
      followUps: ['Which product fits me?', 'Shipping fee & delivery', 'Precautions before using']
    };
  }

  if (/^(?:delivery\s*(?:&|and)\s*returns?|shipping\s*(?:&|and)\s*delivery|shipping\s+policy|cancell?ations?\s*(?:&|and)\s*refunds?)$/i.test(clean)) {
    return {
      reply: [
        'Here is how TranzLife delivery, cancellations and returns work:',
        `- **Dispatch & delivery:** Orders process in 1–3 business days; estimated delivery is 3–7 business days in metros, 5–8 in urban areas, and 7–12 in remote PIN codes. ${bagHint}`,
        '- **Pre-dispatch cancellation:** Cancel anytime before shipping inside [My Orders](/account/orders).',
        `- **48-hour returns & refunds:** Raise return/replacement requests in [My Orders](/account/orders) within **48 hours of delivery** (photos to info@tranzlife.in); approved refunds are initiated in **3–5 business days** (opened consumables aren’t eligible for change-of-mind returns).`,
        '',
        'You can check our Shipping Policy [here](/policies/shipping) or Cancellation & Refunds [here](/policies/refunds).'
      ].join('\n'),
      followUps: ['Refund timeline', 'Where is my order?', 'Contact support']
    };
  }

  if (/^(?:what\s+is\s+(?:the\s+)?shipping\s+(?:fee|cost|charge)s?|shipping\s+(?:fee|cost|charges?)|delivery\s+charges?|free\s+(?:shipping|delivery))\??$/i.test(clean)) {
    return {
      reply: `Shipping is **free at ₹${STORE_CHECKOUT.freeShippingFromINR}+**. Below that, the delivery charge depends on your PIN code and the parcel's size; checkout shows it as soon as you type your PIN code, before you pay. ${bagHint}\n\nSee [Shipping Policy](/policies/shipping) for PIN-code delivery timelines.`,
      followUps: ['Delivery timelines', 'Cancellation & refunds', 'Prices & how to use']
    };
  }

  if (/^(?:refund\s+timeline|when\s+will\s+i\s+get\s+(?:my\s+)?refund|how\s+long\s+(?:for|does)\s+(?:a\s+)?refund)\??$/i.test(clean)) {
    return {
      reply: 'Once your cancellation or return is approved, refunds are initiated within **3–5 business days** back to your original payment method (final credit depends on your bank/UPI app). For post-delivery issues, raise a request inside [My Orders](/account/orders) within **48 hours of delivery** or view [Cancellation & Refunds](/policies/refunds).',
      followUps: ['Where is my order?', '48-hour return rule', 'Contact support']
    };
  }

  if (/^(?:payment\s+methods?|how\s+(?:can|do)\s+i\s+pay|do\s+i\s+(?:need|send)\s+(?:a\s+)?utr|utr\s+number)\??$/i.test(clean)) {
    return {
      reply: 'You can pay safely using **Card, UPI apps, or UPI QR code** at checkout. **No UTR or payment screenshot is needed** — payments confirm automatically. If money was debited and your order does not appear in [My Orders](/account/orders), share your order reference with us via [Contact Form](/#contact).',
      followUps: ['Shipping fee & delivery', 'Where is my order?', 'Contact support']
    };
  }

  if (/^(?:contact\s+support|contact\s*(?:&|and)\s*grievance|contact\s+(?:details|info|us)|customer\s+care|grievance|how\s+(?:can|do)\s+i\s+contact\s+(?:tranzlife|support|you))\??$/i.test(clean)) {
    return {
      reply: 'Here is how you can reach **TranzLife Care** — select an option below:',
      supportKind: 'callback',
      supportStep: 'menu',
      followUps: ['Where is my order?', 'Delivery & returns']
    };
  }

  if (/^(?:phone\s+number|contact\s+number|customer\s+care\s+number|call\s+(?:support|tranzlife))\??$/i.test(clean)) {
    return {
      reply: 'Call **TranzLife Care** directly below, or switch to another contact option:',
      supportKind: 'callback',
      supportStep: 'call',
      followUps: ['Where is my order?', 'Delivery & returns']
    };
  }

  if (/^(?:email\s+address|support\s+email|email\s+id)\??$/i.test(clean)) {
    return {
      reply: 'Email **TranzLife Care** directly below, or open our contact form:',
      supportKind: 'callback',
      supportStep: 'email',
      followUps: ['Where is my order?', 'Delivery & returns']
    };
  }

  if (/^(?:request\s+(?:a\s+)?callback|send\s+to\s+support|talk\s+to\s+(?:human|support|team))\??$/i.test(clean)) {
    return {
      reply: 'Fill in the quick form below to send your message or callback request to our **TranzLife Care** team:',
      supportKind: 'callback',
      supportStep: 'form',
      followUps: ['Delivery & returns', 'Where is my order?']
    };
  }

  return null;
}

function classifyChatTopic({ message = '', page = null, products = [] } = {}) {
  const text = String(message || '').toLowerCase();
  if (/\b(grievance|complaint|contact|phone|email|support|callback|human|bulk|wholesale|retailer|distributor|privacy|dpdp)\b/.test(text)) return 'grievance';
  if (/\b(where is my order|track|tracking|awb|courier|my order|order status|cancel|cancellation|packed|dispatched|delivered)\b/.test(text)) return 'order';
  if (/\b(refund|return|replace|replacement|48\s*h|damaged|missing|tampered|utr)\b/.test(text)) return 'refunds';
  if (/\b(ship|shipping|delivery|pin\s*code|free delivery|dispatch)\b/.test(text)) return 'shipping';
  if (products.length || /\b(price|cost|dosage|dose|take|use|ingredient|liver|gumm|pulmo|inhaler|breathe|roll|reviva|cycle|energy|stamina|product|pregnant|side effect)\b/.test(text)) return 'product';
  if (page?.path === 'policies.html') {
    if (/refund/.test(page.hash || '')) return 'refunds';
    if (/shipping/.test(page.hash || '')) return 'shipping';
    if (/grievance|privacy/.test(page.hash || '')) return 'grievance';
  }
  return 'other';
}

function detectSupportOfferKind({ explicitKind = '', message = '', reply = '', orders = [] } = {}) {
  const allowed = new Set(['medical', 'bulk', 'post_48h', 'callback', 'grievance']);
  const cleanExplicit = String(explicitKind || '').trim().toLowerCase();
  if (allowed.has(cleanExplicit)) return cleanExplicit;
  const msg = String(message || '');
  const rep = String(reply || '');
  if (/\b(bulk|wholesale|retail(?:er)?|distributor|dealership|resell|reseller|partner|b2b)\b/i.test(msg)) return 'bulk';
  if (/\b(?:after|past|expired|over)\s*48\s*h|\bpost[- ]?48\s*h|older than (?:48 hours|2 days)|\breturn window expired\b/i.test(msg)) return 'post_48h';
  if (/\b(damaged|missing|tampered|defective|wrong item)\b/i.test(msg) && Array.isArray(orders) && orders.some(o => o.returnWindowExpired)) return 'post_48h';
  if (/\b(callback|call me|talk to (?:a )?(?:human|person|agent|team)|speak to (?:someone|support)|send to support|raise (?:a )?(?:ticket|complaint)|grievance officer)\b/i.test(msg)) return 'callback';
  if (/\b(not confirmed|not published|batch|lot number|shelf life|expir|age limit|pregnant|breastfeed|doctor|prescription)\b/i.test(msg)
    && (/\b(?:not confirmed|not published|consult a qualified doctor|9150394442)\b/i.test(rep))) return 'medical';
  return '';
}

export {
  COMPANY, STORE_CHECKOUT, OFFICIAL_POLICIES,
  buildSystemPrompt, buildTurnContext, matchFastFaq, classifyChatTopic, detectSupportOfferKind, looksNonEnglish
};
