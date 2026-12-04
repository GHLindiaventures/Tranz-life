// Code the backend shares with the website, so prices, order maths and form checks can never disagree.
// These are plain functions in the website's src/ folder; this file is the only place the backend reaches into it.
export { OrderError, orderRef, priceOrder, REF_PATTERN, toPaise } from '../../../frontend/src/utils/order.js';
<<<<<<< HEAD
export { checkCustomer, normalisePhone, normaliseUtr, upiUri, validEmail, validUpiId } from '../../../frontend/src/utils/payment.js';
export { checkAddress, checkProfile, DELIVERY_STEPS } from '../../../frontend/src/utils/account.js';
=======
export { cardBrand, checkCustomer, isDefaultCard, normalisePhone, normaliseUtr, upiUri, validEmail, validUpiId } from '../../../frontend/src/utils/payment.js';
export {
  checkAddress, checkProfile, DELIVERY_STEPS, RETURN_WINDOW_DAYS, RETURN_REASONS, RETURN_REASON_LABELS, RETURN_STATUS_LABELS,
  SUPPORT_TOPICS, SUPPORT_TOPIC_LABELS, SUPPORT_STATUS_LABELS,
  calcReturnRefund, computeReturnSummary
} from '../../../frontend/src/utils/account.js';
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
// the six products with 3D scenes on the website: copied into the products table when the server starts
export { PRODUCTS as BUILT_IN_PRODUCTS } from '../../../frontend/src/data/products.js';
export { SHIPPING } from '../../../frontend/src/data/shipping.js';
