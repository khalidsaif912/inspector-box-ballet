/* الدخول بالرقم الوظيفي + لوحة المتصدرين العالمية (Firestore عبر REST — بلا مكتبات خارجية).
   الإعدادات: ضع projectId و apiKey من Firebase Console › Project settings › Your apps. */
(function(root){
'use strict';
const CFG = { projectId: 'game1-21af4', apiKey: 'AIzaSyBa5CcYG3aXHVZ1p6NGjy23MqBDHSjAGdY' };
const KEY = 'acg_emp', GKEY = 'acg_guest';
const ADMIN_EMAIL = 'admin@game1.app', TK = 'acg_admin_tok';
/* رمز دخول المدير في Firebase يُحفظ لجلسة المتصفح فقط (sessionStorage) */
function keepTok(id, rt, sec){ tok = id; try { sessionStorage.setItem(TK, JSON.stringify({ id, rt, exp: Date.now() + sec * 1000 })); } catch(e){} }
let emp = null, dir = null, tok = null, guestLogged = false;
/* الضيف (بلا رقم وظيفي): هوية ثابتة لكل جهاز G-xxxxxx تُحفظ محلياً، فتظهر جلساته ونتائجه في صفحة الإدارة.
   «بصمة» الجهاز (نظام التشغيل، الطراز، الشاشة، المنطقة الزمنية، اللغة، المعالج والذاكرة) — بلا المتصفح:
   - تُشتق منها هوية الضيف الجديد، فيبقى الجهاز نفسه ضيفاً واحداً حتى لو فُتحت اللعبة من متصفح آخر أو مُسحت بياناته.
   - تُحفظ مختصرة في القسم (guest/mobile#abc123) لتجمع صفحة الإدارة الهويات القديمة للجهاز نفسه في صف واحد.
   - ويُكتب وصف الجهاز في الاسم (مثل «SM-S918B · Android 14 · Chrome») بدل «Guest 123456». */
const isGuest = id => /^G-/.test(String(id || ''));
let dev = null;
function fnv(s){ let h = 0x811c9dc5; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
async function deviceInfo(){
  if(dev) return dev;
  const nav = typeof navigator !== 'undefined' ? navigator : {}, ua = nav.userAgent || '';
  let os = '', ver = '', model = '';
  const uad = nav.userAgentData;
  if(uad && uad.getHighEntropyValues){
    try { const h = await uad.getHighEntropyValues(['model', 'platform', 'platformVersion']); model = h.model || ''; os = h.platform || ''; ver = h.platformVersion || ''; } catch(e){}
  }
  if(/iPhone/.test(ua)){ os = 'iOS'; model = 'iPhone'; } else if(/iPad/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)){ os = 'iPadOS'; model = 'iPad'; }
  else if(!os) os = /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
  if(/iOS|iPadOS/.test(os)){ const m = /OS (\d+)_/.exec(ua); ver = m ? m[1] : ''; }
  else if(os === 'Android'){ if(!ver){ const m = /Android (\d+)/.exec(ua); ver = m ? m[1] : ''; } else ver = String(ver).split('.')[0]; if(!model){ const m = /Android [^;)]*; ([^;)]+?)(?: Build\/|\))/.exec(ua); if(m && m[1] !== 'K') model = m[1].trim(); } }
  else if(os === 'Windows'){ ver = +String(ver).split('.')[0] >= 13 ? '11' : /Windows NT 10/.test(ua) ? '10' : ''; }
  else if(os === 'macOS') ver = '';
  const br = /WhatsApp/.test(ua) ? 'WhatsApp' : /FBAN|FBAV/.test(ua) ? 'Facebook' : /Instagram/.test(ua) ? 'Instagram' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /CriOS|Chrome\//.test(ua) ? (/; wv\)/.test(ua) ? 'WebView' : 'Chrome') : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  const sc = typeof screen !== 'undefined' ? screen : {}, a = sc.width || 0, b = sc.height || 0;
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch(e){}
  const sigSrc = [os, ver, model, Math.min(a, b), Math.max(a, b), (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1).toFixed(2), tz, nav.language || '', nav.hardwareConcurrency || '', nav.deviceMemory || '', nav.maxTouchPoints || 0].join('|');
  const hash = fnv(sigSrc);
  const osv = os + (ver ? ' ' + ver : '');
  const name = (model ? [model, osv, br] : [osv, br]).filter(Boolean).join(' · ').slice(0, 72);
  dev = { sig: hash.toString(36).slice(-6), num: 100000 + (hash % 900000), name };
  return dev;
}
if(typeof navigator !== 'undefined') deviceInfo().catch(() => {});   // تُحسب مبكراً لتكون جاهزة عند بدء اللعب
function guestMe(){
  let id = null; try { id = localStorage.getItem(GKEY); } catch(e){}
  if(!isGuest(id)){
    // هوية جديدة: من بصمة الجهاز إن كانت جاهزة (فيعود الجهاز نفسه بالهوية نفسها)، وإلا عشوائية
    id = 'G-' + String(dev ? dev.num : Math.floor(100000 + Math.random() * 900000));
    try { localStorage.setItem(GKEY, id); } catch(e){}
  }
  const mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return { id, name: dev && dev.name ? dev.name : 'Guest ' + id.slice(2), dept: (mobile ? 'guest/mobile' : 'guest/desktop') + (dev ? '#' + dev.sig : ''), guest: true };
}

