// The event document: everything a ceremony needs as data (no code). The studio edits it, the screens and the engine read it.
// One document per version of an event; a published version is frozen.
//
// event = {
//   id, name, lang: 'ar', date, timezone,
//   identity: { before: { logo, mark, colors: { bg, ink, accent }, fonts: { title, text } }, after: { ... } | null },
//   people: { <id>: { name, honorific, role?, photo? } },
//   media:  { <id>: { kind: 'video' | 'image' | 'slides', src, preview?, length?, count? } },
//   cues:   [ { id, type, title, at, moderator: [..], dur, person?, media?, after?, fixed?, off? } ],
//   transition: 'fade' | 'rise' | 'zoom' | 'wipe'   (how a scene replaces another on the screens)
//   the launch cue: style ('video' | 'countdown' | 'light' | 'curtain'), count (seconds of the countdown), text (a name revealed),
//                   hands (how many guests press together, each on a device of their own)
// }
//   mode: 'ceremony' (default) | 'stations': an exhibition of touch screens, each with its own PDF the visitors browse
//   stations: [ { id, name, place, media (a pdf), idle (seconds, 0 = never), dir ('rtl'|'ltr'), zoom, links, qr, thumbs } ]
// «after» marks a cue that carries the identity revealed by the launch: it can never be played before the launch.
export const SCENES = {
  loop:    { label: 'الاستقبال',        needs: [],          fields: ['media'] },
  title:   { label: 'شاشة افتتاح',      needs: ['text'],    fields: ['text', 'person'] },
  speaker: { label: 'بطاقة متحدث',      needs: ['person'],  fields: ['person', 'media'] },       // media: optional slides of the speaker
  video:   { label: 'فيديو',            needs: ['media'],   fields: ['media'], pausable: true },
  slides:  { label: 'عرض شرائح',        needs: ['media'],   fields: ['media', 'person'] },
  web:     { label: 'صفحة حية',         needs: ['url'],     fields: ['url'] },
  arm:     { label: 'دعوة التدشين',     needs: [],          fields: ['person'], once: true },
  launch:  { label: 'لحظة التدشين',     needs: [],          fields: [], once: true },
  logo:    { label: 'الشعار ثابتاً',    needs: [],          fields: [] },
  qr:      { label: 'رمز QR',           needs: ['url'],     fields: ['url', 'text'] },
  exit:    { label: 'الختام',           needs: [],          fields: [] },
};
// the ways a launch is shown: a video the organisation uploads, or a reveal the screens draw themselves in the organisation's identity
export const LAUNCH = { video: 'فيديو كشف مرفوع', countdown: 'عدّ تنازلي ثم كشف', light: 'انبثاق الضوء', curtain: 'انفتاح الستار', ribbon: 'قص الشريط', rays: 'أشعة الذهب', pulse: 'نبض يتسارع', dust: 'غبار الذهب يجتمع' };
// how the guest of honour launches, on the device in front of him
export const GESTURES = { hold: 'ضغطة مطوّلة', swipe: 'سحب للتدشين', tap: 'ضغطة واحدة' };
export const gestureOf = ev => { const c = (ev.cues || []).find(c => c.type === 'launch'); return handsOf(ev) > 1 ? 'hold' : (c && GESTURES[c.gesture] ? c.gesture : 'hold'); };   // several hands always hold together
// what moves quietly behind the scenes of text, and how a title or a name arrives
// the typeface of the screens: the default (Cairo) or one of the bundled Arabic families (fonts/brand.css); `seen` are the names a website may call it
export const FONTS = { cairo: { label: 'القاهرة (الافتراضي)', css: 'Kufi', seen: ['cairo'] }, tajawal: { label: 'تجوال', css: "'Tajawal'", seen: ['tajawal'] }, almarai: { label: 'المراعي', css: "'Almarai'", seen: ['almarai'] },
  plex: { label: 'آي بي إم بلكس', css: "'IBM Plex Sans Arabic'", seen: ['ibm plex sans arabic', 'ibm plex arabic', 'ibmplexsansarabic'] }, kufi: { label: 'نوتو كوفي', css: "'Noto Kufi Arabic'", seen: ['noto kufi arabic', 'droid arabic kufi', 'kufi'] },
  amiri: { label: 'أميري', css: "'Amiri'", seen: ['amiri', 'scheherazade', 'traditional arabic', 'naskh'] }, readex: { label: 'ريدكس', css: "'Readex Pro'", seen: ['readex pro', 'readex', 'lexend'] }, messiri: { label: 'المسيري', css: "'El Messiri'", seen: ['el messiri', 'elmessiri'] } };
