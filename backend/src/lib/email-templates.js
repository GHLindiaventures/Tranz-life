// Escaped HTML + plain-text email builders matching TranzLife Biosciences branding.
const ESC = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ESC[ch]);
const inr = n => `₹${Number(n || 0).toLocaleString('en-IN')}`;

function layout({ preheader, title, subtitle = '', bodyHtml, footerNote = 'TranzLife Biosciences · Bengaluru, India' }){
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f2eb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1b261c;">
  <span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${esc(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f2eb;padding:28px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e3dfd2;">
        <tr>
          <td style="background:#17321d;padding:22px 28px;border-bottom:3px solid #c9a64c;">
            <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#d6be76;font-weight:700;">TranzLife Biosciences</div>
            <div style="font-size:21px;font-weight:700;color:#ffffff;margin-top:4px;line-height:1.25;">${esc(title)}</div>
            ${subtitle ? `<div style="font-size:13px;color:#cfe0d0;margin-top:4px;">${esc(subtitle)}</div>` : ''}
          </td>
        </tr>
        <tr>
          <td style="padding:26px 28px;font-size:15px;line-height:1.6;color:#223023;">
            ${bodyHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#faf8f2;border-top:1px solid #ece8db;font-size:12px;color:#626d63;">
            ${esc(footerNote)}
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function itemsTableHtml(items = []){
  const rows = items.map(i => `
    <tr>
      <td style="padding:8px 0;border-bottom:1px solid #eeeae0;">${esc(i.name)} <span style="color:#657266;">× ${Number(i.qty)}</span></td>
      <td align="right" style="padding:8px 0;border-bottom:1px solid #eeeae0;font-weight:600;">${esc(inr(i.total ?? (i.price * i.qty)))}</td>
    </tr>`).join('');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0;border-collapse:collapse;">${rows}</table>`;
}

function itemsText(items = []){
  return items.map(i => `- ${i.name} x ${Number(i.qty)}: ${inr(i.total ?? (i.price * i.qty))}`).join('\n');
}

function addressBlock(c = {}){
  return [c.name, c.address, [c.city, c.state, c.pincode].filter(Boolean).join(', '), c.phone ? `Phone: +91 ${c.phone}` : ''].filter(Boolean);
}

// ---------- 1. Customer Login OTP ----------
function otpCodeEmail({ to, code, expiresMinutes = 10 }){
  const subject = `Your TranzLife login code: ${code}`;
  const text = `Your TranzLife verification code is ${code}.\n\nIt expires in ${expiresMinutes} minutes. If you did not request this code, you can safely ignore this email.\n\n— TranzLife Biosciences`;
  const html = layout({
    preheader:`Your verification code is ${code}`,
    title:'Sign in to TranzLife',
    subtitle:'One-time verification code',
    bodyHtml:`
      <p style="margin:0 0 14px;">Enter this 6-digit verification code to continue signing in:</p>
      <div style="margin:18px 0;padding:16px 20px;background:#f4f2eb;border:1px solid #dfd9c5;border-radius:12px;text-align:center;font-size:32px;font-weight:800;letter-spacing:0.24em;color:#17321d;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;">
        ${esc(code)}
      </div>
      <p style="margin:14px 0 0;font-size:13px;color:#5d695e;">This code is valid for <b>${expiresMinutes} minutes</b>. Never share this code with anyone.</p>
    `
  });
  return { to, subject, text, html };
}

// "Track your order": this order in My Orders (the customer signs in first, if they are not already)
const trackOrderUrl = (siteUrl, ref) => (siteUrl ? `${String(siteUrl).replace(/\/+$/, '')}/account.html#orders/${encodeURIComponent(ref)}` : '');
const trackButtonHtml = url => (url
  ? `<div style="margin-top:22px;text-align:center;"><a href="${esc(url)}" style="display:inline-block;background:#17321d;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 28px;border-radius:999px;">Track your order</a></div>`
  : '');

// ---------- 2. Order Confirmed / Paid ----------
function orderConfirmedEmail({ order, siteUrl = '' }){
  const to = order?.customer?.email;
  const subject = `Order confirmed · #${order.ref}`;
  const addrLines = addressBlock(order.customer);
  const trackUrl = trackOrderUrl(siteUrl, order.ref);
  const totalsHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:8px;">
      <tr><td style="color:#626d63;padding:3px 0;">Subtotal</td><td align="right">${esc(inr(order.subtotal))}</td></tr>
      <tr><td style="color:#626d63;padding:3px 0;">Shipping</td><td align="right">${order.shipping ? esc(inr(order.shipping)) : 'Free'}</td></tr>
      <tr><td style="padding:8px 0 0;font-weight:700;font-size:16px;border-top:1px solid #dfd9c5;">Total Paid</td><td align="right" style="padding:8px 0 0;font-weight:700;font-size:16px;border-top:1px solid #dfd9c5;color:#17321d;">${esc(inr(order.total))}</td></tr>
    </table>`;
  const bodyHtml = `
    <p style="margin:0 0 10px;">Hi ${esc(order.customer?.name || 'there')},</p>
    <p style="margin:0 0 16px;">Thank you for your order! We have received your payment and are preparing your TranzLife wellness package.</p>
    ${itemsTableHtml(order.items)}
    ${totalsHtml}
    <div style="margin-top:18px;padding:12px 16px;background:#faf8f2;border-radius:10px;border:1px solid #ece8db;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#626d63;font-weight:700;margin-bottom:4px;">Delivery Address</div>
      <div style="font-size:14px;line-height:1.5;">${addrLines.map(esc).join('<br>')}</div>
    </div>
    ${trackButtonHtml(trackUrl)}`;
  const text = `Hi ${order.customer?.name || 'there'},\n\nYour TranzLife order #${order.ref} is confirmed and paid.\n\nItems:\n${itemsText(order.items)}\n\nSubtotal: ${inr(order.subtotal)}\nShipping: ${order.shipping ? inr(order.shipping) : 'Free'}\nTotal Paid: ${inr(order.total)}\n\nDelivering to:\n${addrLines.join('\n')}\n\nTrack your order: ${trackUrl || 'open My Orders on our website'}`;
  return {
    to, subject, text,
    html:layout({ preheader:`Order #${order.ref} confirmed (${inr(order.total)})`, title:'Order Confirmed', subtitle:`Order #${order.ref}`, bodyHtml })
  };
}

// ---------- 2b. New order alert for the TranzLife team ----------
function orderAdminAlertEmail({ order, to }){
  const subject = `[New order] #${order.ref} · ${inr(order.total)} · ${order.customer?.name || 'Customer'}`;
  const addrLines = addressBlock(order.customer);
  const contact = [order.customer?.email, order.customer?.phone].filter(Boolean).join(' · ');
  const text = `New paid order #${order.ref}\n\nCustomer: ${order.customer?.name || ''}${contact ? ` (${contact})` : ''}\n\nItems:\n${itemsText(order.items)}\n\nTotal: ${inr(order.total)}\n\nShip to:\n${addrLines.join('\n')}`;
  const html = layout({
    preheader:`New order #${order.ref} (${inr(order.total)})`,
    title:'New Order Received',
    subtitle:`Order #${order.ref} · ${inr(order.total)}`,
    bodyHtml:`
      <p style="margin:0 0 4px;"><b>Customer:</b> ${esc(order.customer?.name || '')}</p>
      ${contact ? `<p style="margin:0 0 14px;color:#626d63;">${esc(contact)}</p>` : ''}
      ${itemsTableHtml(order.items)}
      <p style="margin:12px 0 0;font-weight:700;font-size:16px;">Total: ${esc(inr(order.total))}</p>
      <div style="margin-top:16px;padding:12px 16px;background:#faf8f2;border-radius:10px;border:1px solid #ece8db;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#626d63;font-weight:700;margin-bottom:4px;">Ship to</div>
        <div style="font-size:14px;line-height:1.5;">${addrLines.map(esc).join('<br>')}</div>
      </div>`
  });
  return { to, subject, text, html, ...(order.customer?.email ? { replyTo:order.customer.email } : {}) };
}

// ---------- 3. UTR Rejected ----------
function orderUtrRejectedEmail({ order, reason }){
  const to = order?.customer?.email;
  const subject = `Payment check needed for order #${order.ref}`;
  const text = `Hi ${order.customer?.name || 'there'},\n\nWe could not match the UTR submitted for order #${order.ref}.\nReason: ${reason}\n\nPlease check your UPI transaction reference number in your payment app and submit it again in My Orders.`;
  const html = layout({
    preheader:`Action needed for order #${order.ref}`,
    title:'Payment Verification Needed',
    subtitle:`Order #${order.ref}`,
    bodyHtml:`
      <p style="margin:0 0 12px;">Hi ${esc(order.customer?.name || 'there')},</p>
      <p style="margin:0 0 12px;">We could not match the UTR submitted for your order:</p>
      <div style="padding:12px 16px;background:#fff4f2;border:1px solid #f0c9c2;border-radius:10px;color:#7a2216;margin-bottom:14px;">${esc(reason)}</div>
      <p style="margin:0;">Please open <b>My Orders</b> on TranzLife to submit a corrected 12-digit UTR or retry payment.</p>`
  });
  return { to, subject, text, html };
}

// ---------- 4. Delivery & Shipment Updates ----------
const STEP_COPY = {
  packed: { title:'Order Packed', lead:'Your order has been packed carefully and is waiting for courier pickup.' },
  shipped: { title:'Order Shipped', lead:'Great news — your package is on the way!' },
  out_for_delivery: { title:'Out for Delivery', lead:'Your package is out for delivery today. Keep your phone handy for the delivery partner.' },
  delivered: { title:'Order Delivered', lead:'Your TranzLife order has been delivered. We hope you love it!' }
};

function orderDeliveryEmail({ order, step, courier, trackingNo }){
  const to = order?.customer?.email;
  const copy = STEP_COPY[step] || { title:'Order Update', lead:`Order #${order.ref} status updated to ${step}.` };
  const cName = courier || order.courier;
  const tNum = trackingNo || order.trackingNo;
  const trackHtml = cName || tNum ? `
    <div style="margin:14px 0;padding:12px 16px;background:#f4f2eb;border:1px solid #dfd9c5;border-radius:10px;">
      ${cName ? `<div><b>Courier:</b> ${esc(cName)}</div>` : ''}
      ${tNum ? `<div><b>Tracking (AWB):</b> <span style="font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-weight:700;">${esc(tNum)}</span></div>` : ''}
    </div>` : '';
  const trackText = [cName ? `Courier: ${cName}` : '', tNum ? `Tracking Number: ${tNum}` : ''].filter(Boolean).join('\n');
  const subject = `${copy.title} · #${order.ref}`;
  const text = `Hi ${order.customer?.name || 'there'},\n\n${copy.lead}\n${trackText ? `\n${trackText}\n` : ''}\nOrder: #${order.ref}\n${itemsText(order.items)}`;
  const html = layout({
    preheader:`${copy.title} — Order #${order.ref}`,
    title:copy.title,
    subtitle:`Order #${order.ref}`,
    bodyHtml:`<p style="margin:0 0 12px;">Hi ${esc(order.customer?.name || 'there')},</p><p style="margin:0 0 12px;">${esc(copy.lead)}</p>${trackHtml}${itemsTableHtml(order.items)}`
  });
  return { to, subject, text, html };
}

// ---------- 5. Cancellation & Refund ----------
function orderCancelledEmail({ order, reason, refundDue }){
  const to = order?.customer?.email;
  const subject = `Order cancelled · #${order.ref}`;
  const refundNote = refundDue ? `Since this order was paid (${inr(order.total)}), your refund is queued and will be processed back to your original payment method.` : '';
  const text = `Hi ${order.customer?.name || 'there'},\n\nYour order #${order.ref} has been cancelled.\nReason: ${reason}\n${refundNote ? `\n${refundNote}\n` : ''}`;
  const html = layout({
    preheader:`Order #${order.ref} cancelled`,
    title:'Order Cancelled',
    subtitle:`Order #${order.ref}`,
    bodyHtml:`
      <p style="margin:0 0 12px;">Hi ${esc(order.customer?.name || 'there')},</p>
      <p style="margin:0 0 12px;">Your order #${esc(order.ref)} has been cancelled.</p>
      <p style="margin:0 0 12px;"><b>Reason:</b> ${esc(reason)}</p>
      ${refundDue ? `<div style="padding:12px 16px;background:#faf8f2;border:1px solid #dfd9c5;border-radius:10px;">${esc(refundNote)}</div>` : ''}`
  });
  return { to, subject, text, html };
}

function orderRefundedEmail({ order, note }){
  const to = order?.customer?.email;
  const subject = `Refund processed · #${order.ref}`;
  const text = `Hi ${order.customer?.name || 'there'},\n\nYour refund of ${inr(order.total)} for order #${order.ref} has been recorded.${note ? `\nReference/Note: ${note}` : ''}`;
  const html = layout({
    preheader:`Refund of ${inr(order.total)} processed for #${order.ref}`,
    title:'Refund Processed',
    subtitle:`Order #${order.ref}`,
    bodyHtml:`
      <p style="margin:0 0 12px;">Hi ${esc(order.customer?.name || 'there')},</p>
      <p style="margin:0 0 12px;">A refund of <b>${esc(inr(order.total))}</b> for order #${esc(order.ref)} has been processed.</p>
      ${note ? `<p style="margin:0;"><b>Reference:</b> ${esc(note)}</p>` : ''}`
  });
  return { to, subject, text, html };
}

// ---------- 6. Return / Replacement Updates ----------
const RETURN_ACTION_COPY = {
  requested: r => ({ title:`${r.type === 'replacement' ? 'Replacement' : 'Return'} Request Received`, lead:`We received your ${r.type} request (${r.reqRef}) for order #${r.orderRef}. Our team will review it shortly.` }),
  approved: r => ({ title:`${r.type === 'replacement' ? 'Replacement' : 'Return'} Request Approved`, lead:`Your ${r.type} request (${r.reqRef}) has been approved.` }),
  rejected: r => ({ title:`${r.type === 'replacement' ? 'Replacement' : 'Return'} Request Declined`, lead:`Your ${r.type} request (${r.reqRef}) could not be approved.` }),
  replacement_shipped: r => ({ title:'Replacement Shipped', lead:`Your replacement for request ${r.reqRef} has been shipped!` }),
  completed: r => ({ title:`${r.type === 'replacement' ? 'Replacement' : 'Return'} Completed`, lead:`Your ${r.type} request (${r.reqRef}) has been marked completed.` }),
  refunded: r => ({ title:'Return Refund Issued', lead:`Your return refund of ${inr(r.refundAmount)} for ${r.reqRef} has been issued.` })
};

function returnUpdateEmail({ request, action }){
  const to = request?.customer?.email;
  const copy = (RETURN_ACTION_COPY[action] || RETURN_ACTION_COPY.requested)(request);
  const extra = [
    request.adminNote ? `Note: ${request.adminNote}` : '',
    request.courier ? `Courier: ${request.courier}` : '',
    request.trackingNo ? `Tracking: ${request.trackingNo}` : '',
    request.refundRef ? `Refund Ref: ${request.refundRef}` : ''
  ].filter(Boolean);
  const subject = `${copy.title} · ${request.reqRef}`;
  const text = `Hi ${request.customer?.name || 'there'},\n\n${copy.lead}${extra.length ? `\n\n${extra.join('\n')}` : ''}\n\nOrder: #${request.orderRef}`;
  const html = layout({
    preheader:`${copy.title} — ${request.reqRef}`,
    title:copy.title,
    subtitle:`${request.reqRef} · Order #${request.orderRef}`,
    bodyHtml:`
      <p style="margin:0 0 12px;">Hi ${esc(request.customer?.name || 'there')},</p>
      <p style="margin:0 0 12px;">${esc(copy.lead)}</p>
      ${extra.length ? `<div style="padding:12px 16px;background:#f4f2eb;border-radius:10px;border:1px solid #dfd9c5;">${extra.map(esc).join('<br>')}</div>` : ''}`
  });
  return { to, subject, text, html };
}

// ---------- 7. Support Tickets ----------
function supportReplyEmail({ ticket }){
  const to = ticket?.customer?.email;
  const subject = `Reply to your support ticket · ${ticket.ticketRef}`;
  const text = `Hi ${ticket.customer?.name || 'there'},\n\nOur support team replied to your ticket ${ticket.ticketRef} (Order #${ticket.orderRef}):\n\n"${ticket.adminReply}"\n\nStatus: ${ticket.statusLabel || ticket.status}`;
  const html = layout({
    preheader:`Update on support ticket ${ticket.ticketRef}`,
    title:'Support Team Reply',
    subtitle:`${ticket.ticketRef} · Order #${ticket.orderRef}`,
    bodyHtml:`
      <p style="margin:0 0 12px;">Hi ${esc(ticket.customer?.name || 'there')},</p>
      <p style="margin:0 0 12px;">Here is an update on your request regarding <b>${esc(ticket.topicLabel || ticket.topic)}</b>:</p>
      <div style="padding:14px 16px;background:#f4f2eb;border-left:4px solid #17321d;border-radius:6px;white-space:pre-line;">${esc(ticket.adminReply)}</div>`
  });
  return { to, subject, text, html };
}

function supportAdminAlertEmail({ ticket, to }){
  const subject = `[Support] New ticket ${ticket.ticketRef} · #${ticket.orderRef}`;
  const text = `New support ticket ${ticket.ticketRef}\nOrder: #${ticket.orderRef}\nCustomer: ${ticket.customer?.name || ''} (${ticket.customer?.phone || ''})\nTopic: ${ticket.topicLabel || ticket.topic}\n\n${ticket.customerMessage}`;
  const html = layout({
    preheader:`New order support ticket ${ticket.ticketRef}`,
    title:'New Order Support Ticket',
    subtitle:`${ticket.ticketRef} · Order #${ticket.orderRef}`,
    bodyHtml:`
      <p style="margin:0 0 8px;"><b>Customer:</b> ${esc(ticket.customer?.name || '—')} (${esc(ticket.customer?.phone || '—')})</p>
      <p style="margin:0 0 12px;"><b>Topic:</b> ${esc(ticket.topicLabel || ticket.topic)}</p>
      <div style="padding:12px 16px;background:#faf8f2;border:1px solid #ece8db;border-radius:10px;white-space:pre-line;">${esc(ticket.customerMessage)}</div>`
  });
  return { to, subject, text, html, ...(ticket.customer?.email ? { replyTo:ticket.customer.email } : {}) };
}

// ---------- 8. Contact Form Enquiries ----------
function enquiryReceiptEmail({ enquiry }){
  const to = enquiry.email;
  const subject = 'We received your message · TranzLife Biosciences';
  const text = `Hi ${enquiry.name},\n\nThank you for reaching out to TranzLife Biosciences. We received your message${enquiry.topic ? ` (${enquiry.topic})` : ''} and our team will reply soon.\n\nYour message:\n${enquiry.message}`;
  const html = layout({
    preheader:'Thank you for contacting TranzLife Biosciences',
    title:'Message Received',
    subtitle:'TranzLife Biosciences Care',
    bodyHtml:`
      <p style="margin:0 0 12px;">Hi ${esc(enquiry.name)},</p>
      <p style="margin:0 0 12px;">Thank you for contacting us. We received your enquiry${enquiry.topic ? ` about <b>${esc(enquiry.topic)}</b>` : ''} and our team will get back to you shortly.</p>
      <div style="padding:12px 16px;background:#faf8f2;border:1px solid #ece8db;border-radius:10px;white-space:pre-line;font-size:14px;color:#4f5b50;">${esc(enquiry.message)}</div>`
  });
  return { to, subject, text, html };
}

function enquiryAdminAlertEmail({ enquiry, to }){
  const subject = `[Enquiry] ${enquiry.topic || 'General'} from ${enquiry.name}`;
  const text = `New website enquiry\nFrom: ${enquiry.name} <${enquiry.email}>\nTopic: ${enquiry.topic || 'General'}\n\n${enquiry.message}`;
  const html = layout({
    preheader:`New enquiry from ${enquiry.name}`,
    title:'New Website Enquiry',
    subtitle:enquiry.topic || 'Contact Form',
    bodyHtml:`
      <p style="margin:0 0 8px;"><b>From:</b> ${esc(enquiry.name)} &lt;${esc(enquiry.email)}&gt;</p>
      ${enquiry.topic ? `<p style="margin:0 0 12px;"><b>Topic:</b> ${esc(enquiry.topic)}</p>` : ''}
      <div style="padding:12px 16px;background:#faf8f2;border:1px solid #ece8db;border-radius:10px;white-space:pre-line;">${esc(enquiry.message)}</div>`
  });
  return { to, subject, text, html, replyTo:enquiry.email };
}

// ---------- 9. Admin SMTP Diagnostics ----------
function testSmtpEmail({ to, from, host }){
  const subject = 'TranzLife SMTP test email';
  const text = `SMTP email delivery is working!\n\nHost: ${host}\nFrom: ${from}\nSent at: ${new Date().toISOString()}`;
  const html = layout({
    preheader:'SMTP test succeeded',
    title:'SMTP Test Succeeded',
    subtitle:`Connected to ${host}`,
    bodyHtml:`<p style="margin:0 0 10px;">Your TranzLife backend is successfully configured to send emails via SMTP.</p><p style="margin:0;font-size:13px;color:#626d63;"><b>Sender:</b> ${esc(from)}<br><b>Host:</b> ${esc(host)}</p>`
  });
  return { to, subject, text, html };
}

export {
  otpCodeEmail,
  orderConfirmedEmail,
  orderAdminAlertEmail,
  orderUtrRejectedEmail,
  orderDeliveryEmail,
  orderCancelledEmail,
  orderRefundedEmail,
  returnUpdateEmail,
  supportReplyEmail,
  supportAdminAlertEmail,
  enquiryReceiptEmail,
  enquiryAdminAlertEmail,
  testSmtpEmail
};
