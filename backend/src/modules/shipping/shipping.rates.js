// The delivery charge for an order, from the customer's PIN code. Used by the checkout (orders.service.js prices every
// order with it, and the delivery step shows it as soon as a PIN code is typed) and by the Shipments page (the boxes).
//   parcel   the smallest box that holds all the order's units (shipping_boxes, by max_units; the largest when none
//            does) and its weight (products.weight_g × qty)
//   quote    Shiprocket's couriers for that parcel from each warehouse (pickup address) to the customer's PIN code;
//            the cheapest one's rate (then the fewest days) picks the warehouse and the courier: Shiprocket's rate
//            zones (same city < same state < metro < rest of India) make that the nearest warehouse. Its rate, rounded
//            up to the rupee, is the delivery charge, and free from SHIPPING.freeFrom (₹999). The warehouse and the
//            courier are kept on the order and booked later (shipping.service.js), so what the customer paid is what
//            we pay. Every warehouse holds every product (one stock count).
//   pickupFor  the warehouse an order ships from when it is booked
//            No courier for the PIN code: the order cannot be placed. Shiprocket not answering: neither (the shop's
//            choice: no guessed charge). Shiprocket not set up at all: the old flat fee (SHIPPING.fee), as before.
//            cod: cash on delivery (only up to SHIPPING.codMax, only with Shiprocket): the cheapest courier that collects
//            cash, and the charge is its COD rate (freight + its COD charge); from ₹999 the freight is free and the
//            customer pays only the COD charge.
//   boxes    the admin edits the box sizes (owner): list, save one, add one, remove one (never the last)
import { badRequest, conflict, notFound, unavailable } from '../../lib/errors.js';
import { SHIPPING } from '../../lib/shared.js';

const QUOTE_MS = 30 * 60e3;        // a PIN code's rates are asked again after this long
const PICKUP_MS = 30 * 60e3;       // and the warehouses (a new one in Shiprocket is used within this long)
const MAX_CACHED = 500;
const PIN = /^[1-9]\d{5}$/;
const DEFAULT_WEIGHT_G = 250;
const NOT_SERVED = pin => `Sorry, we cannot deliver to PIN code ${pin} yet. Please check the PIN code, or use another address.`;
const NO_ANSWER = 'We could not work out the delivery charge right now. Please try again in a few minutes.';
const COD_NOT_SERVED = pin => `Cash on delivery is not available for PIN code ${pin}. Please pay online.`;
const COD_OVER = () => `Cash on delivery is available for orders up to ₹${SHIPPING.codMax.toLocaleString('en-IN')}. Please pay online.`;

const toBox = r => ({ id:r.id, name:r.name, length:r.length_cm, breadth:r.breadth_cm, height:r.height_cm, maxUnits:r.max_units });

// a courier that is cheaper, or as cheap and quicker
const better = (c, best) => c.rate < best.rate || (c.rate === best.rate && (c.days ?? 99) < (best.days ?? 99));

