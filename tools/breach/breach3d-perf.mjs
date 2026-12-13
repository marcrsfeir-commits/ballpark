// BREACH 3D perf: frame times during playback and 4 s of aftermath at 1x and 4x CPU throttle, worst fire() time.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const p = await browser.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.setViewport({ width: 1366, height: 860 });
await p.goto('http://localhost:8813/games/breach/', { waitUntil: 'networkidle0' });
await p.click('#goSandbox');
const cdp = await p.createCDPSession();
const run = async (label, setup) => p.evaluate(async (setup) => {
  const B = __breach; eval(setup);
  await new Promise(r => setTimeout(r, 300));
  const ds = []; let last = performance.now(), on = true;
  const loop = () => { const n = performance.now(); ds.push(n - last); last = n; if (on) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const t0 = performance.now(); B.fire(); const tf = performance.now() - t0;
  await new Promise(r => { const chk = () => B.busy() ? setTimeout(chk, 50) : r(); chk(); });
  await new Promise(r => setTimeout(r, 4000)); // the aftermath: smoke, falling rubble, fires
  on = false; ds.shift(); ds.sort((a, b) => a - b);
  const q = f => ds[Math.min(ds.length - 1, Math.floor(ds.length * f))].toFixed(1);
  return { fire: Math.round(tf), frames: ds.length, p50: q(0.5), p95: q(0.95), max: ds[ds.length - 1].toFixed(1) };
}, setup).then(r => console.log(label.padEnd(34), JSON.stringify(r)));
for (const rate of [1, 4]) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  console.log(`--- CPU x${rate}`);
  await run('bench spaced / r762ap', "B.setBench(B.STACKS[2].plates); B.setAmmo('r762ap')");
  await run('bench era / rpg7', "B.setBench(B.STACKS[5].plates); B.setAmmo('rpg7')");
  await run('mbt-side / k120du', "B.setPreset('mbt-side'); B.setAmmo('k120du')");
  await run('bunker-deep / gbu28', "B.setPreset('bunker-deep'); B.setAmmo('gbu28')");
  await run('car-door / buck', "B.setPreset('car-door'); B.setAmmo('buck')");
  await run('brick-wall / mk82', "B.setPreset('brick-wall'); B.setAmmo('mk82')");
  await run('aircraft-shelter / blu109', "B.setPreset('aircraft-shelter'); B.setAmmo('blu109')");
  await run('carrier-deck / mk84', "B.setPreset('carrier-deck'); B.setAmmo('mk84')");
  await run('aircraft-shelter / k120 (fire)', "B.setPreset('aircraft-shelter'); B.setAmmo('k120')");
}
// heaviest map (most parts)
const heavy = await p.evaluate(() => __breach.MAPS.slice().sort((a, b) => JSON.stringify(b.parts).length - JSON.stringify(a.parts).length)[0].id);
await run(`heaviest ${heavy} / default`, `B.setPreset('${heavy}'); B.setAmmo(B.st.preset.ammo)`);
await browser.close();
console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'no page errors');
