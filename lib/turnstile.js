// Cloudflare Turnstile: a free, friendly "are you human" check for the sign-up and forgot-password forms.
// It stays OFF until both TURNSTILE_SITE_KEY and TURNSTILE_SECRET are set. When on, it fails closed.
const on = () => !!(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET);
async function verify(token, ip) {
  if (!on()) return true;
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET, response: token, remoteip: ip || '' }) });
    const j = await r.json(); return !!j.success;
  } catch (e) { return false; }
}
module.exports = { on, verify };
