// BREACH end-to-end check: desktop + phone, fire every map's default round, daily mode, console errors.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const OUT = process.env.TEMP.replace(/\\/g, '/') + '/bp-pptr/breach/';
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:8813/games/breach/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const errs = [];
async function open(vp, tag) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  const cdp = await p.createCDPSession();
  await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  p.on('pageerror', e => errs.push(`[${tag}] pageerror ${e.message}`));
  p.on('console', m => { if (m.type() === 'error') errs.push(`[${tag}] console ${m.text()}`); });
  p.on('requestfailed', r => errs.push(`[${tag}] requestfailed ${r.url()}`));
  p.on('response', r => { if (r.status() >= 400) errs.push(`[${tag}] HTTP ${r.status()} ${r.url()}`); });
  await p.setViewport(vp);
  await p.goto(URL, { waitUntil: 'networkidle0' });
  return { p, ctx };
}
const waitIdle = async p => { await p.waitForFunction(() => !__breach.busy(), { timeout: 30000 }); };

// ---------------- desktop
{
  const { p, ctx } = await open({ width: 1280, height: 860 }, 'desk');
  await p.screenshot({ path: OUT + 'desk-intro.png' });
  await p.click('#goSandbox');
  await sleep(300);
  await p.screenshot({ path: OUT + 'desk-idle.png' });
  // every map: default round, skip playback, verify a verdict
  const res = await p.evaluate(async () => {
    const out = [];
    for (const m of __breach.MAPS) {
      __breach.setAmmo(m.ammo); __breach.setMap(m.id);
      const t0 = performance.now();
      __breach.fire(); __breach.skip();
      await new Promise(r => { const chk = () => __breach.busy() ? requestAnimationFrame(chk) : r(); chk(); });
      out.push(`${m.id}:${(__breach.verdict() || {}).title}:${Math.round(performance.now() - t0)}ms`);
    }
    return out;
  });
  console.log('maps fired:', res.length);
  const slow = res.filter(s => +s.split(':')[2].replace('ms', '') > 1500);
  if (slow.length) console.log('slow:', slow.join(' '));
  fs.writeFileSync(OUT + 'verdicts.txt', res.join('\n'));
  // a few showcase shots mid-playback
  const shows = [['car-door', 'p9', 650], ['mbt-side', 'rpg7', 1500], ['bunker-deep', 'gbu28', 1300], ['iss', 'meteor', 900], ['pool', 'r556', 900], ['vest-3a', 'p44', 900]];
  for (const [m, a, ms] of shows) {
    await p.evaluate((m, a) => { __breach.setAmmo(a); __breach.setMap(m); __breach.fire(); }, m, a);
    await sleep(ms);
    await p.screenshot({ path: OUT + `desk-${m}-mid.png` });
    await waitIdle(p); await sleep(400);
    await p.screenshot({ path: OUT + `desk-${m}-end.png` });
  }
  // keyboard: Space fires, R repairs, arrows move aim, Q turns
  await p.evaluate(() => { __breach.setAmmo('r308'); __breach.setMap('brick-wall'); });
  await p.focus('body');
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('q'); await p.keyboard.press('Space');
  await sleep(200);
  const kb1 = await p.evaluate(() => __breach.busy());
  await waitIdle(p);
  await p.keyboard.press('r');
  const kb2 = await p.evaluate(() => __breach.st.world.shots);
  console.log('keyboard: space fired =', kb1, ' repair -> shots =', kb2);
  // pickers
  await p.click('#pickMap'); await sleep(500); await p.screenshot({ path: OUT + 'desk-mappicker.png' });
  await p.keyboard.press('Escape');
  await p.click('#pickAmmo'); await sleep(500); await p.screenshot({ path: OUT + 'desk-ammopicker.png' });
  await p.keyboard.press('Escape');
  // daily: answer all five
  await p.click('#mDaily'); await sleep(200);
  for (let i = 0; i < 5; i++) {
    await p.click(i % 2 ? '#dOut' : '#dIn');
    await sleep(120); await p.evaluate(() => __breach.skip());
    await waitIdle(p); await sleep(150);
    if (i === 0) await p.screenshot({ path: OUT + 'desk-daily-r1.png' });
    await p.click('#dNext'); await sleep(150);
  }
  await sleep(300);
  await p.screenshot({ path: OUT + 'desk-daily-done.png' });
  const rep = await p.evaluate(() => JSON.parse(localStorage.getItem('ballpark.status') || '{}').breach || null);
  console.log('daily report:', JSON.stringify(rep));
  await ctx.close();
}
// ---------------- phone
{
  const { p, ctx } = await open({ width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'phone');
  await p.screenshot({ path: OUT + 'phone-intro.png' });
  await p.tap('#goSandbox'); await sleep(300);
  await p.evaluate(() => { __breach.setAmmo('k120'); __breach.setMap('mbt-side'); });
  await p.screenshot({ path: OUT + 'phone-idle.png' });
  await p.tap('#fire'); await sleep(1100);
  await p.screenshot({ path: OUT + 'phone-mid.png' });
  await waitIdle(p); await sleep(500);
  await p.screenshot({ path: OUT + 'phone-end.png', fullPage: false });
  await p.evaluate(() => document.querySelector('.main').scrollTo(0, 99999)); await sleep(200);
  await p.screenshot({ path: OUT + 'phone-results.png' });
  await p.tap('#pickMap'); await sleep(500); await p.screenshot({ path: OUT + 'phone-mappicker.png' });
  const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  console.log('phone horizontal overflow:', ov);
  await ctx.close();
}
await browser.close();
console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
