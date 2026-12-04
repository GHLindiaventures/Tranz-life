// Order support service: customer help tickets linked to orders, admin replies, status lifecycle, and order events.
import { randomBytes } from 'node:crypto';
import { badRequest, notFound } from '../../lib/errors.js';
import { supportAdminAlertEmail, supportReplyEmail } from '../../lib/email-templates.js';
import { orderRef as makeRef, REF_PATTERN, SUPPORT_TOPIC_LABELS } from '../../lib/shared.js';
import * as ordersRepo from '../orders/orders.repo.js';
import { customerView } from '../orders/orders.views.js';
import * as repo from './support.repo.js';

const PAGE_SIZE = 30;
const TICKET_PATTERN = /^SUP-\d{6}-[2-9A-HJ-NP-Z]{8}$/;
const cleanMultiline = (v, max) => String(v ?? '').trim().replace(/\r\n?/g, '\n').slice(0, max);

const fieldError = (field, message) => {
  const err = badRequest(message);
  err.field = field;
  return err;
};

function createSupportService({ db, mailer = null, log = console }){
  async function findAdminTicket(ticketRef){
    if (!TICKET_PATTERN.test(ticketRef || '')) throw notFound('That support ticket was not found.');
    const ticket = await repo.getTicket(db, ticketRef);
    if (!ticket) throw notFound('That support ticket was not found.');
    return ticket;
  }

  // ---------- customer ----------
  async function requestSupport(customerId, orderRef, body = {}){
    if (!REF_PATTERN.test(orderRef || '')) throw notFound('We could not find that order in your account.');
    const topic = String(body.topic || '').trim();
    if (!SUPPORT_TOPIC_LABELS[topic]) throw fieldError('topic', 'Choose what you need help with.');
    const message = cleanMultiline(body.message, 2000);
    if (message.length < 8) throw fieldError('message', 'Tell us a little more about what happened (at least 8 characters).');

    const ticketRef = await db.tx(async t => {
      const orderRow = await t.one('SELECT id, order_ref, customer_id FROM orders WHERE order_ref = $1 FOR UPDATE', [orderRef]);
      if (!orderRow || String(orderRow.customer_id) !== String(customerId)) return null;

      const generatedRef = makeRef(new Date(), randomBytes(8), 'SUP');
      await repo.insertTicket(t, { ticketRef:generatedRef, orderId:orderRow.id, customerId, topic, message });
      await ordersRepo.addEvent(t, orderRef, 'support_opened', {
        ticketRef: generatedRef,
        topic,
        topicLabel: SUPPORT_TOPIC_LABELS[topic]
      });
      return generatedRef;
    });

    if (!ticketRef) throw notFound('We could not find that order in your account.');
    log.info(`[support] ${ticketRef} (${topic}) opened on ${orderRef}`);
    const ticket = await findAdminTicket(ticketRef);
    // the team hears about every new help request (ADMIN_NOTIFY_EMAIL)
    if (mailer?.isReady && mailer.notifyTo) await mailer.notify(supportAdminAlertEmail({ ticket, to:mailer.notifyTo }));
    const updatedOrder = await ordersRepo.getOrder(db, orderRef);
    return { ticket, order:customerView(updatedOrder) };
  }

  // ---------- admin ----------
  async function list(query = {}){
    const validStatus = [...repo.SUPPORT_STATUSES, 'all'];
    const status = validStatus.includes(query.status) ? query.status : 'open';
    const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
    const q = String(query.q ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const { tickets, total } = await repo.searchTickets(db, { status, q }, { limit:PAGE_SIZE, offset:(page - 1) * PAGE_SIZE });
    return { tickets, counts:await repo.countTickets(db), page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), total };
  }

  const detail = ticketRef => findAdminTicket(ticketRef);

  async function reply(ticketRef, body = {}, admin){
    if (!TICKET_PATTERN.test(ticketRef || '')) throw notFound('That support ticket was not found.');
    const adminReply = cleanMultiline(body.reply ?? body.adminReply, 2000);
    if (adminReply.length < 3) throw fieldError('reply', 'Write a reply for the customer (at least 3 characters).');
    const resolve = body.resolve === true;
    const status = resolve ? 'resolved' : 'replied';

    await db.tx(async t => {
      const ticket = await repo.lockTicket(t, ticketRef);
      if (!ticket) throw notFound('That support ticket was not found.');
      await repo.saveReply(t, ticketRef, { adminReply, by:admin.name, status });
      await ordersRepo.addEvent(t, ticket.orderRef, resolve ? 'support_resolved' : 'support_replied', {
        ticketRef,
        topic: ticket.topic,
        topicLabel: ticket.topicLabel,
        reply: adminReply,
        by: admin.name
      }, admin.id);
    });

    log.info(`[support] ${ticketRef} replied (${status}) by ${admin.name}`);
    const ticket = await findAdminTicket(ticketRef);
    if (mailer?.isReady) await mailer.notify(supportReplyEmail({ ticket }));
    return ticket;
  }

  async function setStatus(ticketRef, body = {}, admin){
    if (!TICKET_PATTERN.test(ticketRef || '')) throw notFound('That support ticket was not found.');
    const next = String(body.status || '').trim();
    if (!['open', 'resolved'].includes(next)) throw fieldError('status', 'Choose open or resolved.');

    await db.tx(async t => {
      const ticket = await repo.lockTicket(t, ticketRef);
      if (!ticket) throw notFound('That support ticket was not found.');
      if (ticket.status === next) return;
      await repo.saveStatus(t, ticketRef, next);
      await ordersRepo.addEvent(t, ticket.orderRef, next === 'resolved' ? 'support_resolved' : 'support_reopened', {
        ticketRef,
        topic: ticket.topic,
        topicLabel: ticket.topicLabel,
        reply: ticket.adminReply || '',
        by: admin.name
      }, admin.id);
    });

    log.info(`[support] ${ticketRef} marked ${next} by ${admin.name}`);
    return findAdminTicket(ticketRef);
  }

  return {
    requestSupport, list, detail, reply, setStatus,
    counts: () => repo.countTickets(db)
  };
}

export { createSupportService };
