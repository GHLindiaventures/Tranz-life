// SQL for staff accounts (the admins table). Returns plain objects without the password hash, except
// findAdminForSignIn, which the sign-in needs.

const toAdmin = r => r && ({
  id:String(r.id), email:r.email, name:r.name, role:r.role, active:r.active, createdAt:r.created_at, lastLoginAt:r.last_login_at
});
const COLUMNS = 'id, email, name, role, active, created_at, last_login_at';

async function countAdmins(db){
  return Number((await db.one('SELECT count(*) AS n FROM admins')).n);
}

async function countActiveOwners(db){
  return Number((await db.one("SELECT count(*) AS n FROM admins WHERE role = 'owner' AND active")).n);
}

// { admin, passwordHash } or null
async function findAdminForSignIn(db, email){
  const row = await db.one('SELECT * FROM admins WHERE email = $1', [email]);
  return row && { admin:toAdmin(row), passwordHash:row.password_hash };
}

async function findAdminById(db, id){
  return toAdmin(await db.one(`SELECT ${COLUMNS} FROM admins WHERE id = $1`, [id]));
}

async function passwordHashOf(db, id){
  return (await db.one('SELECT password_hash FROM admins WHERE id = $1', [id]))?.password_hash ?? null;
}

async function listAdmins(db){
  return (await db.query(`SELECT ${COLUMNS} FROM admins ORDER BY role, name`)).map(toAdmin);
}

// returns the new admin, or null when the email is already taken
async function insertAdmin(db, { email, name, role, passwordHash }){
  return toAdmin(await db.one(
    `INSERT INTO admins (email, name, role, password_hash) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING RETURNING ${COLUMNS}`, [email, name, role, passwordHash]));
}

async function updateAdmin(db, id, { email, name, role, active }){
  return toAdmin(await db.one(
    `UPDATE admins SET email = $2, name = $3, role = $4, active = $5 WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, email, name, role, active]));
}

// their sessions go with them; what they did (orders, stock, activity log) stays, with the name written there
async function deleteAdmin(db, id){
  await db.tx(async t => {
    await t.query('DELETE FROM admin_settings WHERE key = $1', [`login_code:${id}`]);
    await t.query('DELETE FROM admins WHERE id = $1', [id]);
  });
}

async function emailTaken(db, email, exceptId){
  return !!await db.one('SELECT 1 FROM admins WHERE email = $1 AND id <> $2', [email, exceptId]);
}

async function setPasswordHash(db, id, passwordHash){
  await db.query('UPDATE admins SET password_hash = $2 WHERE id = $1', [id, passwordHash]);
}

async function recordAdminLogin(db, id){
  await db.query('UPDATE admins SET last_login_at = now() WHERE id = $1', [id]);
}

export {
  countAdmins, countActiveOwners, findAdminForSignIn, findAdminById, passwordHashOf, listAdmins, insertAdmin, updateAdmin, deleteAdmin,
  emailTaken, setPasswordHash, recordAdminLogin
};
