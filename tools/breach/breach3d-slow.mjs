// slow motion: auto vs manual clock, pause, lead-in to impact, a fireball that forms and grows, lightspeed shot
// run from %TEMP%\bp-pptr (puppeteer-core lives there): node breach3d-slow.mjs
import puppeteer from 'puppeteer-core';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.TEMP.replace(/\\/g, '/') + '/bp-pptr/breach3d/';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-webgl'] });
const errs = [];
const p = await browser.newPage();
const cdp = await p.createCDPSession(); await cdp.send('Network.setBypassServiceWorker', { bypass: true });
p.on('pageerror', e => errs.push('pageerror ' + e.message));
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push('console.' + m.type() + ' ' + m.text()); });
await p.setViewport({ width: 1366, height: 860 });
await p.goto('http://localhost:8813/games/breach/', { waitUntil: 'networkidle0' });
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'networkidle0' });
await p.click('#goSandbox'); await sleep(400);
const setup = (map, ammo, v) => p.evaluate(async (map, ammo, v) => {
  const B = __breach; if (B.st.play) B.skip(); await new Promise(r => setTimeout(r, 200));
  if (map === 'bench') B.setBench(0); else B.setPreset(map); B.setAmmo(ammo); B.repair();
  const i = document.getElementById('speedIn'); i.value = v; i.dispatchEvent(new Event('change'));
  await new Promise(r => setTimeout(r, 250));
}, map, ammo, v);
const bar = () => p.evaluate(() => document.getElementById('tFactor').textContent + ' | ' + document.getElementById('tClock').textContent);
const state = () => p.evaluate(() => { const B = __breach, pl = B.st.play, f = B.view.fxStats(); return { play: !!pl, dt: pl ? pl.t - pl.tHit : null, blasts: f.blasts, add: f.add, chunks: f.chunks, wide: B.view.camInfo().wide }; });
const shot = async name => { await p.screenshot({ path: OUT + name + '.png' }); };

// 1) auto: the fireball must exist for a visible stretch (formation paced to ~0.3-1.3 s)
await setup('mbt-side', 'k120', '1e5');
await p.evaluate(() => __breach.setTC({ auto: true, paused: false }));
await p.evaluate(() => __breach.fire());
let firstBlast = null, lastBlast = null, maxWide = 0;
const t0 = Date.now();
for (let i = 0; i < 120; i++) {
  const s = await state();
  if (s.blasts && firstBlast == null) firstBlast = Date.now() - t0;
  if (s.blasts) lastBlast = Date.now() - t0;
  maxWide = Math.max(maxWide, s.wide);
  if (i === 14) await shot('slow-auto-a');
  if (i === 22) await shot('slow-auto-b');
  await sleep(80);
}
console.log(`auto 1e5: fireball on screen from ${firstBlast} ms to ${lastBlast} ms, wide cam up to ${maxWide} m | ${await bar()}`);
console.log('  verdict:', await p.evaluate(() => __breach.verdict() && __breach.verdict().title));

// 2) manual: lead-in lands just before impact, the clock crawls, pause freezes it
await setup('mbt-side', 'k120', '1e5');
await p.evaluate(() => __breach.setTC({ auto: false, F: 1e6, paused: false }));
await p.evaluate(() => __breach.fire());
await sleep(1500);
let s1 = await state();
console.log(`manual 1e6 after 1.5 s: t-impact ${s1.dt != null ? (s1.dt * 1e6).toFixed(2) + ' us' : '-'} blasts ${s1.blasts} | ${await bar()}`);
await sleep(1500);
s1 = await state();
console.log(`manual 1e6 after 3 s: t-impact ${(s1.dt * 1e6).toFixed(2)} us, blasts ${s1.blasts}, wide ${s1.wide} | ${await bar()}`);
await shot('slow-man-1e6-3s');
await p.evaluate(() => __breach.setTC({ paused: true }));
const a1 = await p.evaluate(() => __breach.st.play && __breach.st.play.t);
await sleep(700);
const a2 = await p.evaluate(() => __breach.st.play && __breach.st.play.t);
console.log(`pause: clock ${a1 === a2 ? 'held' : 'MOVED'} (${a1} -> ${a2}) | ${await bar()}`);
await p.evaluate(() => __breach.setTC({ paused: false, F: 1e4 }));
for (const ms of [400, 900, 1600]) { await sleep(ms === 400 ? 400 : ms - (ms === 900 ? 400 : 900)); const s = await state(); console.log(`  F=1e4 +${ms} ms: t-impact ${s.dt != null ? (s.dt * 1e3).toFixed(3) + ' ms' : 'done'} blasts ${s.blasts} wide ${s.wide} | ${await bar()}`); if (ms === 900) await shot('slow-man-1e4'); }
await p.evaluate(() => __breach.setTC({ F: 30 }));
await sleep(2500);
console.log(`  F=30: ${JSON.stringify(await state())} | ${await bar()}`);
await shot('slow-man-30');
await p.evaluate(() => __breach.setTC({ auto: true }));
for (let i = 0; i < 60 && await p.evaluate(() => __breach.busy()); i++) await sleep(100);
console.log('  manual run verdict:', await p.evaluate(() => __breach.verdict() && __breach.verdict().title));

// 3) lightspeed .50-cal-class rifle round into a brick wall, watched from a billion x slower outwards
await setup('brick-wall', 'r762ap', '299792458');
await p.evaluate(() => __breach.setTC({ auto: false, F: 1e9, paused: false }));
await p.evaluate(() => __breach.fire());
const steps = [[1e9, 2500, 'ls-1e9'], [1e7, 2000, 'ls-1e7'], [1e5, 2000, 'ls-1e5'], [1e3, 2500, 'ls-1e3'], [10, 3000, 'ls-10']];
for (const [F, ms, name] of steps) {
  await p.evaluate(F => __breach.setTC({ F }), F);
  await sleep(ms);
  const s = await state();
  console.log(`lightspeed F=${F}: ${JSON.stringify(s)} | ${await bar()}`);
  await shot('slow-' + name);
}
console.log('  verdict:', await p.evaluate(() => __breach.verdict() && (__breach.verdict().title + ' ' + __breach.verdict().detail)));
await p.evaluate(() => __breach.setTC({ auto: true, F: 1e4 }));
console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
await browser.close();
