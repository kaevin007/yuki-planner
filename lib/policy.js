// Bump TERMS_V whenever the Terms or Privacy Policy change in a way people should accept again.
const TERMS_V = 1;
function maskEmail(e) { e = String(e || ''); const i = e.indexOf('@'); return i < 1 ? '' : e[0] + '***' + e.slice(i); }
module.exports = { TERMS_V, maskEmail };
