// Usage: npm run secret
// Prints a random SESSION_SECRET to paste into Vercel's Environment Variables (or your local .env).
const crypto = require('crypto');
console.log('SESSION_SECRET=' + crypto.randomBytes(32).toString('hex'));
