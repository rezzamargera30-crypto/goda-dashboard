// Set or change your own password.
// First login (still on an access code): just the new password. Later: current password too.
const crypto = require('crypto');
const { currentUser, matches, hashCode, makeToken, sessionCookie, readBody, json } = require('../lib/auth');
const store = require('../lib/store');

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return json(res, 401, { ok: false, error: 'Sesi habis. Silakan masuk lagi.' });
  if (req.method === 'GET') return json(res, 200, { ok: true, name: user.name, first: user.mustSet });
  if (req.method !== 'POST') return json(res, 405, { ok: false });
  if (!store.enabled()) return json(res, 503, { ok: false, error: 'Fitur password belum aktif.' });

  const { current, pw } = readBody(req);
  if (!user.mustSet && (!current || !matches(user.cred, current)))
    return json(res, 400, { ok: false, error: 'Password lama salah.' });
  const p = String(pw || '');
  if (p.length < 8) return json(res, 400, { ok: false, error: 'Password minimal 8 karakter.' });
  if (p.length > 128) return json(res, 400, { ok: false, error: 'Password terlalu panjang.' });
  if (p.toLowerCase().includes(user.u)) return json(res, 400, { ok: false, error: 'Password jangan berisi nama pengguna.' });

  const salt = crypto.randomBytes(16).toString('hex');
  const cred = { mode: 'pw', salt, hash: hashCode(p, salt) };
  await store.setAcct(user.u, cred);
  res.setHeader('Set-Cookie', sessionCookie(makeToken({ ...user, cred })));
  json(res, 200, { ok: true });
};
