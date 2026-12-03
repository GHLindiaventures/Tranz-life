// Login codes in test mode (OTP_TEST_MODE=true): we make the code and hand it back so the login screen can show it.
// Nothing is texted or emailed, and anyone can log in as any number or address, so this is only for trying the site out.
// Codes are stored hashed in the otp_codes table (one per mobile number or email address), last 10 minutes, and allow
// 5 tries.
import { generateCode, saveOtpCode, verifyOtpCode } from './otp.store.js';

function createTestCodes({ db, makeCode = generateCode }){
  return {
    name:'test',
    sms:true,
    email:true,

    // login: { kind:'phone' | 'email', value }
    async send({ value }){
      const code = makeCode();
      await saveOtpCode(db, value, code);
      return { testCode:code };
    },

    async check({ value }, code){
      return verifyOtpCode(db, value, code);
    }
  };
}

export { createTestCodes };
