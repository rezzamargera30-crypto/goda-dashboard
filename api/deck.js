// Deck "Summary 2026" preview: only Capt (superadmin) for now, while the theme is a concept.
const fs = require('fs');
const path = require('path');
const { ROOT, currentUser } = require('../lib/auth');

module.exports = async (req, res) => {
  const user = await currentUser(req);
  const go = to => { res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end(); };
  if (!user) return go('/login');
  if (user.mustSet) return go('/password?baru=1');
  if (user.role !== 'superadmin') return go('/');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  res.end(fs.readFileSync(path.join(ROOT, 'app', 'deck.html'), 'utf8'));
};
