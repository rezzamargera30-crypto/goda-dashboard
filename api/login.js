const { findUser, withCred, matches, makeToken, sessionCookie, readBody, json } = require('../lib/auth');
const store = require('../lib/store');
const wait = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false });
  const { u, code } = readBody(req);
  const key = String(u || '').trim().toLowerCase();
  await wait(350); // slows down guessing
  if (key && (await store.failures(key)) >= store.FAIL_MAX)
    return json(res, 429, { ok: false, error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' });
  const user = await withCred(findUser(key));
  if (!user || !code || !matches(user.cred, code)) {
    if (key) await store.addFailure(key);
    return json(res, 401, { ok: false, error: 'Nama pengguna atau password salah.' });
  }
  await store.clearFailures(key);
  res.setHeader('Set-Cookie', sessionCookie(makeToken(user)));
  json(res, 200, { ok: true, next: user.mustSet ? '/password?baru=1' : '/' });
};
