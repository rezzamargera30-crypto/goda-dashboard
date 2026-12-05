// Session + user helpers. Users live in data/users.json (scrypt hashes only, never plain codes).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const COOKIE = 'jv';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days, so the phone app stays logged in

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET is not set');
  return s;
}

function loadUsers() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'users.json'), 'utf8')).users;
}

function findUser(u) {
  const key = String(u || '').trim().toLowerCase();
  return loadUsers().find(x => x.u === key) || null;
}

function hashCode(code, salt) {
  return crypto.scryptSync(String(code), Buffer.from(salt, 'hex'), 32).toString('hex');
}

function checkCode(user, code) {
  const a = Buffer.from(hashCode(code, user.salt), 'hex');
  const b = Buffer.from(user.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const b64 = s => Buffer.from(s).toString('base64url');
const sign = data => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

// The token is bound to the user's current hash, so changing someone's code logs them out everywhere.
function makeToken(user) {
  const body = b64(JSON.stringify({ u: user.u, k: user.hash.slice(0, 12), exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
  return body + '.' + sign(body);
}

function readCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return null;
}

function currentUser(req) {
  const tok = readCookie(req);
  if (!tok || !tok.includes('.')) return null;
  const [body, sig] = tok.split('.');
  const good = sign(body);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!p.exp || p.exp < Date.now() / 1000) return null;
  const user = findUser(p.u);
  if (!user || user.hash.slice(0, 12) !== p.k) return null;
  return user;
}

function sessionCookie(token) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`;
}
function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

const isAdmin = u => u && (u.role === 'superadmin' || u.role === 'admin');

module.exports = { ROOT, findUser, checkCode, hashCode, makeToken, currentUser, sessionCookie, clearCookie, isAdmin, loadUsers };
