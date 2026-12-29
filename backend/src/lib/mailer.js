// Outgoing email over SMTP (nodemailer): OTP login codes, order confirmations, shipping updates, enquiries & support.
// Injects transportFactory for unit tests; never throws from notify() so transactional flows stay resilient.
import nodemailer from 'nodemailer';
import { HttpError } from './errors.js';

function defaultTransportFactory(smtp){
  return nodemailer.createTransport({
    host:smtp.host,
    port:smtp.port,
    secure:smtp.secure,
    ...(smtp.user ? { auth:{ user:smtp.user, pass:smtp.pass } } : {}),
    connectionTimeout:10000,
    greetingTimeout:10000,
    socketTimeout:15000
  });
}

function createMailer({ smtp = null, transportFactory = defaultTransportFactory, log = console } = {}){
  if (!smtp?.host){
    return {
      isReady:false,
      host:'',
      port:0,
      from:'',
      orderFrom:'',
      notifyTo:'',
      contactTo:'',
      siteUrl:'',
      async send(){ throw new HttpError(503, 'unavailable', 'Email sending (SMTP) is not configured.'); },
      async notify(){ return false; },
      async verify(){ return false; },
      close(){}
    };
  }

  let transport = null;
  const getTransport = () => (transport ||= transportFactory(smtp));

  // from: only when an email goes out from another address than the usual sender (the order confirmation: orderFrom)
  async function send({ to, subject, text, html, replyTo, from }){
    if (!to) return false;
    try {
      await getTransport().sendMail({
        from:from || smtp.from,
        to,
        subject,
        text,
        ...(html ? { html } : {}),
        ...(replyTo ? { replyTo } : {})
      });
      return true;
    } catch(err){
      log.error(`[smtp] failed to send "${subject}" to ${to}: ${err.message}`);
      throw new HttpError(503, 'unavailable', 'We could not send the email right now. Please try again in a minute.');
    }
  }

  // Background/transactional helper: logs failures without interrupting checkout or admin actions.
  async function notify(message){
    if (!message?.to) return false;
    try {
      return await send(message);
    } catch(_err){
      return false;
    }
  }

  async function verify(){
    try {
      await getTransport().verify();
      return true;
    } catch(err){
      log.warn(`[smtp] connection check failed (${smtp.host}:${smtp.port}): ${err.message}`);
      return false;
    }
  }

  function close(){
    if (transport?.close) transport.close();
    transport = null;
  }

  return {
    isReady:true,
    host:smtp.host,
    port:smtp.port,
    from:smtp.from,
    orderFrom:smtp.orderFrom || smtp.from,
    notifyTo:smtp.notifyTo || '',
    contactTo:smtp.contactTo || smtp.notifyTo || '',
    siteUrl:smtp.siteUrl || '',
    send,
    notify,
    verify,
    close
  };
}

export { createMailer };
