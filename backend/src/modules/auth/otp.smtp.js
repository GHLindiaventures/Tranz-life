// Email login codes over SMTP: generates a 6-digit code, emails it through the SMTP mailer, and verifies against otp_codes.
import { otpCodeEmail } from '../../lib/email-templates.js';
import { generateCode, saveOtpCode, verifyOtpCode } from './otp.store.js';

function createSmtpCodes({ db, mailer, makeCode = generateCode }){
  return {
    name:'smtp',
    sms:false,
    email:true,

    async send({ value }){
      const code = makeCode();
      await mailer.send(otpCodeEmail({ to:value, code, expiresMinutes:10 }));
      await saveOtpCode(db, value, code);
      return {};
    },

    async check({ value }, code){
      return verifyOtpCode(db, value, code);
    }
  };
}

export { createSmtpCodes };
