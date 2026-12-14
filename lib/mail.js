// Sends the sign-up / password-reset emails. Pick a provider with environment variables:
//   SMTP_USER + SMTP_PASS -> any mail account. Easiest: your own Gmail with an "app password" (no domain needed)
//   RESEND_API_KEY        -> Resend (resend.com), best for production with your own domain
//   BREVO_API_KEY         -> Brevo (brevo.com), works with a single verified sender address
//   (nothing)             -> "console": the code is printed in the server log. Local development only.
const net = require('net'), tls = require('tls'), crypto = require('crypto');
const provider = () => process.env.EMAIL_PROVIDER || (process.env.RESEND_API_KEY ? 'resend' : process.env.BREVO_API_KEY ? 'brevo' : (process.env.SMTP_USER || process.env.SMTP_HOST) ? 'smtp' : 'console');
const FROM = () => process.env.EMAIL_FROM || process.env.SMTP_FROM || (process.env.SMTP_USER && process.env.SMTP_USER.indexOf('@') > 0 ? 'Yuki Craft <' + process.env.SMTP_USER + '>' : 'Yuki Craft <onboarding@resend.dev>');

function parseFrom(s) { const m = /^(.*)<(.+)>$/.exec(s); return m ? { name: m[1].trim().replace(/^"|"$/g, '') || 'Yuki Craft', email: m[2].trim() } : { name: 'Yuki Craft', email: String(s).trim() }; }
function fail(code, msg) { const e = new Error(msg || code); e.code = code; return e; }

/* A tiny SMTP client (no packages). Talks to smtp.gmail.com:465 by default (encrypted from the first byte). */
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const wrap = s => b64(s).replace(/(.{76})/g, '$1\r\n');
function smtpSend({ to, subject, text, html }) {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com', port = Number(process.env.SMTP_PORT) || 465, secure = process.env.SMTP_SECURE !== 'false';
  const user = process.env.SMTP_USER || '', pass = process.env.SMTP_PASS || '', from = parseFrom(FROM()), boundary = 'yuki' + crypto.randomBytes(8).toString('hex');
  if (/[\r\n]/.test(to + subject)) throw fail('mail-failed', 'bad header');
  const msg = ['From: ' + (from.name ? '=?UTF-8?B?' + b64(from.name) + '?= ' : '') + '<' + from.email + '>', 'To: <' + to + '>', 'Subject: =?UTF-8?B?' + b64(subject) + '?=',
    'Date: ' + new Date().toUTCString(), 'Message-ID: <' + crypto.randomBytes(12).toString('hex') + '@' + (from.email.split('@')[1] || 'localhost') + '>', 'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"', '',
    '--' + boundary, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', wrap(text),
    '--' + boundary, 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', wrap(html), '--' + boundary + '--', ''].join('\r\n').replace(/^\./gm, '..');
  return new Promise((resolve, reject) => {
    const sock = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    let buf = '', waiter = null, done = false;
    const end = err => { if (done) return; done = true; try { sock.destroy(); } catch (e) {} err ? reject(err.code ? err : fail('mail-failed', err.message)) : resolve({ sent: true }); };
    sock.setTimeout(20000, () => end(fail('mail-failed', 'SMTP timeout')));
    sock.on('error', e => end(e));
    sock.on('data', d => {
      buf += d.toString('utf8'); let m;
      while ((m = /^(\d{3}) [^\n]*\n/m.exec(buf))) { const reply = { code: Number(m[1]), text: buf.slice(0, m.index + m[0].length) }; buf = buf.slice(m.index + m[0].length); if (waiter) { const w = waiter; waiter = null; w(reply); } }
    });
    const read = () => new Promise(r => { waiter = r; });
    const cmd = async (line, ok) => { if (line !== null) sock.write(line + '\r\n'); const r = await read(); if (!ok.includes(r.code)) throw fail('mail-failed', 'SMTP said ' + r.text.trim().slice(0, 160)); return r; };
    (async () => {
      await cmd(null, [220]);
      await cmd('EHLO yukicraft', [250]);
      if (user) { await cmd('AUTH LOGIN', [334]); await cmd(b64(user), [334]); await cmd(b64(pass), [235]); }
      await cmd('MAIL FROM:<' + from.email + '>', [250]);
      await cmd('RCPT TO:<' + to + '>', [250, 251]);
      await cmd('DATA', [354]);
      await cmd(msg + '\r\n.', [250]);
      sock.write('QUIT\r\n'); end();
    })().catch(end);
  });
}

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
  } else if (p === 'smtp') {
    if (!process.env.SMTP_USER && !process.env.SMTP_HOST) throw fail('mail-not-set', 'SMTP_USER / SMTP_PASS are missing');
    return smtpSend({ to, subject, text, html });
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
function loginMail(to, code) {
  return { to, subject: 'Your Yuki Craft sign-in code: ' + code, text: 'Your sign-in code is ' + code + '. It expires in 10 minutes.\nIf this was not you, someone knows your password: change it now.', html: layout('Your sign-in code', ['Enter this code to finish signing in. It expires in 10 minutes.', 'If this was not you, someone knows your password. Please change it.'], code) };
}
function twofaMail(to, code, enable) {
  return { to, subject: (enable ? 'Turn on' : 'Turn off') + ' two-step sign-in (' + code + ')', text: 'Your code to ' + (enable ? 'turn on' : 'turn off') + ' two-step sign-in is ' + code + '. It expires in 15 minutes.', html: layout((enable ? 'Turn on' : 'Turn off') + ' two-step sign-in', ['Enter this code in Account settings to confirm. It expires in 15 minutes.'], code) };
}
function emailChangeMail(to, code) {
  return { to, subject: 'Confirm your new Yuki Craft email (' + code + ')', text: 'Your code to confirm this email address is ' + code + '. It expires in 15 minutes.', html: layout('Confirm your new email', ['Enter this code in Account settings to use this address for your Yuki Craft account. It expires in 15 minutes.'], code) };
}
function noticeMail(to, subject, lines) {
  return { to, subject, text: lines.join('\n') + '\nIf this was not you, sign in and change your password right away.', html: layout(subject, lines, null) };
}
function ready() {      // can this server actually deliver a code right now?
  const p = provider();
  if (p === 'console') return !process.env.VERCEL;
  if (p === 'resend') return !!process.env.RESEND_API_KEY;
  if (p === 'brevo') return !!process.env.BREVO_API_KEY;
  if (p === 'smtp') return !!(process.env.SMTP_USER || process.env.SMTP_HOST);
  return false;
}
module.exports = { send, provider, ready, signupMail, resetMail, existsMail, loginMail, twofaMail, emailChangeMail, noticeMail };
