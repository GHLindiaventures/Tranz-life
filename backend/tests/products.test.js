// The product catalogue and stock: what the website sells, owners changing products, photos, and stock being held by
// unpaid orders, taken when an order is paid and given back when a paid order is cancelled.
import { describe, expect, it } from 'vitest';
import { bearer, customer, useTestApi } from './helpers.js';

const api = useTestApi();
const PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 73, 72, 68, 82, 1, 2, 3, 4]);
const upload = (id, bytes, token, type = 'image/png') =>
  fetch(`${api.base}/api/admin/products/${id}/image`, { method:'POST', headers:{ 'Content-Type':type, ...bearer(token) }, body:bytes });
const stockOf = async (id, token) => (await api.adminGet(`/products/${id}`, token));

describe('the catalogue', () => {
  it('starts with the six website products, at their prices, never selling out until counted', async () => {
    const { products, maxQty } = await (await api.get('/api/products')).json();
    expect(products.map(p => p.id)).toEqual(['gummies', 'inhaler', 'rollon', 'reviva', 'liver', 'energy']);
    expect(products.find(p => p.id === 'inhaler')).toMatchObject({ price:249, builtIn:true, available:maxQty, soldOut:false });
    expect(products[0]).not.toHaveProperty('stock'); // the exact stock stays private
  });

  it('prices orders from the database, so a new price applies to the next order', async () => {
    const owner = await api.adminToken();
    expect((await api.adminPost('/products/inhaler', { price:299 }, owner)).price).toBe(299);
    const o = await api.newOrder([{ id:'inhaler', qty:1 }]);
    expect(o.total).toBe(299 + 49);
  });

  it('takes a hidden product off the website and stops it being ordered', async () => {
    const owner = await api.adminToken();
    await api.adminPost('/products/rollon', { status:'hidden' }, owner);
    const { products } = await (await api.get('/api/products')).json();
    expect(products.map(p => p.id)).not.toContain('rollon');
    const res = await api.json(await api.placeOrder({ items:[{ id:'rollon', qty:1 }], customer }));
    expect(res).toMatchObject({ status:400, error:expect.stringMatching(/no longer available/) });
    expect((await api.adminGet('/products', owner)).products.find(p => p.id === 'rollon').status).toBe('hidden');
  });

  it("keeps a built-in product's text: only its price, visibility and stock settings change", async () => {
    const owner = await api.adminToken();
    const p = await api.adminPost('/products/gummies', { name:'Renamed', price:599, lowStockAt:5 }, owner);
    expect(p).toMatchObject({ name:'TranzLife Lung Booster Gummies', price:599, lowStockAt:5 });
  });
});

describe('adding products', () => {
  it('adds a product with a website id from its name and its opening stock, and shows it on the website', async () => {
    const owner = await api.adminToken();
    const p = await api.adminPost('/products', {
      name:'TranzLife Sleep Gummies', category:'gummies', price:'499', size:'30 gummies', ingredients:'Ashwagandha\nChamomile, Melatonin', openingStock:'40'
    }, owner);
    expect(p).toMatchObject({ status:'active', id:'sleep-gummies', shortName:'Sleep Gummies', price:499, stock:40, trackStock:true, builtIn:false,
      ingredients:['Ashwagandha', 'Chamomile', 'Melatonin'], stockStatus:'ok' });
    expect(p.movements).toMatchObject([{ reason:'count', change:40, stockAfter:40, note:'Opening stock', by:'Owner' }]);
    const shop = (await (await api.get('/api/products')).json()).products.find(x => x.id === 'sleep-gummies');
    expect(shop).toMatchObject({ price:499, available:10, soldOut:false, imageVersion:null });
    // a second product with the same name gets its own id
    expect((await api.adminPost('/products', { name:'TranzLife Sleep Gummies', category:'gummies', price:499 }, owner)).id).toBe('sleep-gummies-2');
  });

  it('says which field is wrong', async () => {
    const owner = await api.adminToken();
    expect(await api.adminPost('/products', { name:'X', category:'gummies', price:10 }, owner)).toMatchObject({ status:400, field:'name' });
    expect(await api.adminPost('/products', { name:'Tea', category:'drinks', price:10 }, owner)).toMatchObject({ status:400, field:'category' });
    expect(await api.adminPost('/products', { name:'Tea', category:'other', price:'12.50' }, owner)).toMatchObject({ status:400, field:'price' });
    expect(await api.adminPost('/products', { name:'Tea', category:'other', price:10, barcode:'12' }, owner)).toMatchObject({ status:400, field:'barcode' });
  });

  it('stores a photo and serves it to the website; refuses files that are not photos', async () => {
    const owner = await api.adminToken();
    await api.adminPost('/products', { name:'Herbal Tea', category:'other', price:199, openingStock:5 }, owner);
    expect((await upload('herbal-tea', Buffer.from('<svg onload=alert(1)>'), owner, 'image/png')).status).toBe(400);
    const saved = await (await upload('herbal-tea', PNG, owner)).json();
    expect(saved).toMatchObject({ hasImage:true });
    const img = await api.get(`/api/products/herbal-tea/image?v=${saved.imageVersion}`);
    expect(img.headers.get('content-type')).toBe('image/png');
    expect(img.headers.get('cache-control')).toMatch(/immutable/);
    expect(Buffer.from(await img.arrayBuffer())).toEqual(PNG);
    expect((await upload('inhaler', PNG, owner)).status).toBe(409); // the built-in ones use the website's pictures
    expect((await upload('herbal-tea', PNG, await api.staffToken())).status).toBe(403);
    expect((await api.adminPost('/products/herbal-tea/image/delete', {}, owner)).hasImage).toBe(false);
    expect((await api.get('/api/products/herbal-tea/image')).status).toBe(404);
  });

  it('deletes a product added by mistake, but keeps one that was ordered or built in', async () => {
    const owner = await api.adminToken();
    await api.adminPost('/products', { name:'Mistake', category:'other', price:10, openingStock:5 }, owner);
    await api.adminPost('/products', { name:'Popular', category:'other', price:10, openingStock:5 }, owner);
    await api.newOrder([{ id:'popular', qty:1 }]);
    expect((await api.adminPost('/products/mistake/delete', {}, owner)).status).toBe(200);
    expect((await api.adminGet('/products/mistake', owner)).status).toBe(404);
    expect((await api.adminPost('/products/popular/delete', {}, owner)).code).toBe('ordered');
    expect((await api.adminPost('/products/inhaler/delete', {}, owner)).code).toBe('built_in');
  });
});

