// The admin panel's newer pages: the dashboard overview and Sales analytics, Payments, the search box and alerts,
// enquiries from the contact form, licences and certificates, the activity log and System health.
import { describe, expect, it } from 'vitest';
import { bearer, customer, useTestApi } from './helpers.js';

const api = useTestApi();
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

describe('dashboard overview and analytics', () => {
  it('compares this period with the one before, by bucket, with the pipeline and best sellers', async () => {
    const token = await api.adminToken();
    await api.paidOrder([{ id:'inhaler', qty:2 }], token);
    await api.newOrder([{ id:'gummies', qty:1 }]);              // placed, not paid
    const o = await api.adminGet('/overview?range=7d', token);
    expect(o.status).toBe(200);
    expect(o.trend).toHaveLength(7);
    expect(o.current.orders).toBe(2);
    expect(o.current.paid).toBe(1);
    expect(o.current.revenue).toBeGreaterThan(0);
    expect(o.current.aov).toBe(o.current.revenue);
    expect(o.previous.orders).toBe(0);
    expect(o.pipeline.to_pack).toBe(1);
    expect(o.pipeline.awaiting_payment).toBe(1);
    expect(o.best[0]).toMatchObject({ id:'inhaler', units:2 });
    expect(o.customers).toEqual({ first:1, repeat:0 });
    expect(o.payments).toEqual([expect.objectContaining({ method:'upi_qr', orders:1 })]);
    expect(o.trend.reduce((n, t) => n + t.orders, 0)).toBe(2);
    expect((await api.adminGet('/overview?range=today', token)).trend).toHaveLength(24);
    expect((await api.adminGet('/overview?range=365d', token)).trend).toHaveLength(12);
  });

  it('works out the analytics numbers, places and top customers, and exports them for owners', async () => {
    const token = await api.adminToken();
    await api.paidOrder([{ id:'inhaler', qty:1 }], token);
    await api.paidOrder([{ id:'rollon', qty:1 }], token);       // the same customer again: a returning buyer
    const a = await api.adminGet('/analytics?range=30d', token);
    expect(a.current).toMatchObject({ orders:2, placed:2, buyers:1, repeatRate:1, paidRate:1, cancelRate:0 });
    expect(a.series.reduce((n, s) => n + s.first + s.repeat, 0)).toBe(2);
    expect(a.states[0]).toMatchObject({ name:customer.state, orders:2 });
    expect(a.cities[0]).toMatchObject({ name:customer.city });
    expect(a.topCustomers[0]).toMatchObject({ name:customer.name, orders:2 });
    expect(a.products.map(p => p.id).sort()).toEqual(['inhaler', 'rollon']);

    const csv = await api.get('/api/admin/analytics/export?range=30d&report=products', bearer(token));
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(await csv.text()).toContain('Product,Units,Orders');
    expect((await api.get('/api/admin/analytics/export?range=30d', bearer(await api.staffToken()))).status).toBe(403);
  });

  it('takes a custom range and turns down one that ends before it starts', async () => {
    const token = await api.adminToken();
    const ok = await api.adminGet('/analytics?range=custom&from=2026-01-01&to=2026-01-10', token);
    expect(ok.series).toHaveLength(10);
    const year = await api.adminGet('/analytics?range=custom&from=2025-01-01&to=2025-12-31', token);
    expect(year.unit).toBe('month');
    expect((await api.adminGet('/analytics?range=custom&from=2026-02-01&to=2026-01-01', token)).status).toBe(400);
    expect((await api.adminGet('/overview?range=forever', token)).status).toBe(400);
  });
});

