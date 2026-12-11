// One-time helper for the old single-user version. Its tasks were stored under the old username;
// this copies them to a new account so nothing is lost.
// Usage: node scripts/claim-legacy.js <old username> <email of the new account> [--force]
const fs = require('fs'), path = require('path');
try { fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }); } catch (e) {}
const store = require('../lib/store'), users = require('../lib/users');
(async () => {
  const [old, email] = process.argv.slice(2), force = process.argv.includes('--force');
  if (!old || !email) { console.log('Usage: node scripts/claim-legacy.js <old username> <account email> [--force]'); process.exit(1); }
  const user = await users.byEmail(email.toLowerCase());
  if (!user) { console.log('No account with that email yet. Register first, then run this again.'); process.exit(1); }
  const data = await store.get('yuki:data:' + old);
  if (!data) { console.log('No old data found under the username "' + old + '".'); process.exit(1); }
  const cur = await store.get(users.K.data(user.id));
  if (cur && cur.rev > 0 && !force) { console.log('That account already has data. Run again with --force to replace it.'); process.exit(1); }
  await store.set(users.K.data(user.id), { rev: ((cur && cur.rev) || 0) + 1, data: data.data });
  console.log('Copied ' + (data.data.tasks || []).length + ' tasks to ' + user.email + '.');
})().catch(e => { console.error(e.message); process.exit(1); });
