import puppeteer from 'puppeteer-core';
const OUT = process.env.TEMP.replace(/\\/g, '/') + '/bp-pptr/breach/';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const errs = [];
for (const [name, vp] of [['desk', { width: 1280, height: 860 }], ['phone', { width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  const cdp = await p.createCDPSession();
  await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  p.on('pageerror', e => errs.push(name + ' pageerror ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(name + ' console ' + m.text()); });
  p.on('response', r => { if (r.status() >= 400) errs.push(name + ' HTTP ' + r.status() + ' ' + r.url()); });
  await p.setViewport(vp);
  await p.goto('http://localhost:8813/', { waitUntil: 'networkidle0' });
  const info = await p.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find(x => (x.getAttribute('href') || '').includes('games/breach'));
    if (a) a.scrollIntoView({ block: 'center' });
    return { found: !!a, text: a ? a.innerText.replace(/\s+/g, ' ').slice(0, 160) : null, count: document.getElementById('todayCount').textContent, tag: document.querySelector('.tag').textContent, svg: a ? !!a.querySelector('svg') : false, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  console.log(name, JSON.stringify(info));
  await new Promise(r => setTimeout(r, 400));
  await p.screenshot({ path: OUT + name + '-hub.png' });
  await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }), p.evaluate(() => [...document.querySelectorAll('a')].find(x => (x.getAttribute('href') || '').includes('games/breach')).click())]);
  console.log(name, 'navigated to', p.url(), 'intro visible:', await p.evaluate(() => !document.getElementById('intro').hidden));
  await ctx.close();
}
await browser.close();
console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
