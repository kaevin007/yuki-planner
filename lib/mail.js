// Sends the sign-up / password-reset emails. Pick a provider with environment variables:
//   RESEND_API_KEY  -> Resend (resend.com), best for production with your own domain
//   BREVO_API_KEY   -> Brevo (brevo.com), works with a single verified sender address
//   (nothing)       -> "console": the code is printed in the server log. Local development only.
const provider = () => process.env.EMAIL_PROVIDER || (process.env.RESEND_API_KEY ? 'resend' : process.env.BREVO_API_KEY ? 'brevo' : 'console');
const FROM = () => process.env.EMAIL_FROM || 'Yuki Craft <onboarding@resend.dev>';

function parseFrom(s) { const m = /^(.*)<(.+)>$/.exec(s); return m ? { name: m[1].trim().replace(/^"|"$/g, '') || 'Yuki Craft', email: m[2].trim() } : { name: 'Yuki Craft', email: String(s).trim() }; }
function fail(code, msg) { const e = new Error(msg || code); e.code = code; return e; }

async function send({ to, subject, text, html }) {
  const p = provider();
  if (p === 'console') {
    if (process.env.VERCEL) throw fail('mail-not-set', 'No email provider is configured');
    console.log('\n--- EMAIL (console provider) ---\nTo: ' + to + '\nSubject: ' + subject + '\n' + text + '\n--------------------------------\n');
    return { dev: true };
  }
  let r;
  if (p === 'resend') {
    if (!process.env.RESEND_API_KEY) throw fail('mail-not-set', 'RESEND_API_KEY is missing');
    r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: FROM(), to: [to], subject, html, text }) });
  } else if (p === 'brevo') {
    if (!process.env.BREVO_API_KEY) throw fail('mail-not-set', 'BREVO_API_KEY is missing');
    r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ sender: parseFrom(FROM()), to: [{ email: to }], subject, htmlContent: html, textContent: text }) });
  } else throw fail('mail-not-set', 'Unknown EMAIL_PROVIDER ' + p);
  if (!r.ok) throw fail('mail-failed', 'Email provider answered ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
  return { sent: true };
}

function layout(title, lines, code) {
  const body = lines.map(l => '<p style="margin:0 0 14px;color:#444;font-size:15px;line-height:1.5">' + l + '</p>').join('');
  const box = code ? '<div style="margin:18px 0 22px;padding:16px 0;text-align:center;font:700 34px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.35em;background:#f4f1ec;border-radius:10px;color:#1a120c">' + code + '</div>' : '';
  return '<div style="max-width:480px;margin:0 auto;padding:28px;font-family:Inter,Segoe UI,Arial,sans-serif"><div style="font:700 20px/1 Inter,Arial,sans-serif;color:#c4560c;margin-bottom:18px">Yuki Craft</div><h1 style="margin:0 0 14px;font-size:20px;color:#1a120c">' + title + '</h1>' + body + box + '<p style="margin:0;color:#888;font-size:12px">If you did not ask for this, you can ignore this email.</p></div>';
}
function signupMail(to, code) {
  return { to, subject: 'Your Yuki Craft code: ' + code, text: 'Your Yuki Craft verification code is ' + code + '. It expires in 15 minutes.\nIf you did not ask for this, ignore this email.', html: layout('Confirm your email', ['Enter this code to finish creating your account. It expires in 15 minutes.'], code) };
}
function resetMail(to, code) {
  return { to, subject: 'Reset your Yuki Craft password (' + code + ')', text: 'Your password reset code is ' + code + '. It expires in 15 minutes.\nIf you did not ask for this, ignore this email; your password has not changed.', html: layout('Reset your password', ['Use this code to choose a new password. It expires in 15 minutes.'], code) };
}
function existsMail(to) {
  return { to, subject: 'You already have a Yuki Craft account', text: 'Someone (hopefully you) tried to create a Yuki Craft account with this email, but one already exists.\nSign in, or use "Forgot password" on the sign-in page if you do not remember your password.', html: layout('You already have an account', ['Someone (hopefully you) tried to create an account with this email, but one already exists.', 'Sign in, or use <b>Forgot password</b> on the sign-in page if you do not remember your password.'], null) };
}
module.exports = { send, provider, signupMail, resetMail, existsMail };
