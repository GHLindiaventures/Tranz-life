// Checks a product form from the admin panel. Returns { product, errors } (errors: { field: message }, or null), like
// the website's own form checks. The six built-in products keep their text and pictures (they belong to the website's
// design), so for them only the price, packed weight, visibility, low-stock level, barcode and position are taken.

// the shop's filters on the website (index.html #filters), plus "other" for products that fit none
const CATEGORIES = ['gummies', 'rollon', 'inhaler', 'liquid', 'other'];
const STATUSES = ['active', 'hidden'];

const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const text = (v, max) => String(v ?? '').trim().replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').slice(0, max);
const has = (input, key) => input[key] !== undefined;

// a whole number from a form field ("549" or 549), or NaN
const whole = v => (typeof v === 'number' || /^\s*-?\d+\s*$/.test(String(v ?? ''))) ? Number(v) : NaN;

// "Tulsi, Vasaka" or "Tulsi\nVasaka" or ["Tulsi", "Vasaka"] -> ['Tulsi', 'Vasaka']
function list(v){
  const items = Array.isArray(v) ? v : String(v ?? '').split(/[\n,]/);
  return items.map(x => tidy(x, 60)).filter(Boolean).slice(0, 20);
}

// the website id for a new product: "TranzLife Sleep Gummies" -> "sleep-gummies"
function slugFor(name){
  return String(name).toLowerCase().replace(/^tranzlife\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'product';
}

// input: the form's fields; creating: a new product (name, category and price are needed); builtIn: one of the six
function checkProduct(input = {}, { creating = false, builtIn = false } = {}){
  const product = {}, errors = {};
  const take = key => creating || has(input, key);

  if (!builtIn){
    if (take('name')){
      product.name = tidy(input.name, 80);
      if (product.name.length < 2) errors.name = 'Enter the product name.';
    }
    if (take('shortName')) product.shortName = tidy(input.shortName, 30) || tidy(String(product.name ?? '').replace(/^TranzLife\s+/i, ''), 30);
    if (take('category')){
      product.category = String(input.category ?? '');
      if (!CATEGORIES.includes(product.category)) errors.category = 'Choose a category.';
    }
    if (take('tag')) product.tag = tidy(input.tag, 30);
    if (take('size')) product.size = tidy(input.size, 60);
    if (take('description')) product.description = text(input.description, 1000);
    if (take('ingredients')) product.ingredients = list(input.ingredients);
    if (take('directions')) product.directions = text(input.directions, 500);
  }
  if (take('price')){
    product.price = whole(input.price);
    if (!Number.isInteger(product.price) || product.price < 1 || product.price > 100000) errors.price = 'Enter the price in whole rupees (1 to 1,00,000).';
  }
  // the packed weight of one unit (grams): the courier's rate depends on it (shipping.rates.js)
  if (take('weightG')){
    product.weightG = has(input, 'weightG') && input.weightG !== '' ? whole(input.weightG) : 250;
    if (!Number.isInteger(product.weightG) || product.weightG < 1 || product.weightG > 50000) errors.weightG = 'Enter the packed weight in grams (1 to 50,000).';
  }
  if (take('status')){
    product.status = has(input, 'status') ? String(input.status) : 'active';
    if (!STATUSES.includes(product.status)) errors.status = 'Choose shown or hidden.';
  }
  if (take('lowStockAt')){
    product.lowStockAt = has(input, 'lowStockAt') && input.lowStockAt !== '' ? whole(input.lowStockAt) : 20;
    if (!Number.isInteger(product.lowStockAt) || product.lowStockAt < 0 || product.lowStockAt > 100000) errors.lowStockAt = 'Enter a number of units (0 or more).';
  }
  if (take('barcode')){
    product.barcode = String(input.barcode ?? '').replace(/\s+/g, '');
    if (product.barcode && !/^\d{8,14}$/.test(product.barcode)) errors.barcode = 'A barcode has 8 to 14 digits.';
  }
  if (take('sortOrder')){
    product.sortOrder = has(input, 'sortOrder') && input.sortOrder !== '' ? whole(input.sortOrder) : 100;
    if (!Number.isInteger(product.sortOrder) || Math.abs(product.sortOrder) > 100000) errors.sortOrder = 'Enter a whole number.';
  }
  if (creating){
    product.openingStock = input.openingStock === undefined || input.openingStock === '' ? 0 : whole(input.openingStock);
    if (!Number.isInteger(product.openingStock) || product.openingStock < 0 || product.openingStock > 1000000) errors.openingStock = 'Enter the units you have now (0 or more).';
  }
  return { product, errors:Object.keys(errors).length ? errors : null };
}

export { checkProduct, slugFor, CATEGORIES };
