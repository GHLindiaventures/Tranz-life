// Profile information on the account page: name, gender and contact email. The mobile number or email address the
// customer logs in with is shown but not edited here.
// A new or changed email is saved only after the customer enters the 6-digit code emailed to it (email-verify.js);
// until then the account keeps its previous email. An email that was saved before verification existed shows
// "Not verified" with a button to verify it.
import { toast } from '../../components/toast.js';
import { $ } from '../../utils/dom.js';
import { emailProblem } from '../../utils/email-check.js';
import { esc } from '../../utils/html.js';
import { account, currentUser, loginLabel, setUser } from './account-state.js';
import { verifyEmailIn } from './email-verify.js';
import { showFieldError } from './form-errors.js';

function emailStatus(u){
  if (!u.email) return '<small class="ac-hint">We send your order updates here. We will email you a code to verify it.</small>';
  return u.emailVerified
    ? '<span class="ac-verified" data-email-status><i aria-hidden="true">✓</i> Verified</span>'
    : '<span class="ac-unverified" data-email-status>Not verified <button type="button" class="ac-linkbtn" data-verify-email>Verify now</button></span>';
}

function renderProfile(main){
  const u = currentUser();
  const gender = (value, label) => `<label class="ac-radio"><input type="radio" name="gender" value="${value}"${u.gender === value ? ' checked' : ''}><span>${label}</span></label>`;
  main.innerHTML = `
    <h1 class="ac-h">Profile information</h1>
    <form class="ac-card ac-form" novalidate>
      <div class="ac-field full"><label for="pf-name">Full name</label><input id="pf-name" name="name" autocomplete="name" maxlength="80" value="${esc(u.name)}"><small class="ac-ferr" data-for="name"></small></div>
      <fieldset class="ac-field full"><legend>Gender</legend><div class="ac-radios">${gender('female', 'Female')}${gender('male', 'Male')}${gender('', 'Prefer not to say')}</div></fieldset>
      <div class="ac-field full"><label for="pf-email">Email address</label><input id="pf-email" name="email" type="email" autocomplete="email" maxlength="120" value="${esc(u.email)}" placeholder="you@example.com"><small class="ac-ferr" data-for="email"></small>${emailStatus(u)}</div>
      <div class="ac-verify full" data-verify-box hidden></div>
      <div class="ac-field full"><label for="pf-login">You log in with</label><input id="pf-login" value="${esc(loginLabel(u))}" readonly><small class="ac-hint">Your ${u.phone ? 'mobile number' : 'email address'}: we send your login code here.</small></div>
      <button class="ac-btn" type="submit">Save changes</button>
    </form>`;

  const form = $('form', main), emailEl = $('#pf-email', form), verifyBox = $('[data-verify-box]', form);
  const saveBtn = $('button[type="submit"]', form), status = $('[data-email-status]', form);
  let verifying = null;
  // while the code box is open it stands in for the email's status and the Save button
  function showBox(open){
    verifyBox.hidden = !open; saveBtn.hidden = open;
    if (status) status.hidden = open;
  }

  // shows the code box for this address; a problem sending the code shows under the email field
  async function startVerify(email){
    verifying?.destroy();
    try {
      verifying = await verifyEmailIn(verifyBox, email, {
        onVerified:() => { toast('Email verified'); renderProfile(main); },
        onChange:() => { verifying = null; showBox(false); emailEl.focus(); }
      });
      showBox(true);
    } catch(err){
      verifying = null;
      showFieldError(form, { ...err, message:err.message, field:err.field || 'email' });
    }
  }

  // an email typed again after a code box was opened: the box is for the old one
  emailEl.addEventListener('input', () => {
    if (!verifying) return;
    verifying.destroy(); verifying = null; showBox(false);
  });
  $('[data-verify-email]', form)?.addEventListener('click', () => { showFieldError(form, null); startVerify(u.email); });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const email = String(data.email || '').trim().toLowerCase(), saved = currentUser().email || '';
    const changed = email && email !== saved;
    showFieldError(form, null);
    if (changed){
      const problem = emailProblem(email);
      if (problem) return showFieldError(form, { message:problem, field:'email' });
    }
    saveBtn.disabled = true;
    try {
      // name and gender now; a new email waits for its code (the account keeps the email it had until then)
      setUser(await account.saveProfile({ ...data, email:changed ? saved : email }));
      if (!changed){ toast('Profile saved'); return renderProfile(main); }
      toast('Profile saved. Now verify your new email.');
      await startVerify(email);
    } catch(err){ showFieldError(form, err); }
    finally { saveBtn.disabled = false; }
  });
}

export { renderProfile };
