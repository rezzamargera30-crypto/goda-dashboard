const { findUser, checkCode, makeToken, sessionCookie } = require('../lib/auth');
const wait = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('Method not allowed'); }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const { u, code } = body || {};
  await wait(350); // slows down guessing
  const user = findUser(u);
  if (!user || !code || !checkCode(user, code)) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ ok: false, error: 'Nama pengguna atau kode akses salah.' }));
  }
  res.setHeader('Set-Cookie', sessionCookie(makeToken(user)));
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ ok: true }));
};