const base = () => `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents`;
const on = () => !!(CFG.projectId && CFG.apiKey);
const enc = v => typeof v === 'number' ? { integerValue: String(Math.round(v)) } : v instanceof Date ? { timestampValue: v.toISOString() } : { stringValue: String(v) };
const encDoc = o => { const f = {}; for(const k in o) f[k] = enc(o[k]); return { fields: f }; };
const dec = d => { const o = {}; for(const k in (d.fields || {})){ const v = d.fields[k]; o[k] = v.integerValue !== undefined ? +v.integerValue : v.timestampValue !== undefined ? new Date(v.timestampValue) : v.stringValue; } o._id = (d.name || '').split('/').pop(); return o; };
/* a3 = لون بدلة «الفتّان»، a1En = لون بشرته (#rrggbb، فارغ = ألوان النموذج الأصلية) */
const hexOk = h => (/^#[0-9a-f]{6}$/i.test(h || '') ? h.toLowerCase() : '');
/* a2En = فتح اللعبة على الكمبيوتر: 'blocked' يمنعه، وأي قيمة أخرى (ومنها الفراغ في المستندات القديمة) تسمح به */
const cfgOf = d => ({ reporter: d.on !== 0, shirt: hexOk(d.a3), skin: hexOk(d.a1En), desktop: d.a2En !== 'blocked' });
/* السياسة: وردية لُعبت على كمبيوتر منعته الإدارة لا تُحتسب — لا نتيجة ولا متصدّرين ولا خبرة.
   أقوى عملياً من المنع وحده لأن المتجاوِز لا يجني شيئاً، وإن بقي كوداً في متصفحه. */
const denied = () => !!(typeof window !== 'undefined' && window.DeskGate && window.DeskGate.denied());
const url = (p, q) => `${base()}/${p}${q || ''}${(q || '').indexOf('?') < 0 ? '?' : '&'}key=${CFG.apiKey}`;
/* تحديث جزئي: يكتب الحقول المرسلة فقط ويُبقي غيرها (الخبرة والرتبة لا تُمسح عند تسجيل الدخول أو رفع النتيجة) */
const mask = o => '?' + Object.keys(o).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
const send = (m, u, b) => fetch(u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)));