// settings.pickups: the warehouses' names in Shiprocket to ship from; null: every pickup address there
function createShippingRates({ db, shiprocket = null, settings = {}, log = console, now = () => Date.now() }){
  const only = settings.pickups?.length ? settings.pickups : null;
  const quotes = new Map();   // key -> { at, couriers }
  let warehouses = null;      // { at, list:[{ name, city, pincode }] }

  async function boxes(conn = db){
    return (await conn.query('SELECT * FROM shipping_boxes ORDER BY max_units, id')).map(toBox);
  }

  // items: [{ id, qty }] (priced lines) -> { units, weightG, box:{ name, length, breadth, height } }
  async function parcel(items){
    const units = items.reduce((n, i) => n + i.qty, 0);
    const rows = await db.query('SELECT slug, weight_g FROM products WHERE slug = ANY($1)', [items.map(i => i.id)]);
    const weight = new Map(rows.map(r => [r.slug, r.weight_g]));
    const weightG = items.reduce((g, i) => g + (weight.get(i.id) ?? DEFAULT_WEIGHT_G) * i.qty, 0);
    const list = await boxes();
    if (!list.length) throw unavailable(NO_ANSWER);
    const b = list.find(x => x.maxUnits >= units) || list.at(-1);
    return { units, weightG, box:{ name:b.name, length:b.length, breadth:b.breadth, height:b.height } };
  }

  // the warehouses: Shiprocket's pickup addresses (Settings → Pickup Addresses) with a PIN code, only those named in
  // SHIPROCKET_PICKUP_LOCATIONS when it is set. Shiprocket books only from one whose phone is verified, so those are
  // used; while none is verified, all of them (the rates still work, and the booking then says what is missing).
  async function pickups(){
    if (warehouses && now() - warehouses.at < PICKUP_MS) return warehouses.list;
    const named = (await shiprocket.pickupLocations()).filter(a => a.name && PIN.test(a.pincode) && (!only || only.includes(a.name)));
    const verified = named.filter(a => a.phoneVerified);
    const list = (verified.length ? verified : named).map(a => ({ name:a.name, city:a.city, pincode:a.pincode }));
    if (!list.length) {
      throw new Error(only
        ? `Shiprocket has no pickup address named ${only.map(n => `"${n}"`).join(' or ')} with a PIN code (SHIPROCKET_PICKUP_LOCATIONS).`
        : 'Shiprocket has no pickup address (warehouse) with a PIN code yet: add one in Shiprocket → Settings → Pickup Addresses.');
    }
    warehouses = { at:now(), list };
    return list;
  }
  // the Shipments page's "Check connection": read the warehouses again now
  function forgetPickups(){ warehouses = null; }

  async function couriersFor(from, pincode, p, declaredValue, cod){
    const weightKg = Math.max(p.weightG, 50) / 1000;
    const key = [from, pincode, weightKg, p.box.length, p.box.breadth, p.box.height, declaredValue, cod ? 'cod' : 'pre'].join('|');
    const hit = quotes.get(key);
    if (hit && now() - hit.at < QUOTE_MS) return hit.couriers;
    const couriers = await shiprocket.serviceability({ pickupPincode:from, deliveryPincode:pincode, weightKg, ...p.box, declaredValue, cod });
    if (quotes.size >= MAX_CACHED) quotes.delete(quotes.keys().next().value);
    quotes.set(key, { at:now(), couriers });
    return couriers;
  }

  // the nearest warehouse with a courier to this PIN code -> { courier, pickup } or null when none has one. A warehouse
  // Shiprocket did not answer for is left out; when that leaves nothing, it throws (we could not ask, not "no courier").
  async function nearest(pincode, p, declaredValue, cod){
    const list = await pickups();
    const answers = await Promise.allSettled(list.map(w => couriersFor(w.pincode, pincode, p, declaredValue, cod)));
    let found = null;
    answers.forEach((a, i) => {
      if (a.status === 'rejected') return log.error(`[shipping] rates from ${list[i].name} to ${pincode} failed: ${a.reason?.message}`);
      for (const c of a.value) if (!found || better(c, found.courier)) found = { courier:c, pickup:list[i] };
    });
    const failed = answers.find(a => a.status === 'rejected');
    if (!found && failed) throw failed.reason;
    return found;
  }

  // the delivery charge for these priced items to this PIN code -> { fee, free, parcel }. parcel is what the order
  // keeps: { box, length, breadth, height, weightG, courierId, courier, etd, days, rate } (no courier when Shiprocket
  // is not set up), and with cod also { cod:true, codCharge }. free: the freight is free (with cod the COD charge is
  // still paid). Throws 400 not_serviceable, 503 when Shiprocket cannot be asked; with cod also 409 cod_off (no
  // Shiprocket), cod_limit (over SHIPPING.codMax) and 400 cod_not_serviceable (no courier collects cash there).
  async function quote({ pincode, items, subtotal, cod = false }){
    const pin = String(pincode ?? '').trim();
    if (!PIN.test(pin)) throw badRequest('Enter a 6-digit PIN code.', 'pincode');
    if (cod && !shiprocket) throw conflict('cod_off', 'Cash on delivery is not available right now. Please pay online.');
    if (cod && subtotal > SHIPPING.codMax) throw conflict('cod_limit', COD_OVER());
    const free = subtotal >= SHIPPING.freeFrom;
    const p = await parcel(items);
    const base = { box:p.box.name, length:p.box.length, breadth:p.box.breadth, height:p.box.height, weightG:p.weightG };
    if (!shiprocket) return { fee:free ? 0 : SHIPPING.fee, free, parcel:base };

    let found;
    try { found = await nearest(pin, p, subtotal, cod); }
    catch(err){
      log.error(`[shipping] ${cod ? 'COD ' : ''}delivery charge for ${pin} failed: ${err.message}`);
      throw unavailable(NO_ANSWER);
    }
    if (!found) throw cod ? badRequest(COD_NOT_SERVED(pin), 'cod_not_serviceable') : badRequest(NOT_SERVED(pin), 'not_serviceable');
    const { courier:best, pickup } = found;
    const fee = !cod ? (free ? 0 : Math.ceil(best.rate)) : Math.ceil(free ? best.codCharge : best.rate);
    return {
      fee, free,
      parcel:{ ...base, pickup:pickup.name, from:pickup.pincode, courierId:best.id, courier:best.name, etd:best.etd,
        days:best.days, rate:best.rate, ...(cod ? { cod:true, codCharge:best.codCharge } : {}) }
    };
  }

  // the warehouse an order ships from -> { name, city, pincode, courierId }: the one its checkout chose (order.parcel)
  // while Shiprocket still has it; otherwise (an older order, or that warehouse is gone) the nearest now, for its items.
  // courierId: the courier to ask for (null: Shiprocket's choice).
  async function pickupFor(order){
    const list = await pickups();
    const chosen = list.find(w => w.name === order.parcel?.pickup);
    if (chosen) return { ...chosen, courierId:order.parcel.courierId ?? null };
    if (list.length > 1) {
      try {
        const p = await parcel(order.items.map(i => ({ id:i.id, qty:i.qty })));
        const found = await nearest(order.customer.pincode, p, order.subtotal, !!order.cod);
        if (found) return { ...found.pickup, courierId:found.courier.id };
      } catch(err){ log.error(`[shipping] ${order.ref}: the nearest warehouse could not be worked out: ${err.message}`); }
    }
    return { ...list[0], courierId:null };
  }

  // ---------- the boxes (the Shipments page; owner) ----------
  function checkBox(input = {}){
    const name = String(input.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const n = k => Number.parseInt(input[k], 10);
    const box = { name, length:n('length'), breadth:n('breadth'), height:n('height'), maxUnits:n('maxUnits') };
    if (name.length < 1) throw badRequest('Give the box a name.');
    for (const k of ['length', 'breadth', 'height']) {
      if (!(box[k] >= 1 && box[k] <= 200)) throw badRequest('Each side is 1 to 200 cm.');
    }
    if (!(box.maxUnits >= 1 && box.maxUnits <= 1000)) throw badRequest('A box holds 1 to 1,000 units.');
    return box;
  }

  async function saveBox(id, input){
    const b = checkBox(input);
    try {
      const params = [b.name, b.length, b.breadth, b.height, b.maxUnits];
      const row = id
        ? await db.one(`UPDATE shipping_boxes SET name = $1, length_cm = $2, breadth_cm = $3, height_cm = $4, max_units = $5,
            updated_at = now() WHERE id = $6 RETURNING *`, [...params, Number(id)])
        : await db.one(`INSERT INTO shipping_boxes (name, length_cm, breadth_cm, height_cm, max_units)
            VALUES ($1, $2, $3, $4, $5) RETURNING *`, params);
      if (!row) throw notFound('That box is gone.');
    } catch(err){
      if (/unique|duplicate/i.test(err.message)) throw conflict('exists', `There is already a box named ${b.name}.`);
      throw err;
    }
    quotes.clear();
    return boxes();
  }

  async function removeBox(id){
    const list = await boxes();
    if (!list.some(b => b.id === Number(id))) throw notFound('That box is gone.');
    if (list.length === 1) throw conflict('last', 'Keep at least one box.');
    await db.query('DELETE FROM shipping_boxes WHERE id = $1', [Number(id)]);
    quotes.clear();
    return boxes();
  }

  return { enabled:!!shiprocket, quote, parcel, pickups, pickupFor, forgetPickups, boxes, saveBox, removeBox };
}

export { createShippingRates };
