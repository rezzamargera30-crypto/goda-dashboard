// Manage team accounts in data/users.json.
//   node scripts/user.js add <username> "<Nama>" <role> [greet] [AM1;AM2;...]
//   node scripts/user.js reset <username>        -> new access code
//   node scripts/user.js ams <username> "AM1;AM2" -> set AMs
//   node scripts/user.js remove <username>
//   node scripts/user.js list
// Roles: superadmin, admin, rs (Retail Specialist), trainer, design (3D Design).
// A new code is printed once; only its hash is stored.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { hashCode } = require('../lib/auth');
const F = path.join(__dirname, '..', 'data', 'users.json');
const db = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : { users: [] };
const save = () => fs.writeFileSync(F, JSON.stringify(db, null, 2) + '\n');
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { const b = crypto.randomBytes(10); let s = ''; for (const x of b) s += ABC[x % ABC.length]; return s.slice(0, 5) + '-' + s.slice(5); };
const setCode = u => { const code = newCode(); u.salt = crypto.randomBytes(16).toString('hex'); u.hash = hashCode(code, u.salt); return code; };
const ROLES = ['superadmin', 'admin', 'rs', 'trainer', 'design'];
const [cmd, un, ...rest] = process.argv.slice(2);
const find = () => db.users.find(x => x.u === String(un).toLowerCase());
if (cmd === 'add') {
  const [name, role, greet, ams] = rest;
  if (!un || !name || !ROLES.includes(role)) { console.error('usage: add <username> "<Nama>" <role> [greet] [AM1;AM2]'); process.exit(1); }
  if (find()) { console.error('username sudah ada'); process.exit(1); }
  const u = { u: un.toLowerCase(), name, role, greet: greet || name, ams: ams ? ams.split(';').map(s => s.trim()).filter(Boolean) : [], sections: ['lightbox', 'sidak', 'report'] };
  const code = setCode(u); db.users.push(u); save(); console.log(`${u.u}\t${code}`);
} else if (cmd === 'reset') { const u = find(); if (!u) process.exit(1); const code = setCode(u); save(); console.log(`${u.u}\t${code}`); }
else if (cmd === 'ams') { const u = find(); if (!u) process.exit(1); u.ams = rest[0].split(';').map(s => s.trim()).filter(Boolean); save(); console.log('ok'); }
else if (cmd === 'remove') { db.users = db.users.filter(x => x.u !== String(un).toLowerCase()); save(); console.log('ok'); }
else { for (const u of db.users) console.log([u.u, u.name, u.role, (u.ams || []).join(', ')].join(' | ')); }
