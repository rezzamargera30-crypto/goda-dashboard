// Account list and password resets for admins.
// Superadmin can reset anyone else; admin can reset team members (not admins).
const crypto = require('crypto');
const { currentUser, isAdmin, loadUsers, hashCode, readBody, json } = require('../lib/auth');
const store = require('../lib/store');

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { let s = ''; for (const x of crypto.randomBytes(10)) s += ABC[x % ABC.length]; return s.slice(0, 5) + '-' + s.slice(5); };
const ROLE = { superadmin: 'Superadmin', admin: 'Admin Terminal', rs: 'Store Development', trainer: 'Trainer HQ', design: '3D Design' };
const canReset = (me, them) => me.u !== them.u && (me.role === 'superadmin' || !isAdmin(them));

module.exports = async (req, res) => {
  const me = await currentUser(req);
  if (!me || !isAdmin(me)) return json(res, 403, { ok: false, error: 'Khusus admin.' });
  if (me.mustSet) return json(res, 403, { ok: false, error: 'Buat password kamu dulu.' });
  const users = loadUsers();

  if (req.method === 'GET') {
    const accts = await store.getAccts(users.map(x => x.u));
    return json(res, 200, {
      ok: true, store: store.enabled(),
      users: users.map((x, i) => ({
        u: x.u, name: x.name, role: ROLE[x.role] || x.role, ams: (x.ams || []).length,
        status: accts[i] ? (accts[i].mode === 'pw' ? 'pw' : 'reset') : 'awal',
        at: accts[i] ? accts[i].at : null, reset: canReset(me, x)
      }))
    });
  }
  if (req.method !== 'POST') return json(res, 405, { ok: false });
  if (!store.enabled()) return json(res, 503, { ok: false, error: 'Fitur password belum aktif.' });

  const { u } = readBody(req);
  const them = users.find(x => x.u === String(u || '').toLowerCase());
  if (!them) return json(res, 404, { ok: false, error: 'Akun tidak ditemukan.' });
  if (!canReset(me, them)) return json(res, 403, { ok: false, error: 'Kamu tidak bisa mereset akun ini.' });
  const code = newCode(), salt = crypto.randomBytes(16).toString('hex');
  await store.setAcct(them.u, { mode: 'code', salt, hash: hashCode(code, salt), by: me.u });
  await store.clearFailures(them.u);
  json(res, 200, { ok: true, u: them.u, name: them.name, code });
};
