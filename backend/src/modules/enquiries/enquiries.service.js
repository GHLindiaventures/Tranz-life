// Messages from the website's contact form: the shop takes them in (checked and limited per visitor), and the admin
// panel lists them so the team can answer each one and mark it handled, or mark it spam.
import { badRequest, notFound } from '../../lib/errors.js';
import { enquiryAdminAlertEmail, enquiryReceiptEmail } from '../../lib/email-templates.js';
import { createDomainChecker } from '../../lib/email-domain.js';
import { cleanEmail, emailProblem } from '../../lib/shared.js';
import * as repo from './enquiries.repo.js';

const PAGE_SIZE = 30;
const RECORD_ID = /^[1-9]\d{0,18}$/;
const line = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const text = (v, max) => String(v ?? '').trim().replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').slice(0, max);

function fieldError(field, message){
  const err = badRequest(message);
  err.field = field;
  return err;
}

// acceptsMail: does the email's domain take email (DNS); swappable so tests need no network
function createEnquiryService({ db, mailer = null, acceptsMail = createDomainChecker() }){
  // from the website contact form (`msg` is what the form field is named)
  async function submit(body = {}){
    const name = line(body.name, 80), email = cleanEmail(line(body.email, 254));
    const topic = line(body.topic, 60), message = text(body.message ?? body.msg, 2000);
    if (!name) throw fieldError('name', 'Please add your name.');
    const problem = emailProblem(email);
    if (problem) throw fieldError('email', problem);
    if (!await acceptsMail(email.split('@')[1])) throw fieldError('email', `We cannot send email to ${email}. Please check the address for typos.`);
    const enquiry = { name, email, topic, message };
    // the same message sent again within 2 minutes (a double click): already received, so no second record or emails.
    // Checked and saved under a lock per email address, so sends arriving at the same instant cannot both get in.
    const saved = await db.tx(async t => {
      await t.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`enquiry:${email.toLowerCase()}`]);
      if (await repo.recentDuplicate(t, enquiry)) return false;
      await repo.insertEnquiry(t, enquiry);
      return true;
    });
    if (!saved) return { ok:true, duplicate:true };
    // a receipt to the sender (their reply goes to the contact inbox), and an alert to the contact inbox
    // (CONTACT_EMAIL, info@tranzlife.in by default), which can reply to the sender straight from it. Both go out
    // together, so the visitor waits for one send, not two.
    if (mailer?.isReady){
      const inbox = mailer.contactTo || mailer.notifyTo;
      await Promise.all([
        mailer.notify(enquiryReceiptEmail({ enquiry, replyTo:inbox })),
        inbox ? mailer.notify(enquiryAdminAlertEmail({ enquiry, to:inbox })) : null
      ]);
    }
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
    const enquiry = RECORD_ID.test(id || '') ? await repo.setEnquiryStatus(db, id, status, admin) : null;
    if (!enquiry) throw notFound('That enquiry was not found.');
    return { enquiry };
  }

  return { submit, list, setStatus, counts:() => repo.countEnquiries(db) };
}

export { createEnquiryService };
