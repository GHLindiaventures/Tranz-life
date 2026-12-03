// Picks who sends login codes:
//   SMS   -> Twilio Verify (when configured), else Test mode (when OTP_TEST_MODE=true)
//   Email -> SMTP (when SMTP_HOST is set), else Twilio Verify Email (when TWILIO_VERIFY_EMAIL=true), else Test mode
// Each channel returns the same two functions:
//   send(login)        -> { testCode? }   login: { kind:'phone'|'email', value }
//   check(login, code) -> true | false     (throws for an expired code or too many tries)
import { createSmtpCodes } from './otp.smtp.js';
import { createTestCodes } from './otp.test-mode.js';
import { createTwilioVerify } from './otp.twilio.js';

function chooseCodeSender({ config, db, mailer = null, log, fetchImpl }){
  const twilio = config.twilio ? createTwilioVerify({ ...config.twilio, fetchImpl, log }) : null;
  const testCodes = config.otpTestMode ? createTestCodes({ db }) : null;
  const smtpCodes = mailer?.isReady ? createSmtpCodes({ db, mailer }) : null;

  const smsSender = twilio || testCodes;
  const emailSender = smtpCodes || (twilio?.email ? twilio : null) || testCodes;
  if (!smsSender && !emailSender) return null;

  const name = twilio ? 'twilio' : testCodes ? 'test' : 'smtp';
  const pick = login => (login.kind === 'email' ? emailSender : smsSender);

  return {
    name,
    sms: !!smsSender,
    email: !!emailSender,
    viaSms: smsSender?.name || null,
    viaEmail: emailSender?.name || null,
    send: login => pick(login).send(login),
    check: (login, code) => pick(login).check(login, code)
  };
}

export { chooseCodeSender };
