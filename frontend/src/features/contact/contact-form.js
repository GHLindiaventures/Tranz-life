import { $ } from '../../utils/dom.js';
import { currentUser, ready } from '../account/account-state.js';
import { emailProblem, suggestEmail } from '../../utils/email-check.js';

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
  form.addEventListener('reset', () => setTimeout(() => { showEmailHint(''); prefill(); }));
  ready.then(prefill);

  // the email field's own line: a problem with the address, or "Did you mean …?" for a likely typo
  const emailEl = $('#f-email'), hintEl = $('#f-email-hint');
  let typoSeenFor = '';   // the address whose suggestion was shown: sending it again means it is what they meant
  function showEmailHint(message, suggestion = ''){
    if (!hintEl) return;
    hintEl.replaceChildren();
    emailEl?.classList.toggle('is-invalid', !!message && !suggestion);
    if (emailEl) emailEl.setAttribute('aria-invalid', message && !suggestion ? 'true' : 'false');
    hintEl.hidden = !message;
    if (!message) return;
    hintEl.append(message);
    if (suggestion){
      const use = document.createElement('button');
      use.type = 'button';
      use.textContent = suggestion;
      use.addEventListener('click', () => { emailEl.value = suggestion; showEmailHint(''); emailEl.focus(); });
      hintEl.append(' ', use, '?');
    }
  }
  // checks the address and shows the result; true when it can be sent
  function checkEmail({ submitting = false } = {}){
    const email = emailEl.value.trim();
    const problem = emailProblem(email);
    if (problem){ showEmailHint(problem); return false; }
    const suggestion = suggestEmail(email);
    if (suggestion && !(submitting && typoSeenFor === email)){
      typoSeenFor = email;
      showEmailHint('Did you mean ', suggestion);
      return false;
    }
    showEmailHint('');
    return true;
  }
  emailEl?.addEventListener('blur', () => { if (emailEl.value.trim()) checkEmail(); });
  emailEl?.addEventListener('input', () => { if (!hintEl?.hidden) showEmailHint(''); });

  form.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, ok = $('#formOk');
    const name = $('#f-name').value.trim(), email = $('#f-email').value.trim();
    const topic = $('#f-topic')?.value || 'Product question';
    const msg = ($('#f-msg')?.value || '').trim();
    const say = (msgText, warn) => { ok.hidden = false; ok.style.color = warn ? 'var(--gold)' : ''; ok.textContent = msgText; };
    if (!name) return say('Please add your name.', true);
    if (!checkEmail({ submitting:true })){ ok.hidden = true; emailEl.focus(); return; }

    const endpoint = contactEndpoint();
    if (!endpoint){ say(NOT_CONNECTED(name)); f.reset(); return; }
    const button = f.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    try {
      const res = await fetch(endpoint, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ name, email, topic, msg }) });
      const data = await res.json().catch(() => null);
      // no API behind this address (a static copy of the website): an HTML page or 404/405 comes back instead
      if (data === null || res.status === 404 || res.status === 405){ say(NOT_CONNECTED(name)); f.reset(); return; }
      if (!res.ok && data.field === 'email'){ showEmailHint(data.error); ok.hidden = true; emailEl.focus(); return; }
      if (!res.ok) return say(data.error || 'Sorry, the message could not be sent. Please try again in a moment.', true);
      say(`Thanks, ${name}. The TranzLife team endeavours to acknowledge enquiries within 48 hours.`);
      f.reset();
    } catch(err){ say('Sorry, the message could not be sent. Please try again in a moment.', true); }
    finally { if (button) button.disabled = false; }
  });
}

export { initContactForm };