describe('payments, search and alerts', () => {
  it('lists payments confirmed by UTR and refunds that are due', async () => {
    const token = await api.adminToken();
    const paid = await api.paidOrder([{ id:'inhaler', qty:1 }], token);
    const cancelled = await api.paidOrder([{ id:'rollon', qty:1 }], token);
    await api.adminPost(`/orders/${cancelled.ref}/cancel`, { reason:'Customer asked' }, token);
    const p = await api.adminGet('/payments', token);
    expect(p.payments.map(x => x.orderRef)).toEqual(expect.arrayContaining([paid.ref, cancelled.ref]));
    expect(p.payments[0]).toMatchObject({ kind:'utr', method:'upi_qr' });
    expect(p.last30.count).toBe(2);
    expect(p.refundsDue.map(r => r.ref)).toEqual([cancelled.ref]);
    expect((await api.adminGet('/payments?kind=razorpay', token)).payments).toEqual([]);
  });

  it('finds orders, customers and products from a few letters', async () => {
    const token = await api.adminToken();
    const o = await api.paidOrder([{ id:'inhaler', qty:1 }], token);
    const byName = await api.adminGet(`/search?q=${encodeURIComponent(customer.name.split(' ')[0])}`, token);
    expect(byName.orders[0]).toMatchObject({ ref:o.ref, name:customer.name });
    const byProduct = await api.adminGet('/search?q=inhal', token);
    expect(byProduct.products[0].id).toBe('inhaler');
    expect(await api.adminGet('/search?q=a', token)).toMatchObject({ orders:[], customers:[], products:[] });
  });

  it('raises alerts for work waiting and new enquiries', async () => {
    const token = await api.adminToken();
    expect((await api.adminGet('/alerts', token)).items).toEqual([]);
    await api.paidOrder([{ id:'inhaler', qty:1 }], token);
    await api.post('/api/enquiries', { name:'Meera', email:'meera@example.com', msg:'Do you ship to Pune?' });
    const keys = (await api.adminGet('/alerts', token)).items.map(i => i.key);
    expect(keys).toEqual(expect.arrayContaining(['pack', 'enquiries']));
    expect((await api.get('/api/admin/alerts')).status).toBe(401);
  });
});

describe('enquiries', () => {
  it('takes messages from the contact form and checks them', async () => {
    const ok = await api.post('/api/enquiries', { name:'  Meera  Iyer ', email:'Meera@Example.com', topic:'Press', msg:'Hello\r\nthere' });
    expect(ok.status).toBe(201);
    const bad = await api.json(await api.post('/api/enquiries', { name:'Meera', email:'not-an-email' }));
    expect(bad).toMatchObject({ status:400, field:'email' });
    expect((await api.json(await api.post('/api/enquiries', { email:'a@b.co' }))).field).toBe('name');

    const token = await api.adminToken();
    const list = await api.adminGet('/enquiries', token);
    expect(list.enquiries[0]).toMatchObject({ name:'Meera Iyer', email:'meera@example.com', topic:'Press', message:'Hello\nthere', status:'new' });
    expect(list.counts).toMatchObject({ all:1, new:1, handled:0, spam:0 });
  });

  it('lets staff mark one handled or spam, and search them', async () => {
    await api.post('/api/enquiries', { name:'Meera', email:'meera@example.com', msg:'Bulk order for 200 units' });
    await api.post('/api/enquiries', { name:'Spammer', email:'x@spam.io', msg:'Cheap followers' });
    const token = await api.staffToken();
    const { enquiries } = await api.adminGet('/enquiries?q=bulk', token);
    expect(enquiries).toHaveLength(1);
    const done = await api.adminPost(`/enquiries/${enquiries[0].id}`, { status:'handled' }, token);
    expect(done.enquiry).toMatchObject({ status:'handled', handledBy:'Ravi Kumar' });
    expect((await api.adminGet('/enquiries?status=handled', token)).total).toBe(1);
    expect((await api.adminGet('/enquiries', token)).counts).toMatchObject({ new:1, handled:1 });
    expect((await api.adminPost(`/enquiries/${enquiries[0].id}`, { status:'archived' }, token)).status).toBe(400);
    expect((await api.adminPost('/enquiries/nope', { status:'spam' }, token)).status).toBe(404);
  });

  it('limits how many one visitor can send', async () => {
    let last;
    for (let i = 0; i < 6; i++) last = await api.post('/api/enquiries', { name:'Flood', email:'f@example.com', msg:String(i) });
    expect(last.status).toBe(429);
  });
});