async function directory(){
  if(dir) return dir;
  try { dir = await (await fetch('game/employees.json')).json(); } catch(e){ dir = {}; }
  return dir;
}
const norm = s => String(s || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');

const Online = {
  config: CFG, enabled: on,
  directory, isGuest,
  /* من يلعب الآن: الموظف المسجَّل، أو هوية الضيف إن اختار اللعب كضيف */
  player(){ return this.user() || (this.guest ? guestMe() : null); },
  /* يُستدعى عند بدء كل وردية: يسجّل جلسة اللاعب (ضيفاً أو موظفاً محفوظاً على الجهاز) مرة واحدة في كل فتح للعبة */
  async playStart(){
    if(!on() || guestLogged) return;
    const u = this.user();
    if(!u && !this.guest) return;
    guestLogged = true;
    await deviceInfo().catch(() => {});
    // الموظف المسجَّل من قبل على هذا الجهاز لا يمر بشاشة الرقم مرة أخرى: نسجّل جلسته هنا مرة في كل فتح للعبة
    // حتى يظهر في «دخلوا اليوم» وسجل الدخول، لا في يوم إدخال رقمه فقط
    const g = u || guestMe(), now = new Date();
    send('POST', url('logins'), encDoc({ id: g.id, name: g.name, dept: g.dept, at: now })).catch(() => {});
    await this._touch(now, g);
  },
  deviceInfo,
  user(){ if(emp) return emp; try { emp = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch(e){} return emp; },
  /* الاسم/القسم بحسب اللغة (ar افتراضياً) من الدليل المحمّل */
  nameOf(id, lang, fallback){ const r = dir && dir[id]; return r ? (lang === 'en' ? r[0] : r[2] || r[0]) : (fallback || id); },
  deptOf(id, lang, fallback){ const r = dir && dir[id]; return r ? (lang === 'en' ? r[1] : r[3] || r[1]) : (fallback || ''); },
  logout(){ emp = null; try { localStorage.removeItem(KEY); } catch(e){} },
  /* يتحقق من الرقم الوظيفي ويعيد {id,name,dept} أو null */
  async login(raw){
    const id = norm(raw), d = await directory(), r = d[id];
    if(!r) return null;
    emp = { id, name: r[0], dept: r[1] };
    try { localStorage.setItem(KEY, JSON.stringify(emp)); } catch(e){}
    guestLogged = true;   // سُجّلت جلسة هذا الفتح للعبة (playStart لا يكررها)
    if(on()){
      const now = new Date();
      send('POST', url('logins'), encDoc({ id, name: emp.name, dept: emp.dept, at: now })).catch(() => {});
      this._touch(now).catch(() => {});
    }
    return emp;
  },
  async _touch(now, who){
    const p = who || emp, u = url('players/' + p.id); let cur = null;
    try { cur = dec(await send('GET', u)); } catch(e){}
    const doc = { id: p.id, name: p.name, dept: p.dept, best: cur ? cur.best || 0 : 0, plays: cur ? cur.plays || 0 : 0, logins: (cur ? cur.logins || 0 : 0) + 1, last: now };
    await send('PATCH', url('players/' + p.id, mask(doc)), encDoc(doc));
  },
  /* يسجل نتيجة اللعبة ويرفع الرقم القياسي إن تجاوزه */
  async submit(score){
    const p = this.player();
    if(denied() || !on() || !p || typeof score !== 'number' || score !== score) return;
    score = Math.max(0, Math.round(score));   // لغز ULD قد يُنزل النتيجة تحت الصفر، وقواعد Firestore لا تقبل السالب
    if(!p.guest && !(score > 0)) return;   // الضيف تُسجَّل نتيجته حتى لو صفراً ليظهر أنه لعب
    const now = new Date(), u = url('players/' + p.id); let cur = null;
    try { cur = dec(await send('GET', u)); } catch(e){}
    send('POST', url('scores'), encDoc({ id: p.id, name: p.name, dept: p.dept, score, at: now })).catch(() => {});
    const best = Math.max(score, cur ? cur.best || 0 : 0);
    const doc = { id: p.id, name: p.name, dept: p.dept, best, plays: (cur ? cur.plays || 0 : 0) + 1, logins: cur ? cur.logins || 1 : 1, last: now };
    await send('PATCH', url('players/' + p.id, mask(doc)), encDoc(doc));
  },
  /* تقدّم الموظف (الخبرة، الرتبة، شهادة DGR) لعرض اللقب في صفحة الإدارة والغلاف. الخبرة لا تنقص أبداً عن المحفوظ. */
  async saveProgress(prog){
    const p = this.player();
    if(denied() || !on() || !p || !prog) return;
    const u = url('players/' + p.id); let cur = null;
    try { cur = dec(await send('GET', u)); } catch(e){}
    if(!cur) return;   // لا سجل بعد (يُنشأ عند الدخول أو رفع النتيجة مع best): لا ننشئ سجلاً ناقصاً
    const xp = Math.max(Math.floor(+prog.xp || 0), cur && cur.xp ? cur.xp : 0);
    const doc = { id: p.id, name: p.name, dept: p.dept, xp, rank: String(prog.rank || ''), dgr: prog.dgr ? 1 : 0, dgrBest: Math.floor(+prog.dgrBest || 0) };
    await send('PATCH', url('players/' + p.id, mask(doc)), encDoc(doc));
  },
  /* الخبرة المحفوظة على الخادم (لاستعادة التقدّم على جهاز آخر) */
  async remoteProgress(){
    const p = this.player();
    if(!on() || !p) return null;
    try { const d = dec(await send('GET', url('players/' + p.id))); return { xp: d.xp || 0, dgr: !!d.dgr, dgrBest: d.dgrBest || 0 }; } catch(e){ return null; }
  },
  async _query(coll, field, limit){
    // مع حساب الإدارة نرسل رمز الدخول: سجل الدخول والنتائج لا يقرؤها إلا المدير (firestore.rules)
    const headers = { 'Content-Type': 'application/json' };
    if(tok) headers.Authorization = 'Bearer ' + tok;
    const res = await fetch(`${base()}:runQuery?key=${CFG.apiKey}`, { method: 'POST', headers, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], orderBy: [{ field: { fieldPath: field }, direction: 'DESCENDING' }], limit } }) });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const r = await res.json();
    return r.filter(x => x.document).map(x => dec(x.document));
  },

  /* ===== مسح الأرقام القياسية (للإدارة فقط: يتطلب حساب مدير في Firebase Auth) ===== */
  async adminLogin(code){
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${CFG.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ADMIN_EMAIL, password: String(code), returnSecureToken: true }) });
    if(!r.ok){ let m = 'auth'; try { m = ((await r.json()).error || {}).message || m; } catch(e){} throw new Error(m); }   // سبب Firebase (INVALID_LOGIN_CREDENTIALS، TOO_MANY_ATTEMPTS_TRY_LATER...)
    const j = await r.json();
    keepTok(j.idToken, j.refreshToken, +j.expiresIn || 3600);
    return true;
  },
  /* يعيد جلسة المدير بعد تحديث الصفحة، ويجدد الرمز قبل انتهائه (ساعة واحدة) دون طلب الرمز السري مرة أخرى */
  async adminRestore(){
    let s = null; try { s = JSON.parse(sessionStorage.getItem(TK) || 'null'); } catch(e){}
    if(!s || !s.rt) return !!tok;
    if(s.id && s.exp - Date.now() > 120000){ tok = s.id; return true; }
    try {
      const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${CFG.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.rt) });
      if(!r.ok) throw new Error('refresh');
      const j = await r.json();
      keepTok(j.id_token, j.refresh_token, +j.expires_in || 3600);
      return true;
    } catch(e){ tok = null; try { sessionStorage.removeItem(TK); } catch(_){} return false; }
  },
  adminLogout(){ tok = null; try { sessionStorage.removeItem(TK); } catch(e){} },
  /* mode: 'all' | 'id' (+id) | 'date' (+date بصيغة YYYY-MM-DD). يعيد خطة المسح دون تنفيذها */
  async planWipe(o){
    const scores = await this._query('scores', 'at', 1000), players = await this._query('players', 'best', 1000);
    const day = d => d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : '';
    const del = scores.filter(x => o.mode === 'all' || (o.mode === 'id' && x.id === o.id) || (o.mode === 'date' && day(x.at) === o.date));
    const gone = new Set(del.map(x => x._id)), aff = new Set(del.map(x => x.id));
    if(o.mode === 'all') players.forEach(p => { if(p.best > 0) aff.add(p.id); });
    if(o.mode === 'id') aff.add(o.id);
    const upd = [...aff].map(id => { const keep = scores.filter(x => x.id === id && !gone.has(x._id)).map(x => x.score); const cur = players.find(p => p.id === id); return { id, best: keep.length ? Math.max(...keep) : 0, was: cur ? cur.best : 0 }; }).filter(u => players.some(p => p.id === u.id) && u.best !== u.was);
    return { del: del.map(x => x._id), upd, truncated: scores.length >= 1000 };
  },
  async runWipe(plan){
    if(!tok) throw new Error('auth');
    const root = `projects/${CFG.projectId}/databases/(default)/documents`;
    const writes = [...plan.del.map(id => ({ delete: `${root}/scores/${id}` })), ...plan.upd.map(u => ({ update: { name: `${root}/players/${u.id}`, fields: { best: { integerValue: String(u.best) } } }, updateMask: { fieldPaths: ['best'] }, currentDocument: { exists: true } }))];
    for(let i = 0; i < writes.length; i += 400){
      const r = await fetch(`${base()}:commit?key=${CFG.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ writes: writes.slice(i, i + 400) }) });
      if(!r.ok) throw new Error('HTTP ' + r.status);
    }
    return writes.length;
  },
  /* ===== أسئلة المفتش (مجموعة questions): القراءة للجميع، والكتابة للمدير فقط =====
     المستند _meta يدل على أن المدير اعتمد قائمة الأسئلة؛ قبل وجوده تستخدم اللعبة الأسئلة الافتراضية. */
  adminReady(){ return !!tok; },
  /* ===== إعدادات اللعبة من صفحة الإدارة: المستند questions/_cfg =====
     يمر بفحص قواعد Firestore الحالية كأي سؤال (القراءة للجميع والكتابة للمدير فقط) فلا يحتاج نشر قواعد جديدة.
     on = 1 ← «الفتّان» ظاهر في اللعبة، on = 0 ← مخفي. تستبعده قوائم الأسئلة في اللعبة وصفحة الإدارة. */
  async cfgGet(){
    if(!on()) return null;
    try { return cfgOf(dec(await send('GET', url('questions/_cfg')))); }
    catch(e){ if(/HTTP 404/.test(e.message)) return { reporter: true, shirt: '', skin: '', desktop: true }; throw e; }
  },
  async cfgSet(c){
    const root = `projects/${CFG.projectId}/databases/(default)/documents`;
    const show = c.reporter !== false, desk = c.desktop !== false;
    await this._commit([{ update: { name: `${root}/questions/_cfg`, ...encDoc({ id: '_cfg', q: 'game settings', qEn: '', a1: 'reporter', a2: show ? 'shown' : 'hidden', a3: hexOk(c.shirt), a1En: hexOk(c.skin), a2En: desk ? 'allowed' : 'blocked', a3En: '', img: '', on: show ? 1 : 0, ord: -1, at: new Date() }) } }]);
  },
  async quizList(){
    if(!on()) return null;
    const out = [];
    let page = '';
    for(let i = 0; i < 5; i++){
      const r = await send('GET', url('questions', '?pageSize=300' + (page ? '&pageToken=' + encodeURIComponent(page) : '')));
      (r.documents || []).forEach(d => out.push(dec(d)));
      if(!r.nextPageToken) break;
      page = r.nextPageToken;
    }
    const meta = out.find(d => d._id === '_meta') || null, cfg = out.find(d => d._id === '_cfg') || null;
    return { seeded: !!meta, list: out.filter(d => d._id !== '_meta' && d._id !== '_cfg'), cfg: cfg ? cfgOf(cfg) : null };
  },
  _qDoc(q){
    const a = q.a || [], e = q.aEn || [];
    return { id: q.id, q: q.q, qEn: q.qEn || '', a1: a[0] || '', a2: a[1] || '', a3: a[2] || '', a1En: e[0] || '', a2En: e[1] || '', a3En: e[2] || '', img: q.img || '', on: q.on ? 1 : 0, ord: Math.round(+q.ord || 0), at: new Date() };
  },
  async _commit(writes){
    if(!tok) throw new Error('auth');
    for(let i = 0; i < writes.length; i += 400){
      const r = await fetch(`${base()}:commit?key=${CFG.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ writes: writes.slice(i, i + 400) }) });
      if(!r.ok) throw new Error('HTTP ' + r.status);
    }
  },
  /* حفظ سؤال (إضافة أو تعديل). seedWith: الأسئلة الافتراضية تُكتب مع أول تعديل حتى تصبح قابلة للتحرير والحذف */
  async quizSave(q, seedWith){
    const root = `projects/${CFG.projectId}/databases/(default)/documents`;
    const put = x => ({ update: { name: `${root}/questions/${x.id}`, ...encDoc(this._qDoc(x)) } });
    const writes = (seedWith || []).filter(x => !q || x.id !== q.id).map(put);
    if(q) writes.push(put(q));
    if(seedWith) writes.push({ update: { name: `${root}/questions/_meta`, ...encDoc({ seeded: 1, at: new Date() }) } });
    await this._commit(writes);
  },
  async quizDelete(id, seedWith){
    const root = `projects/${CFG.projectId}/databases/(default)/documents`;
    const writes = [];
    if(seedWith){
      seedWith.filter(x => x.id !== id).forEach(x => writes.push({ update: { name: `${root}/questions/${x.id}`, ...encDoc(this._qDoc(x)) } }));
      writes.push({ update: { name: `${root}/questions/_meta`, ...encDoc({ seeded: 1, at: new Date() }) } });
    } else writes.push({ delete: `${root}/questions/${id}` });
    await this._commit(writes);
  },
  /* إعادة ضبط الأسئلة: يحذف كل الأسئلة المحفوظة ومستند _meta، فتعود اللعبة وصفحة الإدارة إلى الأسئلة الافتراضية */
  async quizReset(){
    if(!tok) throw new Error('auth');
    const root = `projects/${CFG.projectId}/databases/(default)/documents`;
    const r = await this.quizList();
    const ids = (r ? r.list.map(d => d._id) : []).concat('_meta');
    await this._commit(ids.map(id => ({ delete: `${root}/questions/${id}` })));
    return ids.length - 1;
  },
  /* لوحة المتصدرين العامة للموظفين فقط؛ الضيوف يظهرون في صفحة الإدارة */
  async top(n){ if(!on()) return []; return (await this._query('players', 'best', (n || 10) + 20)).filter(p => p.best > 0 && !isGuest(p.id)).slice(0, n || 10); },
  async logins(n){ if(!on()) return []; return this._query('logins', 'at', n || 200); },
  async scores(n){ if(!on()) return []; return this._query('scores', 'at', n || 200); },
  async players(n){ if(!on()) return []; return this._query('players', 'last', n || 500); }
};
root.Online = Online;
})(typeof window !== 'undefined' ? window : this);
