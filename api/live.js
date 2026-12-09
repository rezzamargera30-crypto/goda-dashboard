// Tells an open dashboard when newer live data has arrived, so it can reload itself.
const { currentUser, json } = require('../lib/auth');
const { getBlocks } = require('../lib/live');

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return json(res, 401, { error: 'login' });
  const b = await getBlocks();
  res.setHeader('Cache-Control', 'no-store');
  json(res, 200, { v: b.v || '' });
};
