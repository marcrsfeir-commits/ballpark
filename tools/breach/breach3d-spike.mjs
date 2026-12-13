import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const p = await browser.newPage();
await p.setViewport({ width: 1366, height: 860 });
await p.goto('http://localhost:8813/games/breach/', { waitUntil: 'networkidle0' });
await p.click('#goSandbox');
const res = await p.evaluate(async () => {
  const B = __breach, V = B.view, out = {};
  const wrap = (name) => { const f = V[name]; V[name] = function () { const t = performance.now(); const r = f.apply(this, arguments); const d = performance.now() - t; if (d > 8) (out[name] = out[name] || []).push(Math.round(d)); return r; }; };
  for (const n of ['frame', 'drawCap', 'updateDamage', 'proj', 'endProj', 'setFrags', 'burst', 'spark', 'puff', 'boom', 'setPaths', 'pathTo']) wrap(n);
  const info = V.renderer.info;
  const shot = async (setup, label) => {
    eval(setup); await new Promise(r => setTimeout(r, 300));
    const p0 = info.programs.length; for (const k in out) delete out[k];
    B.fire(); await new Promise(r => { const chk = () => B.busy() ? setTimeout(chk, 50) : r(); chk(); });
    const all = info.programs; const fresh = all.slice(p0); const keyDiff = (k) => { let best = null, bd = 1e9; for (const o of all.slice(0, p0)) { if (o.name !== k.name) continue; const a = o.cacheKey.split(','), b = k.cacheKey.split(','); const d = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) d.push(i + ':' + a[i] + '>' + b[i]); if (d.length < bd) { bd = d.length; best = d.slice(0, 6).join(' '); } } return best; };
    return label + ' programs ' + p0 + '->' + all.length + ' ' + JSON.stringify(out) + '\n   ' + fresh.map(f => f.name + ' [' + keyDiff(f) + ']').join('\n   ');
  };
  const r = [];
  r.push(await shot("B.setBench(B.STACKS[2].plates); B.setAmmo('r762ap')", 'bench1'));
  r.push(await shot("B.setBench(B.STACKS[2].plates); B.setAmmo('r762ap')", 'bench2'));
  r.push(await shot("B.setPreset('mbt-side'); B.setAmmo('k120du')", 'mbt'));
  r.push(await shot("B.setPreset('car-door'); B.setAmmo('buck')", 'car'));
  return r;
});
console.log(res.join('\n'));
await browser.close();
