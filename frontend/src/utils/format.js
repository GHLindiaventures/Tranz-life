// Formatting helpers.
const inr = n => '₹' + n.toLocaleString('en-IN');

/** Removes a leading "TranzLife " brand prefix for compact card and finder titles. */
const productTitle = name => String(name ?? '').replace(/^TranzLife\s+/i, '');

export { inr, productTitle };
