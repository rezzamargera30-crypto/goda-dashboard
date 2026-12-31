// Live dashboard data. The laptop job pushes the data blocks to Supabase (table dash_block)
// every hour; pages read them from here, so numbers change without a redeploy.
// If Supabase is unreachable, the blocks embedded in app/dashboard.html are used instead.
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./auth');
const store = require('./store');

const NAMES = ['LIVE', 'AM', 'SIDAK_AM', 'PROD', 'RM', 'RMP'];
const TTL = 20 * 1000;
let cache = null, cacheAt = 0;

function fileBlocks(src) {
  src = src || fs.readFileSync(path.join(ROOT, 'app', 'dashboard.html'), 'utf8');
  const get = name => {
    const m = src.match(new RegExp('^const ' + name + '=(.*?);$', 'm'));
    return m ? Function('"use strict";return (' + m[1] + ')')() : null;
  };
  const b = { v: null };
  for (const n of NAMES) b[n] = get(n);
  return b;
}

// -> { LIVE, AM, SIDAK_AM, PROD, RM, META, v } ; v = latest update time (ISO) or null
async function getBlocks() {
  if (cache && Date.now() - cacheAt < TTL) return cache;
  const base = fileBlocks();
  try {
    if (store.sb && (!store.enabled || store.enabled())) {
      const rows = await store.sb('dash_block?select=name,data,updated_at&name=in.(LIVE,AM,SIDAK_AM,PROD,RM,RMP,META)');
      const R = {};
      for (const r of rows || []) R[r.name] = r;
      // Supabase only wins when its data is at least as new as the data committed in the file
      // (the file is also updated by other jobs; an older Supabase row must not hide it).
      const tgl = x => (x && x.date) || '';
      const pakai = n => R[n] && tgl(R[n].data) >= tgl(base[n]);
      const ikutLive = pakai('LIVE');
      for (const n of NAMES.concat('META')) {
        if (!R[n]) continue;
        const ok = (n === 'LIVE' || n === 'AM' || n === 'SIDAK_AM' || n === 'META') ? ikutLive : pakai(n);
        if (!ok) continue;
        base[n] = R[n].data;
        if (!base.v || R[n].updated_at > base.v) base.v = R[n].updated_at;
      }
      if (!base.v) base.v = 'f:' + tgl(base.LIVE);
    }
  } catch (e) { /* keep file data */ }
  cache = base; cacheAt = Date.now();
  return base;
}

// Replace the embedded data lines in dashboard.html with the live blocks.
const json = x => JSON.stringify(x).replace(/</g, '\\u003c');
function inject(html, b) {
  for (const n of NAMES) {
    if (b[n] == null) continue;
    html = html.replace(new RegExp('^const ' + n + '=.*;$', 'm'), () => 'const ' + n + '=' + json(b[n]) + ';');
  }
  const M = b.META;
  if (M && M.day) {
    html = html.replace(/const DATA_DAY=\d+,DATA_MON=\d+,DATA_YEAR=\d+;/, `const DATA_DAY=${+M.day},DATA_MON=${+M.mon},DATA_YEAR=${+M.year};`)
      .replace(/const SIDAK_DAY=\d+;/, `const SIDAK_DAY=${+(M.sidak_day || M.day)};`);
  }
  return html.replace('/*__LIVEV__*/', 'window.LIVE_V=' + json(b.v || '') + ';');
}

module.exports = { getBlocks, inject, fileBlocks };
