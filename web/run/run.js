// What every screen of a running event shares: the event document, the live state from the event's room, the server clock.
import { identityNow, shown, slidesOf, pausable, reduce } from '../engine/state.js';
import { cueOf, launchTimes, launchStyle, handsOf, gestureOf, launchOf, fontCss } from '../engine/config.js';
export { identityNow, shown, slidesOf, pausable, cueOf, launchTimes, launchStyle, handsOf, gestureOf };
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export async function connect() {
  const Q = new URLSearchParams(location.search), e = Q.get('e'), draft = Q.has('draft') ? '?draft' : '';
  // ?solo=<cue>: the studio's preview of one moment. The draft is read, nothing is connected, the cue plays from its start
  if (Q.has('solo')) { const cfg = await (await fetch(`/api/run/${e}/config?draft`)).json(); if (!cfg.doc) { document.body.innerHTML = ''; await new Promise(() => {}); } const d = cfg.doc, c = cueOf(d, Q.get('solo')) || d.cues[0], L = launchOf(d), sl = slidesOf(d, c.id), t = Date.now();
    const after = L && d.cues.findIndex(x => x.id === c.id) > d.cues.findIndex(x => x.id === L);
    let state = { cue: c.id, cueAt: t, armed: c.type === 'arm', launchedAt: c.type === 'launch' ? t + 700 : after ? t - 6e5 : null, slide: sl ? Math.max(1, sl.min) : 0, black: false, paused: null, hide: {}, live: true, ver: 1 }; const subs = [], info = () => ({ peers: {}, online: true, hall: {}, hands: { held: 0, need: handsOf(d), allAt: null } });
    return { doc: d, base: cfg.base, role: 'console', draft: true, solo: true, get state() { return state; }, now: () => Date.now(), on: f => { subs.push(f); f(state, info()); }, poke: () => subs.forEach(f => f(state, info())), raw: () => {}, local: () => {}, online: true,
      send: cmd => { if (cmd.type === 'step' && sl) { state = { ...state, slide: Math.max(1, Math.min(sl.max, state.slide + (cmd.d < 0 ? -1 : 1))) }; subs.forEach(f => f(state, info())); } } }; }
  // the event document is kept on this device: a screen reloaded while the network is down still opens
  const K = 'ev:' + e + draft; let cfg, kept = false;   // kept: opened from this device's copy, the network being down
  keepPages();
  try { const r = await fetch(`/api/run/${e}/config${draft}`); cfg = await r.json(); if (!r.ok && cfg.prep && window.prepScreen) { await window.prepScreen(cfg); await new Promise(() => {}); }   // the page waits here; it reloads itself when the day comes
    if (!r.ok) { guide(r.status, cfg.error); throw Object.assign(new Error(cfg.error), { shown: true }); } localStorage.setItem(K, JSON.stringify(cfg)); }
  catch (x) { if (x.shown) throw x; cfg = JSON.parse(localStorage.getItem(K) || 'null'); if (!cfg) { guide(0); throw x; } kept = true; }
  let state = JSON.parse(localStorage.getItem(K + ':s') || 'null'), skew = 0, peers = {}, hall = null, hands = null, online = false, ws, away = null; const subs = [], tell = () => { if (kept) offMark(online); if (!state) return; localStorage.setItem(K + ':s', JSON.stringify(state)); subs.forEach(f => f(state, { peers, online, hall, hands })); };
  // a tap made in the moment before the connection opens is not lost: it waits (five seconds at most) and goes out first
  const wait = [], out = o => { const t = JSON.stringify(o); if (ws.readyState === 1) ws.send(t); else { wait.push({ t, at: Date.now() }); if (wait.length > 20) wait.shift(); } };
  let reopenT = 0; const reopen = () => { clearTimeout(reopenT); reopenT = setTimeout(open, 1500); };   // one reconnection at a time, whichever way the old one ended
  const open = () => { clearTimeout(reopenT); const me = ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/run/${e}/ws${draft}`);
    ws.onopen = () => { if (me !== ws) { try { me.close(); } catch {} return; } online = true; seen = Date.now(); for (const w of wait.splice(0)) if (Date.now() - w.at < 5000) ws.send(w.t); if (away) { ws.send(JSON.stringify({ adopt: { state, base: away } })); away = null; } tell(); };
    ws.onmessage = m => { seen = Date.now(); const d = JSON.parse(m.data); if (d.pong) { const rtt = Date.now() - d.pong; lagNow = rtt; if (rtt <= best * 1.3 || Date.now() - bestAt > 60000) { if (rtt < best || Date.now() - bestAt > 60000) { best = rtt; bestAt = Date.now(); } skew = d.now + rtt / 2 - Date.now(); synced = true; } return; }
      if (d.now && !synced) skew = d.now - Date.now(); if (d.snap) { if (window.onSnap) window.onSnap(d.snap); return; } if (d.peers) peers = d.peers; if (d.hall !== undefined) hall = d.hall; if (d.hands !== undefined) hands = d.hands; if (d.reload !== undefined && d.reload !== cfg.version) { window.leaving = true; return location.reload(); } if (d.state && !away) state = d.state; tell(); };
    ws.onclose = async () => { if (me !== ws) return; online = false; tell();
      // closed by the server: is this screen still allowed? A revoked link (or an ended session) blanks the page and stops
      try { const r = await fetch(`/api/run/${e}/config${draft}`); if (r.status === 401) { localStorage.removeItem(K); localStorage.removeItem(K + ':s'); document.documentElement.style.background = '#000'; document.body.innerHTML = '<p style="font:600 20px sans-serif;text-align:center;margin-top:40vh;color:#666">أُلغي رابط هذه الشاشة</p>'; if (localStorage.getItem('screen:go')) { localStorage.removeItem('screen:go'); setTimeout(() => { window.leaving = true; location.replace('/screen'); }, 2500); } document.body.className = ''; subs.length = 0; for (let i = setTimeout(() => {}, 0); i > 0; i--) { clearTimeout(i); clearInterval(i); } return; } } catch {}
      if (me === ws) reopen(); }; };
  // the clock: a question to the room, its answer, half the trip taken off. Three quick ones at the start, then one every four seconds; the answer that came back fastest is the one trusted
  let seen = Date.now(), best = Infinity, bestAt = 0, lagNow = 0, synced = false; const ping = () => { if (ws.readyState === 1) ws.send(JSON.stringify({ ping: Date.now() })); };
  open(); [300, 900, 1700].forEach(t => setTimeout(ping, t)); // a dead network: the socket is left behind at once (on a dead line its close never finishes, so the page would never learn it is offline),
  // the screen counts itself offline within about six seconds, so the hall's own keyboard takes over, and a fresh connection is tried every few seconds
  const drop = () => { const d = ws; d.onopen = d.onmessage = d.onclose = null; try { d.close(); } catch {} if (online) { online = false; tell(); } reopen(); };
  let stuckAt = 0; setInterval(() => { if (ws.readyState === 1) { stuckAt = 0; ping(); if (Date.now() - seen > 6000) drop(); return; }
    if (online) { online = false; tell(); }   // closing, closed or still connecting: this screen is on its own until a socket opens
    if (!stuckAt) stuckAt = Date.now(); if (Date.now() - stuckAt > (ws.readyState === 0 ? 8000 : 3000)) { stuckAt = 0; drop(); } }, 2000);
  return { doc: cfg.doc, base: cfg.base, role: cfg.role, label: cfg.label || '', read: cfg.read || {}, slug: cfg.slug || '', version: cfg.version, draft: !!draft, get lag() { return lagNow; }, get synced() { return synced; }, get state() { return state; }, now: () => Date.now() + skew,
    on: f => { subs.push(f); if (state) f(state, { peers, online, hall, hands }); }, poke: tell, send: cmd => out({ cmd }), raw: o => out(o),
    get online() { return online; },
    // the hall computer alone, network down: its keyboard moves the event by the same rules; the room takes the result back on return
    local: cmd => { if (online || !state) return; if (away === null) away = state.ver; const n = reduce(cfg.doc, state, cmd, Date.now() + skew, true); if (n !== state) { state = n; tell(); } } };
}
// a page with no event behind it: what happened and what to do, in Basserh's identity (the event's own is unknown here)
const GUIDE = { 404: ['لم نجد هذا اللقاء', 'الرابط ناقص أو قديم، أو حُذف اللقاء.'], 401: ['هذه الشاشة تفتح من رابطها', 'لكل شاشة رابط خاص بها، ولم يصل هذا الجهاز رابط صالح.'], 409: ['اللقاء لم يُعتمد بعد', 'تفتح الشاشات بعد اعتماد اللقاء في الاستوديو.'], 410: ['اللقاء لم يُعتمد بعد', 'تفتح الشاشات بعد اعتماد اللقاء في الاستوديو.'], 403: ['هذا الرابط لا يفتح هذه الصفحة', 'الرابط صالح لشاشة أخرى من شاشات اللقاء.'], 0: ['لا اتصال بالشبكة', 'لم يُفتح هذا اللقاء على هذا الجهاز من قبل، فلا نسخة محفوظة منه.'] };
export function guide(code, said) { const [h, p] = GUIDE[code] || ['تعذّر فتح اللقاء', said || 'حدث خطأ أثناء فتح اللقاء.'], de = document.documentElement; de.style.background = '#0B0F11'; document.body.className = ''; document.body.removeAttribute('style');
  document.body.innerHTML = `<div class="dk" style="min-height:100vh;display:grid;place-items:center;padding:24px 16px;box-sizing:border-box;background:radial-gradient(70% 60% at 50% 35%,#16231F,#0B0F11 70%);color:#E9E2D0;font-family:Plex,sans-serif;text-align:center"><div style="max-width:620px;width:100%;background:rgba(255,255,255,.04);border:1px solid rgba(201,164,90,.35);border-radius:24px;padding:clamp(26px,5vw,44px) clamp(18px,4vw,40px)">
    <img src="/brand/mark_light.png" alt="بصيرة" style="height:64px"><h1 style="font:900 clamp(24px,4.4vw,34px)/1.5 Kufi,sans-serif;color:#E4CC97;margin:18px 0 6px">${esc(h)}</h1><p style="font-size:clamp(16px,2.6vw,19px);line-height:1.9;color:#C9D0CE;margin:0">${esc(p)}</p>
    <div style="margin-top:22px;padding-top:20px;border-top:1px solid rgba(201,164,90,.22);text-align:start;font-size:clamp(15px,2.4vw,17px);line-height:1.9;color:#B9C2C0"><b style="color:#E4CC97;font-family:Kufi,sans-serif">ما الخطوة؟</b>
    <p style="margin:6px 0 0;color:#B9C2C0;font:inherit;line-height:1.9">افتحوا رابط هذه الشاشة من صفحة <b style="color:#E9E2D0">«الاعتماد والروابط»</b> في الاستوديو.</p><p style="margin:6px 0 0;color:#B9C2C0;font:inherit;line-height:1.9">وللشاشات اللمسية: افتحوا عنوان جهتكم متبوعاً بـ <bdi dir="ltr" style="color:#E9E2D0;font-weight:700">/screen</bdi>، واكتبوا الرمز الذي يظهر عليها في لوحة المحطات.</p></div>
    <a href="/screen" style="display:inline-block;margin-top:24px;padding:13px 28px;border-radius:14px;background:#C9A45A;color:#0B0F11;font:700 17px Kufi,sans-serif;text-decoration:none">فتح صفحة رمز الربط</a></div></div>`; }
// opened from the device's own copy: a discreet word until the room answers again (the station has its own mark, #net)
function offMark(on) { if (document.querySelector('#net')) return; let m = document.querySelector('#kept'); if (on) { if (m) m.remove(); return; }
  if (!m) { m = document.createElement('div'); m.id = 'kept'; m.textContent = 'الشبكة منقطعة، آخر حالة محفوظة'; m.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:99;font:600 13px Plex,sans-serif;background:rgba(14,17,20,.78);color:#E9C7A0;border-radius:999px;padding:5px 14px;opacity:.55;pointer-events:none'; document.body.appendChild(m); } }
// every run page keeps itself on the device (sw.js): reloaded with no network, it opens from there with its last state
function keepPages() { const sw = navigator.serviceWorker; if (!sw || window.__kept) return; window.__kept = 1;
  sw.register('/sw.js').then(() => sw.ready).then(() => setTimeout(() => { const seen = new Set([location.href]); for (const x of performance.getEntriesByType('resource')) if (x.name.startsWith(location.origin) && !/\/(api|m)\//.test(x.name)) seen.add(x.name.split('#')[0]); for (const u of seen) fetch(u, { cache: 'no-store' }).catch(() => {}); }, 4000)).catch(() => {}); }
// the identity of the moment as CSS variables (the one revealed by the launch once it has happened)
let again = 0;
// how far apart two colours are for the eye (WCAG): 1 is the same colour, 21 is black on white
const rgb = h => { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0); };
export const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v * t + rgb(b)[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
export function paint(link, s, root = document.documentElement) { const now = link.now(), k = identityNow(link.doc, s, now), I = link.doc.identity[k] || link.doc.identity.before, c = I.colors || {};
  for (const [n, v] of Object.entries({ bg: c.bg || '#F6F1E6', ink: c.ink || '#14211E', accent: c.accent || '#0F5A4E', gold: c.gold || '#C2A063' })) root.style.setProperty('--' + n, v); root.style.setProperty('--ft', fontCss(I));
  { const bg = c.bg || '#F6F1E6', ink = contrast(c.ink || '#14211E', bg) < 3 ? (lum(bg) > .4 ? '#14211E' : '#F6F2E8') : (c.ink || '#14211E');   // the ink first: every fallback below leans on it
    root.style.setProperty('--ink', ink); if (contrast(c.accent || '#0F5A4E', bg) < 2.2) root.style.setProperty('--accent', ink); if (contrast(c.gold || '#C2A063', bg) < 2.6) root.style.setProperty('--gold', mix(ink, bg, .72)); }
  // the reveal is still ahead (a countdown is running): come back at its moment
  if (s.launchedAt && k === 'before' && link.doc.identity.after) { clearTimeout(again); again = setTimeout(link.poke, Math.max(30, s.launchedAt + launchTimes(link.doc).reveal * 1000 - now + 20)); }
  return { key: k, logo: I.logo ? link.base + I.logo : '' }; }
// this device, for the operator's list of screens: an id kept by the window
export const deviceId = () => { let d = sessionStorage.getItem('dev'); if (!d) { d = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('dev', d); } return d; };   // per window: two windows of one computer are two screens
// every file a screen needs, by what it shows: the big screen everything; a side or logo screen the logos and the launch video
export function filesOf(doc, base, all = true) { const out = [], L = (doc.cues || []).find(c => c.type === 'launch');
  for (const [id, m] of Object.entries(doc.media || {})) { if (!all && !(L && L.media === id)) continue; if (m.kind === 'slides') for (let i = 1; i <= (m.count || 0); i++) out.push(base + m.src + 's-' + i + '.jpg'); else out.push(base + m.src); }
  for (const k of ['before', 'after']) { const I = (doc.identity || {})[k]; if (I && I.logo) out.push(base + I.logo); } return out; }
