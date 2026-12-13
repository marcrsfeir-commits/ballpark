// reduced motion + phone: a 100 km/s rod must not swing the camera, and nothing may throw
import puppeteer from 'puppeteer-core';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-webgl'] });
const errs = [];
for (const [tag, vp, rm] of [['rm-desk', { width: 1366, height: 860 }, true], ['phone', { width: 375, height: 812, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, false]]) {
  const ctx = await browser.createBrowserContext(); const p = await ctx.newPage();
  const cdp = await p.createCDPSession(); await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  p.on('pageerror', e => errs.push(`[${tag}] pageerror ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${tag}] console.${m.type()} ${m.text()}`); });
  if (rm) await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await p.setViewport(vp); await p.goto('http://localhost:8813/games/breach/', { waitUntil: 'networkidle0' });
  await p.click('#goSandbox'); await sleep(500);
  const r = await p.evaluate(async () => {
    const B = __breach; B.setPreset('mbt-side'); B.setAmmo('k120');
    const i = document.getElementById('speedIn'); i.value = '1e5'; i.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 300)); B.fire();
    let wide = 0, add = 0;
    while (B.busy()) { await new Promise(r => setTimeout(r, 60)); wide = Math.max(wide, B.view.camInfo().wide || 0); add = Math.max(add, B.view.fxStats().add); }
    await new Promise(r => setTimeout(r, 1500));
    return `${B.verdict().title} | wide cam ${wide} | peak glow ${add} | chunks ${B.view.fxStats().chunks} | scrollW ${document.documentElement.scrollWidth}`;
  });
  console.log(tag + ': ' + r);
  await p.screenshot({ path: `${process.env.TEMP.replace(/\\/g, '/')}/bp-pptr/breach3d/${tag}-hv.png` });
  await ctx.close();
}
console.log(errs.length ? errs.join('\n') : 'no console errors');
await browser.close();
