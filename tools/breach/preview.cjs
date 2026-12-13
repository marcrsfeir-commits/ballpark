// Draw map thumbnails (with the default round's track) to a PNG so you can LOOK at your maps.
// usage: node preview.cjs <filter: maps-a | maps.js | all | map-id,map-id> <out.png>
const fs = require('fs');
const path = require('path');
let puppeteer;
const G = 'D:/Claude Work/ballpark/games/breach/';
const filter = process.argv[2] || 'all';
const out = path.resolve(process.argv[3] || path.join(__dirname, 'preview.png'));
const files = ['physics.js', 'ammo.js', 'maps.js', ...fs.readdirSync(G).filter(f => /^maps-.*\.js$/.test(f)).sort()];
const url = f => 'file:///' + (G + f).replace(/ /g, '%20');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;background:#15171c;color:#ddd;font:12px system-ui;display:flex;flex-wrap:wrap;gap:8px;padding:8px;width:1500px}
.c{background:#222630;padding:4px;border-radius:6px} .t{padding:2px 2px 4px;white-space:nowrap;overflow:hidden;width:360px}
.t b{color:#fff} .v{color:#fc6}
</style></head><body>
${files.map(f => `<script src="${url(f)}" data-file="${f}"></script>`).join('\n')}
<script>
const FILTER = ${JSON.stringify(filter)};
const P = self.BreachPhys, A = self.BreachAmmo, B = self.BreachMaps;
const AM = Object.fromEntries(A.AMMO.map(a => [a.id, P.prepAmmo(a)]));
// figure out which file each map came from by re-reading order is not possible here, so tag via _file if present
let list = B.LIST;
if (FILTER !== 'all') {
  if (FILTER.includes(',') || !/maps/.test(FILTER)) { const ids = FILTER.split(','); list = list.filter(m => ids.includes(m.id)); }
  else list = list.filter(m => (m._file || 'maps.js').includes(FILTER));
}
const W = 360, Hh = 220;
for (const m of list) {
  const d = document.createElement('div'); d.className = 'c';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
  const t = document.createElement('div'); t.className = 't';
  d.appendChild(t); d.appendChild(cv); document.body.appendChild(d);
  const ctx = cv.getContext('2d');
  const [x0, y0, x1, y1] = m.view;
  const s = Math.min(W / (x1 - x0), Hh / (y1 - y0));
  const ox = (W - (x1 - x0) * s) / 2, oy = (Hh - (y1 - y0) * s) / 2;
  const X = x => ox + (x - x0) * s, Y = y => Hh - oy - (y - y0) * s;
  ctx.fillStyle = m.medium === 'water' ? '#1d3a52' : (m.medium === 'vacuum' || m.scene === 'space') ? '#05060a' : '#2c3442';
  ctx.fillRect(0, 0, W, Hh);
  let w;
  try { w = P.compileMap(m); } catch (e) { t.innerHTML = '<b>' + m.id + '</b> COMPILE ERROR ' + e.message; continue; }
  for (const p of w.parts) {
    const mat = P.MAT[p.mid] || {};
    ctx.globalAlpha = p.ghost ? 0.35 : 1;
    ctx.beginPath();
    p.poly.forEach((q, i) => i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])));
    ctx.closePath();
    ctx.fillStyle = mat.kind === 'gas' ? (p.mid === 'air' ? '#2c3442' : '#202020') : (mat.color || '#f0f');
    ctx.fill();
    const bw = (p.bbox[2] - p.bbox[0]) * s, bh = (p.bbox[3] - p.bbox[1]) * s;
    if (Math.min(bw, bh) < 1.2 && mat.kind !== 'gas') { ctx.strokeStyle = mat.color || '#f0f'; ctx.lineWidth = 1.5; ctx.stroke(); }
    else if (mat.kind !== 'gas') { ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 0.6; ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  const g = m.goal; ctx.setLineDash([5, 4]); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.5;
  ctx.strokeRect(X(g.x), Y(g.y + g.h), g.w * s, g.h * s); ctx.setLineDash([]);
  ctx.fillStyle = '#ffd23f'; ctx.font = '10px system-ui'; ctx.fillText(g.label, X(g.x) + 3, Y(g.y + g.h) + 11);
  // fire default round
  let verdict = '';
  try {
    const a = AM[m.ammo];
    const r = P.fire(w, a, { x: m.aim[0], y: m.aim[1], angle: m.aim[2], range: a.fixed ? 0 : (m.range || a.range || 10) });
    for (const tr of r.tracks) {
      ctx.strokeStyle = tr.role === 'main' ? '#ff3b3b' : tr.role === 'jet' ? '#ff9d00' : 'rgba(255,170,60,.6)';
      ctx.lineWidth = tr.role === 'main' ? 1.6 : 0.8; ctx.beginPath();
      tr.pts.forEach((q, i) => i ? ctx.lineTo(X(q.x), Y(q.y)) : ctx.moveTo(X(q.x), Y(q.y))); ctx.stroke();
    }
    verdict = (r.goalHit ? 'IN' : 'out') + ' - ' + r.verdict.title;
  } catch (e) { verdict = 'FIRE ERROR ' + e.message; }
  ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(X(m.aim[0]), Y(m.aim[1]), 3, 0, 7); ctx.fill();
  // 10 cm / 1 m scale bar
  const sb = [0.01, 0.05, 0.1, 0.5, 1, 5, 10, 50, 100, 500].find(v => v * s > 40) || 1000;
  ctx.fillStyle = '#fff'; ctx.fillRect(8, Hh - 10, sb * s, 3); ctx.fillText(sb >= 1 ? sb + ' m' : (sb * 100) + ' cm', 8, Hh - 14);
  t.innerHTML = '<b>' + m.id + '</b> ' + m.name + ' <span class=v>[' + m.ammo + ': ' + verdict + ']</span>';
}
document.title = 'done:' + list.length;
</script></body></html>`;
const tmp = path.join(__dirname, 'preview-gen.html');
// tag each map with its file by wrapping BreachMaps.add per script
const tagged = html.replace(/<script src="([^"]+)" data-file="(maps-[^"]+)"><\/script>/g,
  (s, u, f) => `<script>self.__f=${JSON.stringify(f)};</script>${s}<script>for(const m of self.BreachMaps.LIST) if(!m._file) m._file=${JSON.stringify(f)};</script>`)
  .replace(/(<script src="[^"]+" data-file="maps\.js"><\/script>)/, `$1<script>for(const m of self.BreachMaps.LIST) m._file='maps.js';</script>`);
fs.writeFileSync(tmp, tagged);
(async () => {
  puppeteer = (await import('file:///' + process.env.TEMP.replace(/\\/g, '/') + '/bp-pptr/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js')).default;
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--allow-file-access-from-files'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.setViewport({ width: 1516, height: 400 });
  await p.goto('file:///' + tmp.replace(/\\/g, '/'), { waitUntil: 'load' });
  await p.waitForFunction(() => document.title.startsWith('done'), { timeout: 60000 }).catch(() => {});
  const title = await p.title();
  await p.screenshot({ path: out, fullPage: true });
  await b.close();
  console.log(title, '->', out);
  if (errs.length) console.log('page errors:\n' + errs.join('\n'));
})();