describe('stock', () => {
  it('holds units for unpaid orders and refuses orders for more than are left', async () => {
    const owner = await api.adminToken();
    await api.adminPost('/products/inhaler/stock', { mode:'count', qty:3 }, owner);
    await api.newOrder([{ id:'inhaler', qty:2 }]);
    expect(await stockOf('inhaler', owner)).toMatchObject({ stock:3, held:2, available:1, stockStatus:'low' });
    const tooMany = await api.json(await api.placeOrder({ items:[{ id:'inhaler', qty:2 }], customer }));
    expect(tooMany).toMatchObject({ status:409, code:'out_of_stock', error:expect.stringMatching(/Only 1 of/) });
    await api.newOrder([{ id:'inhaler', qty:1 }]);
    const shop = (await (await api.get('/api/products')).json()).products.find(p => p.id === 'inhaler');
    expect(shop).toMatchObject({ available:0, soldOut:true });
    expect((await api.json(await api.placeOrder({ items:[{ id:'inhaler', qty:1 }], customer }))).error).toMatch(/sold out/);
  });

  it('takes the units off the stock when the order is paid, once', async () => {
    const owner = await api.adminToken();
    await api.adminPost('/products/inhaler/stock', { mode:'count', qty:10 }, owner);
    const o = await api.paidOrder([{ id:'inhaler', qty:2 }, { id:'gummies', qty:1 }], owner);
    await api.post(`/api/admin/orders/${o.ref}/confirm`, {}, bearer(owner)); // again: already paid
    expect(await stockOf('inhaler', owner)).toMatchObject({ stock:8, held:0, available:8 });
    expect((await stockOf('gummies', owner)).trackStock).toBe(false); // not counted: nothing to take
    const { movements } = await api.adminGet('/stock?product=inhaler', owner);
    expect(movements.map(m => [m.reason, m.change, m.orderRef])).toEqual([['sale', -2, o.ref], ['count', 10, null]]);
  });

  it('gives a rejected order’s units back to the shop', async () => {
    const owner = await api.adminToken();
    await api.adminPost('/products/inhaler/stock', { mode:'count', qty:2 }, owner);
    const o = await api.newOrder([{ id:'inhaler', qty:2 }]);
    await api.post(`/api/orders/${o.ref}/utr`, { utr:'402312345678' });
    expect((await stockOf('inhaler', owner)).available).toBe(0);
    await api.post(`/api/admin/orders/${o.ref}/reject`, { reason:'Not found' }, bearer(owner));
    expect((await stockOf('inhaler', owner)).available).toBe(2);
  });

  it('adds deliveries, removes damaged units and records who did it', async () => {
    const staff = await api.staffToken();
    expect((await api.adminPost('/products/liver/stock', { mode:'add', qty:5 }, staff)).code).toBe('untracked');
    await api.adminPost('/products/liver/stock', { mode:'count', qty:10, note:'First count' }, staff);
    await api.adminPost('/products/liver/stock', { mode:'add', qty:24, note:'Batch B-1124' }, staff);
    expect((await api.adminPost('/products/liver/stock', { mode:'remove', qty:100 }, staff)).status).toBe(400);
    const p = await api.adminPost('/products/liver/stock', { mode:'remove', qty:4, note:'Damaged' }, staff);
    expect(p).toMatchObject({ stock:30, available:30 });
    expect(p.movements.map(m => [m.reason, m.change, m.stockAfter, m.note, m.by])).toEqual([
      ['adjust', -4, 30, 'Damaged', 'Ravi Kumar'], ['restock', 24, 34, 'Batch B-1124', 'Ravi Kumar'], ['count', 10, 10, 'First count', 'Ravi Kumar']
    ]);
    expect((await api.adminPost('/products/liver/stock', { mode:'add', qty:0 }, staff)).status).toBe(400);
  });

  it('stops counting a product when the owner says so', async () => {
    const owner = await api.adminToken();
    await api.adminPost('/products/energy/stock', { mode:'count', qty:0 }, owner);
    expect((await stockOf('energy', owner)).stockStatus).toBe('out');
    expect((await api.adminPost('/products/energy/untrack', {}, owner)).stockStatus).toBe('untracked');
    expect((await api.placeOrder({ items:[{ id:'energy', qty:3 }], customer })).status).toBe(201);
  });
});
