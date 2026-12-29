// Attacks a local copy of the game, one checklist section after the other.
// Each section must pass before the next one starts. Run: npm ci && npm test
const { chromium } = require('playwright-core');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const files = (d = ROOT) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => ['.git', 'node_modules'].includes(e.name) ? [] : e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]);
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const site = files().map(f => path.relative(ROOT, f)).filter(f => /\.(html|js|css)$/.test(f) && !f.startsWith('tests'));
// The address and public key of the server that keeps the totals.
const SERVER = new Function(read('js/count.js').match(/const SERVER = .*/)[0] + 'return SERVER')();
const EVIL = '<img src=x onerror=window.PWN=1>';

const outside = []; // every request that reaches the "other website"
const listen = f => new Promise(r => { const s = http.createServer(f).listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}/`)); });

(async () => {
  let framed = ''; // the page that the "other website" puts inside its own
  const other = await listen((q, r) => { outside.push(q.url); r.writeHead(200, { 'content-type': 'text/html', 'access-control-allow-origin': '*' }); r.end(`<iframe src="${framed}"></iframe>`); });
  let down = false, changed = ''; // for the offline section
  // Only files that were in the repository at the start are served, so an address can never reach another file.
  const served = new Map(files().map(f => ['/' + path.relative(ROOT, f).split(path.sep).join('/'), f]));
  served.set('/', path.join(ROOT, 'index.html'));
  const game = await listen((q, r) => {
    if (down) return q.socket.destroy();
    const f = served.get(q.url.split('?')[0]);
    if (!f) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); r.end(changed && f.endsWith('app.js') ? read('js/app.js').replace("say('Dive into JavaScript')", `'${changed}'`) : fs.readFileSync(f));
  });
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const ctx = await browser.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage(), errors = [], asked = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => asked.push(r.url()));
  const open = async (hash = '') => { await page.goto('about:blank'); await page.goto(game + hash); await page.waitForSelector('.hero, .level', { timeout: 8000 }); };
  const pwned = () => page.evaluate(() => window.PWN);
  // Runs code through the real page, the way a player does.
  const play = async code => {
    await page.fill('#src', code); await page.click('#run');
    await page.waitForFunction(() => !document.querySelector('#run').disabled && document.querySelector('#out').innerHTML, null, { timeout: 15000 });
    await page.waitForTimeout(150);
    return page.evaluate(() => document.querySelector('#out').innerText);
  };

  const sections = [
    ['1 Transport: the game loads nothing over plain HTTP', async () => {
      for (const f of site) assert.ok(!/["'(]http:\/\/(?!www\.w3\.org)/.test(read(f)), f);
    }],
    ['2 Sessions: no cookies and no password fields', async () => {
      await open(); assert.equal((await ctx.cookies()).length, 0);
      for (const f of ['index.html', 'js/app.js']) assert.ok(!/type="password"|document\.cookie/.test(read(f)), f);
    }],
    ['3 Authorization: an address cannot open a locked level', async () => {
      const id = await page.evaluate(() => LEVELS[1].id);
      await open('#' + id); assert.equal(await page.locator('.level').count(), 0);
      // A new player can open only the first level: every zone waits for the one before it.
      assert.equal(await page.locator('.path a[href]').count(), 1);
      const first = await page.evaluate(() => ZONES[1].levels[0].id);
      await open('#' + first); assert.equal(await page.locator('.level').count(), 0);
      const put = ids => page.evaluate(ids => localStorage.setItem('deepjs1', JSON.stringify({ done: Object.fromEntries(ids.map(i => [i, 3])) })), ids);
      const links = () => page.evaluate(() => [...document.querySelectorAll('.path a[href]')].map(a => a.hash.slice(1)));
      await put(await page.evaluate(() => ZONES[0].levels.map(l => l.id))); await open('#' + first); assert.equal(await page.locator('.level').count(), 1);
      // Someone who solved levels before new ones came between them keeps them open, and continues at the first new one.
      const old = ['commands', 'arguments', 'variables', 'numbers', 'strings', 'functions', 'return', 'arrays'];
      await put(old); await open(); const now = await links();
      for (const i of old) assert.ok(now.includes(i), i);
      assert.equal(await page.getAttribute('.hero .go', 'href'), '#bug-basics'); assert.ok(now.includes('bug-basics') && !now.includes('types') && !now.includes('proj-files'));
      await page.evaluate(() => localStorage.clear());
    }],
    ['4 Input: bad saved data is dropped, good data is kept', async () => {
      await page.evaluate(evil => {
        const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, [a, b] = LEVELS;
        localStorage.setItem('deepjs1', JSON.stringify({ done: { [a.id]: '">' + evil, [b.id]: 2 }, days: { [day]: evil }, help: { [a.id]: evil }, code: { free: 'keep me', [a.id]: 5 } }));
      }, EVIL);
      await open(); await page.waitForTimeout(200);
      assert.equal(await pwned(), undefined); assert.equal(await page.locator('a.done').count(), 1);
      await open('#free'); assert.equal(await page.inputValue('#src'), 'keep me');
      assert.equal(await page.getAttribute('#src', 'maxlength'), '20000');
    }],
    ['5 XSS: strict policy, no page errors, and HTML from a player stays text', async () => {
      const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
      // The page may ask only for the files that search engines and PageSpeed look for. Everything else stays closed.
      const home = 'https://elsayed-mohamed95.github.io/', asks = ['robots.txt', 'llms.txt', '.well-known/ai-catalog.json', '.well-known/ard.json'].map(f => home + f).concat(SERVER.url + '/rest/v1/rpc/count_events').join(' ');
      assert.ok(csp.includes("default-src 'none'") && csp.includes(`connect-src ${asks};`) && !/unsafe|\*|https?:/.test(csp.replace(asks, '')), csp);
      assert.equal(await page.getAttribute('meta[name=referrer]', 'content'), 'no-referrer');
      await open('#free'); assert.deepEqual(errors, []);
      assert.ok((await play(`console.log(${JSON.stringify(EVIL)}); throw new Error(${JSON.stringify(EVIL)})`)).includes('<img'));
      assert.equal(await pwned(), undefined);
      assert.match(await play(`self.postMessage({ err: { name: "E", msg: "hi", line: ${JSON.stringify(EVIL)} } })`), /not a function/);
      const safe = await page.evaluate(evil => safeResult({ results: [{ t: evil, ok: 'yes' }], trace: [['a', 1.5]], err: { msg: {}, line: evil } }), EVIL);
      assert.equal(safe.err.line, 0); assert.equal(safe.results[0].ok, false); assert.deepEqual(safe.trace, [[0, 0, 0]]);
      const p = await ctx.newPage(); framed = game; await p.goto(other); // another site frames the game
      const inside = p.frameLocator('iframe'); await inside.getByText('Open the game').waitFor();
      assert.equal(await inside.locator('.hero, .level, #src').count(), 0); await p.close(); outside.length = 0;
      // All styles live in css/, so no page has a style attribute or a style tag.
      for (const f of site.filter(f => f !== 'js/levels.js' && !f.endsWith('.css'))) assert.ok(!/\sstyle=["'`]|<style/.test(read(f)), f);
    }],
    ['6 CSRF: the page has no forms and cannot send any', async () => {
      assert.equal(await page.locator('form').count(), 0);
      assert.ok((await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content')).includes("form-action 'none'"));
    }],
    ['7 Backend: the game asks no server for anything but its own files', async () => {
      assert.deepEqual(asked.filter(u => !u.startsWith(game) && !u.startsWith('blob:') && u !== 'about:blank'), []);
    }],
    ['8 Client: player code cannot reach the network, storage or other tabs', async () => {
      await open('#free');
      const names = ['postMessage', 'fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'navigator', 'BroadcastChannel', 'MessageChannel', 'Worker'];
      assert.match(await play(`const left = []; for (const n of ${JSON.stringify(names)}) for (let o = globalThis; o; o = Object.getPrototypeOf(o)) { const d = Object.getOwnPropertyDescriptor(o, n); if (d && (d.get || d.value !== undefined)) left.push(n); } console.log("left:" + left.join() + ".")`), /left:\./);
      assert.match(await play(`try { await import("${other}steal"); console.log("reached"); } catch { console.log("blocked"); }`), /blocked/);
      // Project levels have a practice fetch. It must never become a real one.
      const real = await page.evaluate(async u => { const l = LEVELS.find(x => x.id === 'proj-load'), [data] = cutFiles(l.f, l.a); return runCode(l, packFiles(l.f, [data, `const r = await fetch("${u}steal"); console.log(r.status);\ntry { await import("${u}steal"); console.log("reached"); } catch { console.log("blocked"); }`])); }, other);
      assert.deepEqual(real.logs, ['404', 'blocked']);
      assert.deepEqual(outside, []);
    }],
    ['9 Supply chain: no outside code in the game, exact versions in the tests', async () => {
      assert.ok(!/(src|href)="(https?:)?\/\//.test(read('index.html')) && !/@import|url\(["']?https?:/.test(read('css/style.css') + read('css/fonts.css')));
      for (const v of Object.values(require('./package.json').dependencies)) assert.match(v, /^\d+\.\d+\.\d+$/);
      for (const m of read('.github/workflows/security.yml').matchAll(/uses:.*@(\S+)/g)) assert.match(m[1], /^[0-9a-f]{40}$/);
    }],
    ['10 Privacy: only one saved item, and Reset deletes the progress', async () => {
      await open(); assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['deepjs1']);
      await page.click('#wipe'); await page.click('#wipe');
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.deepjs1)), { done: {}, code: {}, help: {}, days: {} });
    }],
    ['11 Overload: endless loops and huge output cannot freeze the page', async () => {
      await open('#free');
      assert.match(await play('while (true) {}'), /too long/);
      const t = Date.now(); assert.ok((await play('const s = "x".repeat(5e7); for (let i = 0; i < 300; i++) console.log(s)')).length < 120000);
      assert.ok((await play('throw new Error("y".repeat(5e7))')).length < 30000); assert.ok(Date.now() - t < 10000);
    }],
    ['12 Incidents: the plan exists', async () => { assert.match(read('SECURITY.md'), /If something goes wrong/); }],
    ['13 Hygiene: no secrets or key files in the repository', async () => {
      for (const f of files()) {
        assert.ok(!/\.(p12|jks|keystore|pem|key|env|apk)$|signing-password/.test(f) || f === path.join(ROOT, 'app', 'DeepJS.apk'), f);
        if (/\.(js|json|html|css|md|yml|sql)$/.test(f) && f !== __filename) assert.ok(!/-----BEGIN [A-Z ]*PRIVATE|gh[pousr]_[A-Za-z0-9]{30}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|sb_secret_\w|service_role/.test(fs.readFileSync(f, 'utf8')), f);
      }
    }],
    ['14 Game: all levels work, empty answers lose, and a real win is saved', async () => {
      const r = await page.evaluate(async () => Promise.all(LEVELS.map(async l => [l.id, (await runCode(l, l.a)).win, (await runCode(l, l.s)).win])));
      assert.equal(r.length, 114); assert.equal(new Set(r.map(x => x[0])).size, r.length); assert.deepEqual(r.filter(x => !x[1] || x[2]), []);
      const [id, answer] = await page.evaluate(() => [LEVELS[0].id, LEVELS[0].a]);
      await open('#' + id); await page.fill('#src', answer); await page.click('#run'); await page.waitForSelector('.win', { timeout: 15000 });
      await open(); assert.equal(await page.locator('a.done').count(), 1);
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.meter i')).width !== '0px' && getComputedStyle(document.querySelector('.zone')).getPropertyValue('--z') !== ''), true);
      if (process.env.SHOTS) { await page.screenshot({ path: process.env.SHOTS + '/map.png', fullPage: false }); await page.locator('.zone').first().screenshot({ path: process.env.SHOTS + '/zone.png' }); await page.locator('#progress').screenshot({ path: process.env.SHOTS + '/progress.png' }); }
    }],
    ['15 Files: tabs keep each file, and errors name the right file and line', async () => {
      await page.evaluate(() => { const l = LEVELS.find(x => x.id === 'proj-app'), S = { done: {} }; for (const x of l.zone.levels) if (x !== l) S.done[x.id] = 3; localStorage.setItem('deepjs1', JSON.stringify(S)); });
      await open('#proj-app');
      const tab = n => page.click(`#tabs button:nth-child(${n})`), l = await page.evaluate(() => { const l = LEVELS.find(x => x.id === 'proj-app'); return cutFiles(l.f, l.a); });
      const run = async () => { await page.click('#run'); await page.waitForFunction(() => !document.querySelector('#run').disabled && document.querySelector('#out').innerHTML, null, { timeout: 15000 }); return page.evaluate(() => document.querySelector('#out').innerText); };
      await tab(2); await page.fill('#src', 'export const showFish = 1;\nboom();\n'); await tab(1);
      assert.match(await run(), /Line 2 of page\.js/); assert.equal(await page.getAttribute('#tabs button:nth-child(2)', 'aria-pressed'), 'true');
      await page.fill('#src', 'export function showFish( {\n'); assert.match(await run(), /of page\.js/);
      await page.fill('#src', l[1].replace('export ', '')); assert.match(await run(), /page\.js does not export "showFish"/);
      await tab(2); await page.fill('#src', l[1]); await tab(3); await page.fill('#src', l[2]);
      await open('#proj-app'); await tab(3); assert.equal(await page.inputValue('#src'), l[2]);
      await run(); await page.waitForSelector('.win a[href="project/guide.html"]', { timeout: 8000 });
      if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/project.png', fullPage: true });
    }],
    ['16 Real project: it is the answer of the last level, it works, and it says sorry when loading fails', async () => {
      const want = await page.evaluate(() => { const l = LEVELS.find(x => x.id === 'proj-app'); return cutFiles(l.f, l.a); });
      assert.deepEqual(['data.js', 'page.js', 'main.js'].map(f => read('project/' + f)), want);
      errors.length = 0;
      await page.goto(game + 'project/index.html'); await page.getByText('5 fish found').waitFor();
      await page.fill('#word', 'eel'); await page.click('#go'); assert.deepEqual(await page.locator('li').allInnerTexts(), ['Gulper eel, 1500 m']);
      await page.goto(game + 'project/guide.html'); await page.waitForFunction(() => document.querySelectorAll('#files pre').length === 6 && document.querySelectorAll('#files pre')[5].textContent);
      assert.equal(await page.locator('#files pre').nth(4).textContent(), want[2]); assert.deepEqual(errors, []);
      if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/guide.png', fullPage: true });
      await page.route('**/fish.json', r => r.fulfill({ status: 500 })); await page.goto(game + 'project/index.html'); await page.getByText('Sorry, the fish did not load.').waitFor(); await page.unroute('**/fish.json');
    }],
    ['17 Phone apps: the right offer for each device, once, and never inside the app', async () => {
      const UA = { android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' };
      const visit = async (kind, first) => { const c = await browser.newContext({ userAgent: UA[kind], viewport: { width: 393, height: 780 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', acceptDownloads: true }); if (first) await c.addInitScript(first); const p = await c.newPage(); await p.goto(game); await p.waitForSelector('.hero'); return p; };
      const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
      // A computer gets no question, only the two buttons.
      await page.evaluate(() => localStorage.clear()); await open(); assert.equal(await page.locator('.get').isVisible(), false);
      if (process.env.SHOTS) { await page.setViewportSize({ width: 1280, height: 800 }); await shot(page, 'desktop'); }
      await page.click('.apps [data-app=iphone]'); await page.getByText('Add to Home Screen', { exact: true }).waitFor(); assert.match(await page.locator('.get').innerText(), /on your iPhone/);
      await page.click('.get [data-app=close]'); assert.equal(await page.evaluate(() => document.activeElement.dataset.app), 'iphone');
      const [pc] = await Promise.all([page.waitForEvent('download'), page.click('.apps [data-app=android]')]); assert.equal(pc.suggestedFilename(), 'DeepJS.apk');
      await page.getByText('Install the app').waitFor(); await shot(page, 'desktop-android'); await page.evaluate(() => localStorage.clear());
      const a = await visit('android'); await shot(a, 'android-ask');
      const [file] = await Promise.all([a.waitForEvent('download'), a.click('.get .go')]);
      assert.deepEqual(fs.readFileSync(await file.path()), fs.readFileSync(path.join(ROOT, 'app/DeepJS.apk')));
      await a.getByText('Install the app').waitFor(); await shot(a, 'android-how');
      await a.click('.get [data-app=close]'); assert.equal(await a.locator('.get').isVisible(), false);
      await a.reload(); await a.waitForSelector('.hero'); assert.equal(await a.locator('.get').isVisible(), false);
      await shot(a, 'android-map'); await Promise.all([a.waitForEvent('download'), a.click('.apps [data-app=android]')]); await a.getByText('Install the app').waitFor(); await a.context().close();
      const i = await visit('iphone'); await shot(i, 'iphone-ask'); assert.equal(await i.locator('.get a').count(), 0);
      await i.click('.get .go'); await i.getByText('Add to Home Screen', { exact: true }).waitFor(); await shot(i, 'iphone-how'); await i.context().close();
      const inside = await visit('iphone', () => Object.defineProperty(navigator, 'standalone', { value: true }));
      assert.equal(await inside.locator('.get, .apps').count(), 0); await inside.context().close();
      assert.ok(Number.isInteger(JSON.parse(read('app/version.json')).versionCode));
      const list = require('./app-files.js'); assert.equal(list.saved(), list.text, 'The game changed. Run npm run app-files, so that the Android app gets the change.');
    }],
    ['18 Offline: the whole game opens without internet, and changes arrive with it', async () => {
      const list = read('sw.js').match(/FILES = \[([\s\S]*?)\]/)[1].match(/'[^']+'/g).map(f => f.slice(1, -1));
      const need = files().map(f => path.relative(ROOT, f)).filter(f => /\.(html|js|css|json|png|woff2|webmanifest)$/.test(f) && f !== 'sw.js' && !/^(app|tests|stats)\//.test(f) && !/^(js|css)\/stats\./.test(f));
      assert.deepEqual(list.filter(f => f !== './').sort(), need.sort());
      const c = await browser.newContext(), p = await c.newPage(); await p.goto(game); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForSelector('.hero');
      assert.equal(await p.evaluate(async () => !!navigator.serviceWorker.controller && (await caches.open('deepjs').then(c => c.keys())).some(r => r.url.includes('/app/'))), false);
      down = true;
      await p.goto(game); await p.waitForSelector('.hero'); await p.goto(game + 'project/guide.html'); await p.waitForFunction(() => document.querySelectorAll('#files pre').length === 6);
      await p.goto(game + '#free'); await p.fill('#src', 'console.log(6 * 7)'); await p.click('#run'); await p.getByText('42', { exact: true }).waitFor();
      down = false; changed = 'Changed title';
      await p.goto('about:blank'); await p.goto(game); await p.waitForFunction(() => document.querySelector('.hero h1')?.textContent === 'Changed title'); changed = ''; await c.close();
    }],
    ['19 Back to top: the button appears after scrolling down and goes back up, also with the keyboard', async () => {
      for (const viewport of [{ width: 393, height: 780 }, { width: 1280, height: 800 }]) {
        const c = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await c.newPage(), up = p.locator('#up');
        await p.goto(game); await p.waitForSelector('.hero'); assert.equal(await up.isVisible(), false);
        // The text in index.html, shown while the scripts load, is the same as on the finished map.
        for (const e of ['h1', 'p']) assert.equal(read('index.html').match(new RegExp(`<header class="boot">.*?<${e}>(.*?)</${e}>`))[1], await p.locator(`.hero ${e}`).textContent());
        for (const go of [() => up.click(), () => up.press('Enter')]) {
          await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await up.waitFor();
          await p.click('#wipe', { trial: true }); // the button does not cover the last button of the page
          await go(); await p.waitForFunction(() => scrollY === 0); await up.waitFor({ state: 'hidden' });
          assert.equal(await p.evaluate(() => document.activeElement.className), 'btn go');
        }
        await c.close();
      }
    }],
    ['20 Keyboard: a new page starts at its title, and Escape then Tab leaves the editor', async () => {
      const at = () => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
      await open(); await page.press('.path a[href]', 'Enter'); await page.waitForSelector('.level'); assert.equal(await at(), 'H1');
      assert.match(await page.locator('#' + await page.getAttribute('#src', 'aria-describedby')).textContent(), /Escape, then Tab/);
      await page.focus('#src'); await page.keyboard.press('Escape'); await page.keyboard.press('Tab'); assert.equal(await at(), 'run');
      await page.press('.bar a', 'Enter'); await page.waitForSelector('.hero'); assert.equal(await at(), 'H1');
    }],
    ['21 Map: only the zone with the next level starts open, and the progress bars lead to each part', async () => {
      const opened = () => page.evaluate(() => [...document.querySelectorAll('.zone')].flatMap((z, i) => z.querySelector('details').open ? [i] : []));
      await open(); assert.deepEqual(await opened(), [0]);
      await page.evaluate(() => localStorage.setItem('deepjs1', JSON.stringify({ done: Object.fromEntries(ZONES[0].levels.map(l => [l.id, 3])) }))); await open(); assert.deepEqual(await opened(), [1]);
      await page.press('.zone summary', 'Enter'); assert.deepEqual(await opened(), [0, 1]); assert.equal(await page.locator('.path a.done').first().isVisible(), true);
      await page.press('[data-stage=Advanced]', 'Enter'); assert.equal(await page.evaluate(() => document.activeElement.id), 'stage-Advanced');
      await page.evaluate(() => localStorage.clear());
    }],
    ['22 Counting: totals only, once, never for copies of the game, and never for devices that said no', async () => {
      const LIVE = 'https://elsayed-mohamed95.github.io/deep-js/', sent = []; let broken = false;
      const names = await page.evaluate(() => LEVELS.map(l => l.id)), sql = read('stats/setup.sql');
      for (const n of names) assert.ok(sql.includes(`'${n}'`), `Add the level ${n} to stats/setup.sql and run that file again in Supabase`);
      const live = async (init, server = true) => {
        const c = await browser.newContext({ serviceWorkers: 'block' }), p = await c.newPage();
        await c.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }));
        await c.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: navigator.userAgent.replace('Headless', '') }));
        if (init) await c.addInitScript(init);
        // The real address, answered from the local files. Nothing reaches the real server.
        await c.route('**/*', q => {
          const u = q.request().url();
          if (u.startsWith(SERVER.url)) { sent.push(q.request()); return broken ? q.abort() : q.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }); }
          const f = served.get('/' + u.split(/[?#]/)[0].replace(LIVE, '')) || served.get('/index.html');
          return q.fulfill({ contentType: TYPES[path.extname(f)], body: f.endsWith('count.js') && !server ? read('js/count.js').replace(/key: '[^']*'/, "key: ''") : fs.readFileSync(f) });
        });
        await p.goto(LIVE); await p.waitForSelector('.hero'); return p;
      };
      const posts = () => sent.filter(r => r.method() === 'POST').map(r => r.postDataJSON()), all = () => posts().flatMap(b => b.names).sort();
      const wait = async (p, n) => { for (let i = 0; i < 60 && all().length < n; i++) await p.waitForTimeout(100); await p.waitForTimeout(200); };
      const solve = async p => { const [id, a] = await p.evaluate(() => [LEVELS[0].id, LEVELS[0].a]); await p.evaluate(id => { location.hash = id; }, id); await p.fill('#src', a); await p.click('#run'); await p.waitForSelector('.win'); };

      let p = await live(); await wait(p, 3); assert.deepEqual(all(), ['device:computer', 'visit', 'visitor']);
      await solve(p); await wait(p, 7); assert.deepEqual(all(), ['device:computer', 'play', 'player', 'solve:commands', 'start:commands', 'visit', 'visitor']);
      for (const b of posts()) assert.deepEqual(Object.keys(b), ['names']); // nothing else is in the message
      for (const r of sent) assert.ok(!r.headers().cookie && !r.headers().referer);
      await p.click('#run'); await p.waitForSelector('.win'); await p.reload(); await p.waitForTimeout(4500); assert.equal(all().length, 7); // the same things are not sent twice
      // A device that switched counting off, when the game had a button for it, stays uncounted.
      await p.evaluate(() => { const o = JSON.parse(localStorage['deepjs-count']); o.off = true; localStorage['deepjs-count'] = JSON.stringify(o); }); await p.evaluate(() => { count.ran('arguments', true, true); }); await p.waitForTimeout(300); assert.equal(all().length, 7); await p.context().close();

      // Without internet the counts wait, and go later. Someone who played before is counted with the solved levels.
      sent.length = 0; broken = true; p = await live(() => { if (!localStorage.deepjs1) localStorage.deepjs1 = JSON.stringify({ done: { commands: 3 } }); });
      await wait(p, 6); broken = false; sent.length = 0; await p.evaluate(() => count.ran('arguments', true, true)); await wait(p, 10);
      assert.deepEqual(all(), ['answer:arguments', 'device:computer', 'play', 'player', 'solve:arguments', 'solve:commands', 'start:arguments', 'start:commands', 'visit', 'visitor']); await p.context().close();

      sent.length = 0;
      p = await live(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true })); await solve(p); await p.waitForTimeout(4500); assert.equal(sent.length, 0); await p.context().close();
      p = await live(null, false); await solve(p); await p.waitForTimeout(4500); assert.equal(sent.length, 0); await p.context().close();
      assert.deepEqual(asked.filter(u => u.includes('supabase')), []); // the copy that all other sections used never sent anything
    }],
    ['23 Private page: no numbers without the owner, and the password is never saved', async () => {
      const html = read('stats/index.html'), csp = html.match(/Security-Policy" content="([^"]*)"/)[1], can = ['/auth/v1/token', '/rest/v1/rpc/read_report'].map(f => SERVER.url + f).join(' ');
      assert.ok(csp.includes("default-src 'none'") && csp.includes(`connect-src ${can};`) && !/unsafe|\*|https?:/.test(csp.replace(can, '')), csp);
      assert.match(html, /noindex/); assert.ok(!/stats\//.test(read('index.html') + read('js/app.js')));
      // The page opens in Arabic. English is there for someone who chose it.
      const texts = [...read('js/stats.js').matchAll(/\bsay\('([^']*)'/g)].map(m => m[1]), known = read('js/stats.ar.js');
      assert.ok(texts.length > 40); assert.deepEqual(texts.filter(t => !known.includes(`'${t}': '`)), []);
      for (const [viewport, lang] of [[{ width: 1280, height: 900 }, 'ar'], [{ width: 393, height: 780 }, 'ar'], [{ width: 1280, height: 900 }, 'en'], [{ width: 393, height: 780 }, 'en']]) {
        const c = await browser.newContext({ viewport, serviceWorkers: 'block' }), p = await c.newPage(), wrong = [];
        p.on('pageerror', e => wrong.push(e.message)); p.on('console', m => { if (/Security Policy/.test(m.text())) wrong.push(m.text()); });
        const days = Array.from({ length: 40 }, (_, i) => ({ day: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), visits: 20 + i * 7 % 23, players: 8 + i * 5 % 11, solved: 40 + i }));
        const totals = await page.evaluate(() => { const t = { visitor: 900, player: 400, 'device:computer': 500, 'device:android': 300, 'device:iphone': 100 }; LEVELS.forEach((l, n) => { t['start:' + l.id] = Math.round(400 * .97 ** n); t['solve:' + l.id] = Math.round(400 * .97 ** (n + 1)) - (n % 9 === 5 ? 6 : 0); t['answer:' + l.id] = n % 7; }); return t; });
        let status = 403; const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}-${lang}-${viewport.width}.png`, fullPage: true }); };
        const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type' };
        await c.route(SERVER.url + '/**', q => {
          const r = q.request(); if (r.method() === 'OPTIONS') return q.fulfill({ status: 200, headers: cors });
          if (r.url().includes('/auth/')) { const ok = r.postDataJSON().password === 'right'; return q.fulfill({ status: ok ? 200 : 400, headers: cors, json: ok ? { access_token: 'TOKEN' } : {} }); }
          assert.equal(r.headers().authorization, 'Bearer TOKEN'); return q.fulfill({ status, headers: cors, json: status === 200 ? { today: days.at(-1).day, totals, days } : {} });
        });
        await p.goto(game + 'stats/index.html'); await p.waitForFunction(() => document.querySelector('#lang').textContent); assert.equal(await p.evaluate(() => document.documentElement.dir), 'rtl'); await shot(p, 'sign-in');
        if (lang === 'en') { await p.click('#lang'); await p.waitForFunction(() => document.documentElement.dir === 'ltr' && document.querySelector('#lang').textContent); assert.equal(await p.locator('h1').innerText(), 'Deep JS numbers'); }
        assert.equal(await p.locator('.tile').count(), 0);
        const go = async word => { await p.fill('#email', 'me@example.com'); await p.fill('#password', word); await p.click('#signin button'); };
        await p.fill('#password', 'x'); await p.check('#peek'); assert.equal(await p.getAttribute('#password', 'type'), 'text'); await p.uncheck('#peek'); assert.equal(await p.getAttribute('#password', 'type'), 'password');
        await go('wrong'); await p.getByText(lang === 'ar' ? 'البريد الإلكتروني أو كلمة المرور خطأ.' : 'The email or password is wrong.').waitFor();
        await go('right'); await p.getByText(lang === 'ar' ? 'ليس صاحب الإحصائيات' : 'not the owner').waitFor(); assert.equal(await p.locator('.tile').count(), 0); status = 200;
        await go('right'); await p.waitForSelector('.tile'); assert.match(await p.locator('.tile').first().innerText(), /900/);
        // In Arabic, no English words are left, except names and code.
        if (lang === 'ar') assert.deepEqual([...new Set((await p.evaluate(() => document.querySelector('#stats').innerText)).match(/[A-Za-z]{4,}/g))].filter(w => !['Deep', 'JavaScript'].includes(w)), []);
        assert.equal(await p.locator('.cols-day').first().locator('span').count(), 30); await p.click('[data-days="7"]'); assert.equal(await p.locator('.cols-day').first().locator('span').count(), 7); await p.click('[data-days="30"]');
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.ok(!/TOKEN|right|me@/.test(await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))));
        await shot(p, 'numbers');
        await p.click('#leave'); await p.waitForSelector('#signin'); assert.equal(await p.locator('.tile').count(), 0); assert.deepEqual(wrong, []); await c.close();
      }
    }],
    ['24 Arabic: every text is translated, all levels still work, and the button changes the language', async () => {
      const visit = async (locale, viewport = { width: 393, height: 780 }) => { const c = await browser.newContext({ locale, viewport, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await c.newPage(), wrong = []; p.on('pageerror', e => wrong.push(e.message)); p.on('console', m => { if (m.type() === 'error') wrong.push(m.text()); }); await p.goto(game); await p.waitForSelector('.hero nav'); return [p, wrong]; };
      const at = p => p.evaluate(() => [document.documentElement.lang, document.documentElement.dir, document.querySelector('h1').textContent]);
      const [p, wrong] = await visit('ar-EG'); assert.deepEqual(await at(p), ['ar', 'rtl', 'اغطس في JavaScript']);
      // English players do not download the Arabic lessons or fonts.
      const [en] = await visit('en-US'); assert.deepEqual(await at(en), ['en', 'ltr', 'Dive into JavaScript']);
      assert.deepEqual(await en.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(n => /arabic/.test(n))), []);
      // Every text of the screens and every message of the code runner.
      const texts = ['app', 'install', 'runner'].flatMap(f => [...read(`js/${f}.js`).matchAll(/\bsay\('([^']*)'/g)].map(m => m[1])), thrown = [...read('js/runner.js').matchAll(/(?:new Error\(|msg: (?:inside \? msg : )?)(['`"])(.+?)\1/g)].map(m => { let i = 0; return m[2].replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, () => `{${i++}}`); });
      assert.ok(texts.length > 90 && thrown.length > 10); assert.deepEqual(await p.evaluate(([a, b]) => [a.filter(t => !ARABIC.ui[t] && !HELLO[t]), b.filter(t => !ARABIC.errors[t])], [texts, thrown]), [[], []]);
      // The code inside the lessons, the number of checks and everything that is not a word stay the same.
      const grab = q => q.evaluate(() => LEVELS.map(l => ({ id: l.id, words: [l.t, l.l, l.q, l.h, ...l.c.flatMap(k => Array.isArray(k) ? k[2] ? [k[2]] : [] : [k.t])], code: ['l', 'q', 'h'].map(k => (l[k].match(/<code>.*?<\/code>/g) || []).sort()), rest: JSON.stringify([l.a, l.g, l.d, l.f, l.b, l.c.map(k => Array.isArray(k) ? k.slice(0, 2) : k.m), l.s.replace(/\/\/ .*/g, '')]) })));
      const E = await grab(en), A = await grab(p), ids = await p.evaluate(() => Object.keys(ARABIC.levels)); assert.deepEqual(ids, E.map(l => l.id)); assert.equal(await p.evaluate(() => ARABIC.zones.length === ZONES.length && ZONES.every(z => /[\u0600-\u06ff]/.test(z.name + z.topic + z.foe + z.about))), true);
      A.forEach((l, i) => { assert.equal(l.rest, E[i].rest, l.id); assert.equal(l.words.length, E[i].words.length, l.id); for (const w of l.words) assert.match(String(w), /[\u0600-\u06ff]/, l.id); E[i].code.forEach((list, k) => { const left = [...l.code[k]]; for (const c of list) { const n = left.indexOf(c); assert.ok(n >= 0, `${l.id} needs ${c}`); left.splice(n, 1); } }); });
      const r = await p.evaluate(async () => Promise.all(LEVELS.map(async l => [l.id, (await runCode(l, l.a)).win, (await runCode(l, l.s)).win]))); assert.deepEqual(r.filter(x => !x[1] || x[2]), []);
      // Every level fits a phone, with the code from left to right.
      await p.evaluate(() => localStorage.setItem('deepjs1', JSON.stringify({ done: Object.fromEntries(LEVELS.map(l => [l.id, 3])) }))); await p.reload(); await p.waitForSelector('.hero nav');
      for (const id of [...ids, 'free']) { await p.evaluate(id => { location.hash = id; }, id); await p.waitForFunction(id => document.querySelector('.level') && document.title.startsWith(id === 'free' ? say('Open water') : LEVELS.find(l => l.id === id).t), id); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && getComputedStyle(document.querySelector('#src')).direction === 'ltr'), id); }
      await p.evaluate(() => { location.hash = 'commands'; }); await p.fill('#src', 'sub.down();'); await p.click('#run'); await p.waitForSelector('.err'); assert.match(await p.locator('.err').innerText(), /السطر 1:.*اصطدمت الغواصة بصخرة/);
      // The button keeps the level, the code and the choice.
      await p.click('[data-lang=en]'); await p.waitForFunction(() => document.documentElement.lang === 'en' && document.querySelector('.level')); assert.deepEqual(await at(p), ['en', 'ltr', 'First commands']); assert.equal(await p.inputValue('#src'), 'sub.down();');
      await p.goto(game); await p.waitForSelector('.hero nav'); await p.click('[data-lang=ar]'); await p.waitForFunction(() => document.documentElement.lang === 'ar' && document.querySelector('.hero nav'));
      await p.goto(game + 'project/guide-ar.html'); await p.waitForFunction(() => document.querySelectorAll('#files pre').length === 6 && document.querySelectorAll('#files pre')[5].textContent); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(wrong, []);
      // Without the Arabic file, the game still opens, in English.
      await p.route('**/arabic.js', q => q.abort()); await p.goto(game); await p.waitForSelector('.hero nav'); assert.deepEqual(await at(p), ['en', 'ltr', 'Dive into JavaScript']);
      await p.context().close(); await en.context().close();
    }],
  ];
  let bad = 0;
  for (const [name, check] of sections) {
    try { await check(); console.log('PASS', name); } catch (e) { console.log('FAIL', name, '\n', e.message, '\nStopped here. Fix this before the next section.'); bad = 1; break; }
  }
  await browser.close(); process.exit(bad);
})();
