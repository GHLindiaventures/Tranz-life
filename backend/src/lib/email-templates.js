// Escaped HTML + plain-text email builders matching TranzLife Biosciences branding.
const ESC = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ESC[ch]);
const inr = n => `₹${Number(n || 0).toLocaleString('en-IN')}`;

const COMPANY_FOOTER = 'TRANZ LIFE BIO SCIENCES PVT LTD (TranzLife Biosciences) · Egmore, Chennai - 600 008 · CIN: U26600TN2026PTC190497';
const FOOTER_NOTE = `${COMPANY_FOOTER} · TranzLife products are wellness products and are not intended to diagnose, treat, cure or prevent any disease.`;

function layout({ preheader, title, subtitle = '', bodyHtml, footerNote = COMPANY_FOOTER }){
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700;800&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:#e6eddf;font-family:Archivo,'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif;color:#1f4423;">
  <span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${esc(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#e6eddf;padding:28px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #cfdcc4;box-shadow:0 6px 24px rgba(36,80,42,0.10);">
        <tr>
          <td style="background:#24502a;padding:22px 28px;border-bottom:3px solid #e3a21a;">
            <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#f0c35e;font-weight:700;">TranzLife Biosciences</div>
            <div style="font-size:22px;font-weight:800;letter-spacing:-0.01em;color:#ffffff;margin-top:4px;line-height:1.25;">${esc(title)}</div>
            ${subtitle ? `<div style="font-size:13px;color:#d3e6c3;margin-top:4px;">${esc(subtitle)}</div>` : ''}
          </td>
        </tr>
        <tr>
          <td style="padding:26px 28px;font-size:15px;line-height:1.6;color:#1f4423;">
            ${bodyHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#f4f8ef;border-top:1px solid #d9e4d0;font-size:12px;color:#4c6648;">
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
      <td style="padding:8px 0;border-bottom:1px solid #e1eadb;">${esc(i.name)} <span style="color:#4c6648;">× ${Number(i.qty)}</span></td>
      <td align="right" style="padding:8px 0;border-bottom:1px solid #e1eadb;font-weight:600;">${esc(inr(i.total ?? (i.price * i.qty)))}</td>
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
      <div style="margin:18px 0;padding:16px 20px;background:#e6eddf;border:1px solid #cfdcc4;border-radius:12px;text-align:center;font-size:32px;font-weight:800;letter-spacing:0.24em;color:#24502a;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;">
        ${esc(code)}
      </div>
      <p style="margin:14px 0 0;font-size:13px;color:#5d695e;">This code is valid for <b>${expiresMinutes} minutes</b>. Never share this code with anyone.</p>
    `
  });
  return { to, subject, text, html };
}

// ---------- 1b. Verifying a customer's email address ----------
function emailVerifyCodeEmail({ to, code, name = '', expiresMinutes = 10 }){
  const subject = `Your TranzLife email verification code: ${code}`;
  const hi = name ? `Hi ${name.split(' ')[0]},` : 'Hi,';
  const text = `${hi}

Your code to verify this email address on your TranzLife account is ${code}.

It expires in ${expiresMinutes} minutes. If you did not ask for it, you can ignore this email: nothing changes on any account.

— TranzLife Biosciences`;
  const html = layout({
    preheader:`Your email verification code is ${code}`,
    title:'Verify your email',
    subtitle:'One-time verification code',
    bodyHtml:`
      <p style="margin:0 0 12px;">${esc(hi)}</p>
      <p style="margin:0 0 14px;">Enter this 6-digit code on the TranzLife website to verify this email address. We will send your order updates here.</p>
      <div style="margin:18px 0;padding:16px 20px;background:#e6eddf;border:1px solid #cfdcc4;border-radius:12px;text-align:center;font-size:32px;font-weight:800;letter-spacing:0.24em;color:#24502a;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;">
        ${esc(code)}
      </div>
      <p style="margin:14px 0 0;font-size:13px;color:#5d695e;">This code is valid for <b>${expiresMinutes} minutes</b>. Never share it with anyone. If you did not ask for it, you can ignore this email.</p>
    `
  });
  return { to, subject, text, html };
}

// ---------- 1c. Admin panel sign-in code (second step after the password) ----------
function adminLoginCodeEmail({ to, code, name = '', ip = '', expiresMinutes = 10 }){
  const subject = `Your TranzLife admin sign-in code: ${code}`;
  const hi = name ? `Hi ${name.split(' ')[0]},` : 'Hi,';
  const from = ip ? `\nRequested from: ${ip}` : '';
  const text = `${hi}

Your TranzLife admin panel sign-in code is ${code}.${from}

It expires in ${expiresMinutes} minutes. If this was not you, someone knows your password: change it under My account on the admin panel (or ask the shop owner to reset it) and do not share this code.

— TranzLife Biosciences`;
  const html = layout({
    preheader:`Your admin sign-in code is ${code}`,
    title:'Admin sign-in',
    subtitle:'One-time sign-in code',
    bodyHtml:`
      <p style="margin:0 0 12px;">${esc(hi)}</p>
      <p style="margin:0 0 14px;">Enter this 6-digit code on the TranzLife admin panel to finish signing in:</p>
      <div style="margin:18px 0;padding:16px 20px;background:#e6eddf;border:1px solid #cfdcc4;border-radius:12px;text-align:center;font-size:32px;font-weight:800;letter-spacing:0.24em;color:#24502a;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;">
        ${esc(code)}
      </div>
      <p style="margin:14px 0 0;font-size:13px;color:#5d695e;">This code is valid for <b>${expiresMinutes} minutes</b>. Never share it with anyone.${ip ? ` Requested from <b>${esc(ip)}</b>.` : ''}</p>
      <p style="margin:12px 0 0;font-size:13px;color:#5d695e;">If this was not you, someone knows your password. Change it under <b>My account</b> on the admin panel, or ask the shop owner to reset it.</p>
    `
  });
  return { to, subject, text, html };
}

// "Track your order": this order in My Orders (the customer signs in first, if they are not already)
const trackOrderUrl = (siteUrl, ref) => (siteUrl ? `${String(siteUrl).replace(/\/+$/, '')}/account.html#orders/${encodeURIComponent(ref)}` : '');
const trackButtonHtml = url => (url
  ? `<div style="margin-top:22px;text-align:center;"><a href="${esc(url)}" style="display:inline-block;background:#24502a;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 28px;border-radius:999px;">Track your order</a></div>`
  : '');

// ---------- 2. Order Confirmed / Paid ----------
const PAY_LABEL = { card:'Card', upi:'UPI', netbanking:'Net banking', wallet:'Wallet', emi:'EMI' };
const orderDate = d => { const t = d ? new Date(d) : new Date(); return (Number.isNaN(t.getTime()) ? new Date() : t).toLocaleDateString('en-IN', { day:'numeric', month:'long', year:'numeric', timeZone:'Asia/Kolkata' }); };

function orderConfirmedEmail({ order, siteUrl = '' }){
  const to = order?.customer?.email;
  const subject = `Your TranzLife order #${order.ref} is confirmed`;
  const addrLines = addressBlock(order.customer);
  const trackUrl = trackOrderUrl(siteUrl, order.ref);
  const name = order.customer?.name || 'Customer';
  const placedOn = orderDate(order.paidAt || order.createdAt);
  // cash on delivery: nothing is paid yet, the courier collects the total
  const cod = !!order.cod && order.status !== 'paid';
  const method = cod ? 'Cash on delivery' : PAY_LABEL[String(order.payments?.[0]?.method || '').toLowerCase()] || 'Online payment';
  const totalLabel = cod ? 'To pay on delivery' : 'Total paid';
  const lead = cod
    ? 'Thank you for choosing TranzLife Biosciences. Your cash-on-delivery order is confirmed and is now being prepared for dispatch.'
    : 'Thank you for choosing TranzLife Biosciences. We have received your payment and your order is now being prepared for dispatch.';
  const codNote = `Please keep ${inr(order.total)} ready when your order arrives. You can pay the delivery partner in cash or by UPI.`;
  const lbl = 'font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#4c6648;font-weight:700;';

  const itemRows = (order.items || []).map(i => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #e1eadb;">${esc(i.name)}<div style="font-size:12px;color:#4c6648;margin-top:2px;">${esc(inr(i.price))} each</div></td>
      <td align="center" style="padding:10px 8px;border-bottom:1px solid #e1eadb;color:#4c6648;">${Number(i.qty)}</td>
      <td align="right" style="padding:10px 0;border-bottom:1px solid #e1eadb;font-weight:600;">${esc(inr(i.total ?? (i.price * i.qty)))}</td>
    </tr>`).join('');
  const itemsHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:6px;">
      <tr>
        <td style="${lbl}padding:0 0 8px;border-bottom:2px solid #24502a;">Item</td>
        <td align="center" style="${lbl}padding:0 8px 8px;border-bottom:2px solid #24502a;">Qty</td>
        <td align="right" style="${lbl}padding:0 0 8px;border-bottom:2px solid #24502a;">Amount</td>
      </tr>${itemRows}
    </table>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:10px;">
      <tr><td style="color:#4c6648;padding:3px 0;">Subtotal</td><td align="right">${esc(inr(order.subtotal))}</td></tr>
      <tr><td style="color:#4c6648;padding:3px 0;">${cod ? 'Delivery (cash on delivery)' : 'Shipping'}</td><td align="right">${order.shipping ? esc(inr(order.shipping)) : 'Free'}</td></tr>
      <tr><td style="padding:10px 0 0;font-weight:700;font-size:16px;border-top:1px solid #cfdcc4;">${totalLabel}</td><td align="right" style="padding:10px 0 0;font-weight:700;font-size:16px;border-top:1px solid #cfdcc4;color:#24502a;">${esc(inr(order.total))}</td></tr>
    </table>`;
  const summaryHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;background:#f4f8ef;border:1px solid #d9e4d0;border-radius:10px;">
      <tr>
        <td style="padding:12px 16px;"><div style="${lbl}">Order number</div><div style="font-weight:700;margin-top:2px;">#${esc(order.ref)}</div></td>
        <td style="padding:12px 16px;"><div style="${lbl}">Order date</div><div style="font-weight:700;margin-top:2px;">${esc(placedOn)}</div></td>
        <td style="padding:12px 16px;"><div style="${lbl}">Payment</div><div style="font-weight:700;margin-top:2px;">${esc(method)}${cod ? '' : ' · Paid'}</div></td>
      </tr>
    </table>`;
  const bodyHtml = `
    <p style="margin:0 0 10px;">Dear ${esc(name)},</p>
    <p style="margin:0 0 18px;">${esc(lead)} Your order details are below.</p>
    ${summaryHtml}
    ${itemsHtml}
    ${cod ? noticeBoxHtml('Cash on delivery', esc(codNote)) : ''}
    <div style="margin-top:20px;padding:14px 16px;background:#f4f8ef;border-radius:10px;border:1px solid #d9e4d0;">
      <div style="${lbl}margin-bottom:6px;">Delivery address</div>
      <div style="font-size:14px;line-height:1.55;">${addrLines.map(esc).join('<br>')}</div>
    </div>
    <p style="margin:20px 0 0;"><b>What happens next</b><br>Orders are processed within 1–3 business days after payment confirmation (weekends and public holidays on the next business day). Indicative delivery timelines: metro cities 3–7 business days, other urban locations 5–8 business days, remote locations 7–12 business days. We will email your courier name and tracking number once shipped; you can also follow your order or cancel before dispatch in My Orders.</p>
    ${trackButtonHtml(trackUrl)}
    <p style="margin:22px 0 0;font-size:13px;color:#4c6648;">Questions about your order? Simply reply to this email and our team will be happy to help. Please quote order #${esc(order.ref)}.</p>
    <p style="margin:18px 0 0;">Warm regards,<br><b>TranzLife Biosciences</b></p>`;
  const text = [
    `Dear ${name},`, '',
    lead, '',
    `Order number: #${order.ref}`, `Order date: ${placedOn}`, `Payment: ${method}${cod ? '' : ' (paid)'}`, '',
    'Items:', itemsText(order.items), '',
    `Subtotal: ${inr(order.subtotal)}`, `${cod ? 'Delivery (cash on delivery)' : 'Shipping'}: ${order.shipping ? inr(order.shipping) : 'Free'}`, `${totalLabel}: ${inr(order.total)}`, '',
    ...(cod ? [codNote, ''] : []),
    'Delivery address:', addrLines.join('\n'), '',
    'What happens next: orders are processed within 1–3 business days after payment confirmation (indicative delivery: 3–7 business days metro, 5–8 urban, 7–12 remote). We will email your courier and tracking number once shipped; you can cancel before dispatch in My Orders.', '',
    `Track your order: ${trackUrl || 'open My Orders on our website'}`, '',
    `Questions? Reply to this email and quote order #${order.ref}.`, '',
    'Warm regards,', 'TranzLife Biosciences'
  ].join('\n');
  return {
    to, subject, text,
    html:layout({ preheader:`Thank you, ${name}. Order #${order.ref} (${inr(order.total)}) is confirmed.`, title:'Order Confirmed', subtitle:`Order #${order.ref}`, bodyHtml,
      footerNote:FOOTER_NOTE })
  };
}

// ---------- 2b. New order alert for the TranzLife team ----------
function orderAdminAlertEmail({ order, to }){
  const cod = !!order.cod && order.status !== 'paid';
  const subject = `[New ${cod ? 'COD ' : ''}order] #${order.ref} · ${inr(order.total)}${cod ? ' to collect' : ''} · ${order.customer?.name || 'Customer'}`;
  const addrLines = addressBlock(order.customer);
  const contact = [order.customer?.email, order.customer?.phone].filter(Boolean).join(' · ');
  const text = `New ${cod ? 'cash-on-delivery' : 'paid'} order #${order.ref}\n\nCustomer: ${order.customer?.name || ''}${contact ? ` (${contact})` : ''}\n\nItems:\n${itemsText(order.items)}\n\nTotal: ${inr(order.total)}\n\nShip to:\n${addrLines.join('\n')}`;
  const html = layout({
    preheader:`New order #${order.ref} (${inr(order.total)})`,
    title:'New Order Received',
    subtitle:`Order #${order.ref} · ${inr(order.total)}`,
    bodyHtml:`
      <p style="margin:0 0 4px;"><b>Customer:</b> ${esc(order.customer?.name || '')}</p>
      ${contact ? `<p style="margin:0 0 14px;color:#4c6648;">${esc(contact)}</p>` : ''}
      ${itemsTableHtml(order.items)}
      <p style="margin:12px 0 0;font-weight:700;font-size:16px;">Total: ${esc(inr(order.total))}${cod ? ' · cash on delivery (the courier collects it)' : ''}</p>
      <div style="margin-top:16px;padding:12px 16px;background:#f4f8ef;border-radius:10px;border:1px solid #d9e4d0;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#4c6648;font-weight:700;margin-bottom:4px;">Ship to</div>
        <div style="font-size:14px;line-height:1.5;">${addrLines.map(esc).join('<br>')}</div>
      </div>`
  });
  return { to, subject, text, html, ...(order.customer?.email ? { replyTo:order.customer.email } : {}) };
}

// ---------- team alerts from the automatic courier booking (shipping.service.js) ----------
const shipmentsUrl = siteUrl => siteUrl ? `${siteUrl.replace(/\/+$/, '')}/admin#/shipments` : '';

// the courier is booked: print the label, pack, and hand the parcel to the courier at pickup
// warehouse: the pickup address it ships from (with several warehouses, the team there packs it)
function shipmentBookedTeamEmail({ order, courier, awb, labelUrl = '', warehouse = '', to, siteUrl = '' }){
  const subject = `[Pack now${warehouse ? ` · ${warehouse}` : ''}] #${order.ref} · ${courier} · AWB ${awb}`;
  const addrLines = addressBlock(order.customer);
  const page = shipmentsUrl(siteUrl);
  const p = order.parcel || {};
  const parcel = p.box ? `${p.box} box (${p.length} × ${p.breadth} × ${p.height} cm), about ${p.weightG} g` : '';
  const text = [
    `Order #${order.ref} is booked with ${courier}. AWB: ${awb}`,
    warehouse ? `Ships from: ${warehouse} (the courier picks it up there)` : '', '',
    labelUrl ? `Print the label: ${labelUrl}` : 'The label could not be made yet: open the Shipments page and press "Label".',
    parcel ? `Parcel: ${parcel}` : '',
    order.status === 'cod' ? `Cash on delivery: the courier collects ${inr(order.total)}.` : '', '',
    'Items:', itemsText(order.items), '',
    'Ship to:', ...addrLines, '',
    'Pack it, stick the label on it, and give it to the courier at pickup.',
    page ? `Shipments page: ${page}` : ''
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
  const html = layout({
    preheader:`Courier booked for #${order.ref}: print the label and pack`,
    title:'Courier Booked: Pack This Order',
    subtitle:`Order #${order.ref} · ${courier} · AWB ${awb}`,
    bodyHtml:`
      <p style="margin:0 0 14px;">The courier is booked and a pickup is requested. Print the label, pack the order, stick the label on the parcel, and hand it over at pickup.</p>
      ${labelUrl ? `<p style="margin:0 0 16px;"><a href="${esc(labelUrl)}" style="display:inline-block;background:#24502a;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:999px;">Print the label (PDF)</a></p>`
        : '<p style="margin:0 0 16px;color:#7a2216;">The label could not be made yet: open the Shipments page and press “Label”.</p>'}
      ${warehouse ? `<p style="margin:0 0 4px;"><b>Ships from:</b> ${esc(warehouse)} (the courier picks it up there)</p>` : ''}
      ${parcel ? `<p style="margin:0 0 4px;"><b>Parcel:</b> ${esc(parcel)}</p>` : ''}
      ${order.status === 'cod' ? `<p style="margin:0 0 4px;"><b>Cash on delivery:</b> the courier collects ${esc(inr(order.total))}.</p>` : ''}
      ${itemsTableHtml(order.items)}
      ${noticeBoxHtml('Ship to', addrLines.map(esc).join('<br>'))}
      ${page ? `<p style="margin:18px 0 0;font-size:13px;"><a href="${esc(page)}" style="color:#24502a;">Open the Shipments page</a></p>` : ''}`
  });
  return { to, subject, text, html };
}

// the automatic booking failed: what went wrong, and that it tries again by itself
function shipmentFailedTeamEmail({ order, reason, to, siteUrl = '' }){
  const subject = `[Courier not booked] #${order.ref}: action needed`;
  const page = shipmentsUrl(siteUrl);
  const hint = 'Usual causes: the Shiprocket wallet is low, a pickup address (warehouse) is missing or its phone not verified, or no courier serves the PIN code. Fix it in Shiprocket, then press “Book again” on the Shipments page. It is also tried again by itself every 30 minutes.';
  const text = [`The courier could not be booked for paid order #${order.ref} (${inr(order.total)}).`, '', `Reason: ${reason}`, '', hint.replace(/[“”]/g, '"'), page ? `\nShipments page: ${page}` : ''].join('\n');
  const html = layout({
    preheader:`Courier not booked for #${order.ref}`,
    title:'Courier Not Booked',
    subtitle:`Order #${order.ref} · ${inr(order.total)}`,
    bodyHtml:`
      <p style="margin:0 0 14px;">The courier could not be booked for this paid order.</p>
      ${noticeBoxHtml('Reason', esc(reason), 'warn')}
      <p style="margin:16px 0 0;font-size:14px;">${esc(hint)}</p>
      ${page ? `<p style="margin:18px 0 0;font-size:13px;"><a href="${esc(page)}" style="color:#24502a;">Open the Shipments page</a></p>` : ''}`
  });
  return { to, subject, text, html };
}

// ---------- shared builder for order / return status emails ----------
const LBL = 'font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#4c6648;font-weight:700;';

// facts: [[label, value], ...] shown in a summary row at the top
function summaryRowHtml(facts){
  const cells = facts.filter(f => f && f[1]).map(([l, v]) => `<td style="padding:12px 16px;"><div style="${LBL}">${esc(l)}</div><div style="font-weight:700;margin-top:2px;">${esc(v)}</div></td>`).join('');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;background:#f4f8ef;border:1px solid #d9e4d0;border-radius:10px;"><tr>${cells}</tr></table>`;
}

function noticeBoxHtml(label, html, tone = 'neutral'){
  const c = tone === 'warn' ? 'background:#fff4f2;border:1px solid #f0c9c2;color:#7a2216;' : 'background:#f4f8ef;border:1px solid #d9e4d0;';
  return `<div style="margin-top:16px;padding:14px 16px;border-radius:10px;${c}">${label ? `<div style="${LBL}margin-bottom:6px;">${esc(label)}</div>` : ''}<div style="font-size:14px;line-height:1.55;">${html}</div></div>`;
}

function compactItemsHtml(items = []){
  if (!items.length) return '';
  const rows = items.map(i => `<tr><td style="padding:8px 0;border-bottom:1px solid #e1eadb;">${esc(i.name)}</td><td align="center" style="padding:8px;border-bottom:1px solid #e1eadb;color:#4c6648;">${Number(i.qty)}</td></tr>`).join('');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:16px;"><tr><td style="${LBL}padding:0 0 8px;border-bottom:2px solid #24502a;">Item</td><td align="center" style="${LBL}padding:0 8px 8px;border-bottom:2px solid #24502a;">Qty</td></tr>${rows}</table>`;
}

// blocks: { name, intro, facts, boxes:[{label,html,tone}], items, closing, trackUrl, ref }
function statusEmail({ title, subtitle, preheader, name, paragraphs = [], facts = [], boxes = [], items = [], closing = '', trackUrl = '', ref = '', textLines = [] }){
  const bodyHtml = `
    <p style="margin:0 0 10px;">Dear ${esc(name)},</p>
    ${paragraphs.map(p => `<p style="margin:0 0 14px;">${p.html || esc(p)}</p>`).join('')}
    ${facts.length ? summaryRowHtml(facts) : ''}
    ${boxes.map(b => noticeBoxHtml(b.label, b.html, b.tone)).join('')}
    ${compactItemsHtml(items)}
    ${closing ? `<p style="margin:20px 0 0;">${closing}</p>` : ''}
    ${trackButtonHtml(trackUrl)}
    <p style="margin:22px 0 0;font-size:13px;color:#4c6648;">Questions? Simply reply to this email and our team will be happy to help. Please quote ${esc(ref)}.</p>
    <p style="margin:18px 0 0;">Warm regards,<br><b>TranzLife Biosciences</b></p>`;
  const text = [`Dear ${name},`, '', ...textLines, '', trackUrl ? `Track your order: ${trackUrl}` : '', `Questions? Reply to this email and quote ${ref}.`, '', 'Warm regards,', 'TranzLife Biosciences'].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
  return { html:layout({ preheader, title, subtitle, bodyHtml, footerNote:FOOTER_NOTE }), text };
}

// ---------- 3. UTR Rejected ----------
function orderUtrRejectedEmail({ order, reason, siteUrl = '' }){
  const to = order?.customer?.email;
  const name = order.customer?.name || 'Customer';
  const subject = `Payment check needed for order #${order.ref}`;
  const { html, text } = statusEmail({
    title:'Payment Verification Needed', subtitle:`Order #${order.ref}`, preheader:`Action needed for order #${order.ref}`, name,
    paragraphs:[`We were unable to match the UTR (UPI transaction reference) you submitted for order #${order.ref} with a payment received in our account.`],
    facts:[['Order number', `#${order.ref}`], ['Order total', inr(order.total)]],
    boxes:[{ label:'Reason', html:esc(reason), tone:'warn' }],
    closing:'<b>What to do next</b><br>Please check the 12-digit UTR in your UPI app and submit the corrected number in My Orders, or retry the payment. Your order will be processed once the payment is verified.',
    trackUrl:trackOrderUrl(siteUrl, order.ref), ref:`order #${order.ref}`,
    textLines:[`We were unable to match the UTR you submitted for order #${order.ref} with a payment received in our account.`, `Reason: ${reason}`, '', 'What to do next: check the 12-digit UTR in your UPI app and submit the corrected number in My Orders, or retry the payment.']
  });
  return { to, subject, text, html };
}

// ---------- 4. Delivery & Shipment Updates ----------
const STEP_COPY = {
  packed: { title:'Order Packed', lead:'Your order has been carefully packed and is ready to be handed over to our courier partner. We will notify you again as soon as it is shipped.' },
  shipped: { title:'Order Shipped', lead:'We are pleased to let you know that your order has been shipped and is on its way to you. You can use the courier details below to follow its journey.' },
  out_for_delivery: { title:'Out for Delivery', lead:'Your order is out for delivery and should reach you today. Please keep your phone handy so the delivery partner can contact you if needed.' },
  delivered: { title:'Order Delivered', lead:'Your order has been delivered. We hope you enjoy your TranzLife products, and thank you for choosing us.' },
  returned: { title:'Delivery Unsuccessful', lead:'Our courier partner could not deliver your order, and it is being returned to us. Our team will contact you to arrange redelivery or process an eligible refund. Any additional shipping charges will be communicated before redelivery. You can also cancel the order in My Orders for a refund.' }
};

function orderDeliveryEmail({ order, step, courier, trackingNo, reason = '', siteUrl = '' }){
  const to = order?.customer?.email;
  const name = order.customer?.name || 'Customer';
  const copy = STEP_COPY[step] || { title:'Order Update', lead:`The status of your order #${order.ref} has been updated.` };
  const cName = courier || order.courier;
  const tNum = trackingNo || order.trackingNo;
  const boxes = [];
  if (cName || tNum){
    boxes.push({ label:'Shipment details', html:[
      cName ? `<b>Courier:</b> ${esc(cName)}` : '',
      tNum ? `<b>Tracking number (AWB):</b> <span style="font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-weight:700;">${esc(tNum)}</span>` : ''
    ].filter(Boolean).join('<br>') });
  }
  if (step === 'returned' && reason) boxes.unshift({ label:'Reason from the courier', html:esc(reason), tone:'warn' });
  const addr = addressBlock(order.customer);
  if (step === 'shipped' || step === 'out_for_delivery') boxes.push({ label:'Delivering to', html:addr.map(esc).join('<br>') });
  const deliveredNote = step === 'delivered'
    ? 'Damaged packaging, missing items, incorrect products or tampered shipments should be reported within 48 hours of delivery with your order number and photographs (email info@tranzlife.in), without restricting your statutory consumer rights. Return or replacement requests can be made in My Orders within 48 hours of delivery; opened, used or tampered consumables do not qualify for change-of-mind returns.'
    : '';
  const { html, text } = statusEmail({
    title:copy.title, subtitle:`Order #${order.ref}`, preheader:`${copy.title}: order #${order.ref}`, name,
    paragraphs:[copy.lead],
    facts:[['Order number', `#${order.ref}`], ['Order total', inr(order.total)]],
    boxes, items:order.items,
    closing:deliveredNote,
    trackUrl:trackOrderUrl(siteUrl, order.ref), ref:`order #${order.ref}`,
    textLines:[copy.lead, '', `Order number: #${order.ref}`, cName ? `Courier: ${cName}` : '', tNum ? `Tracking number (AWB): ${tNum}` : '', '', 'Items:', itemsText(order.items), ...(deliveredNote ? ['', deliveredNote] : [])]
  });
  return { to, subject:`${copy.title} · #${order.ref}`, text, html };
}

// ---------- 5. Cancellation & Refund ----------
function orderCancelledEmail({ order, reason, refundDue, siteUrl = '' }){
  const to = order?.customer?.email;
  const name = order.customer?.name || 'Customer';
  const refundNote = refundDue ? `As this order was paid, a refund of ${inr(order.total)} will be initiated to your original payment method within 3 to 5 business days after approval. Bank or payment provider credit depends on your provider's timelines.` : '';
  const { html, text } = statusEmail({
    title:'Order Cancelled', subtitle:`Order #${order.ref}`, preheader:`Order #${order.ref} has been cancelled`, name,
    paragraphs:[`This is to confirm that your order #${order.ref} has been cancelled.`],
    facts:[['Order number', `#${order.ref}`], ['Order total', inr(order.total)]],
    boxes:[{ label:'Reason for cancellation', html:esc(reason) }, ...(refundDue ? [{ label:'Your refund', html:esc(refundNote) }] : [])],
    items:order.items,
    closing:'We are sorry for any inconvenience. If you would still like to order, you are always welcome to place a new order on our website.',
    trackUrl:trackOrderUrl(siteUrl, order.ref), ref:`order #${order.ref}`,
    textLines:[`This is to confirm that your order #${order.ref} has been cancelled.`, `Reason: ${reason}`, refundNote ? `\nRefund: ${refundNote}` : '', '', 'Items:', itemsText(order.items)]
  });
  return { to, subject:`Order cancelled · #${order.ref}`, text, html };
}

function orderRefundedEmail({ order, note, siteUrl = '' }){
  const to = order?.customer?.email;
  const name = order.customer?.name || 'Customer';
  const { html, text } = statusEmail({
    title:'Refund Processed', subtitle:`Order #${order.ref}`, preheader:`Refund of ${inr(order.total)} processed for order #${order.ref}`, name,
    paragraphs:[`We have processed a refund of ${inr(order.total)} for your order #${order.ref} to your original payment method (refund initiation within 3 to 5 business days after approval; actual credit depends on your bank or payment provider).`],
    facts:[['Order number', `#${order.ref}`], ['Refund amount', inr(order.total)]],
    boxes:note ? [{ label:'Reference', html:esc(note) }] : [],
    closing:'Thank you for your patience and for giving TranzLife a try.',
    trackUrl:trackOrderUrl(siteUrl, order.ref), ref:`order #${order.ref}`,
    textLines:[`We have processed a refund of ${inr(order.total)} for your order #${order.ref}. Refunds are initiated within 3 to 5 business days after approval to your original payment method (bank/payment provider credit timelines may vary).`, note ? `Reference: ${note}` : '']
  });
  return { to, subject:`Refund processed · #${order.ref}`, text, html };
}

// ---------- 6. Return / Replacement Updates ----------
const kind = r => (r.type === 'replacement' ? 'Replacement' : 'Return');
const RETURN_ACTION_COPY = {
  requested: r => ({ title:`${kind(r)} Request Received`, lead:`We have received your ${r.type} request ${r.reqRef} for order #${r.orderRef}. Our team will acknowledge and review it within 48 hours. If applicable, please reply or email photographs/supporting evidence to info@tranzlife.in quoting ${r.reqRef}.` }),
  approved: r => ({ title:`${kind(r)} Request Approved`, lead:r.type === 'replacement' ? `Your replacement request ${r.reqRef} has been approved. We will dispatch the replacement subject to availability and send you the tracking details.` : `Your return request ${r.reqRef} has been approved. Please follow the instructions below to send the item back; your refund will be initiated within 3 to 5 business days after we receive and verify the item.` }),
  rejected: r => ({ title:`${kind(r)} Request Declined`, lead:`After reviewing your ${r.type} request ${r.reqRef}, we are unable to approve it. The reason is given below, and we are happy to help further if you reply to this email.` }),
  cancelled: r => ({ title:`${kind(r)} Request Cancelled`, lead:`Your ${r.type} request ${r.reqRef} for order #${r.orderRef} has been cancelled as requested.` }),
  replacement_shipped: r => ({ title:'Replacement Shipped', lead:`Your replacement for request ${r.reqRef} has been shipped. You can use the courier details below to follow it.` }),
  completed: r => ({ title:`${kind(r)} Completed`, lead:`Your ${r.type} request ${r.reqRef} has now been completed. Thank you for your patience.` }),
  refunded: r => ({ title:'Return Refund Issued', lead:`We have initiated a refund of ${inr(r.refundAmount)} for your return request ${r.reqRef} to your original payment method (refund initiation within 3 to 5 business days after approval; credit depends on your bank or payment provider).` })
};

function returnUpdateEmail({ request, action, siteUrl = '' }){
  const to = request?.customer?.email;
  const name = request.customer?.name || 'Customer';
  const copy = (RETURN_ACTION_COPY[action] || RETURN_ACTION_COPY.requested)(request);
  const boxes = [];
  if (action === 'rejected' && request.adminNote) boxes.push({ label:'Reason', html:esc(request.adminNote), tone:'warn' });
  if (request.courier || request.trackingNo){
    boxes.push({ label:'Shipment details', html:[
      request.courier ? `<b>Courier:</b> ${esc(request.courier)}` : '',
      request.trackingNo ? `<b>Tracking number:</b> <span style="font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-weight:700;">${esc(request.trackingNo)}</span>` : ''
    ].filter(Boolean).join('<br>') });
  }
  if (request.refundRef) boxes.push({ label:'Refund reference', html:esc(request.refundRef) });
  const { html, text } = statusEmail({
    title:copy.title, subtitle:`${request.reqRef} · Order #${request.orderRef}`, preheader:`${copy.title}: ${request.reqRef}`, name,
    paragraphs:[copy.lead],
    facts:[['Request', request.reqRef], ['Order number', `#${request.orderRef}`], ['Type', kind(request)]],
    boxes,
    trackUrl:trackOrderUrl(siteUrl, request.orderRef), ref:`request ${request.reqRef}`,
    textLines:[copy.lead, '', `Request: ${request.reqRef}`, `Order number: #${request.orderRef}`,
      action === 'rejected' && request.adminNote ? `Reason: ${request.adminNote}` : '',
      request.courier ? `Courier: ${request.courier}` : '', request.trackingNo ? `Tracking number: ${request.trackingNo}` : '', request.refundRef ? `Refund reference: ${request.refundRef}` : '']
  });
  return { to, subject:`${copy.title} · ${request.reqRef}`, text, html };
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
      <div style="padding:14px 16px;background:#e6eddf;border-left:4px solid #24502a;border-radius:6px;white-space:pre-line;">${esc(ticket.adminReply)}</div>`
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
      <div style="padding:12px 16px;background:#f4f8ef;border:1px solid #d9e4d0;border-radius:10px;white-space:pre-line;">${esc(ticket.customerMessage)}</div>`
  });
  return { to, subject, text, html, ...(ticket.customer?.email ? { replyTo:ticket.customer.email } : {}) };
}

// ---------- 8. Contact Form Enquiries ----------
function enquiryReceiptEmail({ enquiry, replyTo = '' }){
  const to = enquiry.email;
  const subject = 'We received your message · TranzLife Biosciences';
  const text = `Hi ${enquiry.name},\n\nThank you for reaching out to TranzLife Biosciences. We received your message${enquiry.topic ? ` (${enquiry.topic})` : ''} and our team endeavours to acknowledge enquiries within 48 hours.\n\nYour message:\n${enquiry.message}`;
  const html = layout({
    preheader:'Thank you for contacting TranzLife Biosciences',
    title:'Message Received',
    subtitle:'TranzLife Biosciences Care',
    bodyHtml:`
      <p style="margin:0 0 12px;">Hi ${esc(enquiry.name)},</p>
      <p style="margin:0 0 12px;">Thank you for contacting us. We received your enquiry${enquiry.topic ? ` about <b>${esc(enquiry.topic)}</b>` : ''} and our team endeavours to acknowledge enquiries within 48 hours.</p>
      <div style="padding:12px 16px;background:#f4f8ef;border:1px solid #d9e4d0;border-radius:10px;white-space:pre-line;font-size:14px;color:#4c6648;">${esc(enquiry.message)}</div>`
  });
  return { to, subject, text, html, ...(replyTo ? { replyTo } : {}) };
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
      <div style="padding:12px 16px;background:#f4f8ef;border:1px solid #d9e4d0;border-radius:10px;white-space:pre-line;">${esc(enquiry.message)}</div>`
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
    bodyHtml:`<p style="margin:0 0 10px;">Your TranzLife backend is successfully configured to send emails via SMTP.</p><p style="margin:0;font-size:13px;color:#4c6648;"><b>Sender:</b> ${esc(from)}<br><b>Host:</b> ${esc(host)}</p>`
  });
  return { to, subject, text, html };
}

export {
  otpCodeEmail,
  emailVerifyCodeEmail,
  adminLoginCodeEmail,
  orderConfirmedEmail,
  orderAdminAlertEmail,
  shipmentBookedTeamEmail,
  shipmentFailedTeamEmail,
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
