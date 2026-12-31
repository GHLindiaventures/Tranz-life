// Deleting someone on the Team page, through the real app on an in-memory database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig } from '../../config.js';
import { connectDb } from '../../db/index.js';
import { migrate } from '../../db/migrate.js';

const OWNER = { email:'owner@test.dev', password:'correct-horse-battery' };
const STAFF = { name:'Sam Staff', email:'staff@test.dev', role:'staff', password:'staff-password-123' };
const quiet = { info(){}, warn(){}, error(){}, log(){} };
let db, server, base, owner;

const call = async (method, path, body, token) => {
  const res = await fetch(base + path, { method, headers:{ 'Content-Type':'application/json', ...(token ? { Authorization:`Bearer ${token}` } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) });
  return { status:res.status, body:await res.json().catch(() => ({})) };
};
const login = async ({ email, password }) => (await call('POST', '/login', { email, password })).body;
const add = async (over = {}) => (await call('POST', '/team', { ...STAFF, ...over }, owner.token)).body.admin;

beforeAll(async () => {
  db = await connectDb({ log:quiet });
  await migrate(db, quiet);
  const config = { ...loadConfig({ ADMIN_EMAIL:OWNER.email, ADMIN_PASSWORD:OWNER.password, ADMIN_LOGIN_OTP:'false' }), staticDir:'' };
  server = await new Promise(resolve => { const s = createApp({ db, config, log:quiet }).listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${server.address().port}/api/admin`;
  owner = await login(OWNER);
}, 60e3);
afterAll(async () => { await new Promise(r => server.close(r)); await db.close(); });

describe('deleting a team member', () => {
  it('signs them out, removes the account and its settings, and keeps their history', async () => {
    const sam = await add();
    const session = await login(STAFF);
    expect((await call('GET', '/me', null, session.token)).status).toBe(200);
    await db.query("INSERT INTO admin_settings (key, value) VALUES ($1, 'off')", [`login_code:${sam.id}`]);

    expect(await call('POST', `/team/${sam.id}/delete`, {}, owner.token)).toEqual({ status:200, body:{ ok:true } });

    expect((await call('GET', '/me', null, session.token)).status).toBe(401);
    expect((await call('POST', '/login', { email:STAFF.email, password:STAFF.password })).status).toBe(401);
    expect((await call('GET', '/team', null, owner.token)).body.team.map(p => p.email)).toEqual([OWNER.email]);
    expect(await db.query('SELECT 1 FROM admin_settings WHERE key = $1', [`login_code:${sam.id}`])).toHaveLength(0);
    // what Sam did is still in the log under their name, and so is the delete
    expect(await db.one("SELECT admin_id, admin_name FROM activity_log WHERE action = 'staff.login' AND entity_id = $1", [STAFF.email])).toMatchObject({ admin_id:null, admin_name:STAFF.name });
    expect((await db.one("SELECT detail FROM activity_log WHERE action = 'staff.delete'")).detail).toMatchObject({ name:STAFF.name, email:STAFF.email });
    // the email can be used again
    const again = await add();
    expect(again.email).toBe(STAFF.email);
    await call('POST', `/team/${again.id}/delete`, {}, owner.token);
  });

  it('refuses your own account, someone unknown, and anyone who is not an owner', async () => {
    expect((await call('POST', `/team/${owner.admin.id}/delete`, {}, owner.token)).status).toBe(409);
    expect((await call('POST', '/team/99999/delete', {}, owner.token)).status).toBe(404);
    expect((await call('POST', '/team/abc/delete', {}, owner.token)).status).toBe(404);
    const sam = await add(), other = await add({ name:'Olly', email:'olly@test.dev' });
    const session = await login(STAFF);
    expect((await call('POST', `/team/${other.id}/delete`, {}, session.token)).status).toBe(403);
    expect((await call('POST', `/team/${sam.id}/delete`, {})).status).toBe(401);
    expect((await call('GET', '/team', null, owner.token)).body.team).toHaveLength(3);
  });
});
