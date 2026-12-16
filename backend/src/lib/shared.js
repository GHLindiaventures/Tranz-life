// Code the backend shares with the website, so prices, order maths and form checks can never disagree.
// These are plain functions in the website's src/ folder; this file is the only place the backend reaches into it.
export { OrderError, orderRef, priceOrder, REF_PATTERN, toPaise } from '../../../frontend/src/utils/order.js';
export { cleanEmail, emailProblem } from '../../../frontend/src/utils/email-check.js';
export { cardBrand, checkCustomer, isDefaultCard, normalisePhone, normaliseUtr, upiUri, validEmail, validUpiId } from '../../../frontend/src/utils/payment.js';
export {
  checkAddress, checkProfile, DELIVERY_STEPS, RETURN_WINDOW_HOURS, RETURN_REASONS, RETURN_REASON_LABELS, RETURN_STATUS_LABELS,
  SUPPORT_TOPICS, SUPPORT_TOPIC_LABELS, SUPPORT_STATUS_LABELS,
  calcReturnRefund, computeReturnSummary
} from '../../../frontend/src/utils/account.js';
// the six products with 3D scenes on the website: copied into the products table when the server starts
export { PRODUCTS as BUILT_IN_PRODUCTS } from '../../../frontend/src/data/products.js';
export { SHIPPING } from '../../../frontend/src/data/shipping.js';
// reading time of a story written on the admin panel
export { readingMinutes } from '../../../frontend/src/utils/story-text.js';
// the six products' full write-ups (composition, how to use, precautions): what the chat assistant knows about them
export { DETAILS as PRODUCT_DETAILS } from '../../../frontend/src/data/product-details.js';
