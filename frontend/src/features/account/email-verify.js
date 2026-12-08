// Verifying an email address with a 6-digit code: used by the login window (a new customer's email) and by Profile
// information (adding or changing the email). The code is emailed to the address; once it is entered, the address is
// saved on the account as verified.
//   verifyEmailIn(host, email, { onVerified(user), onChange(), changeLabel, extra })
//     sends the code, then shows the code box in `host` (a plain element, not a form). Rejects with the error when the
//     code cannot be sent (bad address, wait before resending, email not available), so the caller can show it next to
//     its email field. Returns { destroy }.
//     onVerified: the account with the verified address. onChange: the customer wants to fix the address.
//     extra: an optional [label, fn] for one more link under the box (the login window's "Skip for now").
import { $ } from '../../utils/dom.js';
import { esc } from '../../utils/html.js';
import { account, setUser } from './account-state.js';

let uid = 0;

async function verifyEmailIn(host, email, { onVerified, onChange, changeLabel = 'Change email', extra = null } = {}){
  let sent = await account.sendEmailCode(email);
  let busy = false, timer = 0;
  const id = `ev-code-${++uid}`;

  host.innerHTML = `
    <div class="ev" role="group" aria-labelledby="${id}-title">
      <p class="ev-title" id="${id}-title">Verify your email</p>
      <p class="ev-sent">We sent a 6-digit code to <b>${esc(sent.to)}</b>.
        <button type="button" class="ev-link" data-ev-change>${esc(changeLabel)}</button></p>
      <label class="sr" for="${id}">6-digit code</label>
      <input id="${id}" class="ev-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······" aria-describedby="${id}-err">
      <p class="ev-test" data-ev-test hidden></p>
      <p class="ev-err" id="${id}-err" role="alert" hidden></p>
      <button type="button" class="ev-btn" data-ev-verify>Verify email</button>
      <p class="ev-resend"><span data-ev-wait></span><button type="button" class="ev-link" data-ev-resend hidden>Resend code</button></p>
      ${extra ? `<button type="button" class="ev-link ev-extra" data-ev-extra>${esc(extra[0])}</button>` : ''}
      <p class="ev-fine">Can't find it? Check your spam or promotions folder. The code is valid for 10 minutes.</p>
    </div>`;

  const input = $(`#${id}`, host), verifyBtn = $('[data-ev-verify]', host), errEl = $('.ev-err', host);
  const showErr = msg => { errEl.hidden = !msg; errEl.textContent = msg || ''; input.toggleAttribute('aria-invalid', !!msg); };
  function showTest(){
    const test = $('[data-ev-test]', host);
    test.hidden = !sent.testCode;
    if (sent.testCode) test.innerHTML = `<b>Test mode</b> No email is sent. Your code is <code>${esc(sent.testCode)}</code>`;
  }
  function countdown(seconds){
    clearInterval(timer);
    const wait = $('[data-ev-wait]', host), resend = $('[data-ev-resend]', host);
    let left = seconds;
    const tick = () => {
      resend.hidden = left > 0;
      wait.textContent = left > 0 ? `Resend code in 0:${String(left).padStart(2, '0')}` : "Didn't get it? ";
      if (left-- <= 0) clearInterval(timer);
    };
    tick(); timer = setInterval(tick, 1000);
  }

  async function verify(){
    if (busy) return;
    if (input.value.length < 6) return showErr('Enter all 6 digits of the code.');
    busy = true; verifyBtn.disabled = true; showErr('');
    try {
      const user = setUser(await account.verifyEmail(sent.to, input.value));
      destroy();
      onVerified?.(user);
    } catch(err){
      showErr(err.message); input.value = ''; input.focus();
    } finally { busy = false; verifyBtn.disabled = false; }
  }

  async function resend(){
    if (busy) return;
    busy = true; showErr('');
    try { sent = await account.sendEmailCode(sent.to); showTest(); input.value = ''; input.focus(); countdown(sent.resendIn || 30); }
    catch(err){ showErr(err.message); }
    finally { busy = false; }
  }

  function destroy(){ clearInterval(timer); host.innerHTML = ''; }

  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D/g, '').slice(0, 6);
    if (input.value.length === 6) verify();
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); verify(); } });
  verifyBtn.addEventListener('click', verify);
  $('[data-ev-resend]', host).addEventListener('click', resend);
  $('[data-ev-change]', host).addEventListener('click', () => { destroy(); onChange?.(); });
  if (extra) $('[data-ev-extra]', host).addEventListener('click', () => { destroy(); extra[1](); });

  showTest();
  countdown(sent.resendIn || 30);
  setTimeout(() => input.focus(), 30);
  return { destroy };
}

export { verifyEmailIn };
