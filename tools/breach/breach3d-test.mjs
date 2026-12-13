// BREACH 3D end-to-end check: desktop + phone, fire every preset and bench stack, daily mode, console errors.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const OUT = process.env.TEMP.replace(/\\/g, '/') + '/bp-pptr/breach3d/';
fs.mkdirSync(OUT, { recursive: true });
const URL = 'http://localhost:8813/games/breach/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-webgl'],
});
const errs = [];
async function open(vp, tag) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  const cdp = await p.createCDPSession();
  await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  p.on('pageerror', e => errs.push(`[${tag}] pageerror ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${tag}] console.${m.type()} ${m.text()}`); });
  p.on('requestfailed', r => errs.push(`[${tag}] requestfailed ${r.url()}`));
  p.on('response', r => { if (r.status() >= 400) errs.push(`[${tag}] HTTP ${r.status()} ${r.url()}`); });
  await p.setViewport(vp);
  await p.goto(URL, { waitUntil: 'networkidle0' });
  return { p, ctx };
}
const waitIdle = async p => { try { await p.waitForFunction(() => !__breach.busy(), { timeout: 60000 }); } catch (e) { console.log('TIMEOUT waiting for idle; errors so far:\n' + errs.join('\n')); await browser.close(); process.exit(1); } };

const ONLY = process.argv[2] || '';
// ---------------- desktop
if (ONLY !== 'phone') {
  const { p, ctx } = await open({ width: 1366, height: 860 }, 'desk');
  const gpu = await p.evaluate(() => { const g = __breach.view && __breach.view.renderer.getContext(); const d = g && g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'no webgl'; });
  console.log('renderer:', gpu);
  await p.screenshot({ path: OUT + 'desk-intro.png' });
  await p.click('#goSandbox');
  await sleep(500);
  await p.screenshot({ path: OUT + 'desk-bench.png' });
  // every bench stack with a few rounds, then every preset with its default round
  const res = await p.evaluate(async () => {
    const out = [], frame = () => new Promise(r => requestAnimationFrame(r));
    const done = () => new Promise(r => { const chk = () => __breach.busy() ? requestAnimationFrame(chk) : r(); chk(); });
    for (const s of __breach.STACKS) for (const a of ['p9', 'r308', 'r762ap', 'k120', 'rpg7']) {
      __breach.setBench(s.plates); __breach.setAmmo(a);
      const t0 = performance.now(); __breach.fire(); const tf = performance.now() - t0; __breach.skip(); await done(); await frame();
      out.push(`bench/${s.id}/${a}:${(__breach.verdict() || {}).title}:${Math.round(tf)}ms`);
    }
    for (const m of __breach.MAPS) {
      __breach.setPreset(m.id); __breach.setAmmo(m.ammo);
      const t0 = performance.now(); __breach.fire(); const tf = performance.now() - t0; __breach.skip(); await done(); await frame();
      // second shot on the damaged target, off-centre in depth, to exercise the z bookkeeping
      __breach.aimAt(m.aim[1], 0.02); __breach.fire(); __breach.skip(); await done();
      out.push(`${m.id}/${m.ammo}:${(__breach.verdict() || {}).title}:${Math.round(tf)}ms`);
    }
    return out;
  });
  console.log('shots fired:', res.length);
  const slow = res.filter(s => +s.split(':').pop().replace('ms', '') > 1500);
  if (slow.length) console.log('slow fire():', slow.join(' '));
  fs.writeFileSync(OUT + 'verdicts.txt', res.join('\n'));
  // showcase shots mid-playback and after
  const shows = [['bench:spaced', 'r762ap', 1200], ['bench:carskin', 'p9', 900], ['bench:era', 'rpg7', 1400], ['mbt-side', 'k120du', 1300], ['car-door', 'p9', 900], ['iss', 'meteor', 1100], ['vest-3a', 'p44', 900]];
  for (const [m, a, ms] of shows) {
    await p.evaluate((m, a) => {
      if (m.startsWith('bench:')) __breach.setBench(__breach.STACKS.find(s => s.id === m.slice(6)).plates); else __breach.setPreset(m);
      __breach.setAmmo(a); __breach.fire();
    }, m, a);
    await sleep(ms);
    await p.screenshot({ path: OUT + `desk-${m.replace(':', '-')}-mid.png` });
    await waitIdle(p); await sleep(700);
    await p.screenshot({ path: OUT + `desk-${m.replace(':', '-')}-end.png` });
  }
  // custom speed: typed values, fire across the range, timeline still animates at absurd speeds
  const sp = await p.evaluate(async () => {
    const B = __breach, inp = document.getElementById('speedIn'), out = [];
    const done = () => new Promise(r => { const chk = () => B.busy() ? requestAnimationFrame(chk) : r(); chk(); });
    const setV = s => { inp.focus(); inp.value = s; inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new Event('change')); inp.blur(); };
    for (const [tgt, ammo] of [['bench:rha50', 'p9'], ['mbt-side', 'r308'], ['car-door', 'buck'], ['gold-vault', 'k120'], ['iss', 'r762ap']]) {
      for (const s of ['5', '2000', '15000', '1e6', '0.9c', '1e30', '1e100', '1e999']) {
        if (tgt.startsWith('bench:')) B.setBench(B.STACKS.find(x => x.id === tgt.slice(6)).plates); else B.setPreset(tgt);
        B.setAmmo(ammo); setV(s);
        const t0 = performance.now(); B.fire(); const frames0 = performance.now();
        let n = 0; const cnt = () => { n++; if (B.busy()) requestAnimationFrame(cnt); }; requestAnimationFrame(cnt);
        await done();
        out.push(tgt + '/' + ammo + '@' + s + ': ' + (B.verdict() || {}).title + ' frames=' + n + ' (' + Math.round(performance.now() - t0) + 'ms)');
      }
    }
    B.setAmmo('p9');
    return out;
  });
  console.log('speed shots:\n  ' + sp.join('\n  '));
  await p.evaluate(() => { __breach.setBench(__breach.STACKS[0].plates); __breach.setAmmo('r308'); const i = document.getElementById('speedIn'); i.value = '50000'; i.dispatchEvent(new Event('change')); __breach.fire(); });
  await sleep(1500); await p.screenshot({ path: OUT + 'desk-speed-mid.png' });
  await waitIdle(p); await sleep(800); await p.screenshot({ path: OUT + 'desk-speed-end.png' });
  await p.evaluate(() => document.getElementById('speedReset').click());
  console.log('reset -> vSet =', await p.evaluate(() => __breach.st.vSet));
  // camera views + cutaway toggle on the last target
  for (const v of ['side', 'back', 'top']) { await p.evaluate(v => __breach.setView(v), v); await sleep(900); await p.screenshot({ path: OUT + `desk-view-${v}.png` }); }
  // keyboard: Space fires, R repairs, arrows move aim, Q turns
  await p.evaluate(() => { __breach.setPreset('brick-wall'); __breach.setAmmo('r308'); });
  await p.focus('body');
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('q'); await p.keyboard.press('Space');
  await sleep(200);
  const kb1 = await p.evaluate(() => __breach.busy());
  await waitIdle(p);
  await p.keyboard.press('r');
  const kb2 = await p.evaluate(() => __breach.st.world.shots);
  console.log('keyboard: space fired =', kb1, ' repair -> shots =', kb2);
  // click-to-aim on the canvas
  await p.evaluate(() => __breach.setBench(__breach.STACKS[0].plates));
  await sleep(300);
  const before = await p.evaluate(() => __breach.st.aim.slice(0, 2).concat(__breach.st.aimZ));
  await p.mouse.click(420, 360); await sleep(200);
  const after = await p.evaluate(() => __breach.st.aim.slice(0, 2).concat(__breach.st.aimZ));
  console.log('click aim:', JSON.stringify(before), '->', JSON.stringify(after));
  // bench editor: change thickness of plate 1 via the input
  await p.evaluate(() => { const i = document.querySelector('#plates input[data-k="t"]'); i.value = '120'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(500);
  console.log('bench edit -> plate t =', await p.evaluate(() => __breach.st.bench.plates[0].t));
  await p.click('#addPlate'); await sleep(300);
  console.log('add plate -> count =', await p.evaluate(() => __breach.st.bench.plates.length));
  await p.screenshot({ path: OUT + 'desk-bench-edited.png' });
  // pickers
  await p.click('#pickMap'); await sleep(700); await p.screenshot({ path: OUT + 'desk-mappicker.png' });
  await p.keyboard.press('Escape');
  await p.click('#pickAmmo'); await sleep(500); await p.screenshot({ path: OUT + 'desk-ammopicker.png' });
  await p.keyboard.press('Escape');
  // preset part editor
  await p.evaluate(() => __breach.setPreset('car-door'));
  await p.click('#inspect summary'); await sleep(300);
  await p.evaluate(() => { const s = document.querySelector('#partsList select'); s.value = 'rha'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(300);
  console.log('part edit ->', await p.evaluate(() => JSON.stringify(__breach.st.edits)));
  await p.screenshot({ path: OUT + 'desk-inspect.png' });
  // explosions, rubble, heat and the things inside
  const fx = async (map, ammo, name, prep) => {
    await p.evaluate((m, a) => { __breach.setPreset(m); __breach.setAmmo(a); }, map, ammo);
    if (prep) await p.evaluate(prep);
    await sleep(500);
    await p.evaluate(() => __breach.fire());
    await sleep(1600); await p.screenshot({ path: OUT + `desk-${name}-mid.png` });
    const mid = await p.evaluate(() => __breach.view.fxStats());
    await waitIdle(p); await sleep(1500); await p.screenshot({ path: OUT + `desk-${name}-end.png` });
    const r = await p.evaluate(() => ({ v: __breach.verdict().title, st: __breach.view.fxStats(), dmg: document.getElementById('rDamage').innerText.replace(/\n/g, ' / '), groups: (__breach.st.lastRes.after.groups || []).map(g => ({ l: g.label, dv: +g.dv.toFixed(1), fire: !!g.fire, melted: !!g.melted, shredded: !!g.shredded, cooked: !!g.cooked, hits: g.hits })) }));
    console.log(`${name}: ${r.v} | mid fire/smoke/chunks ${mid.add}/${mid.smoke}/${mid.chunks} | end chunks ${r.st.chunks} (resting ${r.st.resting}) emitters ${r.st.emitters} | rigs ${JSON.stringify(r.st.rigs.map(x => x.state + (x.slump ? ' slump ' + x.slump : '')))}\n   groups ${JSON.stringify(r.groups)}\n   ${r.dmg}`);
    return r;
  };
  await p.evaluate(() => { if (__breach.view.cutOn) __breach.toggleCut(); __breach.setView('3/4'); });
  await fx('aircraft-shelter', 'blu109', 'blast');
  await fx('aircraft-shelter', 'k120', 'jetfire');
  await fx('cinder-block-wall', 'hellfire', 'thrown');
  await fx('mbt-turret-front', 'k120du', 'cookoff');
  // shoot the jet itself: take the shelter away, then a .50 BMG into the fuselage
  await fx('aircraft-shelter', 'r50', 'jethit', () => {
    document.getElementById('inspect').open = true;
    for (const re of [/^Burster/, /^Sand cushion/, /^Reinforced concrete arch/, /^Steel liner/]) {
      const li = [...document.querySelectorAll('#partsList li')].find(l => re.test(l.querySelector('.pt-l').innerText));
      li.querySelector('button[data-act="del"]').click();
    }
    __breach.st.aim[0] = 0; __breach.st.aim[2] = 0; __breach.aimAt(2.2, 0);
  });
  // add / remove material: thin the shelter until a Mk 84 gets in, thicken a plate stack
  const thick = await p.evaluate(async () => {
    const B = __breach; B.setPreset('aircraft-shelter'); B.setAmmo('mk84');
    document.getElementById('inspect').open = true;
    await new Promise(r => setTimeout(r, 200));
    const row = re => [...document.querySelectorAll('#partsList li')].find(l => re.test(l.querySelector('.pt-l').innerText));
    const base = row(/^Reinforced concrete arch/).querySelector('small:last-child').innerText;
    for (let i = 0; i < 4; i++) { row(/^Reinforced concrete arch/).querySelector('button[data-act="thin"]').click(); row(/^Sand cushion/).querySelector('button[data-act="thin"]').click(); }
    for (let i = 0; i < 3; i++) row(/^Burster/).querySelector('button[data-act="thin"]').click();
    return { base, now: row(/^Reinforced concrete arch/).querySelector('.pt-l').innerText.replace(/\n/g, ' | '), edits: Object.keys(B.st.edits).length };
  });
  console.log('thinned:', JSON.stringify(thick));
  await p.evaluate(() => __breach.fire()); await waitIdle(p); await sleep(500);
  console.log('thinned shelter vs Mk 84:', await p.evaluate(() => __breach.verdict().title));
  await p.screenshot({ path: OUT + 'desk-thinned.png' });
  // hypervelocity: damage grows with speed, wrecked parts fly as debris, big blasts pull the camera back
  const hv = await p.evaluate(async () => {
    const B = __breach, out = [];
    for (const v of ['4000', '12000', '1e5', '1e6']) {
      B.setPreset('mbt-side'); B.setAmmo('k120');
      const i = document.getElementById('speedIn'); i.value = v; i.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 300));
      B.fire();
      let add = 0, wide = 0, peak = 0;
      while (B.busy()) { await new Promise(r => setTimeout(r, 60)); const s = B.view.fxStats(); peak = Math.max(peak, s.chunks); add = Math.max(add, s.add); wide = Math.max(wide, B.view.camInfo().wide); }
      await new Promise(r => setTimeout(r, 6000));
      const s = B.view.fxStats();
      const loose = s.rigs.filter(r => String(r.grp).startsWith('loose')).map(r => r.state + '@' + r.y).join(' ');
      out.push(`${v} m/s: ${B.verdict().title} | peak glow particles ${add}, peak chunks ${peak}, resting ${s.resting}, wide cam ${wide} m, loose ${loose || 'none'} | ${B.verdict().detail}`);
    }
    return out;
  });
  console.log('hypervelocity:\n  ' + hv.join('\n  '));
  await p.evaluate(() => { const B = __breach; B.setPreset('mbt-side'); B.setAmmo('k120'); const i = document.getElementById('speedIn'); i.value = '1e5'; i.dispatchEvent(new Event('change')); });
  await sleep(400); await p.evaluate(() => __breach.fire());
  await sleep(1500); await p.screenshot({ path: OUT + 'desk-hv-fireball.png' });
  await sleep(1600); await p.screenshot({ path: OUT + 'desk-hv-cloud.png' });
  await waitIdle(p); await sleep(2500); await p.screenshot({ path: OUT + 'desk-hv-after.png' });
  await p.evaluate(() => { const B = __breach; B.setPreset('brick-wall'); B.setAmmo('r50'); B.setView('side'); const i = document.getElementById('speedIn'); i.value = '9000'; i.dispatchEvent(new Event('change')); });
  await sleep(900); await p.evaluate(() => __breach.fire()); await sleep(330); await p.screenshot({ path: OUT + 'desk-hv-trail.png' });
  await waitIdle(p); await p.evaluate(() => { document.getElementById('speedReset').click(); __breach.setView('3/4'); });
  // daily: answer all five
  await p.click('#mDaily'); await sleep(300);
  for (let i = 0; i < 5; i++) {
    await p.click(i % 2 ? '#dOut' : '#dIn');
    await sleep(150); await p.evaluate(() => __breach.skip());
    await waitIdle(p); await sleep(200);
    if (i === 0) await p.screenshot({ path: OUT + 'desk-daily-r1.png' });
    await p.click('#dNext'); await sleep(200);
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
  await p.tap('#goSandbox'); await sleep(500);
  await p.screenshot({ path: OUT + 'phone-bench.png' });
  await p.evaluate(() => { __breach.setPreset('mbt-side'); __breach.setAmmo('k120'); });
  await sleep(300);
  await p.screenshot({ path: OUT + 'phone-idle.png' });
  await p.evaluate(() => document.getElementById('fire').scrollIntoView({ block: 'center' })); await sleep(150);
  await p.tap('#fire'); await sleep(1300);
  await p.evaluate(() => document.querySelector('.main').scrollTo(0, 0));
  await p.screenshot({ path: OUT + 'phone-mid.png' });
  await waitIdle(p); await sleep(600);
  await p.screenshot({ path: OUT + 'phone-end.png' });
  await p.evaluate(() => document.querySelector('.main').scrollTo(0, 99999)); await sleep(200);
  await p.screenshot({ path: OUT + 'phone-results.png' });
  await p.evaluate(() => { document.querySelector('.main').scrollTo(0, 0); __breach.setBench(__breach.STACKS[2].plates); });
  await sleep(300);
  await p.evaluate(() => document.querySelector('.main').scrollTo(0, 420)); await sleep(200);
  await p.screenshot({ path: OUT + 'phone-plates.png' });
  await p.evaluate(() => { const i = document.getElementById('speedIn'); i.scrollIntoView({ block: 'center' }); i.value = '3e8'; i.dispatchEvent(new Event('change')); }); await sleep(200);
  await p.screenshot({ path: OUT + 'phone-speed.png' });
  await p.evaluate(() => { __breach.setPreset('aircraft-shelter'); const d = document.getElementById('inspect'); d.open = true; d.scrollIntoView({ block: 'start' }); }); await sleep(300);
  await p.screenshot({ path: OUT + 'phone-inspect.png' });
  await p.evaluate(() => document.getElementById('pickMap').scrollIntoView({ block: 'center' })); await p.tap('#pickMap'); await sleep(600); await p.screenshot({ path: OUT + 'phone-mappicker.png' });
  const ov = await p.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed') bad.push(el.id || el.className || el.tagName); }
    return { scroll: document.documentElement.scrollWidth > innerWidth + 1, bad: bad.slice(0, 8) };
  });
  console.log('phone overflow:', JSON.stringify(ov));
  await ctx.close();
}
await browser.close();
console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].join('\n') : 'no console errors');
