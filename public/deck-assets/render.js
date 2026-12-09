// Deck Bersama: turns one slide object (from the AI worker) into HTML in the Summary 2026 look.
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arr = (a, n) => (Array.isArray(a) ? a : []).slice(0, n);
  const num = v => typeof v === 'number' ? v : parseFloat(String(v).replace(/\./g, '').replace(',', '.')) || 0;
  const fmt = v => typeof v === 'number' ? v.toLocaleString('id-ID') : esc(v);
  const PAL = ['#4a8cff', '#9cc0ff', '#ffffff', '#2f5fd0', '#ff3d55', '#6fa8ff', '#c7d8ff', '#14306e', '#8a96ab', '#3b6fe0', '#e2e9f7', '#5c6b85'];
  // title: "Performa [Penjualan]" puts the bracketed part in the accent style
  const title = t => esc(t).replace(/\[(.+?)\]/g, '<span class="ac">$1</span>');

  function body(s, rv) {
    const R = d => rv ? ` class="rv" style="--d:${d}"` : '';
    const RC = (c, d) => rv ? ` class="${c} rv" style="--d:${d}"` : ` class="${c}"`;
    switch (s.type) {
      case 'poin': {
        const p = arr(s.poin, 6);
        return `<ul class="ds-poin n${p.length}">` + p.map((x, i) => {
          const t = typeof x === 'string' ? x : (x && x.t) || '', sub = typeof x === 'object' && x ? arr(x.sub, 4) : [];
          return `<li${R(i + 2)}><i>${String(i + 1).padStart(2, '0')}</i><div>${esc(t)}${sub.length ? '<ul>' + sub.map(y => `<li>${esc(y)}</li>`).join('') + '</ul>' : ''}</div></li>`;
        }).join('') + '</ul>';
      }
      case 'angka': {
        const k = arr(s.angka, 4);
        return `<div class="ds-kpis" style="grid-template-columns:repeat(${Math.max(k.length, 1)},1fr)">` + k.map((x, i) =>
          `<div${RC('armor', i + 2)}><div class="l">${esc(x.label)}</div><div class="v">${fmt(x.nilai)}${x.satuan ? `<small>${esc(x.satuan)}</small>` : ''}</div>${x.ket ? `<div class="k">${esc(x.ket)}</div>` : ''}</div>`).join('') + '</div>';
      }
      case 'tabel': {
        const kol = arr(s.kolom, 5), rows = arr(s.baris, 8);
        const isNum = c => rows.length && rows.every(r => r[c] === '' || r[c] == null || typeof r[c] === 'number' || /^[\d.,%\s-]+$/.test(String(r[c])));
        const nc = kol.map((_, c) => isNum(c));
        return `<table class="ds-tab${rv ? ' rv' : ''}" style="--d:2"><thead><tr>${kol.map((k, c) => `<th${nc[c] ? ' class="num"' : ''}>${esc(k)}</th>`).join('')}</tr></thead><tbody>` +
          rows.map(r => '<tr>' + kol.map((_, c) => `<td${nc[c] ? ' class="num"' : ''}>${fmt(arr(r, 5)[c])}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
      }
      case 'grafik': {
        const d = arr(s.data, 12), max = Math.max(1, ...d.map(x => num(x.nilai))), sat = s.satuan ? ' ' + esc(s.satuan) : '';
        if (s.bentuk === 'donut') {
          const tot = d.reduce((t, x) => t + num(x.nilai), 0) || 1; let a = 0;
          const segs = d.map((x, i) => { const f = num(x.nilai) / tot, l = 2 * Math.PI * 200; const seg = `<circle r="200" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="70" stroke-dasharray="${f * l} ${l}" stroke-dashoffset="${-a * l}" transform="rotate(-90)"/>`; a += f; return seg; }).join('');
          return `<div class="ds-donut"><svg${R(2)} viewBox="-280 -280 560 560" width="560" height="560">${segs}<text y="16" text-anchor="middle" font-family="Orbitron" font-size="46" font-weight="700" fill="#fff">${fmt(tot)}</text></svg><ul>` +
            d.map((x, i) => `<li${R(i + 3)}><i style="background:${PAL[i % PAL.length]}"></i>${esc(x.label)}<b>${fmt(x.nilai)}${sat}</b></li>`).join('') + '</ul></div>';
        }
        if (s.bentuk === 'garis') {
          const W = 1640, H = 480, n = Math.max(d.length - 1, 1), pts = d.map((x, i) => [40 + i * (W - 80) / n, H - 30 - num(x.nilai) / max * (H - 90)]);
          return `<svg class="ds-line${rv ? ' rv' : ''}" style="--d:2" viewBox="0 0 ${W} ${H + 50}" width="${W}" height="${H + 50}">` +
            `<polyline fill="none" stroke="var(--ac,#4a8cff)" stroke-width="6" points="${pts.map(p => p.join(',')).join(' ')}" style="filter:drop-shadow(0 0 10px var(--ac,#4a8cff))"/>` +
            pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="10" fill="#fff"/><text x="${p[0]}" y="${p[1] - 24}" text-anchor="middle" font-family="Orbitron" font-size="24" fill="#fff">${fmt(d[i].nilai)}</text><text x="${p[0]}" y="${H + 40}" text-anchor="middle" font-family="Rajdhani" font-weight="600" font-size="20" letter-spacing="2" fill="#a7b0c2">${esc(String(d[i].label).toUpperCase())}</text>`).join('') + '</svg>';
        }
        return '<div class="ds-bars">' + d.map((x, i) => `<div class="c"><div class="b${rv ? ' rv' : ''}" style="--h:${Math.max(2, num(x.nilai) / max * 100)}%;--d:${i + 2}"><b>${fmt(x.nilai)}</b></div><span>${esc(x.label)}</span></div>`).join('') + '</div>';
      }
      case 'gambar': {
        const g = arr(s.gambar, 4), url = p => '/api/deck-api?a=file&p=' + encodeURIComponent(p);
        return `<div class="ds-img n${g.length}">` + g.map((x, i) => `<figure${R(i + 2)}><img src="${esc(url(x.p))}" alt="${esc(x.ket || '')}" loading="lazy">${x.ket ? `<figcaption>${esc(x.ket)}</figcaption>` : ''}</figure>`).join('') + '</div>';
      }
      case 'dua_kolom': {
        const col = (c, i) => `<div${RC('armor', i)}><h4>${esc(c && c.judul)}</h4><ul>${arr(c && c.poin, 6).map(y => `<li>${esc(y)}</li>`).join('')}</ul></div>`;
        return `<div class="ds-two">${col(s.kiri, 2)}${col(s.kanan, 3)}</div>`;
      }
    }
    return '<p>Jenis slide tidak dikenal.</p>';
  }

  // s: slide object, o: {rv: animate (full deck), kick: default kicker, by: footer label}
  window.DeckRender = function (s, o = {}) {
    s = s || {};
    const R = d => o.rv ? ` rv" style="--d:${d}` : '';
    return `<div class="ds"><div class="kick${R(0)}">${esc(s.sub || o.kick || '')}</div>` +
      `<div class="h3${R(1)}">${title(s.judul || '')}</div>${body(s, !!o.rv)}` +
      (s.sumber ? `<div class="src">${esc(s.sumber)}</div>` : '') + (o.by ? `<div class="by">${esc(o.by)}</div>` : '') + '</div>';
  };
})();
