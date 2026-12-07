import { $ } from '../../utils/dom.js';
import { currentUser, ready } from '../account/account-state.js';

// where messages go: VITE_CONTACT_ENDPOINT when set, otherwise the shop's API (POST /api/enquiries, which the admin
// panel's Enquiries page lists), otherwise nowhere (the demo site without a backend)
function contactEndpoint(){
  const custom = import.meta.env.VITE_CONTACT_ENDPOINT;
  if (custom) return custom;
  const api = String(import.meta.env.VITE_PAYMENT_API || '').trim().replace(/\/+$/, '');
  if (!api) return '';
  return `${/\/api$/.test(api) ? api : `${api}/api`}/enquiries`;
}

const NOT_CONNECTED = name => `Thanks, ${name}. Your message is ready for the TranzLife team. Connect this form to your inbox or CRM at launch.`;

// validates the contact form and sends it (see contactEndpoint)
function initContactForm(){
  const form = $('#form');
  if (!form) return;

  // a logged-in customer's name and email are filled in for them (again after each send, since the form is cleared)
  const prefill = () => {
    const u = currentUser();
    if (!u) return;
    const nameEl = $('#f-name'), emailEl = $('#f-email');
    if (nameEl && !nameEl.value && u.name) nameEl.value = u.name;
    if (emailEl && !emailEl.value && (u.email || u.loginEmail)) emailEl.value = u.email || u.loginEmail;
  };
  form.addEventListener('reset', () => setTimeout(prefill));
  ready.then(prefill);

  form.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, ok = $('#formOk');
    const name = $('#f-name').value.trim(), email = $('#f-email').value.trim();
    const topic = $('#f-topic')?.value || 'Product question';
    const msg = ($('#f-msg')?.value || '').trim();
    const say = (msgText, warn) => { ok.hidden = false; ok.style.color = warn ? 'var(--gold)' : ''; ok.textContent = msgText; };
    if (!name) return say('Please add your name.', true);
    if (!/^\S+@\S+\.\S+$/.test(email)) return say('Please enter a valid email address, like you@company.com.', true);

    const endpoint = contactEndpoint();
    if (!endpoint){ say(NOT_CONNECTED(name)); f.reset(); return; }
    const button = f.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    try {
      const res = await fetch(endpoint, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ name, email, topic, msg }) });
      const data = await res.json().catch(() => null);
      // no API behind this address (a static copy of the website): an HTML page or 404/405 comes back instead
      if (data === null || res.status === 404 || res.status === 405){ say(NOT_CONNECTED(name)); f.reset(); return; }
      if (!res.ok) return say(data.error || 'Sorry, the message could not be sent. Please try again in a moment.', true);
      say(`Thanks, ${name}. The TranzLife team endeavours to acknowledge enquiries within 48 hours.`);
      f.reset();
    } catch(err){ say('Sorry, the message could not be sent. Please try again in a moment.', true); }
    finally { if (button) button.disabled = false; }
  });
}

export { initContactForm };