export const fontCss = I => ((I && FONTS[I.font]) || FONTS.cairo).css + ',Kufi,sans-serif';
export const AMBIENT = { none: 'ساكنة', glow: 'ضوء هادئ', lines: 'خطوط هندسية', dust: 'ذرّات متصاعدة' };
export const TEXTIN = { fade: 'دفعة واحدة', words: 'كلمة كلمة', rise: 'صعود الأسطر' };
export const PULSE = [0, 1, 1.8, 2.4, 2.9, 3.3, 3.6];   // the beats of the «pulse» reveal: closer and closer, then the strike at 4
export const TRANSITIONS = { fade: 'تلاشٍ هادئ', rise: 'صعود', zoom: 'اقتراب', wipe: 'ستار ذهبي', blur: 'انقشاع', iris: 'عدسة' };
export const launchStyle = c => (c && LAUNCH[c.style] ? c.style : 'video');
export const handsOf = ev => { const c = (ev.cues || []).find(c => c.type === 'launch'); return Math.max(1, Math.min(6, Math.round(+(c && c.hands) || 1))); };
// seconds from the press to the moment the new identity is seen, and to the end of the launch
export function launchTimes(ev) { const c = (ev.cues || []).find(c => c.type === 'launch'), st = launchStyle(c), n = Math.max(3, Math.min(30, Math.round(+(c && c.count) || 10)));
  if (st === 'video') { const m = c && c.media && ev.media ? ev.media[c.media] : null; return { reveal: 0, end: (m && m.length) || 25 }; }
  return st === 'countdown' ? { reveal: n, end: n + 7, count: n } : st === 'light' ? { reveal: 3, end: 10 } : st === 'ribbon' ? { reveal: 2.2, end: 9 } : st === 'rays' ? { reveal: 3, end: 10 } : st === 'pulse' ? { reveal: 4, end: 11, beats: PULSE } : st === 'dust' ? { reveal: 3.5, end: 10.5 } : { reveal: 1, end: 9 }; }
const ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
// ----- the interactive stations (mode 'stations'): every screen holds a PDF of its own, browsed by the visitors' hands
export const isStations = ev => !!ev && ev.mode === 'stations';
export const IDLE = [0, 30, 60, 90, 120, 180, 300];   // seconds without a touch before a station goes back to its first page (0: never)
export const stationOf = (ev, id) => (ev.stations || []).find(s => s.id === id) || null;
// what a station shows by default: its settings, with the defaults filled in
export const stationCfg = st => ({ idle: 90, dir: 'rtl', zoom: true, links: true, qr: false, thumbs: true, search: true, ...st });
// what a station shows: a PDF browsed as a book, a gallery of pictures browsed the same way (kind 'slides': pictures s-1.jpg …), a film;
// what it shows to nobody while it waits: a picture or a film of the organisation
export const STATION_KINDS = ['pdf', 'slides', 'video'], ATTRACT_KINDS = ['image', 'video', 'slides'];
// the time of day in the event's own time zone (the studio keeps the organiser's), minutes since midnight
export function minutesIn(now, tz) { const d = new Date(now); try { if (tz) { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d).split(':').map(Number); return h * 60 + m; } } catch {} return d.getHours() * 60 + d.getMinutes(); }
const HM = /^([01]\d|2[0-3]):[0-5]\d$/, hm = t => +t.slice(0, 2) * 60 + +t.slice(3);
// the file a schedule gives a station at a moment, and since when (ms): the latest time of the day already passed. Before the first time, the station's own file
export function scheduled(ev, st, now) { const list = (st && Array.isArray(st.schedule) ? st.schedule : []).filter(x => x && HM.test(x.at || '') && ev.media && ev.media[x.media]).sort((a, b) => hm(a.at) - hm(b.at)); if (!list.length) return null;
  const m = minutesIn(now, ev.tz), cur = list.filter(x => hm(x.at) <= m).pop(); if (!cur) return null; const since = now - ((m - hm(cur.at)) * 60000) - (new Date(now).getSeconds() * 1000 + new Date(now).getMilliseconds()); return { media: cur.media, since }; }
