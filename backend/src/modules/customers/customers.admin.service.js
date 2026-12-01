// Customers on the admin panel: the list (search and pages), one customer with their address book and orders, and
// the export (owners only, see customers.admin.routes.js). Staff can look; nobody edits a customer's details here.
import { toCsv } from '../../lib/csv.js';
import { notFound } from '../../lib/errors.js';
import { listCustomerOrders } from '../orders/orders.repo.js';
import { istText } from '../reports/periods.js';
import * as repo from './customers.repo.js';

const PAGE_SIZE = 50;
const EXPORT_LIMIT = 10000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

function createCustomerAdminService({ db }){
  async function list(query = {}){
    const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
    const { customers, total } = await repo.searchCustomers(db, { q:tidy(query.q, 80) }, { limit:PAGE_SIZE, offset:(page - 1) * PAGE_SIZE });
    return { customers, page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), total };
  }

  async function detail(id){
    const customer = UUID.test(id || '') ? await repo.getCustomerForAdmin(db, id) : null;
    if (!customer) throw notFound('That customer was not found.');
    const orders = (await listCustomerOrders(db, id)).map(o => ({
      ref:o.ref, createdAt:o.createdAt, status:o.status, deliveryStep:o.deliveryStep, total:o.total,
      units:o.items.reduce((n, i) => n + i.qty, 0)
    }));
    return { customer, addresses:await repo.listAddresses(db, id), orders };
  }

  async function exportCsv(query = {}){
    const { customers } = await repo.searchCustomers(db, { q:tidy(query.q, 80) }, { limit:EXPORT_LIMIT, offset:0 });
    return toCsv([
      { title:'Name', value:c => c.name },
      { title:'Mobile', value:c => c.phone || '' },
      { title:'Email', value:c => c.email || c.loginEmail || '' },
      { title:'Joined (India time)', value:c => istText(c.memberSince) },
      { title:'Last login (India time)', value:c => istText(c.lastLoginAt) },
      { title:'Orders', value:c => c.orders },
      { title:'Paid in all (₹)', value:c => c.spent },
      { title:'Last order (India time)', value:c => istText(c.lastOrderAt) }
    ], customers);
  }

  return { list, detail, exportCsv };
}

export { createCustomerAdminService };
