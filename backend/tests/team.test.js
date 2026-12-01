// The admin panel's sign-in and team: the first owner, staff accounts and what each role may do.
import { describe, expect, it } from 'vitest';
import { syncFirstOwner } from '../src/modules/admin/admins.service.js';
import { bearer, PASSWORD, STAFF_PASSWORD, useTestApi } from './helpers.js';

const api = useTestApi();

describe('signing in', () => {
  it('creates the first owner from ADMIN_PASSWORD the first time, then keeps the account in the database', async () => {
    expect(await api.db.query('SELECT 1 FROM admins')).toEqual([]);
    const res = await api.json(await api.post('/api/admin/login', { password:PASSWORD }));
    expect(res).toMatchObject({ status:200, admin:{ email:'owner', role:'owner', name:'Owner' } });
    const rows = await api.db.query('SELECT email, role, password_hash FROM admins');
    expect(rows).toHaveLength(1);
    expect(rows[0].password_hash).toMatch(/^scrypt\$/);
    expect(rows[0].password_hash).not.toContain(PASSWORD);
    expect((await api.adminGet('/me', res.token)).admin).toMatchObject({ role:'owner' });
  });

  it('uses ADMIN_EMAIL for the first owner when it is set', async () => {
    api.use({ env:{ ADMIN_EMAIL:'Owner@TranzLife.in' } });
    expect((await api.post('/api/admin/login', { email:'owner', password:PASSWORD })).status).toBe(401);
    const res = await api.json(await api.post('/api/admin/login', { email:'owner@tranzlife.in', password:PASSWORD }));
    expect(res.admin).toMatchObject({ email:'owner@tranzlife.in', role:'owner' });
    // an empty email still means the first owner
    expect((await api.post('/api/admin/login', { password:PASSWORD })).status).toBe(200);
  });

  it('turns wrong passwords and unknown emails away the same way', async () => {
    await api.adminToken();
    const wrong = await api.json(await api.post('/api/admin/login', { password:'not the password' }));
    const unknown = await api.json(await api.post('/api/admin/login', { email:'nobody@example.com', password:PASSWORD }));
    expect(wrong).toMatchObject({ status:401, error:'Wrong email or password.' });
    expect(unknown).toMatchObject({ status:401, error:'Wrong email or password.' });
  });

  it('is off until the first owner can be made', async () => {
    api.use({ env:{ ADMIN_PASSWORD:'' } });
    expect((await api.post('/api/admin/login', { password:'anything at all' })).status).toBe(503);
  });

  it('serves the panel under a strict content security policy, and its files', async () => {
    const page = await api.get('/api/admin');
    expect(page.headers.get('content-type')).toMatch(/text\/html/);
    const csp = page.headers.get('content-security-policy');
    expect(csp).toMatch(/script-src 'self'/);
    expect(csp).toMatch(/frame-ancestors 'none'/);
    expect(csp).not.toMatch(/unsafe-inline/);
    expect(await page.text()).toContain('/api/admin/assets/app.js');
    const js = await api.get('/api/admin/assets/app.js');
    expect(js.status).toBe(200);
    expect(js.headers.get('content-type')).toMatch(/javascript/);
    expect((await api.get('/api/admin/assets/..%2Fadmin.routes.js')).status).toBe(404);
    expect((await api.get('/api/admin/assets/nope.js')).status).toBe(404);
  });
});

