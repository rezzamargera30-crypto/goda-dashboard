const { clearCookie } = require('../lib/auth');
module.exports = (req, res) => {
  res.setHeader('Set-Cookie', clearCookie());
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Clear-Site-Data', '"cache"');
  res.statusCode = 302;
  res.setHeader('Location', '/login?keluar=1');
  res.end();
};