export const MODES = {
  ceremony: { label: 'حفل تدشين', about: 'فقرات متتابعة يقودها المشغّل، وشاشات القاعة تتبعه حتى لحظة الكشف.', feats: ['برنامج فقرات وأشخاص وعروض', 'لحظة تدشين بأنماط متعددة', 'لوحة مشغّل ومدير جلسة', 'صفحة الحضور والأسئلة'] },
  stations: { label: 'المحطات التفاعلية', about: 'شاشات لمس مستقلة، لكل شاشة ملف PDF يتصفحه الزائر بيده، وتبدّل الملفات من لوحة واحدة.', feats: ['ملف مختلف لكل شاشة', 'تصفح باللمس: سحب وتكبير ومصغرات', 'شاشة مقفلة لا يخرج منها الزائر', 'رمز QR يكمل به الزائر القراءة على جواله', 'لوحة تعرض كل الشاشات مباشرة وتبدّل ملفاتها'] },
};
function stationProblems(ev) { const out = [], seen = new Set(), list = ev.stations || [];
  if (!ev.name || !String(ev.name).trim()) out.push('اسم اللقاء مطلوب');
  if (!list.length) out.push('أضف محطة واحدة على الأقل');
  for (const st of list) { const where = `«${st.name || st.id}»`;
    if (!ID.test(st.id || '')) out.push(`معرّف المحطة ${where} غير صالح`); if (seen.has(st.id)) out.push(`معرّف مكرر: ${st.id}`); seen.add(st.id);
    if (!st.name || !String(st.name).trim()) out.push('محطة بلا اسم');
    if (!st.media) out.push(`${where}: ينقصها الملف`); else if (!(ev.media || {})[st.media]) out.push(`${where}: الملف غير موجود في مكتبة اللقاء`); else if (!STATION_KINDS.includes(ev.media[st.media].kind)) out.push(`${where}: ملف المحطة يكون PDF أو ألبوم صور أو فيديو`);
    for (const x of st.schedule || []) { if (!HM.test(x.at || '')) out.push(`${where}: وقت في الجدولة غير صالح`); else if (!(ev.media || {})[x.media] || !STATION_KINDS.includes(ev.media[x.media].kind)) out.push(`${where}: ملف الساعة ${x.at} غير موجود`); }
    if (st.attract && (!(ev.media || {})[st.attract] || !ATTRACT_KINDS.includes(ev.media[st.attract].kind))) out.push(`${where}: صورة الانتظار أو فيلمه غير موجود`); }
  return out; }

