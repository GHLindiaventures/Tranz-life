// SQL for customers and their address books. Each function takes `db` (the database or a transaction) first, runs one
// small query, and returns plain objects in the shape the API uses (camelCase).
import { likeText } from '../../lib/sql.js';

// phone and loginEmail are how the customer logs in (either can be null, not both); email is their contact email
const toCustomer = r => r && ({
  id:String(r.id), phone:r.phone, loginEmail:r.login_email, name:r.name, email:r.email, gender:r.gender, memberSince:r.created_at,
  emailVerified:!!(r.email && r.email_verified_at)
});
const toAddress = r => r && ({
  id:String(r.id), name:r.name, phone:r.phone, address:r.address, landmark:r.landmark, city:r.city, state:r.state,
  pincode:r.pincode, label:r.label, isDefault:r.is_default
});
const ADDRESS_COLUMNS = 'id, name, phone, address, landmark, city, state, pincode, label, is_default';

// ---------- customers ----------
async function findCustomerById(db, id){
  return toCustomer(await db.one('SELECT * FROM customers WHERE id = $1', [id]));
}

async function findCustomerByPhone(db, phone){
  return toCustomer(await db.one('SELECT * FROM customers WHERE phone = $1', [phone]));
}

async function findCustomerByLoginEmail(db, email){
  return toCustomer(await db.one('SELECT * FROM customers WHERE login_email = $1', [email]));
}

// the customer who logs in with this mobile number or email address, created if it is new. Returns { customer, isNew }.
// login: { kind:'phone', value:'9876543210' } or { kind:'email', value:'asha@example.com' }
async function findOrCreateCustomer(db, { kind, value }){
  const created = kind === 'email'
    // a new email customer: the address is their contact email too
    ? await db.one('INSERT INTO customers (login_email, email, email_verified_at) VALUES ($1, $1, now()) ON CONFLICT (login_email) DO NOTHING RETURNING *', [value])
    : await db.one('INSERT INTO customers (phone) VALUES ($1) ON CONFLICT (phone) DO NOTHING RETURNING *', [value]);
  if (created) return { customer:toCustomer(created), isNew:true };
  const customer = kind === 'email' ? await findCustomerByLoginEmail(db, value) : await findCustomerByPhone(db, value);
  return { customer, isNew:false };
}

async function recordLogin(db, id){
  await db.query('UPDATE customers SET last_login_at = now() WHERE id = $1', [id]);
}

// name and gender; the email only stays as it is or is cleared (a new one is saved by setVerifiedEmail, after its code)
async function updateProfile(db, id, { name, email, gender }){
  return toCustomer(await db.one(
    `UPDATE customers SET name = $2, gender = $4, email = $3,
       email_verified_at = CASE WHEN email = $3 AND $3 <> '' THEN email_verified_at END
     WHERE id = $1 RETURNING *`, [id, name, email, gender]));
}

// the customer proved this address with the code sent to it
async function setVerifiedEmail(db, id, email){
  return toCustomer(await db.one('UPDATE customers SET email = $2, email_verified_at = now() WHERE id = $1 RETURNING *', [id, email]));
}

// ---------- addresses ----------
async function listAddresses(db, customerId){
  const rows = await db.query(`SELECT ${ADDRESS_COLUMNS} FROM addresses WHERE customer_id = $1 ORDER BY is_default DESC, created_at`, [customerId]);
  return rows.map(toAddress);
}

async function countAddresses(db, customerId){
  return Number((await db.one('SELECT count(*) AS n FROM addresses WHERE customer_id = $1', [customerId])).n);
}

async function insertAddress(db, customerId, a, isDefault){
  const row = await db.one(
    `INSERT INTO addresses (customer_id, name, phone, address, landmark, city, state, pincode, label, is_default)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${ADDRESS_COLUMNS}`,
    [customerId, a.name, a.phone, a.address, a.landmark, a.city, a.state, a.pincode, a.label, isDefault]);
  return toAddress(row);
}

async function updateAddress(db, customerId, id, a){
  const row = await db.one(
    `UPDATE addresses SET name = $3, phone = $4, address = $5, landmark = $6, city = $7, state = $8, pincode = $9, label = $10
     WHERE id = $1 AND customer_id = $2 RETURNING ${ADDRESS_COLUMNS}`,
    [id, customerId, a.name, a.phone, a.address, a.landmark, a.city, a.state, a.pincode, a.label]);
  return toAddress(row);
}

// returns the deleted address, or null when it was not this customer's
async function deleteAddress(db, customerId, id){
  return toAddress(await db.one(`DELETE FROM addresses WHERE id = $1 AND customer_id = $2 RETURNING ${ADDRESS_COLUMNS}`, [id, customerId]));
}

// makes one address the default (and no other). Returns false when the address is not this customer's.
// The address is checked first, so a wrong id changes nothing (the current default stays).
async function setDefaultAddress(db, customerId, id){
  if (!await db.one('SELECT id FROM addresses WHERE id = $1 AND customer_id = $2 FOR UPDATE', [id, customerId])) return false;
  await db.query('UPDATE addresses SET is_default = false WHERE customer_id = $1 AND is_default AND id <> $2', [customerId, id]);
  await db.query('UPDATE addresses SET is_default = true WHERE id = $1 AND customer_id = $2', [id, customerId]);
  return true;
}

// an address already in the book with the same street address and PIN code (so checkout does not save it twice)
async function findSameAddress(db, customerId, { address, pincode }){
  return toAddress(await db.one(
    `SELECT ${ADDRESS_COLUMNS} FROM addresses WHERE customer_id = $1 AND lower(address) = lower($2) AND pincode = $3`,
    [customerId, address, pincode]));
}

// ---------- the admin panel ----------
// a customer with their order count, what they have paid in all and when they last ordered
const WITH_ORDERS = `
  SELECT c.*, count(o.id) AS orders, coalesce(sum(o.total) FILTER (WHERE o.status = 'paid'), 0) AS spent,
    max(o.created_at) AS last_order_at
  FROM customers c LEFT JOIN orders o ON o.customer_id = c.id`;
const toAdminCustomer = r => r && ({
  ...toCustomer(r), lastLoginAt:r.last_login_at, orders:Number(r.orders), spent:Number(r.spent), lastOrderAt:r.last_order_at
});

// one page of customers, newest first, searched by name, mobile number or email; and how many match in all
async function searchCustomers(db, { q = '' }, { limit, offset }){
  const where = q ? 'WHERE c.name ILIKE $1 OR c.phone LIKE $1 OR c.email ILIKE $1 OR c.login_email ILIKE $1' : '';
  const params = q ? [likeText(q)] : [];
  const rows = await db.query(
    `${WITH_ORDERS} ${where} GROUP BY c.id ORDER BY c.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  const { n } = await db.one(`SELECT count(*) AS n FROM customers c ${where}`, params);
  return { customers:rows.map(toAdminCustomer), total:Number(n) };
}

async function getCustomerForAdmin(db, id){
  return toAdminCustomer(await db.one(`${WITH_ORDERS} WHERE c.id = $1 GROUP BY c.id`, [id]));
}

export {
  findCustomerById, findCustomerByPhone, findCustomerByLoginEmail, findOrCreateCustomer, recordLogin, updateProfile, setVerifiedEmail,
  listAddresses, countAddresses, insertAddress, updateAddress, deleteAddress, setDefaultAddress, findSameAddress,
  searchCustomers, getCustomerForAdmin
};
