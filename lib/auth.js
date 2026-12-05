// Session + user helpers.
// data/users.json lists who may log in and their first-login access code (scrypt hash only).
// Once someone sets their own password it lives in the store (lib/store.js) and replaces that code.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const store = require('./store');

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

function matches(cred, code) {
  const a = Buffer.from(hashCode(code, cred.salt), 'hex');
  const b = Buffer.from(cred.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const checkCode = (user, code) => matches(user, code); // kept for scripts

// The credential that counts right now: a stored password/reset code, else the users.json code.
async function withCred(user) {
  if (!user) return null;
  const acct = await store.getAcct(user.u);
  const cred = acct || { mode: 'code', salt: user.salt, hash: user.hash };
  return { ...user, cred, mustSet: store.enabled() && cred.mode !== 'pw' };
}

const b64 = s => Buffer.from(s).toString('base64url');
const sign = data => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

// The token is bound to the current credential, so a new password or a reset logs out old sessions.
function makeToken(user) {
  const body = b64(JSON.stringify({ u: user.u, k: user.cred.hash.slice(0, 12), exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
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

async function currentUser(req) {
  const tok = readCookie(req);
  if (!tok || !tok.includes('.')) return null;
  const [body, sig] = tok.split('.');
  const good = sign(body);
  if (!sig || sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!p.exp || p.exp < Date.now() / 1000) return null;
  const user = await withCred(findUser(p.u));
  if (!user || user.cred.hash.slice(0, 12) !== p.k) return null;
  return user;
}

function sessionCookie(token) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`;
}
function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

const isAdmin = u => !!u && (u.role === 'superadmin' || u.role === 'admin');

function readBody(req) {
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  return body || {};
}
function json(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

module.exports = { ROOT, findUser, checkCode, matches, hashCode, withCred, makeToken, currentUser, sessionCookie, clearCookie, isAdmin, loadUsers, readBody, json };
