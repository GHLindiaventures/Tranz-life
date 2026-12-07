// Customer chat routes:
//   POST /api/chat          { messages, context?, stream? } -> { reply, products?, followUps?, supportOffer? } or SSE stream (?stream=1)
//   POST /api/chat/escalate { name, email, phone?, orderRef?, topic?, kind?, message } -> submits to Order Support or Enquiries
import { Router } from 'express';
import { badRequest } from '../../lib/errors.js';
import { rateLimit } from '../../lib/http.js';
import { REF_PATTERN, SUPPORT_TOPIC_LABELS } from '../../lib/shared.js';

const KIND_TO_ORDER_TOPIC = {
  post_48h: 'damaged_missing',
  callback: 'other',
  grievance: 'other',
  medical: 'other',
  bulk: 'other'
};

function chatRoutes({ chat, enquiries = null, support = null }){
  const r = Router();
  const limit = rateLimit(20, 5 * 60e3, 'Too many chat messages. Please wait a few minutes and try again.');
  const limitEscalate = rateLimit(5, 10 * 60e3, 'You have sent several support requests already. Please wait a few minutes and try again.');

  r.post('/chat', async (req, res, next) => {
    limit(req.ip);
    const wantsStream = req.query.stream === '1' || req.body?.stream === true;
    if (!wantsStream){
      res.json(await chat.reply({
        messages: req.body?.messages,
        context: req.body?.context,
        customer: req.customer || null,
        ip: req.ip
      }));
      return;
    }

    let started = false;
    const ensureHeaders = () => {
      if (started) return;
      started = true;
      res.status(200);
      res.set({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-store',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.flushHeaders?.();
    };

    try {
      const payload = await chat.reply({
        messages: req.body?.messages,
        context: req.body?.context,
        customer: req.customer || null,
        ip: req.ip,
        onDelta: chunk => {
          ensureHeaders();
          res.write(`event: delta\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
        }
      });
      ensureHeaders();
      res.write(`event: done\ndata: ${JSON.stringify(payload)}\n\n`);
      res.end();
    } catch(err){
      if (!started) return next(err);
      res.write(`event: error\ndata: ${JSON.stringify({ error: err?.message || 'Chat unavailable right now.' })}\n\n`);
      res.end();
    }
  });

  r.post('/chat/escalate', async (req, res) => {
    limitEscalate(req.ip);
    const body = req.body || {};
    const message = String(body.message || '').trim().replace(/\r\n?/g, '\n').slice(0, 1500);
    if (message.length < 8) throw badRequest('Please add a brief note (at least 8 characters) so our team knows how to help.');

    const rawRef = String(body.orderRef || '').trim().toUpperCase();
    const kind = String(body.kind || 'callback').trim().toLowerCase();
    const phone = String(body.phone || req.customer?.phone || '').trim().slice(0, 30);

    // Signed-in customer linking an order routes cleanly into Order Support (#/support); everyone else submits to Enquiries (#/enquiries).
    if (req.customer?.id && support && REF_PATTERN.test(rawRef)){
      const rawTopic = String(body.topic || '').trim();
      const topic = SUPPORT_TOPIC_LABELS[rawTopic] ? rawTopic : (KIND_TO_ORDER_TOPIC[kind] || 'other');
      const fullMessage = phone ? `${message}\n\n[Submitted from chat · Callback phone: ${phone}]` : message;
      const out = await support.requestSupport(req.customer.id, rawRef, { topic, message: fullMessage.slice(0, 2000) });
      await chat.recordEscalation?.();
      res.status(201).json({ ok:true, kind:'support', ticketRef:out.ticket.ticketRef, orderRef:rawRef });
      return;
    }

    if (!enquiries) throw badRequest('Support submissions are not available right now.');
    const name = String(body.name || req.customer?.name || '').trim().slice(0, 80);
    const email = String(body.email || req.customer?.email || req.customer?.loginEmail || '').trim().toLowerCase().slice(0, 120);
    const topic = String(body.topicLabel || body.topic || 'Chat Support Request').trim().slice(0, 60);
    const extra = [
      phone ? `Phone: ${phone}` : '',
      rawRef ? `Order ref: ${rawRef}` : ''
    ].filter(Boolean).join(' · ');
    const fullMessage = extra ? `${extra}\n\n${message}` : message;

    await enquiries.submit({ name, email, topic, message: fullMessage });
    await chat.recordEscalation?.();
    res.status(201).json({ ok:true, kind:'enquiry' });
  });

  return r;
}

export { chatRoutes };