describe('the team', () => {
  it('lets the owner add staff, who sign in with their own email and password', async () => {
    const owner = await api.adminToken();
    const added = await api.adminPost('/team', { name:'Ravi Kumar', email:'Ravi@TranzLife.in', role:'staff', password:STAFF_PASSWORD }, owner);
    expect(added).toMatchObject({ status:201, admin:{ name:'Ravi Kumar', email:'ravi@tranzlife.in', role:'staff', active:true } });
    const signedIn = await api.json(await api.post('/api/admin/login', { email:'ravi@tranzlife.in', password:STAFF_PASSWORD }));
    expect(signedIn.admin.role).toBe('staff');
    expect((await api.adminGet('/team', owner)).team.map(p => p.email).sort()).toEqual(['owner', 'ravi@tranzlife.in']);
  });

  it('checks new accounts: a real email, a 12-character password, no duplicates', async () => {
    const owner = await api.adminToken();
    expect((await api.adminPost('/team', { name:'A', email:'bad', role:'staff', password:STAFF_PASSWORD }, owner)).status).toBe(400);
    expect((await api.adminPost('/team', { name:'Asha', email:'asha@tranzlife.in', role:'staff', password:'short' }, owner)).error).toMatch(/12 characters/);
    expect((await api.adminPost('/team', { name:'Asha', email:'asha@tranzlife.in', role:'boss', password:STAFF_PASSWORD }, owner)).status).toBe(400);
    await api.adminPost('/team', { name:'Asha', email:'asha@tranzlife.in', role:'staff', password:STAFF_PASSWORD }, owner);
    expect((await api.adminPost('/team', { name:'Asha 2', email:'asha@tranzlife.in', role:'staff', password:STAFF_PASSWORD }, owner)).code).toBe('email_taken');
  });

  it('keeps staff out of owner-only work', async () => {
    const staff = await api.staffToken();
    expect((await api.adminGet('/team', staff)).status).toBe(403);
    expect((await api.adminPost('/team', { name:'X', email:'x@y.in', role:'owner', password:STAFF_PASSWORD }, staff)).status).toBe(403);
    expect((await api.adminPost('/products', { name:'Sneaky', category:'other', price:1 }, staff)).status).toBe(403);
    expect((await api.adminPost('/products/inhaler', { price:1 }, staff)).status).toBe(403);
    expect((await api.get('/api/admin/orders/export', bearer(staff))).status).toBe(403);
    expect((await api.get('/api/admin/customers/export', bearer(staff))).status).toBe(403);
    // but they work on orders, customers and stock
    expect((await api.adminGet('/orders', staff)).status).toBe(200);
    expect((await api.adminGet('/customers', staff)).status).toBe(200);
    expect(await api.adminPost('/products/inhaler/stock', { mode:'count', qty:5 }, staff)).toMatchObject({ stock:5, trackStock:true });
  });

  it('signs a switched-off account out at once, and it cannot sign in again', async () => {
    const owner = await api.adminToken(), staff = await api.staffToken();
    const { team } = await api.adminGet('/team', owner);
    const ravi = team.find(p => p.email === 'ravi@tranzlife.in');
    expect((await api.adminPost(`/team/${ravi.id}`, { active:false }, owner)).admin.active).toBe(false);
    expect((await api.adminGet('/orders', staff)).status).toBe(401);
    expect((await api.post('/api/admin/login', { email:'ravi@tranzlife.in', password:STAFF_PASSWORD })).status).toBe(401);
  });

  it('always keeps an active owner, and nobody can demote or switch off themselves', async () => {
    const owner = await api.adminToken();
    const me = (await api.adminGet('/me', owner)).admin;
    expect((await api.adminPost(`/team/${me.id}`, { role:'staff' }, owner)).code).toBe('self');
    expect((await api.adminPost(`/team/${me.id}`, { active:false }, owner)).code).toBe('self');
    // the first owner can rename themselves and keep "owner" as their sign-in
    expect((await api.adminPost(`/team/${me.id}`, { name:'Naveen' }, owner)).admin).toMatchObject({ name:'Naveen', email:'owner' });
    // a second owner can be demoted while the first stays
    const second = (await api.adminPost('/team', { name:'Meena', email:'meena@tranzlife.in', role:'owner', password:STAFF_PASSWORD }, owner)).admin;
    expect((await api.adminPost(`/team/${second.id}`, { role:'staff' }, owner)).admin.role).toBe('staff');
  });

  it('lets anyone change their own password, which signs out their other devices', async () => {
    const staff = await api.staffToken();
    const other = (await api.json(await api.post('/api/admin/login', { email:'ravi@tranzlife.in', password:STAFF_PASSWORD }))).token;
    expect((await api.adminPost('/me/password', { current:'wrong one', next:'a brand new password' }, staff)).status).toBe(400);
    expect((await api.adminPost('/me/password', { current:STAFF_PASSWORD, next:'a brand new password' }, staff)).status).toBe(200);
    expect((await api.adminGet('/me', staff)).status).toBe(200);
    expect((await api.adminGet('/me', other)).status).toBe(401);
    expect((await api.post('/api/admin/login', { email:'ravi@tranzlife.in', password:'a brand new password' })).status).toBe(200);
  });

  it('syncs the configured owner on startup when no admins exist yet, and leaves existing admins alone', async () => {
    expect(await syncFirstOwner(api.db, { email:'karthi@gmail.com', password:'' })).toBeNull();
    const first = await syncFirstOwner(api.db, { email:'Karthi@Gmail.com', password:PASSWORD });
    expect(first).toMatchObject({ email:'karthi@gmail.com', role:'owner', name:'Owner' });
    expect(await syncFirstOwner(api.db, { email:'other@tranzlife.in', password:PASSWORD })).toBeNull();
    expect(await api.db.query('SELECT email FROM admins')).toEqual([{ email:'karthi@gmail.com' }]);
    const res = await api.json(await api.post('/api/admin/login', { email:'karthi@gmail.com', password:PASSWORD }));
    expect(res).toMatchObject({ status:200, admin:{ email:'karthi@gmail.com', role:'owner' } });
  });
});
