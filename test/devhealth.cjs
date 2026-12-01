// The board's health alerts: a station whose battery is low and off the charger, or whose browser storage is nearly full, is named
// on the board. The screen's battery and storage are faked in the page. Against a local server (npm run db && npm run dev).
//   node test/devhealth.cjs
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8790', AK = process.env.ADMIN_KEY || 'dev';
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) process.exitCode = 1; };
const MADE = [], adm = (method, body) => fetch(B + '/api/admin/org', { method, headers: { 'x-admin-key': AK, 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).then(j => { if (method === 'POST' && j && j.org) MADE.push(j); return j; });
// every organisation this test made is deleted at the end, passed or failed, so nothing is left on the server it ran against
const tidy = async () => { for (const o of MADE.splice(0)) await adm('DELETE', { id: o.org, confirm: o.slug }).catch(() => {}); };
(async () => { const b = await chromium.launch(), errs = [];
  // two organisations, each with a published stations event
  const make = async name => { const o = await adm('POST', { name, slug: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), email: `p${Date.now()}${Math.random().toString(36).slice(2, 5)}@t.test` }), c = await b.newContext(), p = await c.newPage(); await p.goto(B + o.join); await p.waitForSelector('#new');
    const api = (path, body, method = 'POST', type = 'application/json') => p.evaluate(async ([path, body, method, type]) => { const r = await fetch(path, { method, headers: { 'x-org-slug': location.pathname.slice(1), 'content-type': type }, body: body == null ? undefined : type === 'application/json' ? JSON.stringify(body) : Uint8Array.from(atob(body), c => c.charCodeAt(0)) }); return { status: r.status, ...(await r.json()) }; }, [path, body, method, type]);
    const pg = await b.newPage(); await pg.setContent('<body style="margin:0"><section style="height:100vh;font:80px sans-serif">1</section></body>'); const pdf = await pg.pdf({ width: '1600px', height: '1000px' }); await pg.close();
    const { id: ev } = await api('/api/events', { name: 'معرض ' + name, mode: 'stations' }), up = await api(`/api/events/${ev}/media?kind=pdf&name=b.pdf`, pdf.toString('base64'), 'PUT', 'application/pdf'), cur = await api(`/api/events/${ev}`, null, 'GET');
    await p.evaluate(async ([ev, doc]) => fetch('/api/events/' + ev, { method: 'PUT', headers: { 'x-org-slug': location.pathname.slice(1), 'content-type': 'application/json', 'x-force': '1' }, body: JSON.stringify(doc) }), [ev, { ...cur.doc, media: { m: { kind: 'pdf', name: 'ك', src: up.src, count: 1 } }, stations: [{ id: 's1', name: 'الأولى', media: 'm', idle: 0 }] }]);
    await api(`/api/events/${ev}/publish`); return { o, p, api, ev }; };
  const A = await make('الصحة');
  const c = await b.newContext(); await c.addInitScript(() => { navigator.getBattery = async () => ({ level: .12, charging: false }); navigator.storage.estimate = async () => ({ usage: 95, quota: 100 }); });
  const s = await c.newPage(); s.on('pageerror', e => errs.push(e.message)); await s.goto(`${B}/${A.o.slug}/screen`); await s.waitForFunction(() => /^\d{6}$/.test(document.querySelector('#code').textContent), null, { timeout: 15000 });
  await A.api(`/api/run/${A.ev}/pair`, { code: await s.textContent('#code'), station: 's1' }); await s.waitForURL(/\/run\/station/, { timeout: 15000 });
  const bd = await A.p.context().newPage(); bd.on('pageerror', e => errs.push('board: ' + e.message)); await bd.goto(`${B}/run/stations.html?e=${A.ev}`);
  await bd.waitForFunction(() => /البطارية/.test(document.querySelector('#alerts').textContent), null, { timeout: 20000 }).catch(() => {});
  const t = await bd.textContent('#alerts'); ok(/الأولى: البطارية (12|١٢)[٪%] وليست على الشاحن/.test(t), 'a low battery off the charger is named on the board: ' + t);
  ok(await bd.$('#alerts .al.low') !== null, 'with its own colour');
  const c2 = await b.newContext(); await c2.addInitScript(() => { navigator.getBattery = async () => ({ level: .9, charging: true }); navigator.storage.estimate = async () => ({ usage: 95, quota: 100 }); });
  const s2 = await c2.newPage(); await s2.goto(`${B}/${A.o.slug}/screen`); await s2.waitForFunction(() => /^\d{6}$/.test(document.querySelector('#code').textContent), null, { timeout: 15000 });
  await A.api(`/api/run/${A.ev}/pair`, { code: await s2.textContent('#code'), station: 's1' }); await s.close(); await s2.waitForURL(/\/run\/station/, { timeout: 15000 });
  await bd.waitForFunction(() => /مساحة الحفظ/.test(document.querySelector('#alerts').textContent), null, { timeout: 20000 }).catch(() => {});
  ok(/مساحة الحفظ في المتصفح ممتلئة (95|٩٥)[٪%]/.test(await bd.textContent('#alerts')), 'storage nearly full is named too: ' + await bd.textContent('#alerts'));
  // maintenance: the board puts a station under repair; the screen shows a calm page and counts no visits; the board ends it
  await bd.click('.card[data-s="s1"] [data-m]'); await s2.waitForFunction(() => document.querySelector('#mnt').classList.contains('on'), null, { timeout: 10000 }).catch(() => {});
  ok(await s2.evaluate(() => document.querySelector('#mnt').classList.contains('on') && /قيد التجهيز/.test(document.querySelector('#mnt').textContent)), 'under repair: the screen shows «قيد التجهيز»');
  ok(/إنهاء التجهيز/.test(await bd.textContent('.card[data-s="s1"] [data-m]')) && await bd.$('.card[data-s="s1"] .mt.on') !== null, 'and the board shows it on the card, with the button to end it');
  await s2.mouse.click(300, 300); await s2.waitForTimeout(400); const q = await s2.evaluate(() => Object.keys(localStorage).filter(k => /sess|queue/i.test(k)).map(k => localStorage.getItem(k)).join(''));
  await bd.click('.card[data-s="s1"] [data-m]'); await s2.waitForFunction(() => !document.querySelector('#mnt').classList.contains('on'), null, { timeout: 10000 }).catch(() => {});
  ok(!(await s2.evaluate(() => document.querySelector('#mnt').classList.contains('on'))), 'ended from the board: the station is back for visitors'); ok(!/"ms":/.test(q), 'a touch under repair was not counted as a visit');
  // a whole day with no network: the visit is kept on the screen, and sent when the network returns; the board's readiness says so
  await s2.waitForFunction(() => /من/.test(document.querySelector('#pc')?.textContent || ''), null, { timeout: 20000 }).catch(() => {});   // the book drawn again after the repair (a touch before that starts no visit)
  await s2.context().setOffline(true); await s2.mouse.click(300, 300); await s2.waitForTimeout(700); await s2.evaluate(() => dispatchEvent(new Event('pagehide'))); await s2.waitForTimeout(800);
  const kept = await s2.evaluate(() => Object.keys(localStorage).filter(k => /^q:|visits|sess/i.test(k)).map(k => (JSON.parse(localStorage.getItem(k) || '[]') || []).length).reduce((a, b) => a + b, 0)); ok(kept >= 1, 'no network: the visit is kept on the screen (' + kept + ')');
  await s2.context().setOffline(false); let v = 0; for (let i = 0; i < 30 && !v; i++) { await s2.waitForTimeout(1000); v = (await A.api(`/api/events/${A.ev}/visits`, null, 'GET')).total || 0; } ok(v >= 1, 'the network back: it reaches the server by itself (' + v + ')');
  await bd.click('#rdy'); await bd.waitForSelector('#rmT table'); ok(/الزيارات أُرسلت/.test(await bd.textContent('#rmT')), 'the readiness check has a column for visits still waiting on a screen');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : '')); await b.close(); await tidy();
})().catch(async e => { console.log('✗ ' + (e.stack || e)); await tidy(); process.exit(1); });
