// Checks the email settings in backend/.env without opening the admin panel (which, with ADMIN_LOGIN_OTP=true, needs
// working email to sign in): does the server log in to the mail provider, and (with --send) does a test email arrive.
//   npm run check-email                 connect and log in to the SMTP server, send nothing
//   npm run check-email -- --send       also send a test email to ADMIN_EMAIL
//   npm run check-email -- --send you@x.com
// It uses the same sender the admin sign-in code uses: CONTACT_SMTP_* when set up, else SMTP_*. Never prints passwords.
import { loadSettings, ConfigError } from '../config.js';
import { testSmtpEmail } from './email-templates.js';
import { createMailer } from './mailer.js';

const GMAIL_HINT = 'Gmail needs an App Password (not the normal password): Google Account -> Security -> 2-Step Verification must be on, then Security -> App passwords. Paste the 16 letters with no spaces.';

async function main(argv){
  let config;
  try { config = loadSettings(); }
  catch(err){
    if (!(err instanceof ConfigError)) throw err;
    console.error(err.message);
    return 1;
  }
  const side = config.contactSmtp ? ['CONTACT_SMTP_', config.contactSmtp] : config.smtp ? ['SMTP_', config.smtp] : null;
  if (!side){
    console.error('No email is set up in backend/.env. Fill in SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS and SMTP_FROM (the lines are in the file, commented out with "# "), save, and run this again.');
    return 1;
  }
  const [prefix, smtp] = side;
  console.log(`Sender: ${prefix}* -> ${smtp.host}:${smtp.port} (${smtp.secure ? 'TLS' : 'STARTTLS'}) as ${smtp.user ? smtp.user.replace(/^(.{1,2})[^@]*/, '$1***') : 'no login'}, from ${smtp.from}`);
  console.log(`Admin sign-in code (ADMIN_LOGIN_OTP): ${config.adminLoginOtp === 'on' ? 'always on' : config.adminLoginOtp === 'off' ? 'OFF, the password alone signs in' : 'on when email works'}`);

  const mailer = createMailer({ smtp, log: console });
  try {
    if (!(await mailer.verify())){
      console.error(`\nFAILED: the mail server did not accept the login. ${/gmail\.com$/i.test(smtp.host) ? GMAIL_HINT : 'Check the host, port, user and password.'}`);
      return 1;
    }
    console.log('OK: connected and logged in to the mail server.');

    const i = argv.indexOf('--send');
    if (i < 0){ console.log('Nothing was sent. Run with --send to email a test message.'); return 0; }
    const to = (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : config.adminEmail || '').trim().toLowerCase();
    if (!to.includes('@')){ console.error('Give the address to send to: npm run check-email -- --send you@example.com'); return 1; }
    await mailer.send(testSmtpEmail({ to, from: smtp.from, host: smtp.host }));
    console.log(`OK: test email sent to ${to}. Check that inbox (and spam).`);
    return 0;
  } catch(err){
    console.error(`FAILED: ${err.message}`);
    return 1;
  } finally {
    mailer.close();
  }
}

process.exitCode = await main(process.argv.slice(2));