// problems of an event document, as sentences for the studio ([] when it can be published)
export function problems(ev) {
  if (isStations(ev)) return stationProblems(ev);
  const out = [], cues = ev.cues || [], ids = new Set();
  if (!ev.name || !String(ev.name).trim()) out.push('اسم اللقاء مطلوب');
  if (!cues.length) out.push('أضف فقرة واحدة على الأقل');
  for (const c of cues) {
    const where = `«${c.title || c.id}»`;
    if (!ID.test(c.id || '')) out.push(`معرّف الفقرة ${where} غير صالح`);
    if (ids.has(c.id)) out.push(`معرّف مكرر: ${c.id}`); ids.add(c.id);
    const sc = SCENES[c.type]; if (!sc) { out.push(`نوع المشهد غير معروف في ${where}`); continue; }
    if (!c.title) out.push('فقرة بلا عنوان');
    for (const f of sc.needs) if (!c[f]) out.push(`${where}: ينقصها ${({ person: 'المتحدث', media: 'الملف', text: 'النص', url: 'الرابط' })[f]}`);
    if (c.type === 'launch' && launchStyle(c) === 'video' && !c.media) out.push(`${where}: ينقصها فيديو الكشف، أو اختر كشفاً ترسمه الشاشات`);
    if (c.mediaTall && (!(ev.media || {})[c.mediaTall] || ev.media[c.mediaTall].kind !== 'video')) out.push(`${where}: نسخة الشاشات الطولية غير موجودة في مكتبة اللقاء`);
    if (c.person && !(ev.people || {})[c.person]) out.push(`${where}: المتحدث غير موجود في قائمة الأشخاص`);
    if (c.media && !(ev.media || {})[c.media]) out.push(`${where}: الملف غير موجود في مكتبة اللقاء`);
    if (c.media && (ev.media || {})[c.media]) { const m = ev.media[c.media], want = c.type === 'slides' ? 'slides' : c.type === 'speaker' ? 'slides' : c.type === 'loop' || c.type === 'video' || c.type === 'launch' ? 'video' : null;
      if (c.type === 'launch' && launchStyle(c) !== 'video') continue;
      if (want && m.kind !== want) out.push(`${where}: نوع الملف لا يناسب المشهد`); }
  }
  for (const t of ['arm', 'launch']) if (cues.filter(c => c.type === t).length > 1) out.push(`لا يتكرر مشهد «${SCENES[t].label}»`);
  const hasArm = cues.some(c => c.type === 'arm'), hasLaunch = cues.some(c => c.type === 'launch');
  if (hasArm !== hasLaunch) out.push('دعوة التدشين ولحظة التدشين تأتيان معاً');
  if (!hasLaunch && cues.some(c => c.after)) out.push('لا توجد لحظة تدشين، فلا تُعلَّم فقرة بالهوية الجديدة');
  if (cues.some(c => c.after) && !(ev.identity && ev.identity.after)) out.push('فقرة معلَّمة بالهوية الجديدة، ولا هوية جديدة في اللقاء');
  const why = orderProblem(ev, cues.map(c => c.id)); if (why) out.push(why);
  return out;
}
// what the server refuses to store at all (a sentence, or '' when the document may be kept): the wrong shape breaks the studio and the hall,
// and an id, a file name or a colour that is not what it claims to be could carry markup into a page
const KEY = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/, FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}\/?$/, HEX = /^#[0-9a-fA-F]{6}$/;
export function shape(ev) { const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  if (!obj(ev) || !Array.isArray(ev.cues) || !obj(ev.identity) || !obj(ev.identity.before)) return 'وثيقة اللقاء غير صالحة';
  if (JSON.stringify(ev).length > 600000) return 'وثيقة اللقاء أكبر من الحد (600 كيلوبايت). اختصروا نصوص مدير الجلسة.';
  if (ev.name != null && typeof ev.name !== 'string') return 'اسم اللقاء غير صالح'; if (ev.cues.length > 300) return 'عدد الفقرات أكبر من الحد';
  for (const c of ev.cues) { if (!obj(c) || !KEY.test(c.id || '') || typeof c.type !== 'string') return 'في اللقاء فقرة غير صالحة'; if (c.moderator != null && !(Array.isArray(c.moderator) && c.moderator.every(l => typeof l === 'string'))) return 'نص مدير الجلسة غير صالح'; for (const k of ['person', 'media', 'mediaTall']) if (c[k] != null && c[k] !== '' && !KEY.test(c[k])) return 'في اللقاء فقرة غير صالحة'; for (const k of ['title', 'text', 'at', 'url']) if (c[k] != null && typeof c[k] !== 'string') return 'في اللقاء فقرة غير صالحة'; }
  for (const [n, o] of [['people', ev.people], ['media', ev.media]]) { if (o == null) continue; if (!obj(o)) return 'وثيقة اللقاء غير صالحة'; for (const [k, v] of Object.entries(o)) { if (!KEY.test(k) || !obj(v)) return n === 'people' ? 'في الأشخاص سجل غير صالح' : 'في الملفات سجل غير صالح'; if (n === 'media' && (!FILE.test(v.src || '') || !['video', 'image', 'slides', 'pdf'].includes(v.kind) || (v.cover != null && !FILE.test(v.cover)) || (v.tags != null && !(Array.isArray(v.tags) && v.tags.length <= 8 && v.tags.every(t => typeof t === 'string' && t.length && t.length <= 24 && !/[<>"&]/.test(t)))))) return 'في الملفات سجل غير صالح'; } }
  if (ev.mode != null && !['ceremony', 'stations'].includes(ev.mode)) return 'نوع اللقاء غير معروف';
  if (ev.stations != null) { if (!Array.isArray(ev.stations) || ev.stations.length > 40) return 'عدد المحطات أكبر من الحد (40)';
    for (const st of ev.stations) { if (!obj(st) || !KEY.test(st.id || '')) return 'في اللقاء محطة غير صالحة'; for (const k of ['name', 'place']) if (st[k] != null && (typeof st[k] !== 'string' || st[k].length > 80)) return 'في اللقاء محطة غير صالحة';
      if (st.media != null && st.media !== '' && !KEY.test(st.media)) return 'في اللقاء محطة غير صالحة'; if (st.dir != null && !['rtl', 'ltr'].includes(st.dir)) return 'في اللقاء محطة غير صالحة'; if (st.idle != null && !(Number.isFinite(+st.idle) && +st.idle >= 0 && +st.idle <= 3600)) return 'في اللقاء محطة غير صالحة';
      for (const k of ['zoom', 'links', 'qr', 'thumbs', 'search']) if (st[k] != null && typeof st[k] !== 'boolean') return 'في اللقاء محطة غير صالحة';
      if (st.attract != null && st.attract !== '' && !KEY.test(st.attract)) return 'في اللقاء محطة غير صالحة';
      if (st.schedule != null && (!Array.isArray(st.schedule) || st.schedule.length > 24 || st.schedule.some(x => !obj(x) || typeof x.at !== 'string' || x.at.length > 5 || !KEY.test(x.media || '')))) return 'جدولة محطة غير صالحة'; } }
  if (ev.tz != null && (typeof ev.tz !== 'string' || ev.tz.length > 64)) return 'المنطقة الزمنية غير صالحة';
  // the hall's plan (a picture) and where each station stands on it, as fractions of its width and height
  if (ev.map != null && (!obj(ev.map) || !FILE.test(ev.map.src || '') || !(+ev.map.w > 0 && +ev.map.h > 0))) return 'مخطط القاعة غير صالح';
  for (const st of ev.stations || []) if (st.pos != null && !(obj(st.pos) && [st.pos.x, st.pos.y].every(v => typeof v === 'number' && v >= 0 && v <= 1))) return 'مكان محطة على المخطط غير صالح';
  for (const st of ev.stations || []) if (st.turn != null && !['slide', 'page'].includes(st.turn)) return 'في اللقاء محطة غير صالحة';
  for (const k of ['before', 'after']) { const I = ev.identity[k]; if (I == null) continue; if (!obj(I)) return 'هوية اللقاء غير صالحة'; if (I.logo && !FILE.test(I.logo)) return 'شعار الهوية غير صالح'; if (I.colors != null) { if (!obj(I.colors)) return 'ألوان الهوية غير صالحة'; for (const v of Object.values(I.colors)) if (v && !HEX.test(v)) return 'ألوان الهوية غير صالحة'; } }
  return ''; }
export const cueOf = (ev, id) => (ev.cues || []).find(c => c.id === id);
export const armOf = ev => ((ev.cues || []).find(c => c.type === 'arm') || {}).id || null;
export const launchOf = ev => ((ev.cues || []).find(c => c.type === 'launch') || {}).id || null;
// why a running order cannot be used ('' when it can)
export function orderProblem(ev, v) {
  const fixed = (ev.cues || []).filter(c => c.fixed).map(c => c.id);
  if (fixed.length && v[0] !== fixed[0]) return `«${cueOf(ev, fixed[0]).title}» تبقى أول فقرة`;
  const a = armOf(ev), l = launchOf(ev);
  if (a && l && v.indexOf(l) !== v.indexOf(a) + 1) return 'لحظة التدشين تأتي بعد الدعوة مباشرة';
  if (l) { const bad = (ev.cues || []).find(c => c.after && v.indexOf(c.id) < v.indexOf(l)); if (bad) return `«${bad.title}» تحمل الهوية الجديدة، فلا تُعرض قبل التدشين`; }
  return '';
}
