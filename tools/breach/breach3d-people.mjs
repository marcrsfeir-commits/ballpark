// people: crash-test dummies inside the targets, coloured by injury, with tags and a People report
// run from %TEMP%\bp-pptr (puppeteer-core lives there): node breach3d-people.mjs
import puppeteer from 'puppeteer-core';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.TEMP.replace(/\\/g, '/') + '/bp-pptr/breach3d/';
const W = +(process.env.W || 1366), H = +(process.env.H || 860);
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-webgl'] });
const errs = [];
const p = await browser.newPage();
const cdp = await p.createCDPSession(); await cdp.send('Network.setBypassServiceWorker', { bypass: true });
p.on('pageerror', e => errs.push('pageerror ' + e.message));
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push('console.' + m.type() + ' ' + m.text()); });
await p.setViewport({ width: W, height: H, isMobile: W < 600, hasTouch: W < 600 });
await p.goto('http://localhost:8813/games/breach/', { waitUntil: 'networkidle0' });
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'networkidle0' });
await p.click('#goSandbox'); await sleep(400);
const CASES = (process.env.CASES || 'humvee-door:r50,mbt-side:rpg7,riot-shield:r308,f1-cell:r556,a10-tub:c30,sandbag-wall:k155,airliner-fuselage:p9,heat-shield:debris,car-door:p9,under-bed:p9').split(',');
for (const c of CASES) {
  const [map, ammo] = c.split(':');
  await p.evaluate(async (map, ammo) => {
    const B = __breach; if (B.st.play) B.skip(); await new Promise(r => setTimeout(r, 200));
    B.setPreset(map); B.setAmmo(ammo); B.repair(); B.setTC({ auto: true, paused: false });
    await new Promise(r => setTimeout(r, 300));
  }, map, ammo);
  const pre = await p.evaluate(() => __breach.view.peopleInfo());
  await p.screenshot({ path: OUT + `ppl-${map}-0.png` });
  await p.evaluate(() => __breach.fire());
  for (let i = 0; i < 200 && await p.evaluate(() => __breach.busy()); i++) await sleep(100);
  await sleep(1800);
  const post = await p.evaluate(() => __breach.view.peopleInfo());
  const rep = await p.evaluate(() => { const e = document.getElementById('rPeople'); return e.hidden ? '(hidden)' : e.innerText; });
  await p.screenshot({ path: OUT + `ppl-${map}-1.png` });
  console.log(`== ${map} ${ammo}: ${await p.evaluate(() => __breach.verdict() && __breach.verdict().title)} | before ${pre.map(q => q.name + ' ' + q.pose).join(', ')}`);
  for (const q of post) console.log(`   ${q.name}: lvl ${q.lvl} zl ${JSON.stringify(q.zl)} wounds ${q.wounds} toppled ${q.toppled} tag "${q.tag}" shown ${q.shown}`);
  console.log('   report: ' + rep.replace(/\n+/g, ' / ').slice(0, 600));
}
console.log('errors:', errs.length ? errs.slice(0, 8).join('\n  ') : 'none');
await browser.close();