describe('licences and certificates', () => {
  const day = offset => new Date(Date.now() + 330 * 60e3 + offset * 864e5).toISOString().slice(0, 10);

  it('keeps each one with its expiry status, soonest first', async () => {
    const token = await api.adminToken();
    await api.adminPost('/certificates', { name:'GST registration', kind:'registration' }, token);
    await api.adminPost('/certificates', { name:'FSSAI licence', kind:'licence', number:'1002', expiresOn:day(30), products:['inhaler', 'BAD ID'] }, token);
    await api.adminPost('/certificates', { name:'Old GMP', kind:'certificate', expiresOn:day(-3) }, token);
    await api.adminPost('/certificates', { name:'ISO 9001', kind:'certificate', expiresOn:day(400) }, token);
    const { certificates, kinds } = await api.adminGet('/certificates', token);
    expect(kinds.licence).toBe('Licence');
    expect(certificates.map(c => [c.name, c.status])).toEqual([
      ['Old GMP', 'expired'], ['FSSAI licence', 'expiring'], ['ISO 9001', 'valid'], ['GST registration', 'no_expiry']]);
    expect(certificates[1]).toMatchObject({ daysLeft:30, products:['inhaler'], number:'1002' });
    const keys = (await api.adminGet('/alerts', token)).items.map(i => i.key);
    expect(keys).toEqual(expect.arrayContaining(['expired', 'expiring']));
  });

  it('checks the form, and only owners change them', async () => {
    const token = await api.adminToken();
    expect((await api.adminPost('/certificates', { name:'x' }, token)).field).toBe('name');
    expect((await api.adminPost('/certificates', { name:'FSSAI', issuedOn:'2026-05-01', expiresOn:'2026-01-01' }, token)).field).toBe('expiresOn');
    expect((await api.adminPost('/certificates', { name:'FSSAI', expiresOn:'soon' }, token)).field).toBe('expiresOn');
    const staff = await api.staffToken();
    expect((await api.adminPost('/certificates', { name:'FSSAI licence' }, staff)).status).toBe(403);
    expect((await api.adminGet('/certificates', staff)).status).toBe(200);
  });

  it('stores the document privately and gives it back to signed-in staff', async () => {
    const token = await api.adminToken();
    const { certificate } = await api.adminPost('/certificates', { name:'FSSAI licence' }, token);
    const upload = (body, name = 'fssai licence.pdf') => fetch(`${api.base}/api/admin/certificates/${certificate.id}/document`, {
      method:'POST', headers:{ ...bearer(token), 'Content-Type':'application/pdf', 'X-File-Name':name }, body });
    const saved = await api.json(await upload(PDF, '../../etc/passwd.pdf'));
    expect(saved.certificate.document).toMatchObject({ name:'....etcpasswd.pdf', type:'application/pdf', size:PDF.length });
    expect((await upload(Buffer.from('<html>not a pdf</html>'))).status).toBe(400);

    const doc = await api.get(`/api/admin/certificates/${certificate.id}/document`, bearer(await api.staffToken()));
    expect(doc.headers.get('content-type')).toBe('application/pdf');
    expect(Buffer.from(await doc.arrayBuffer()).equals(PDF)).toBe(true);
    expect((await api.get(`/api/admin/certificates/${certificate.id}/document`)).status).toBe(401);

    expect((await api.adminPost(`/certificates/${certificate.id}/delete`, {}, token)).ok).toBe(true);
    expect((await api.adminGet('/certificates', token)).certificates).toEqual([]);
  });
});

describe('activity log and system health', () => {
  it('records who changed what, and never a password', async () => {
    const token = await api.adminToken();
    const o = await api.paidOrder([{ id:'inhaler', qty:1 }], token);
    await api.adminPost(`/orders/${o.ref}/notes`, { text:'Gift wrap' }, token);
    await api.adminPost('/orders/TL-000000-AAAAAAAA/notes', { text:'nope' }, token);   // failed: not logged
    await api.adminPost('/me/password', { current:'correct horse battery', next:'a much better password 1' }, token);
    const { rows } = await api.adminGet('/activity', token);
    const actions = rows.map(r => r.action);
    expect(actions).toEqual(expect.arrayContaining(['staff.login', 'order.confirm', 'order.notes', 'staff.password']));
    expect(actions.filter(a => a === 'order.notes')).toHaveLength(1);
    expect(rows.find(r => r.action === 'order.notes')).toMatchObject({ entity:'order', entityId:o.ref, detail:{ text:'Gift wrap' } });
    expect(JSON.stringify(rows)).not.toContain('better password');
    expect(rows.find(r => r.action === 'staff.password').by).toBe('Owner');
  });

  it('filters the log by what changed', async () => {
    const token = await api.adminToken();
    await api.adminPost('/products/inhaler/stock', { mode:'count', qty:40, note:'Shelf count' }, token);
    const stock = await api.adminGet('/activity?entity=stock', token);
    expect(stock.rows.map(r => r.action)).toEqual(['stock.change']);
    expect(stock.rows[0].entityId).toBe('inhaler');
  });

  it('reports the database, the settings in use and the server', async () => {
    const token = await api.adminToken();
    const s = await api.adminGet('/system', token);
    expect(s.database.kind).toBe('memory');
    expect(s.database.migrations.map(m => m.name)).toContain('004_admin_extras.sql');
    expect(s.counts).toMatchObject({ products:6, admins:1 });
    expect(s.checks.find(c => c.key === 'upi')).toMatchObject({ on:true });
    expect(s.checks.find(c => c.key === 'login')).toMatchObject({ tone:'bad' });
    expect(s.server.node).toBe(process.version);
  });
});
