// BREACH playback frame times with 6x CPU throttle (Marc's weaker laptop) on heavy shots.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await browser.newPage();
const cdp = await p.createCDPSession();
await cdp.send('Network.setBypassServiceWorker', { bypass: true });
await p.setViewport({ width: 1280, height: 860 });
await p.goto('http://localhost:8813/games/breach/', { waitUntil: 'networkidle0' });
await p.click('#goSandbox');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
for (const [m, a] of [['bunker-deep', 'mk84'], ['mbt-side', 'k155'], ['car-door', 'buck'], ['vault-door', 'k16'], ['brick-wall', 'r308']]) {
  const r = await p.evaluate(async (m, a) => {
    __breach.setAmmo(a); __breach.setMap(m);
    const t0 = performance.now(); __breach.fire(); const fireMs = performance.now() - t0;
    const gaps = []; let last = performance.now();
    await new Promise(res => { const f = () => { const n = performance.now(); gaps.push(n - last); last = n; if (__breach.busy()) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    gaps.sort((x, y) => x - y);
    return { fireMs: Math.round(fireMs), frames: gaps.length, median: Math.round(gaps[gaps.length >> 1]), p95: Math.round(gaps[Math.floor(gaps.length * 0.95)]), max: Math.round(gaps[gaps.length - 1]) };
  }, m, a);
  console.log(m.padEnd(12), a.padEnd(6), JSON.stringify(r));
}
await browser.close();
