// The rehearsal and the speaker's phone:  node test/rehearsalphone.cjs   (BASE, ADMIN_KEY as in e2e.cjs; SHOTS=<dir> keeps screenshots)
//   the console opened on the draft shows a calm rehearsal band and a neutral readiness list; its phone QR carries the organisation's
//   address and ?draft, so the clicker joins the rehearsal's room and never the live one; the clicker shows and feels a lost network.
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8790', AK = process.env.ADMIN_KEY || 'dev', SH = process.env.SHOTS || '';
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) process.exitCode = 1; };
const adm = (p, m = 'GET', b) => fetch(B + '/api/admin/' + p, { method: m, headers: { 'x-admin-key': AK, 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
let org, b;
(async () => {
  const t = Date.now(); org = await (await adm('org', 'POST', { name: 'بروفة الجوال', slug: 'rp' + t, email: `rp${t}@t.test`, kind: 'ceremony' })).json();
  const sid = ((await fetch(B + org.join, { redirect: 'manual' })).headers.get('set-cookie') || '').split(';')[0], H = { cookie: sid, 'x-org-slug': org.slug };
  const api = (p, m = 'GET', bd, h = H) => fetch(B + p, { method: m, headers: { ...h, 'content-type': 'application/json' }, body: bd ? JSON.stringify(bd) : undefined }).then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
  const ev = (await api('/api/events')).events[0], cur = await api(`/api/events/${ev.id}`);
  const doc = { ...cur.doc, name: 'ملتقى البروفة', media: {}, cues: [{ id: 'c1', type: 'title', title: 'الأولى', text: 'الفقرة الأولى', moderator: [] }, { id: 'c2', type: 'title', title: 'الثانية', text: 'الفقرة الثانية', moderator: [] }] };
  ok((await api(`/api/events/${ev.id}`, 'PUT', doc)).status === 200 && (await api(`/api/events/${ev.id}/publish`, 'POST', { live: true })).version >= 1, 'an event of two cues, approved');
  b = await chromium.launch(); const errs = [], ctx = await b.newContext({ viewport: { width: 1360, height: 860 } }); await ctx.addCookies([{ name: sid.split('=')[0], value: sid.split('=').slice(1).join('='), url: B }]);
  const C = await ctx.newPage(); C.on('pageerror', e => errs.push('console: ' + e.message)); await C.goto(`${B}/run/console.html?e=${ev.id}&draft&mute`); await C.waitForSelector('#rdL .rd');
  const r = await C.evaluate(() => ({ reh: document.body.classList.contains('reh'), band: getComputedStyle(document.querySelector('#rehBar')).display, txt: document.querySelector('#rehBar').textContent, x: [...document.querySelectorAll('#rdL i')].map(i => i.textContent).join(''), lost: document.querySelector('#lostBar').classList.contains('on') }));
  ok(r.reh && r.band !== 'none' && /لا يراها الجمهور/.test(r.txt), 'the console on the draft shows the rehearsal band');
  ok(!r.x.includes('✕') && !r.lost, 'the readiness list is neutral and the hall alarm stays quiet in a rehearsal: ' + r.x);
  if (SH) await C.screenshot({ path: SH + '/console_reh.png', fullPage: true });
  await C.click('[data-qr="clicker"]'); await C.waitForSelector('#qrBox code'); const u = await C.textContent('#qrBox code');
  ok(u.includes(`/${org.slug}/go/`) && u.endsWith('?draft'), 'the phone QR carries the organisation\'s address and the rehearsal mark: ' + u.replace(/\.[a-z0-9]+\?/, '.…?'));
  if (SH) await (await C.$('#phones')).screenshot({ path: SH + '/console_qr.png' });
  const g = await fetch(u.replace(/^https?:\/\/[^/]+/, B), { redirect: 'manual' }); ok(g.status === 302 && /clicker\.html\?e=e_[a-z0-9]+&draft$/.test(g.headers.get('location') || ''), 'the link opens the clicker on the rehearsal');
  const bad = await fetch(u.replace(/^https?:\/\/[^/]+/, B).replace('/' + org.slug + '/', '/someone-else/'), { redirect: 'manual' }); ok(bad.status === 410, 'another organisation\'s address in front of the token is refused');
  // a stage link asking for the draft is refused, never sent to the live room
  const sL = (await api(`/api/events/${ev.id}/links`, 'POST', { role: 'stage', label: 'stage' })).url, sc = ((await fetch(B + sL, { redirect: 'manual' })).headers.get('set-cookie') || '').split(';')[0];
  ok((await api(`/api/run/${ev.id}/config?draft`, 'GET', null, { cookie: sc })).status === 403, 'a hall screen asking for the rehearsal is refused');
  // the phone, from the QR, in a context of its own (no member cookie); its network can be cut from the test
  const pc = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), P = await pc.newPage(); P.on('pageerror', e => errs.push('clicker: ' + e.message));
  await P.addInitScript(() => { const W = window.WebSocket, all = []; window.__cut = false; window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true; }; window.WebSocket = function (u, x) { const w = new W(u, x); all.push(w); if (window.__cut) setTimeout(() => w.close(), 0); return w; }; window.WebSocket.prototype = W.prototype; Object.assign(window.WebSocket, { OPEN: 1, CLOSED: 3, CONNECTING: 0, CLOSING: 2 }); window.__cutNet = on => { window.__cut = on; if (on) all.forEach(w => { try { w.close(); } catch {} }); }; });
  await P.goto(u.replace(/^https?:\/\/[^/]+/, B)); await P.waitForSelector('#t', { state: 'attached' }); let st = {}; for (let k = 0; k < 20 && !(st.peers && st.peers.clicker); k++) { await P.waitForTimeout(500); st = await api(`/api/run/${ev.id}/state?draft`); }
  const live = await api(`/api/run/${ev.id}/state`); ok(st.peers && st.peers.clicker === 1 && !(live.peers || {}).clicker, 'the clicker joined the rehearsal\'s room, and the live room has no clicker');
  await P.evaluate(() => window.__cutNet(true)); const off = await P.waitForFunction(() => document.body.classList.contains('off') && document.querySelector('#net').classList.contains('on'), null, { timeout: 30000 }).then(() => true, () => false);
  const a = await P.evaluate(() => ({ dis: [...document.querySelectorAll('.nav button')].every(b => b.getAttribute('aria-disabled') === 'true'), live: document.querySelector('#net').getAttribute('aria-live') }));
  ok(off && a.dis && a.live === 'assertive', 'offline: a band read aloud, and the buttons look and read as disabled');
  if (SH) await P.screenshot({ path: SH + '/clicker_off.png' });
  await P.keyboard.press('PageDown'); const v = await P.evaluate(() => window.__vib); ok(v.length === 1 && Array.isArray(v[0]), 'a press refused while offline is felt as a short double vibration');
  await P.evaluate(() => window.__cutNet(false)); const back = await P.waitForFunction(() => !document.body.classList.contains('off') && !document.querySelector('#net').classList.contains('on'), null, { timeout: 30000 }).then(() => true, () => false);
  ok(back && /عاد الاتصال/.test(await P.textContent('#back')), 'the network back: the clicker returns to normal by itself');
  if (SH) await P.screenshot({ path: SH + '/clicker_on.png' });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
})().catch(e => { console.log('✗ ' + (e.stack || e)); process.exitCode = 1; }).finally(async () => {
  if (b) await b.close(); if (org && org.org) await adm('org', 'DELETE', { id: org.org, confirm: org.slug });   // nothing is left on the server it ran against
});
