// Usage: npm run hash -- "my new password"
// Prints the values to paste into Vercel's Environment Variables.
const crypto = require('crypto');
const pw = process.argv[2];
if (!pw) { console.log('Usage: npm run hash -- "your password"'); process.exit(1); }
const salt = crypto.randomBytes(16);
const hash = crypto.scryptSync(pw, salt, 64);
console.log('APP_PASS_HASH=scrypt$' + salt.toString('hex') + '$' + hash.toString('hex'));
console.log('SESSION_SECRET=' + crypto.randomBytes(32).toString('hex'));
