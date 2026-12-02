// Messages from the website's contact form: the shop takes them in (checked and limited per visitor), and the admin
// panel lists them so the team can answer each one and mark it handled, or mark it spam.
import { badRequest, notFound } from '../../lib/errors.js';
import { validEmail } from '../../lib/shared.js';
import * as repo from './enquiries.repo.js';

const PAGE_SIZE = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const line = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const text = (v, max) => String(v ?? '').trim().replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').slice(0, max);

function fieldError(field, message){
  const err = badRequest(message);
  err.field = field;
  return err;
}

function createEnquiryService({ db }){
  // from the website contact form (`msg` is what the form field is named)
  async function submit(body = {}){
    const name = line(body.name, 80), email = line(body.email, 120).toLowerCase();
    const topic = line(body.topic, 60), message = text(body.message ?? body.msg, 2000);
    if (!name) throw fieldError('name', 'Please add your name.');
    if (!validEmail(email)) throw fieldError('email', 'Please enter a valid email address, like you@company.com.');
    await repo.insertEnquiry(db, { name, email, topic, message });
    return { ok:true };
  }

  async function list(query = {}){
    const status = [...repo.STATUSES, 'all'].includes(query.status) ? query.status : 'new';
    const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
    const { enquiries, total } = await repo.searchEnquiries(db, { status, q:line(query.q, 80) }, { limit:PAGE_SIZE, offset:(page - 1) * PAGE_SIZE });
    return { enquiries, counts:await repo.countEnquiries(db), page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), total };
  }

  async function setStatus(id, status, admin){
    if (!repo.STATUSES.includes(status)) throw badRequest('Choose new, handled or spam.');
    const enquiry = UUID.test(id || '') ? await repo.setEnquiryStatus(db, id, status, admin.name) : null;
    if (!enquiry) throw notFound('That enquiry was not found.');
    return { enquiry };
  }

  return { submit, list, setStatus, counts:() => repo.countEnquiries(db) };
}

export { createEnquiryService };
