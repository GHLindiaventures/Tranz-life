// Delivery charges, order limits and delivery states for the checkout.
// Shared by the browser checkout and the backend (backend/), which works out the amount to charge.
// The fee and the free-delivery threshold are placeholders until the client confirms them.
// codMax: cash on delivery is offered for orders whose products come to at most this (₹); its delivery charge is the
// courier's COD rate (from freeFrom, only the courier's COD charge). Both need Shiprocket (backend shipping.rates.js).
const SHIPPING = { freeFrom:999, fee:49, codMax:1500, maxQty:10, maxLines:10, currency:'INR' };

// Indian states and union territories, for the delivery address
const STATES = [
  'Andaman and Nicobar Islands','Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu and Kashmir',
  'Jharkhand','Karnataka','Kerala','Ladakh','Lakshadweep','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram',
  'Nagaland','Odisha','Puducherry','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh',
  'Uttarakhand','West Bengal'
];

export { SHIPPING, STATES };
