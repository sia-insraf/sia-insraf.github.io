(() => {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const app = document.getElementById('app');

  // ---------- أدوات صغيرة ----------
  // append الأصلية تطبع «null» نصًّا في الصفحة، بخلاف el() التي تتجاهله.
  // فكل إضافة فيها شرط تمرّ من هنا.
  const add = (p, ...ks) => { p.append(...ks.flat(Infinity).filter((k) => k != null && k !== false)); return p; };

  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'style') e.style.cssText = v;
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k === 'value' || k === 'checked') e[k] = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      e.append(k.nodeType ? k : arNum(String(k)));
    }
    return e;
  }

  // الأرقام تُعرض عربية (٢٥)، لكن رموز الصفوف تبقى كما هي لأنها اصطلاح إنجليزي:
  // G5A تبقى G5A لا G٥A. القاعدة: رقم ملاصق لحرف لاتيني لا يُحوَّل.
  // أيقونة مرسومة بخط واحد: الإيموجي يطلع كرتونًا ملوّنًا على تلفزيون ٦٥ بوصة،
  // ولا يرث لون النص ولا وزنه، فيبدو ملصقًا لا جزءًا من التصميم
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    parent: 'M8 10.5a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Zm8 0a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2'
      + 'M3.2 18.7c0-2.3 2.1-3.7 4.8-3.7s4.8 1.4 4.8 3.7M13.4 15.4c.8-.3 1.7-.4 2.6-.4 2.7 0 4.8 1.4 4.8 3.7',
    sound: 'M4 9.5h3.2L12 5.6v12.8L7.2 14.5H4zM16 9.2a4 4 0 0 1 0 5.6M18.8 6.4a8 8 0 0 1 0 11.2',
  };
  function icon(name, cls) {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'ico' + (cls ? ' ' + cls : ''));
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', ICONS[name]);
    s.append(p);
    return s;
  }

  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const arNum = (s) => String(s == null ? '' : s)
    .replace(/[A-Za-z]*\d+[A-Za-z]*/g, (m) => (/[A-Za-z]/.test(m) ? m : m.replace(/\d/g, (d) => AR_DIGITS[+d])));

  const arDigits = (s) => String(s || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const norm = (s) => arDigits(s)
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/\s+/g, '').toLowerCase();

  // كلمات الاسم للمطابقة: بدون حركات ولا "ال" التعريف، و«عبد الله» تُعامل ككلمة وحدة
  function nameWords(s) {
    return arDigits(s)
      .replace(/[ً-ْـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/(^|\s)(عبد|ابو|بو|ام|اب)\s+/g, '$1$2')
      .toLowerCase()
      .split(/[\s._-]+/)
      .filter((w) => w && !/^(بن|ابن|بنت|آل)$/.test(w))
      .map((w) => (w.length > 4 ? w.replace(/^ال/, '') : w))
      .filter(Boolean);
  }

  // كم يشبه الاسم القديم (a) الاسم الجديد (b)؟ 0 = ما يشبه، 100 = مطابق
  function nameScore(a, b) {
    if (!a.length || !b.length) return 0;
    const has = (w) => b.some((x) => x === w || (x.length > 3 && w.length > 3 && (x.startsWith(w) || w.startsWith(x))));
    const sameEnds = a[0] === b[0] && a[a.length - 1] === b[b.length - 1];
    const covered = a.filter(has).length;
    if (covered < a.length && !sameEnds) return 0;
    // 100 للتطابق الحرفي فقط. بدون هذا السقف كان الأخوان «عبدالله فهد المطيري»
    // و«عبدالله سعد المطيري» يسجّلان 100 معًا أمام «عبدالله المطيري»، فيمرّان
    // كمطابقة مؤكدة ويتبادلان الاسمين بلا أي تنبيه.
    if (a.join(' ') === b.join(' ')) return 100;
    let s = (covered / a.length) * 50;
    if (a[0] === b[0]) s += 25;
    if (a[a.length - 1] === b[b.length - 1]) s += 25;
    return Math.min(95, Math.round(s));
  }

  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* ignore */ } };

  // جهاز المسؤول: يُعلَّم عند فتح صفحة التوزيع، وعليه وحده يظهر زرها في الرئيسية
  const isAdmin = () => lsGet('km-admin') === '1';

  // وجهة ثابتة لهذا الجهاز (للتلفزيونات): الرابط الواحد يفتحها مباشرة عند التشغيل
  const homeTarget = () => { try { return JSON.parse(lsGet('km-home-target') || 'null'); } catch { return null; } };
  const setHomeTarget = (t) => lsSet('km-home-target', t ? JSON.stringify(t) : null);
  // موعد الفتح التلقائي. 0 = لم يبدأ، -1 = أُلغي أو نُفّذ لهذا التشغيل.
  // يُحفظ كوقت لا كعنصر في الصفحة: إعادة رسم الرئيسية (تحدث عند أول وصول
  // للبيانات من Firebase) كانت تمسح البطاقة فيموت العدّاد قبل أن يفتح الشاشة.
  let autoAt = 0;

  const timeFmt = new Intl.DateTimeFormat('ar-KW-u-nu-arab', { hour: 'numeric', minute: '2-digit' });
  const dateFmt = new Intl.DateTimeFormat('ar-KW-u-nu-arab', { weekday: 'long', day: 'numeric', month: 'long' });

  // أطول كلمة في الاسم تحدّد كم نصغّر الخط، حتى لا تنكسر «عبدالوهاب» إلى «عبدالوها/ب»
  function longestWord(n) {
    let longest = 0;
    for (const w of String(n || '').trim().split(/\s+/)) longest = Math.max(longest, w.length);
    return longest;
  }
  function fitName(n) {
    const longest = longestWord(n);
    return longest <= 6 ? 1 : Math.max(0.7, 6 / longest);
  }

  // عدّاد الانتظار بالدقائق والثواني — يبيّن للمسؤول كم صار للطالب واقفًا
  function waited(t) {
    const e = Math.max(0, Math.floor((now() - t) / 1000));
    return arNum(`${Math.floor(e / 60)}:${String(e % 60).padStart(2, '0')}`);
  }

  // جمع عربي سليم على نمط ago(): اسم واحد، اسمان، ٣ أسماء، ١١ اسمًا
  function plural(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    return `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`;
  }
  const names = (n) => plural(n, 'اسم واحد', 'اسمان', 'أسماء', 'اسمًا');
  const pupils = (n) => plural(n, 'طالب واحد', 'طالبان', 'طلبة', 'طالبًا');

  function ago(t) {
    const m = Math.floor((now() - t) / 60000);
    if (m < 1) return 'الآن';
    if (m === 1) return 'قبل دقيقة';
    if (m === 2) return 'قبل دقيقتين';
    if (m <= 10) return `قبل ${m} دقائق`;
    return `قبل ${m} دقيقة`;
  }

  // ---------- الرابط والرمز ----------
  const hashParams = () => new URLSearchParams(location.hash.replace(/^#/, ''));
  let P = hashParams();
  const KEY = P.get('k') || lsGet('km-key') || '';
  if (P.get('k')) lsSet('km-key', KEY);
  // وسيط db يُقبل أثناء التجربة على الجهاز فقط. على الإنترنت يُتجاهل: وإلا كفى رابط
  // واحد فيه db=قاعدة-المهاجم ليُرسل له رمز المدرسة وكل الأسماء بمجرد فتح الصفحة.
  const ONDEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const dbParam = ONDEV ? P.get('db') : '';
  const DB = (dbParam || CFG.dbUrl || '').replace(/\/+$/, '');
  // صفحة ولي الأمر: رابطها يحمل رمز الطالب ومفتاح صندوق الطلبات فقط، بلا رمز
  // المدرسة. فلا تقرأ الأسماء ولا تفتح بثًا — تكتب طلبها وتسكّر.
  // الأولاد محفوظون على جهاز ولي الأمر: يفتح رابط كل ولد مرة، فتصير صفحة واحدة.
  const LS_KIDS = 'km-kids';
  const kidsStored = () => { try { const a = JSON.parse(lsGet(LS_KIDS) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
  const PARENT = !!DB && (!!P.get('p') || !!P.get('i')
    || (!KEY && !P.get('k') && !P.get('v') && kidsStored().length > 0));
  const REMOTE = !!(DB && KEY) && !PARENT;

  function link(v, extra) {
    const p = new URLSearchParams();
    if (KEY) p.set('k', KEY);
    if (dbParam) p.set('db', dbParam);
    if (v && v !== 'home') p.set('v', v);
    for (const [k, val] of Object.entries(extra || {})) p.set(k, val);
    return '#' + p.toString();
  }
  const absLink = (v, extra) => location.href.split('#')[0] + link(v, extra);

  // بصمة الرقم المدني: الرقم لا يُحفظ عندنا ولا يخرج من الجهاز — نقارن البصمة وحدها،
  // والملح (salt) خاص بالمدرسة حتى لا تصلح جداول جاهزة لكشف الأرقام من البصمات.
  async function idHash(salt, id) {
    const digits = arDigits(String(id || '')).replace(/\D/g, '');
    if (digits.length < 8 || !salt) return '';
    const buf = new TextEncoder().encode(`${salt}:${digits}`);
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
  }

  function newKey() {
    const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
    const a = new Uint8Array(24);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => abc[b % abc.length]).join('');
  }

  // ---------- الحالة والمزامنة ----------
  let root = {};
  let ready = !REMOTE;
  let status = REMOTE ? 'connecting' : 'local';
  const subs = new Set();
  let emitQueued = false;
  function emit() {
    if (emitQueued) return;
    emitQueued = true;
    setTimeout(() => {
      emitQueued = false;
      // خطأ في مشترك واحد كان يوقف بقية الصفحة عن التحديث
      subs.forEach((f) => { try { f(); } catch { /* نكمل البقية */ } });
    }, 0);
  }
  function setStatus(s) { if (status !== s) { status = s; emit(); } }

  // رابط آمن للعرض: https فقط، حتى لا يتحوّل حقل الخريطة إلى منفّذ أكواد
  function safeUrl(u) {
    try { return new URL(String(u || '')).protocol === 'https:' ? String(u) : ''; }
    catch { return ''; }
  }

  // مفاتيح تفسد الكائنات لو وصلت من مسار في قاعدة البيانات
  const BAD_KEY = new Set(['__proto__', 'prototype', 'constructor']);
  function setAt(path, val) {
    const parts = String(path || '').split('/').filter(Boolean);
    if (parts.some((p) => BAD_KEY.has(p))) return;
    if (!parts.length) { root = (val && typeof val === 'object') ? val : {}; return; }
    let o = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!o[parts[i]] || typeof o[parts[i]] !== 'object') o[parts[i]] = {};
      o = o[parts[i]];
    }
    const last = parts[parts.length - 1];
    if (val == null) delete o[last]; else o[last] = val;
  }

  // ساعة الخادم. جهاز بساعة غلط كان يفرّغ الشاشة (كل النداءات «ليست اليوم»)
  // أو يُخرج الجميع فورًا، والمؤشر يقول «متصل» طوال الوقت.
  let skew = 0;
  const now = () => Date.now() + skew;
  function syncClock(r) {
    const h = r && r.headers && r.headers.get('Date');
    if (!h) return;
    const t = Date.parse(h);
    if (Number.isFinite(t)) skew = t - Date.now();
  }
  const clockOff = () => Math.abs(skew) > 120000;

  const SV = { '.sv': 'timestamp' };
  function localize(d) {
    if (d && typeof d === 'object') {
      if (d['.sv']) return now();
      const o = {};
      for (const k in d) o[k] = localize(d[k]);
      return o;
    }
    return d;
  }

  function applyLocal(method, path, data) {
    if (method === 'DELETE') setAt(path, null);
    else if (method === 'PATCH') for (const [k, v] of Object.entries(data)) setAt((path ? path + '/' : '') + k, v);
    else setAt(path, data);
  }

  function getAt(path) {
    let o = root;
    for (const p of String(path || '').split('/').filter(Boolean)) {
      if (!o || typeof o !== 'object') return undefined;
      o = o[p];
    }
    return o;
  }
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  // المسارات التي ستتغيّر فعلًا، حتى نعرف ما الذي نرجعه لو فشل الحفظ
  function touched(method, path, data) {
    if (method === 'PATCH') return Object.keys(data || {}).map((k) => (path ? path + '/' : '') + k);
    return [path];
  }

  async function write(method, path, data) {
    // نلتقط الحالة قبل التعديل: لو فشل الحفظ نرجعها، وإلا بقيت الواجهة تكذب —
    // الجوال يقول «تم النداء» وما وصل الخادم شيء ولا تعرف الشاشة به.
    const before = touched(method, path, data).map((p) => [p, clone(getAt(p))]);
    applyLocal(method, path, localize(data));
    emit();
    if (!REMOTE) { saveLocal(); return true; }
    // بلا مهلة قد يبقى الطلب معلّقًا إلى الأبد فيُبتلع النداء بصمت
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const url = `${DB}/schools/${encodeURIComponent(KEY)}${path ? '/' + path : ''}.json`;
      const r = await fetch(url, {
        method, signal: ctrl.signal,
        body: method === 'DELETE' ? undefined : JSON.stringify(data),
      });
      syncClock(r);
      if (!r.ok) {
        let why = '';
        try { const j = await r.json(); why = j && j.error ? String(j.error) : ''; } catch { /* بلا نص */ }
        throw new Error(`${r.status}${why ? ' — ' + why : ''}`);
      }
      return true;
    } catch (err) {
      for (const [p, v] of before) setAt(p, v);
      emit();
      // رقم الخطأ يفرّق بين شبكة مقطوعة وقاعدة ترفض الكتابة — بدونه نحن عميان
      const code = String((err && err.message) || '');
      const why = /^\d{3}/.test(code) ? ` (${code})` : '';
      toast(`لم يُحفظ${why} — تأكّد من الاتصال`, 'err', { label: 'أعد المحاولة', fn: () => write(method, path, data) });
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  // اتصال مباشر مع Firebase (بدون مكتبات) عن طريق EventSource
  let es = null;
  let lastBeat = Date.now();
  function connect() {
    if (es) es.close();
    // المعالجات تُغلق على `cur` لا على `es` المتحوّل: بث قديم كان يقلب حالة
    // البث الجديد إلى «غير متصل» بعد أن استبدلناه.
    const cur = new EventSource(`${DB}/schools/${encodeURIComponent(KEY)}.json`);
    es = cur;
    const mine = () => cur === es;
    const beat = () => { if (mine()) lastBeat = Date.now(); };
    cur.onopen = () => { beat(); if (mine()) setStatus(ready ? 'ok' : 'connecting'); };
    cur.addEventListener('put', (e) => {
      if (!mine()) return;
      beat();
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      setAt(m.path, m.data);
      ready = true;
      setStatus('ok');
      emit();
    });
    cur.addEventListener('patch', (e) => {
      if (!mine()) return;
      beat();
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      for (const [k, v] of Object.entries(m.data || {})) setAt(m.path.replace(/\/$/, '') + '/' + k, v);
      emit();
    });
    cur.addEventListener('keep-alive', () => { beat(); if (mine() && ready) setStatus('ok'); });
    // رمز غير صالح: نغلق المصدر وإلا أعاد المتصفح المحاولة إلى الأبد
    cur.addEventListener('cancel', () => { setStatus('denied'); cur.close(); if (mine()) es = null; });
    cur.onerror = () => { if (mine() && cur.readyState !== 1) setStatus('off'); };
  }

  // الوضع التجريبي: البيانات محفوظة على هذا الجهاز وتتزامن بين تبويبات المتصفح نفسه
  const LS_STATE = 'km-local-state-v2';
  let bc = null;
  function loadLocal() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(LS_STATE)); } catch { s = null; }
    if (!s || typeof s !== 'object') {
      root = window.SEED ? JSON.parse(JSON.stringify(window.SEED)) : {};
      saveLocal(true);
      return;
    }
    root = s;
  }
  function saveLocal(silent) {
    lsSet(LS_STATE, JSON.stringify(root));
    if (!silent && bc) bc.postMessage(1);
  }

  if (REMOTE) {
    // شاشة التلفزيون لا تكتب شيئًا أبدًا، فلولا هذا النداء ما عرفت وقت الخادم.
    // نكتب `.sv: timestamp` في مسار واحد تافه لأن Firebase يعيد القيمة محلولة في الرد،
    // وترويسة Date وحدها لا تُقرأ عبر النطاقات ما لم يسمح الخادم بكشفها.
    const resync = () => fetch(`${DB}/schools/${encodeURIComponent(KEY)}/clock.json`, {
      method: 'PUT', body: JSON.stringify(SV),
    }).then(async (r) => {
      const was = skew;
      syncClock(r);
      const t = Number(await r.text());
      if (Number.isFinite(t) && t > 1e12) skew = t - Date.now();
      // الساعة تغيّرت بعد أول رسم: نعيد الرسم فورًا بدل شاشة فاضية تنتظر الدورة التالية
      if (Math.abs(skew - was) > 1000) emit();
    }).catch(() => { /* نعتمد ساعة الجهاز */ });
    resync();
    connect();
    // إذا انقطع البث بصمت (مهم للتلفزيونات) نعيد الاتصال
    setInterval(() => { if (Date.now() - lastBeat > 75000) { setStatus('off'); lastBeat = Date.now(); connect(); } }, 20000);
    // المؤقّت وحده قد يتأخر 95 ثانية — وأكثر على جوال مقفل يخنق المؤقتات.
    // رجوع الشبكة أو عودة الصفحة للواجهة إشارة مباشرة نعيد عندها الاتصال فورًا.
    const wake = () => { if (Date.now() - lastBeat > 20000) { setStatus('off'); resync(); connect(); } };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });
  } else if (!PARENT) {
    loadLocal();
    try { bc = new BroadcastChannel('km'); bc.onmessage = () => { loadLocal(); emit(); }; } catch { bc = null; }
    window.addEventListener('storage', (e) => { if (e.key === LS_STATE) { loadLocal(); emit(); } });
  }

  // ---------- التحديث الذاتي ----------
  // التلفزيون يفتح الصفحة مرة واحدة ويبقى شهورًا، فرفع ?v= وحده لا يصله أبدًا.
  // نسأل الخادم عن رقم النسخة، وإذا تغيّر: الشاشة تعيد تحميل نفسها (لا أحد عندها)،
  // وبقية الصفحات تعرض زر تحديث حتى لا نقاطع أحدًا في منتصف النداء.
  const APP_V = (() => {
    const s = document.querySelector('script[src*="app.js"]');
    const m = s && s.getAttribute('src').match(/[?&]v=([\w.]+)/);
    return m ? m[1] : '';
  })();
  let updateSeen = false;
  async function checkUpdate() {
    if (!APP_V || updateSeen || !navigator.onLine) return;
    try {
      const r = await fetch(`index.html?_=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return;
      const m = (await r.text()).match(/app\.js\?v=([\w.]+)/);
      if (!m || m[1] === APP_V) return;
      updateSeen = true;
      if (document.body.className === 'page-screen') location.reload();
      else toast('فيه نسخة جديدة من الموقع', 'ok', { label: 'حدّث الآن', fn: () => location.reload() });
    } catch { /* الشبكة، نعيد المحاولة لاحقًا */ }
  }
  setInterval(checkUpdate, 15 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
  setTimeout(checkUpdate, 20000);

  // ---------- قراءة البيانات ----------
  const cmpText = (a, b) => String(a).localeCompare(String(b), 'ar', { numeric: true });

  // معلومات الصف من اسمه: "G5A" ← صف 5 شعبة A، "بنات G6" ← بنات صف 6
  function classInfo(label) {
    const L = arDigits(label).trim();
    // الصيغة المعتمدة: BG1A — B/G للفئة (بنين/بنات)، ثم G للمرحلة، ثم رقمها، ثم الشعبة
    const m = L.match(/^([BG])\s*G\s*(\d{1,2})\s*([A-Za-z])?$/i);
    if (m) {
      return {
        n: Number(m[2]),
        sec: (m[3] || '').toUpperCase(),
        girls: m[1].toUpperCase() === 'G',
      };
    }
    // صيغ قديمة ما زالت في البيانات: G5A و«بنات G6» وأسماء الرعاية
    const old = L.match(/(\d{1,2})\s*([A-Za-z])?/);
    return {
      n: old ? Number(old[1]) : null,
      sec: old && old[2] ? old[2].toUpperCase() : '',
      girls: /بنات/.test(L),
    };
  }
  // رمز الصف بالصيغة المعتمدة، لتوليد الروابط
  const classCode = (i) => (i.girls ? 'GG' : 'BG') + i.n + (i.sec || '');
  function cmpClass(a, b) {
    const x = classInfo(a);
    const y = classInfo(b);
    return (x.girls ? 1 : 0) - (y.girls ? 1 : 0)
      || (x.n ?? 99) - (y.n ?? 99)
      || cmpText(x.sec, y.sec)
      || cmpText(a, b);
  }

  const buildings = () => Object.entries(root.buildings || {})
    .map(([id, b]) => ({ id, ...b }))
    .sort((a, b) => (a.order || 0) - (b.order || 0) || cmpText(a.id, b.id));
  const bld = (id) => (root.buildings || {})[id] || {};
  const bldName = (id) => bld(id).name || 'بدون مبنى';
  const students = () => Object.entries(root.students || {}).map(([id, s]) => ({ id, ...s }));
  // الصفوف = صفوف الطلبة + صفوف مُعلَنة بلا طلبة بعد (شعبة جديدة قبل توزيعها)
  const classesOf = (bid) => {
    const set = new Set();
    for (const s of students()) if (!bid || s.b === bid) set.add(s.c || '—');
    if (!bid) for (const c of Object.keys(root.classes || {})) set.add(c);
    return [...set].sort(cmpClass);
  };
  // مفاتيح Firebase تمنع هذه الرموز، ولولا المنع لانكسر المسار محليًا كذلك
  const badClass = (c) => !c || c.length > 12 || /[.#$[\]/]/.test(c);
  // الرقم السري لصفحة التوزيع — فاضي = بدون قفل
  const adminPin = () => String((root.settings || {}).pin || '').trim();
  // رقم ثانٍ للوحة «من في المدرسة الآن». لوحة المتابعة مشتركة مع مشرفي المباني،
  // فمن عنده رقمها كان يفتح سجل الحضور أيضًا. فاضٍ = يرجع لرقم التوزيع.
  const livePin = () => String((root.settings || {}).pin2 || '').trim() || adminPin();
  const liveUnlocked = () => { const p = livePin(); return !p || lsGet('km-unlock2') === p; };
  // الجهاز مفتوح إذا حفظ نفس الرقم الحالي، فتغيير الرقم يقفل كل الأجهزة تلقائيًا
  const unlocked = () => { const p = adminPin(); return !p || lsGet('km-unlock') === p; };

  const minutes = () => {
    const m = Number((root.settings || {}).minutes);
    return Number.isFinite(m) && m >= 0 ? m : 20;
  };
  const isToday = (t) => new Date(t).toDateString() === new Date(now()).toDateString();

  // حالة الطالب اليوم: none (لم يُنادَ) | called (وصل ولي الأمر) | out (خرج)
  // الطالب الذي طالت مدة انتظاره يبقى `called` مع علم `late`. لا نختلق له وقت
  // خروج: الاختلاق كان يمسحه من الشاشة ومن يد المسؤول وولي أمره ما زال واقفًا.
  function stateOf(id) {
    const c = (root.calls || {})[id];
    if (!c || typeof c.t !== 'number' || !isToday(c.t)) return { st: 'none' };
    if (typeof c.o === 'number') return { st: 'out', t: c.t, o: c.o };
    const m = minutes();
    // r: طلب ولي الأمر لا نداء المواقف — نميّزه في العرض
    if (m > 0 && now() - c.t > m * 60000) return { st: 'called', t: c.t, r: c.r, late: true };
    return { st: 'called', t: c.t, r: c.r };
  }

  // ---------- صندوق طلبات أولياء الأمور ----------
  // ولي الأمر يكتب في صندوق منفصل لا يعرف رمز المدرسة. أي جهاز مدرسة مفتوح
  // يحوّل الطلب إلى نداء ثم يمسحه من الصندوق — وكلما قصر عمر الطلب في الصندوق
  // قلّ ما يراه غيره. التكرار غير ضار: النداء نفسه والحذف مرة واحدة يكفي.
  const REQ_MAX_AGE = 10 * 60000;
  const inWindow = (t) => {
    const s = root.settings || {};
    if (typeof s.h1 !== 'number' || typeof s.h2 !== 'number') return true;
    const d = new Date(t);
    const m = d.getHours() * 60 + d.getMinutes();
    return m >= s.h1 && m <= s.h2;
  };
  // الرمز إما من رابط فردي (p) أو بصمة الرقم المدني (h)
  const studentByTok = (tok) => Object.keys(root.students || {})
    .find((id) => root.students[id] && (root.students[id].p === tok || root.students[id].h === tok));

  let inboxEs = null;
  let inboxKey = null;
  const reqSeen = new Set();

  function dropReq(k, tok) {
    return fetch(`${DB}/inbox/${encodeURIComponent(k)}/${encodeURIComponent(tok)}.json`, { method: 'DELETE' })
      .catch(() => { /* يعيد جهاز آخر المحاولة */ });
  }

  // حالة الرحلة كما يراها ولي الأمر: ١ جاري التجهيز، ٢ تم التسليم.
  // تُكتب خارج عقدة المدرسة لأن ولي الأمر لا يقرأ منها شيئًا.
  function tripState(key, tok, st) {
    if (!DB || !key || !tok) return;
    fetch(`${DB}/trip/${encodeURIComponent(key)}/${encodeURIComponent(tok)}.json`, {
      method: 'PATCH', body: JSON.stringify({ s: st, c: SV }),
    }).catch(() => { /* إشعار تقدّم، لا يستحق إزعاج أحد لو فشل */ });
  }

  function applyReq(k, tok, v) {
    const id = studentByTok(tok);
    // رمز مجهول أو قديم أو طلب بائت: نمسحه ولا ننادي
    if (!id || !inWindow(v.t) || now() - v.t > REQ_MAX_AGE) { dropReq(k, tok); return; }
    if (stateOf(id).st === 'none') {
      const call = { t: SV, r: 1 };
      if (typeof v.d === 'number') call.d = v.d;
      // النداء أولًا بالحقول التي تعرفها القواعد القديمة، ثم رمز ولي الأمر وحده.
      // لو كانت قواعد Firebase أقدم من هذه النسخة رفضت الحقل الجديد — ولو كان
      // داخل نفس الكتابة لرفضت النداء كله، فيتوقف طلب ولي الأمر بلا سبب ظاهر.
      write('PUT', `calls/${id}`, call).then((good) => {
        if (good) write('PATCH', `calls/${id}`, { w: tok });
      });
      // ولي الأمر ضغط ثم ما سمع شيئًا. الآن يعرف أن طلبه وصل وأن ولده يُجهَّز
      tripState(k, tok, 1);
    }
    dropReq(k, tok);
  }

  function queueReq(k, tok, v) {
    if (!tok || !v || typeof v.t !== 'number' || reqSeen.has(tok)) return;
    reqSeen.add(tok);
    // تأخير عشوائي صغير حتى لا تتسابق أربع شاشات على نفس الكتابة في اللحظة نفسها
    setTimeout(() => { reqSeen.delete(tok); applyReq(k, tok, v); }, 150 + Math.random() * 1200);
  }

  function inboxWatch() {
    if (!REMOTE || !ready) return;
    const k = String((root.settings || {}).inbox || '');
    if (k === inboxKey) return;
    inboxKey = k;
    if (inboxEs) { inboxEs.close(); inboxEs = null; }
    if (!k) return;
    const cur = new EventSource(`${DB}/inbox/${encodeURIComponent(k)}.json`);
    inboxEs = cur;
    const take = (path, data) => {
      if (cur !== inboxEs || data == null) return;
      const p = String(path || '/').replace(/^\/+|\/+$/g, '');
      if (!p) { for (const [tok, v] of Object.entries(data)) queueReq(k, tok, v); return; }
      if (p.includes('/')) return; // حقل داخل طلب: ننتظر الطلب كاملًا
      queueReq(k, p, data);
    };
    const on = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } take(m.path, m.data); };
    cur.addEventListener('put', on);
    cur.addEventListener('patch', on);
    cur.addEventListener('cancel', () => { cur.close(); if (cur === inboxEs) { inboxEs = null; inboxKey = null; } });
  }
  if (REMOTE) setInterval(inboxWatch, 3000);

  // ---------- بثّ المناطق ----------
  // ما يصل المدرسة رقمٌ واحد لكل ولي أمر: ١ في الطريق، ٢ استعدوا، ٣ نزّلوه.
  // يُعرض للمواقف والإدارة فقط — لا على شاشة المبنى ولا في صفحة المعلمة،
  // لأنه إشارة تشغيلية لا خبرٌ عن مكان أحد.
  let tripEs = null;
  let tripKey = null;
  const zones = new Map(); // رمز ولي الأمر ← { z, u }
  const ZONE_TTL = 15 * 60000;
  function zoneFor(id) {
    const c = (root.calls || {})[id];
    const v = c && c.w ? zones.get(c.w) : null;
    if (!v || !v.z) return 0;
    // منطقة قديمة تكذب: ولي أمر أغلق صفحته قبل نصف ساعة ليس «عند البوابة»
    if (v.u && now() - v.u > ZONE_TTL) return 0;
    return v.z;
  }
  // صورة ولي الأمر تُجلب عند أول نداء له وتبقى في الذاكرة. لا تدخل المزامنة
  // الحيّة: صورة واحدة أكبر من قائمة المدرسة كلها.
  const avas = new Map();
  function avaFor(id) {
    const c = (root.calls || {})[id];
    const tok = c && c.w;
    if (!tok) return '';
    if (avas.has(tok)) return avas.get(tok) || '';
    avas.set(tok, '');
    fetch(`${DB}/pa/${encodeURIComponent(tok)}.json`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => { if (v && typeof v.a === 'string') { avas.set(tok, v.a); emit(); } })
      .catch(() => { /* بلا صورة، والنداء يمشي */ });
    return '';
  }

  // سجلّ اليوم: من دخل ومتى، ومن خرج ومتى. خارج عقدة المدرسة مثل بقية السجلات
  let dayLog = { i: {}, o: {} };
  let dayLogFor = '';
  async function loadDay(force) {
    const d = ymd();
    if (!force && dayLogFor === d) return dayLog;
    const v = await readAt(`${atRoot()}/${d}`);
    dayLog = { i: (v && v.i) || {}, o: (v && v.o) || {} };
    dayLogFor = d;
    return dayLog;
  }
  // نسخة ثانية مرتّبة بالطالب. البيانات مرتّبة باليوم تجيب «من هنا الآن» بطلب
  // واحد، لكن «سجل فلان للسنة» كان يحتاج قراءة ١٨٠ عقدة يوم. هذه تجيبه بطلب
  // واحد وسبعة كيلوبايت. عقدة اليوم تبقى المرجع، و«أعد بناء السجل» يولّد هذه منها.
  const syRoot = () => `sy/${encodeURIComponent(KEY || 'demo')}`;
  const markIn = (id) => {
    const d = ymd();
    writeAt('PATCH', `${syRoot()}/${id}/${d}`, { i: SV }).catch(() => { /* يُصلحه إعادة البناء */ });
    return writeAt('PUT', `${atRoot()}/${d}/i/${id}`, SV);
  };
  const markOutAt = (id) => {
    const d = ymd();
    writeAt('PATCH', `${syRoot()}/${id}/${d}`, { o: SV }).catch(() => { /* يُصلحه إعادة البناء */ });
    return writeAt('PUT', `${atRoot()}/${d}/o/${id}`, SV);
  };

  // وقت الجرس بالدقائق من منتصف الليل. من وصل بعده متأخر.
  const bellMin = () => {
    const v = Number((root.settings || {}).bell);
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  const isLate = (t) => {
    const b = bellMin();
    if (!b || !t) return false;
    const d = new Date(t);
    return d.getHours() * 60 + d.getMinutes() > b;
  };

  function tripWatch() {
    if (!REMOTE) return;
    const k = String((root.settings || {}).inbox || '');
    if (!k || k === tripKey) return;
    if (tripEs) tripEs.close();
    tripKey = k;
    zones.clear();
    const cur = new EventSource(`${DB}/trip/${encodeURIComponent(k)}.json`);
    tripEs = cur;
    const take = (path, data) => {
      const p = String(path || '/').replace(/^\/+|\/+$/g, '');
      if (!p) {
        zones.clear();
        for (const [tok, v] of Object.entries(data || {})) zones.set(tok, v);
      } else {
        const [tok, field] = p.split('/');
        if (!tok) return;
        if (field) { const o = zones.get(tok) || {}; o[field] = data; zones.set(tok, o); }
        else if (data == null) zones.delete(tok);
        else zones.set(tok, data);
      }
      emit();
    };
    const on = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } take(m.path, m.data); };
    cur.addEventListener('put', on);
    cur.addEventListener('patch', on);
    cur.addEventListener('cancel', () => { cur.close(); if (cur === tripEs) { tripEs = null; tripKey = null; } });
  }
  if (REMOTE) setInterval(tripWatch, 3000);

  // ---------- النقاط والحضور ----------
  // تعيش كلها **خارج** schools/<KEY>، لأن كل جهاز ينزّل تلك العقدة كاملة عبر
  // EventSource: لو سكنت هنا لنزّل كل تلفزيون سجلّ سنة كاملة في كل إقلاع.
  // هنا نقرأ عند الطلب فقط، فلا يُضاف بايت واحد إلى مزامنة النداء.
  //   pt/<KEY>/t/<طالب>           الرصيد (ذاكرة سريعة، تُبنى من w عند الحاجة)
  //   pt/<KEY>/w/<أسبوع>/<طالب>/<بند>  النقاط الحقيقية: لكل (طالب، أسبوع، بند) كاتب واحد
  //   pt/<KEY>/g/<أسبوع>/<صف>/<بند>    وسم «مُنح هذا الأسبوع» حتى لا يُمنح مرتين
  //   at/<KEY>/<يوم>/a/<طالب>     غائب (الافتراضي حاضر: نسجّل الغياب وحده)
  //   at/<KEY>/<يوم>/d/<صف>       وقت تسجيل الصف، وبه نعرف من لم يسجّل
  const PTS = { a: 10, b: 50, p: 20, n: 30, x: 150, s: 50, c: 100 };
  const CRIT = {
    a: 'الحضور', b: 'السلوك', p: 'الاستعداد', n: 'المشاركة',
    x: 'التميّز', s: 'الخدمة', c: 'تحدي الفصل',
  };
  const PART_MAX = 3; // أكثر ما ترشّحه معلمة المادة في الأسبوع

  const pad2 = (n) => String(n).padStart(2, '0');
  const ymd = (t) => {
    const d = new Date(t == null ? now() : t);
    return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
  };
  // الأسبوع الدراسي في الكويت يبدأ الأحد، فنسمّي الأسبوع بتاريخ أحده.
  // الظهر لا منتصف الليل: إزاحة ساعة صيفية ما تنقل اليوم.
  const weekId = (t) => {
    const d = new Date(t == null ? now() : t);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - d.getDay());
    return ymd(d);
  };
  const ymdLabel = (s) => `${arNum(Number(s.slice(6, 8)))}/${arNum(Number(s.slice(4, 6)))}`;

  function nodeGet(tree, path) {
    let o = tree;
    for (const k of String(path || '').split('/').filter(Boolean)) {
      if (!o || typeof o !== 'object') return undefined;
      o = o[k];
    }
    return o;
  }
  function nodeSet(tree, path, val) {
    const parts = String(path || '').split('/').filter(Boolean);
    if (!parts.length) return;
    let o = tree;
    for (const k of parts.slice(0, -1)) {
      if (BAD_KEY.has(k)) return;
      if (!o[k] || typeof o[k] !== 'object') o[k] = {};
      o = o[k];
    }
    const last = parts[parts.length - 1];
    if (BAD_KEY.has(last)) return;
    if (val === null || val === undefined) delete o[last];
    else o[last] = val;
  }

  // في الوضع التجريبي (بلا رمز مدرسة) نحفظ على الجهاز، حتى تُجرّب الشاشات كلها
  const LS_PT = 'km-points-v1';
  let ptLocal = null;
  const ptTree = () => {
    if (!ptLocal) { try { ptLocal = JSON.parse(lsGet(LS_PT) || '{}'); } catch { ptLocal = {}; } }
    return ptLocal;
  };

  async function readAt(path) {
    if (!REMOTE) return clone(nodeGet(ptTree(), path)) ?? null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const r = await fetch(`${DB}/${path}.json`, { cache: 'no-store', signal: ctrl.signal });
      syncClock(r);
      if (!r.ok) {
        let why = '';
        try { const j = await r.json(); why = j && j.error ? String(j.error) : ''; } catch { /* بلا نص */ }
        throw new Error(`${r.status}${why ? ' — ' + why : ''}`);
      }
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // ترفع ما نجح ونرمي ما فشل: من ينادي هذه يعرض الخطأ برقمه، لا «تعذّر الحفظ»
  async function writeAt(method, path, data) {
    if (!REMOTE) {
      const t = ptTree();
      const d = localize(data);
      if (method === 'PATCH') for (const [k, v] of Object.entries(d || {})) nodeSet(t, path + '/' + k, v);
      else nodeSet(t, path, method === 'DELETE' ? null : d);
      lsSet(LS_PT, JSON.stringify(t));
      return true;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const r = await fetch(`${DB}/${path}.json`, {
        method, signal: ctrl.signal,
        body: method === 'DELETE' ? undefined : JSON.stringify(data),
      });
      syncClock(r);
      if (!r.ok) {
        let why = '';
        try { const j = await r.json(); why = j && j.error ? String(j.error) : ''; } catch { /* بلا نص */ }
        throw new Error(`${r.status}${why ? ' — ' + why : ''}`);
      }
      return true;
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------- الحضور والانصراف ----------
  // وضع الجهاز: صباحًا «حضور» ووقت الانصراف «انصراف». يبقى محفوظًا على الجهاز
  // لأن جهاز البوابة يظل في وضع واحد طول الفترة، فلا يُسأل مع كل فتحة.
  const MODE_IN = 'in';
  const MODE_OUT = 'out';
  const modeOf = () => (P.get('m') === MODE_IN ? MODE_IN : P.get('m') === MODE_OUT ? MODE_OUT
    : lsGet('km-mode') === MODE_IN ? MODE_IN : MODE_OUT);
  const setMode = (m) => lsSet('km-mode', m);
  const MODE_TXT = { in: 'الحضور', out: 'الانصراف' };

  const ptRoot = () => `pt/${encodeURIComponent(KEY || 'demo')}`;
  const atRoot = () => `at/${encodeURIComponent(KEY || 'demo')}`;
  const sumCrit = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);

  // منح النقاط: دفعة واحدة (PATCH متعدد المسارات) فلا تُنفّذ نصفها.
  // القيم الحقيقية في w/<أسبوع>؛ وt رصيدٌ مشتق نكتبه معها لتعرض الشاشات بسرعة.
  // ولأن لكل (طالب، أسبوع، بند) كاتبًا واحدًا، لا تتسابق معلمتان على نفس المفتاح.
  async function award(rows, marks) {
    const wk = weekId();
    const patch = {};
    for (const r of rows) {
      if (!r || !r.sid || !r.k || !(r.p > 0)) continue;
      patch[`w/${wk}/${r.sid}/${r.k}`] = (Number(r.was) || 0) + r.p;
      patch[`t/${r.sid}`] = (Number(r.total) || 0) + r.p;
    }
    for (const [cls, k] of marks || []) patch[`g/${wk}/${cls}/${k}`] = SV;
    if (!Object.keys(patch).length) return 0;
    await writeAt('PATCH', ptRoot(), patch);
    return rows.length;
  }

  // ---------- رموز الدخول ----------
  const NUMW = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    واحد: 1, اول: 1, اولي: 1, اثنين: 2, ثاني: 2, ثانيه: 2, ثلاث: 3, ثلاثه: 3, ثالث: 3, ثالثه: 3,
    اربع: 4, اربعه: 4, رابع: 4, رابعه: 4, خمس: 5, خمسه: 5, خامس: 5, خامسه: 5, ست: 6, سته: 6, سادس: 6, سادسه: 6,
    سبع: 7, سبعه: 7, سابع: 7, سابعه: 7, ثمان: 8, ثمانيه: 8, ثامن: 8, ثامنه: 8, تسع: 9, تسعه: 9, تاسع: 9, تاسعه: 9,
    عشر: 10, عشره: 10, عاشر: 10, عاشره: 10,
  };
  const gradeWord = (w) => NUMW[w] ?? NUMW[w.replace(/^ال/, '')] ?? w;

  // يرجع { title, sub, ids:Set, b? } أو null
  // ---------- رمز دخول الحضور لكل مبنى ----------
  // SIA + رقم الشارع + رقم المبنى برقمين: SIA30325 لمبنى ٢٥ في شارع ٣٠٣.
  // يُشتقّ من العنوان ليبقى محفوظًا بلا ورقة، ولهذا لا يُعرض العنوان في
  // الرئيسية بعد اليوم. ومن أراد غيره كتبه في صفحة التوزيع (حقل pw).
  const pwNorm = (s) => arDigits(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  function bldPw(b) {
    if (!b) return '';
    if (b.pw) return pwNorm(b.pw);
    const st = (arDigits(b.addr || '').match(/شارع\s*(\d{1,4})/) || [])[1];
    const code = arDigits(b.code || '').replace(/\D/g, '');
    if (!st || !code) return '';
    return `SIA${st}${code.padStart(2, '0')}`;
  }
  const bldByPw = (raw) => {
    const v = pwNorm(raw);
    if (v.length < 6) return null;
    return buildings().find((b) => bldPw(b) && bldPw(b) === v) || null;
  };
  // الأجهزة المأذونة تُذكر على الجهاز نفسه، فلا يُكتب الرمز كل صباح
  const attList = () => String(lsGet('km-att') || '').split(',').filter(Boolean);
  const attOk = (bid) => isAdmin() || attList().includes(bid);
  const attAdd = (bid) => {
    const xs = attList();
    if (!xs.includes(bid)) { xs.push(bid); lsSet('km-att', xs.join(',')); }
  };

  function resolveCode(raw) {
    const words = String(raw || '').trim().split(/\s+/).map((w) => String(gradeWord(norm(w))));
    const c = words.join('').replace(/[-_.]/g, '');
    if (!c) return null;
    const all = students();
    const pick = (fn) => new Set(all.filter(fn).map((s) => s.id));
    const buildingByCode = (n) => buildings().find((b) => String(b.code || '').replace(/^0+/, '') === String(n));
    let m;

    // رقم فقط ← رقم المبنى، وإذا ما فيه مبنى بهذا الرقم ← الصف.
    // لكن «6» مثلًا رمز مبنى ورقم مرحلة معًا: لا نخمّن، نعرض الخيارين.
    if ((m = c.match(/^(?:مبني)?0*(\d{1,3})$/))) {
      const b = buildingByCode(m[1]);
      const n = Number(m[1]);
      const grade = n >= 1 && n <= 12 ? gradeScope(n, '', false, pick) : null;
      if (b) {
        const bScope = { title: b.name, sub: b.desc || '', ids: pick((s) => s.b === b.id), b: b.id };
        if (!grade) return bScope;
        return { ambiguous: true, choices: [bScope, grade], codes: [String(m[1]), classCode({ n, sec: '', girls: false })] };
      }
      if (grade) return grade;
    }
    // الصيغة المعتمدة: BG1A بنين، GG1B بنات، وبدون حرف الشعبة تعني المرحلة كاملة.
    // تُفحص أولًا لأن «bg6» بالصيغة القديمة كانت تعني بنات الصف السادس والآن تعني بنينه.
    if ((m = c.match(/^([bg])g(\d{1,2})([a-z])?$/))) {
      return gradeScope(Number(m[2]), (m[3] || '').toUpperCase(), m[1] === 'g', pick);
    }
    // بنات بالعربي: بنات 6 / girls 6
    if ((m = c.match(/^(?:بنات|girls)(?:grade|g|صف|الصف)?(\d{1,2})([a-z])?$/)) || (m = c.match(/^(?:grade|g|صف|الصف)?(\d{1,2})([a-z])?بنات$/))) {
      return gradeScope(Number(m[1]), (m[2] || '').toUpperCase(), true, pick);
    }
    // صيغ قديمة ما زالت تعمل: G5 / grade five / G5A / 5A / صف خامس (بنين)
    if ((m = c.match(/^(?:grade|gr|g|صف|الصف|جريد)?(\d{1,2})([a-d])?$/))) {
      return gradeScope(Number(m[1]), (m[2] || '').toUpperCase(), false, pick);
    }
    // اسم صف أو اسم معلمة (مثل: رعاية، إلهام)
    const q = norm(raw);
    const classes = [...new Set(all.map((s) => s.c))].filter((cl) => norm(cl).includes(q));
    if (classes.length) {
      const set = new Set(classes);
      return { title: classes.length === 1 ? classes[0] : raw.trim(), sub: classes.length > 1 ? classes.join('، ') : '', ids: pick((s) => set.has(s.c)) };
    }
    const b = buildings().find((x) => norm(x.name) === q || norm(x.name).includes(q));
    if (b) return { title: b.name, sub: b.desc || '', ids: pick((s) => s.b === b.id), b: b.id };
    return null;
  }
  // من رابط مباشر لا يوجد من يختار عند الالتباس، فنُرجّح المبنى كما كانت الروابط تعمل
  const resolveScope = (raw) => {
    const r = resolveCode(raw);
    return r && r.ambiguous ? r.choices[0] : r;
  };

  function gradeScope(n, sec, girls, pick) {
    const ids = pick((s) => {
      const i = classInfo(s.c);
      return i.n === n && i.girls === girls && (!sec || i.sec === sec);
    });
    if (!ids.size) return null;
    // العنوان بالعربي والرمز المعتمد بين قوسين، فالواجهة عربية والرمز هو ما تعرفه المعلمة
    return {
      title: `${girls ? 'بنات' : 'بنين'} · الصف ${n}${sec ? ' شعبة ' + sec : ''}`,
      sub: classCode({ n, sec, girls }),
      ids,
    };
  }

  // ---------- تنبيه صغير ----------
  let toastTimer = null;
  function toast(msg, kind, action) {
    const t = document.getElementById('toast');
    t.replaceChildren(el('span', null, msg));
    if (action) {
      t.append(el('button', {
        class: 'toast-btn', type: 'button',
        onclick: () => { action.fn(); t.className = ''; },
      }, action.label));
    }
    t.className = 'show ' + (kind || '');
    clearTimeout(toastTimer);
    // رسالة الفشل تبقى أطول: المسؤول في الموقف مشغول ولا يلاحق تنبيهًا يمرّ بثانيتين
    toastTimer = setTimeout(() => { t.className = ''; }, kind === 'err' ? 12000 : action ? 6000 : 2800);
  }

  async function copy(text, label) {
    try { await navigator.clipboard.writeText(text); toast(`تم نسخ ${label}`, 'ok'); }
    catch { prompt('انسخ الرابط:', text); }
  }

  // ---------- العمليات ----------
  // نأخذ نسخة من الحالة السابقة، لأن الكتابة تعدّل الكائن نفسه
  function undoTo(id) {
    const prev = (root.calls || {})[id];
    const snap = prev && typeof prev === 'object' ? { ...prev } : null;
    return () => (snap ? write('PUT', `calls/${id}`, snap) : write('DELETE', `calls/${id}`));
  }

  // آخر إجراء — يبقى متاحًا للتراجع حتى بعد اختفاء التنبيه، لكن ثلاث دقائق فقط:
  // زر تراجع باقٍ من الصباح يرجع نداءً قديمًا إلى قائمة الانتظار بضغطة عابرة
  const UNDO_TTL = 180000;
  let lastAct = null;
  const liveAct = () => (lastAct && now() - lastAct.at < UNDO_TTL ? lastAct : null);
  function remember(label, fn) { lastAct = { label, fn, at: now() }; }
  function undoLast() {
    const a = liveAct();
    lastAct = null;
    if (!a) { emit(); return; }
    a.fn();
    toast(`تم التراجع عن ${a.label}`, 'ok');
  }
  // مؤقّت واحد للتطبيق كله: يخفي الزر عند انتهاء المهلة بدل تركه معروضًا
  setInterval(() => { if (lastAct && !liveAct()) { lastAct = null; emit(); } }, 10000);

  function callStudent(s) {
    const fn = undoTo(s.id);
    write('PUT', `calls/${s.id}`, { t: SV });
    if (navigator.vibrate) navigator.vibrate(30);
    remember(`نداء ${s.n}`, fn);
    toast(`تم نداء ${s.n}`, 'ok', { label: 'تراجع', fn: undoLast });
  }
  // نداء بالغلط: يُشال الطالب من المنتظرين ويرجع كأن شيئًا لم يكن
  function cancelCall(s) {
    const fn = undoTo(s.id);
    write('DELETE', `calls/${s.id}`);
    remember(`إلغاء نداء ${s.n}`, fn);
    toast(`أُلغي نداء ${s.n}`, 'ok', { label: 'تراجع', fn: undoLast });
  }

  function markOut(s) {
    // بطاقة قديمة على شاشة ما تحدّثت: الضغط عليها كان يكتب «خرج» على نداء
    // ملغى أو من يوم فات فيبقى سجلٌّ يتيم لا يظهر لأحد
    const c = (root.calls || {})[s.id];
    if (!c || !isToday(c.t)) { emit(); return; }
    const fn = undoTo(s.id);
    write('PATCH', `calls/${s.id}`, { o: SV });
    // السجل اليومي يحمل الوقت الدقيق، وعقدة المدرسة تُمسح كل يوم
    markOutAt(s.id).catch(() => { /* النداء تم، والسجل يُصحَّح بالتحديث */ });
    // يقفل الحلقة عند ولي الأمر: «تم التسليم» بدل انتظار بلا خبر
    if (c.w) tripState(String((root.settings || {}).inbox || ''), c.w, 2);
    remember(`خروج ${s.n}`, fn);
    toast(`${s.n} خرج`, '', { label: 'تراجع', fn: undoLast });
  }

  // تعبئة القائمة الأولية: نستبدل المباني والطلبة فقط. الكتابة على الجذر كانت
  // تمحو معها الإعدادات والرقم السري، فيفتح باب التوزيع للجميع بلا أن ينتبه أحد
  function seedFill() {
    const s = JSON.parse(JSON.stringify(window.SEED || {}));
    const patch = { calls: null };
    if (s.buildings) patch.buildings = s.buildings;
    if (s.students) patch.students = s.students;
    return write('PATCH', '', patch);
  }

  // زر التراجع الظاهر — يختفي إذا ما فيه إجراء
  // short: نص مختصر للترويسات الضيقة، والاسم الكامل في التلميح
  function undoButton(cls, short) {
    const b = el('button', { class: cls, type: 'button', hidden: true, onclick: undoLast });
    const upd = () => {
      const a = liveAct();
      b.hidden = !a;
      if (!a) return;
      b.textContent = short ? '↶ تراجع' : arNum(`↶ تراجع عن ${a.label}`);
      b.title = arNum(`تراجع عن ${a.label}`);
    };
    upd();
    subs.add(upd);
    return b;
  }

  // أزرار التمرير لأعلى/أسفل — تفيد على الجوال والقوائم الطويلة
  function scrollPad() {
    const by = (dir) => window.scrollBy({ top: dir * Math.round(window.innerHeight * 0.8), behavior: 'smooth' });
    const up = el('button', { class: 'sp-btn', type: 'button', 'aria-label': 'أعلى', onclick: () => by(-1) }, '▲');
    const down = el('button', { class: 'sp-btn', type: 'button', 'aria-label': 'أسفل', onclick: () => by(1) }, '▼');
    const top = el('button', { class: 'sp-btn sp-top', type: 'button', 'aria-label': 'البداية', onclick: () => window.scrollTo({ top: 0, behavior: 'smooth' }) }, '⤒');
    const pad = el('div', { class: 'scrollpad', hidden: true }, top, up, down);
    const upd = () => {
      const scrollable = document.documentElement.scrollHeight > window.innerHeight + 120;
      pad.hidden = !scrollable;
      if (!scrollable) return;
      const y = window.scrollY;
      top.hidden = y < 200;
      up.disabled = y < 20;
      down.disabled = y + window.innerHeight >= document.documentElement.scrollHeight - 20;
    };
    window.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd);
    const iv = setInterval(upd, 1200);
    pad.dispose = () => { window.removeEventListener('scroll', upd); window.removeEventListener('resize', upd); clearInterval(iv); };
    subs.add(upd); // بعد ما تتحمل القائمة
    setTimeout(upd, 0);
    upd();
    return pad;
  }

  // ---------- أجزاء مشتركة ----------
  const STATUS = {
    ok: ['متصل', 'ok'],
    connecting: ['جاري الاتصال…', 'wait'],
    off: ['غير متصل', 'bad'],
    denied: ['مرفوض — راجع القواعد', 'bad'],
    local: ['وضع تجريبي', 'local'],
  };
  function statusPill() {
    const d = el('span', { class: 'status' });
    const upd = () => {
      const [t, c] = STATUS[status] || STATUS.off;
      d.className = 'status ' + c;
      d.textContent = t;
    };
    upd();
    subs.add(upd);
    return d;
  }

  // نقيس ارتفاع الشريط الفعلي (يتغيّر مع النتوء ومع التفاف العنوان)
  function measureBar(bar) {
    const set = () => document.documentElement.style.setProperty('--bar-h', Math.round(bar.getBoundingClientRect().height) + 'px');
    set();
    try { new ResizeObserver(set).observe(bar); } catch { window.addEventListener('resize', set); }
  }

  function topbar(title, withBack = true) {
    const bar = el('header', { class: 'topbar' },
      withBack ? el('a', { class: 'back', href: link('home'), 'aria-label': 'رجوع للرئيسية' },
        el('span', { class: 'back-i' }, '›'), el('span', { class: 'back-t' }, 'رجوع')) : null,
      el('img', { class: 'topbar-logo', src: 'assets/icon-192.png', alt: '' }),
      el('div', { class: 'topbar-title' }, el('strong', null, title), el('small', null, CFG.schoolName || '')),
      statusPill());
    setTimeout(() => measureBar(bar), 0);
    return bar;
  }

  function localBanner() {
    if (REMOTE) return '';
    return el('div', { class: 'banner' },
      el('strong', null, 'وضع تجريبي: '),
      DB ? 'افتح رابط المدرسة (فيه الرمز) لتتزامن الأجهزة.'
         : 'البيانات على هذا الجهاز فقط. لربط الجوال بالتلفزيونات أضف رابط Firebase في config.js.');
  }

  // ---------- التنقل ----------
  let cleanup = null;
  function route() {
    const next = hashParams();
    if (next.get('k') && next.get('k') !== KEY) { lsSet('km-key', next.get('k')); location.reload(); return; }
    P = next;
    if (cleanup) { cleanup(); cleanup = null; }
    subs.clear();
    app.replaceChildren();
    document.body.className = '';
    window.scrollTo(0, 0);
    if (P.get('p') || P.get('i') || (PARENT && !P.get('v'))) { viewParent(); return; }
    const views = { home: viewHome, call: viewCall, screen: viewScreen, manage: viewManage, teach: viewTeach, dash: viewDash, live: viewLive, rep: viewRep };
    (views[P.get('v') || 'home'] || viewHome)();
  }
  window.addEventListener('hashchange', route);

  function codeForm(big) {
    const input = el('input', {
      class: 'code-input', placeholder: 'رقم المبنى أو الصف (٢٥ / BG1A)', autocomplete: 'off',
      enterkeyhint: 'go', 'aria-label': 'رمز الدخول', value: '',
    });
    const err = el('p', { class: 'code-err', role: 'alert' });
    const go = (e) => {
      if (e) e.preventDefault();
      const v = input.value.trim();
      if (!v) { input.focus(); return; }
      // الرقم السري يفتح التوزيع من نفس الخانة
      const pin = adminPin();
      if (pin && arDigits(v) === pin) {
        lsSet('km-unlock', pin);
        lsSet('km-admin', '1');
        input.value = '';
        location.hash = link('manage');
        return;
      }
      // رمز الحضور يفتح حضور مبناه وحده، ويُحفظ على هذا الجهاز
      const pwB = ready ? bldByPw(v) : null;
      if (pwB) {
        attAdd(pwB.id);
        setMode(MODE_IN);
        input.value = '';
        err.textContent = '';
        location.hash = link('call', { code: pwB.code || pwB.name, m: MODE_IN });
        return;
      }
      const scope = ready ? resolveCode(v) : true;
      if (!scope) { err.textContent = 'لم نجد مبنًى أو صفًّا بهذا الرمز'; input.select(); return; }
      // رقم يصلح للمبنى وللمرحلة معًا: نسأل بدل أن نفتح الخطأ بصمت
      if (scope !== true && scope.ambiguous) {
        err.textContent = '';
        pick.replaceChildren(
          el('p', { class: 'hint' }, `«${arNum(v)}» يصلح للاثنين — أي وحدة تقصد؟`),
          ...scope.choices.map((ch, i) => el('button', {
            class: 'btn big', type: 'button',
            onclick: () => { pick.replaceChildren(); lsSet('km-last-code', scope.codes[i]); location.hash = link('screen', { code: scope.codes[i] }); },
          }, `${ch.title} — ${ch.ids.size} طالب`)));
        return;
      }
      pick.replaceChildren();
      lsSet('km-last-code', v);
      location.hash = link('screen', { code: v });
    };
    const pick = el('div', { class: 'code-pick' });
    return el('form', { class: 'code-form' + (big ? ' big' : ''), onsubmit: go },
      el('label', null, 'دخول المعلمين والشاشات'),
      el('div', { class: 'code-row' }, input, el('button', { class: 'btn primary', type: 'submit' }, 'دخول')),
      err, pick);
  }

  // ---------- الرئيسية ----------
  // ---------- كتابة ملف إكسل حقيقي (xlsx) بلا أي مكتبة ----------
  // CSV كان يفتح في إكسل بأعمدة ملتصقة وأرقام عربية لا يفهمها، فلا يُفرز ولا
  // يُفلتر. ملف xlsx هو ZIP فيه XML، ويمكن كتابته بلا ضغط (STORE) فلا نحتاج
  // إلا CRC32. فنكسب عناوين عريضة وأعمدة بعرض مناسب وتجميد الصف الأول
  // وفلترًا جاهزًا واتجاهًا من اليمين — وكل ذلك في ١٢٠ سطرًا بلا تبعيات.
  const CRCT = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = CRCT[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const utf8 = (str) => new TextEncoder().encode(str);
  const xesc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // إكسل يرفض الملف كله إذا حمل محرفًا من محارف التحكّم
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');

  function zipStore(files) {
    const enc = [];
    const dir = [];
    let off = 0;
    const u16 = (n) => [n & 255, (n >> 8) & 255];
    const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
    for (const f of files) {
      const name = utf8(f.name);
      const data = utf8(f.data);
      const crc = crc32(data);
      const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0),
        ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
      enc.push(new Uint8Array(head), name, data);
      // زوج واحد لكل ملف: دفعُهما منفصلين يضاعف عدد السجلات في الفهرس
      dir.push([new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800),
        ...u16(0), ...u16(0), ...u16(0),
        ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length),
        ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), name]);
      off += head.length + name.length + data.length;
    }
    const cd = [];
    for (const [d, nm] of dir) { cd.push(d, nm); }
    const cdLen = cd.reduce((a, x) => a + x.length, 0);
    const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0),
      ...u16(files.length), ...u16(files.length), ...u32(cdLen), ...u32(off), ...u16(0)]);
    const parts = [...enc, ...cd, end];
    const out = new Uint8Array(parts.reduce((a, x) => a + x.length, 0));
    let k = 0;
    for (const x of parts) { out.set(x, k); k += x.length; }
    return out;
  }

  const colName = (n) => {
    let s2 = '';
    for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s2 = String.fromCharCode(65 + ((x - 1) % 26)) + s2;
    return s2;
  };

  // rows[0] عناوين. الخلية رقمٌ إن كانت number، وإلا نصّ مضمّن.
  function sheetXml(rows, widths) {
    const body = rows.map((r, ri) => {
      const cells = r.map((v, ci) => {
        const ref = colName(ci + 1) + (ri + 1);
        const st = ri === 0 ? ' s="1"' : '';
        if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
        const t = xesc(v);
        return t === '' ? `<c r="${ref}"${st}/>`
          : `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${t}</t></is></c>`;
      }).join('');
      return `<row r="${ri + 1}">${cells}</row>`;
    }).join('');
    const cols = widths && widths.length
      ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';
    const last = colName(Math.max(1, rows[0] ? rows[0].length : 1)) + Math.max(1, rows.length);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + `<sheetViews><sheetView rightToLeft="1" workbookViewId="0" tabSelected="1">`
      + `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      + cols + `<sheetData>${body}</sheetData>`
      + `<autoFilter ref="A1:${last}"/></worksheet>`;
  }

  // ورقة أو أكثر: [{ name, rows, widths }]
  function xlsxBlob(sheets) {
    const ss = sheets.length ? sheets : [{ name: 'ورقة', rows: [['']] }];
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
        + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
        + `<Default Extension="xml" ContentType="application/xml"/>`
        + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
        + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
        + ss.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
        + `</Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
        + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`
        + `</Relationships>` },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" `
        + `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
        + `<sheets>${ss.map((sh, i) => `<sheet name="${xesc(sh.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>`
        + `</workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
        + ss.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
        + `<Relationship Id="rId${ss.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
        + `</Relationships>` },
      // نمطان: عادي وعنوان عريض بخلفية
      { name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
        + `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>`
        + `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>`
        + `<fills count="3"><fill><patternFill patternType="none"/></fill>`
        + `<fill><patternFill patternType="gray125"/></fill>`
        + `<fill><patternFill patternType="solid"><fgColor rgb="FF3D3160"/><bgColor indexed="64"/></patternFill></fill></fills>`
        + `<borders count="1"><border/></borders>`
        + `<cellStyleXfs count="1"><xf/></cellStyleXfs>`
        + `<cellXfs count="2"><xf xfId="0"/>`
        + `<xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1">`
        + `<alignment horizontal="center" vertical="center"/></xf></cellXfs>`
        + `</styleSheet>` },
    ];
    ss.forEach((sh, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(sh.rows, sh.widths) }));
    return new Blob([zipStore(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const saveXlsx = (sheets, name) => saveBlob(xlsxBlob(sheets), name.replace(/\.(csv|xlsx)$/, '') + '.xlsx');

  function viewHome() {
    document.body.className = 'page-home';
    const body = el('main', { class: 'home' });
    app.append(topbar(CFG.appName || 'نداء الانصراف', false), localBanner(), body);
    const form = codeForm(true);

    function render() {
      if (document.activeElement && form.contains(document.activeElement)) return;
      body.replaceChildren();
      if (DB && !KEY) {
        // الحالة الشائعة هنا ليست مدرسة جديدة، بل رابط فُتح بلا رمز (مثلًا أيقونة
        // على الشاشة الرئيسية فقدت الـ hash). لذلك "الصق الرابط" هو الخيار الأول،
        // وإنشاء مدرسة جديدة مخفي خلف تحذير — لأنه يبدأ بقائمة فاضية.
        const paste = el('input', {
          class: 'code-input', dir: 'ltr', placeholder: 'الصق رابط المدرسة هنا',
          'aria-label': 'رابط المدرسة', autocomplete: 'off',
        });
        const perr = el('p', { class: 'code-err', role: 'alert' });
        const useKey = (e) => {
          if (e) e.preventDefault();
          const raw = paste.value.trim();
          const m = raw.match(/[?#&]k=([^&\s]+)/) || raw.match(/^([a-z0-9]{20,})$/i);
          if (!m) { perr.textContent = 'لم نجد رمز المدرسة في هذا النص — الصق الرابط كاملًا.'; paste.select(); return; }
          lsSet('km-key', m[1]);
          location.hash = '#k=' + m[1];
          location.reload();
        };
        body.append(el('form', { class: 'card setup', onsubmit: useKey },
          el('h2', null, 'أين رمز المدرسة؟'),
          el('p', null, 'هذي الصفحة فتحت بدون رمز المدرسة، فما نقدر نعرض الأسماء. الصق رابط المدرسة الكامل (اللي فيه ‎#k=‎) وبيرجع كل شي.'),
          el('div', { class: 'code-row' }, paste, el('button', { class: 'btn primary', type: 'submit' }, 'دخول')),
          perr,
          el('details', { class: 'danger-zone' },
            el('summary', null, 'أنا مدرسة جديدة وما عندي رمز'),
            el('p', { class: 'hint' }, '⚠️ هذا يُنشئ مدرسة فارغة برمز جديد. إن كانت مدرستك مسجّلة أصلًا فلا تضغط — استخدم رابطك السابق، وإلا ظهرت لك قائمة فارغة فتظن أن البيانات ضاعت.'),
            el('button', {
              class: 'btn ghost danger', type: 'button',
              onclick: () => {
                if (!confirm('إنشاء مدرسة جديدة فارغة؟ إن كان لديك رابط مدرسة سابق فاستخدمه بدلًا من هذا.')) return;
                const k = newKey();
                lsSet('km-key', k);
                location.hash = '#k=' + k + '&v=manage';
                location.reload();
              },
            }, 'إنشاء مدرسة جديدة'))));
        return;
      }
      if (REMOTE && ready && !Object.keys(root.students || {}).length) {
        body.append(el('section', { class: 'card warn' },
          el('p', null, 'قائمة الطلبة فاضية.'),
          el('a', { class: 'btn primary', href: link('manage') }, 'افتح التوزيع وعبّئ القائمة')));
      }
      // هذا الجهاز مثبّت على شاشة معيّنة؟ نفتحها مع مهلة قصيرة للإلغاء.
      // البطاقة تُعاد بناؤها مع كل رسم، والعدّ يعيش في autoAt لا في الصفحة.
      const t = homeTarget();
      if (t && autoAt > 0) {
        body.append(el('section', { class: 'card warn autogo' },
          el('p', null, `جاري فتح ${t.label} خلال `,
            el('b', { class: 'autogo-n' }, String(secsLeft())), ' ثوانٍ…'),
          el('button', {
            class: 'btn', type: 'button',
            onclick: () => { autoAt = -1; render(); },
          }, 'إلغاء — أريد اختيار غيرها')));
      } else if (t) {
        body.append(el('section', { class: 'card' },
          el('p', { class: 'hint' }, 'هذا الجهاز مثبّت على:'),
          el('a', { class: 'btn primary big', href: link(t.v, { code: t.code }) }, t.label),
          el('button', {
            class: 'btn small ghost', type: 'button',
            onclick: () => { setHomeTarget(null); toast('تم إلغاء التثبيت', 'ok'); render(); },
          }, 'إلغاء التثبيت')));
      }
      // الفترة قبل كل شيء: الجهاز نفسه يسجّل الحضور صباحًا والانصراف بعد الظهر،
      // فاختيارها فوق يغيّر ما تفتحه بقية الصفحة بدل أن يُسأل عنه في كل خطوة
      const mode = modeOf();
      const modeBtn = (m, label, hint) => el('button', {
        class: 'mode-b' + (mode === m ? ' on' : ''), type: 'button',
        'aria-pressed': String(mode === m),
        onclick: () => { setMode(m); render(); },
      }, el('strong', null, label), el('small', null, hint));
      body.append(el('div', { class: 'mode-pick', role: 'group', 'aria-label': 'الفترة' },
        modeBtn(MODE_IN, 'الحضور', 'تسجيل من وصل في أي وقت'),
        modeBtn(MODE_OUT, 'الانصراف', 'نداء الطلبة للخروج')));

      const inMode = mode === MODE_IN;
      add(body,
        form,
        el('div', { class: 'screens' },
          buildings().map((b) => el('div', { class: 'screen-link' },
            el('a', { class: 'screen-main', href: link('screen', { code: b.code || b.name }) },
              el('strong', null, b.name),
              el('small', null, b.desc || ''),
              el('span', { class: 'code-tag' }, 'الرمز: ', el('b', null, b.code || '—'))),
            el('div', { class: 'b-actions' },
              // الحضور لمن معه رمز مبناه وحده. والعنوان لا يُعرض لأنه الرمز نفسه.
              // مبنًى بلا رمز لا يُقفل: وإلا صار بابًا بلا مفتاح
              !inMode || !bldPw(b) || attOk(b.id)
                ? el('a', { class: 'btn small primary', href: link('call', { code: b.code || b.name, m: mode }) },
                  inMode ? '✅ الحضور' : '📣 النداء')
                : null,
              el('a', { class: 'btn small', href: link('screen', { code: b.code || b.name }) }, '🖥️ الشاشة'))))),
        inMode && !isAdmin() ? null : el('a', { class: 'tile tile-call', href: link('call', { m: mode }) },
          el('span', { class: 'tile-icon', 'aria-hidden': 'true' }, inMode ? '✅' : '📣'),
          el('span', null,
            el('strong', null, inMode ? 'الحضور — البوابة' : 'النداء — المواقف'),
            el('small', null, inMode
              ? 'اضغط على اسم الطالب فور وصوله، فيُسجَّل وقت دخوله'
              : 'للمسؤول عند كل مبنى: اضغط على اسم الطالب فيظهر على شاشة المبنى'))),
        isAdmin() ? el('a', { class: 'tile', href: link('live') },
          el('span', { class: 'tile-icon', 'aria-hidden': 'true' }, '👥'),
          el('span', null, el('strong', null, 'من في المدرسة الآن'),
            el('small', null, 'عدد الموجودين في كل مبنى، ووقت دخول كل طالب وخروجه'))) : '',
        // التوزيع يظهر فقط على جهاز المسؤول (اللي فتح صفحة التوزيع مرة من رابطها المباشر)
        isAdmin() ? el('a', { class: 'tile', href: link('manage') },
          el('span', { class: 'tile-icon', 'aria-hidden': 'true' }, '🗂️'),
          el('span', null, el('strong', null, 'التوزيع والإعدادات'), el('small', null, 'نقل الطلبة بين المباني، الإضافة والحذف، الروابط'))) : '',
      );
    }
    const target = homeTarget();
    if (target && autoAt === 0) autoAt = Date.now() + 3000;
    // العدّاد يعمل بمعزل عن إعادة الرسم، فلا يهم كم مرة تُعاد بناء البطاقة
    const autoTick = () => {
      if (!target || autoAt <= 0) return;
      const n = body.querySelector('.autogo-n');
      if (n) n.textContent = arNum(String(secsLeft()));
      if (Date.now() >= autoAt) { autoAt = -1; location.hash = link(target.v, { code: target.code }); }
    };
    const ivAuto = setInterval(autoTick, 250);
    cleanup = () => clearInterval(ivAuto);

    subs.add(render);
    render();
  }
  const secsLeft = () => Math.max(0, Math.ceil((autoAt - Date.now()) / 1000));

  // ---------- صفحة ولي الأمر ----------
  // كل ما تعرفه هذه الصفحة: رمز الطالب واسمه من الرابط، ومفتاح صندوق الطلبات.
  // ما تقرأ بيانات المدرسة، وما تفتح بثًا، وما ترسل موقع أحد إلى أي مكان —
  // المسافة تُحسب على الجهاز ويُرسل الرقم وحده مع الطلب.
  const kidsHash = (ks) => {
    const q = new URLSearchParams();
    if (dbParam) q.set('db', dbParam);
    ks.forEach((k) => { q.append('p', k.t); q.append('n', k.n || ''); });
    if (ks[0] && ks[0].i) q.set('i', ks[0].i);
    return '#' + q.toString();
  };
  const distM = (aLat, aLng, bLat, bLng) => {
    const R = 6371000, t = Math.PI / 180;
    const dLat = (bLat - aLat) * t, dLng = (bLng - aLng) * t;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * t) * Math.cos(bLat * t) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  };
  const fmtDist = (m) => (m < 950 ? `${Math.round(m / 50) * 50} متر` : `${(m / 1000).toFixed(1)} كم`);

  // ---------- مناطق القرب ----------
  // ثلاث حلقات حول المدرسة بدل خريطة حيّة. الحساب يتم على جهاز ولي الأمر،
  // ولا يُرسل منه إلا رقم المنطقة (١ أو ٢ أو ٣) — لا إحداثيات ولا مسار.
  // لو تسرّبت قاعدة البيانات كاملة فما فيها موقع بيت ولا طريق سيارة.
  // المنطقة لا تظهر لولي الأمر ولا للمعلمة: هي إشارة تشغيلية للمواقف والإدارة.
  const ZONES = { z1: 2000, z2: 800, z3: 250 };
  const ZONE_TXT = { 1: 'في الطريق', 2: 'استعدوا', 3: 'نزّلوه' };
  const zoneOf = (d, cfg) => {
    if (d == null) return 0;
    const c = cfg || {};
    const z3 = Number(c.z3) || ZONES.z3;
    const z2 = Number(c.z2) || ZONES.z2;
    const z1 = Number(c.z1) || ZONES.z1;
    if (d <= z3) return 3;
    if (d <= z2) return 2;
    if (d <= z1) return 1;
    return 0;
  };
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const getPos = () => new Promise((res) => {
    if (!navigator.geolocation) { res(null); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => res(p.coords), () => res(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
  });

  function viewParent() {
    document.body.className = 'page-parent';
    const kids = kidsStored();
    const inbox = P.get('i') || (kids[0] || {}).i || '';
    const nms = P.getAll('n');
    const fresh = [];
    P.getAll('p').forEach((t, i) => {
      if (!t) return;
      const n = (nms[i] || '').trim();
      const had = kids.find((k) => k.t === t);
      if (had) { if (n) had.n = n; if (inbox) had.i = inbox; return; }
      // ولد ثانٍ على صفحة فيها أولاد: نسأل أولًا. رابط وصل بالغلط لولي أمر آخر
      // ما يصير ولده بضغطة، والتشابه في اللقب لا يعني إخوة.
      if (kids.length && !confirm(`تضيف ${n || 'هذا الطالب'} لصفحتك مع أولادك؟`)) return;
      kids.push({ t, n, i: inbox });
      fresh.push(n || 'الطالب');
    });
    if (kids.length) {
      lsSet(LS_KIDS, JSON.stringify(kids));
      // نبقي الرابط كاملًا بكل الأولاد: إضافته للشاشة الرئيسية تحفظهم جميعًا،
      // وحذف ذاكرة المتصفح لا يضيّعهم
      try { history.replaceState(null, '', location.pathname + location.search + kidsHash(kids)); } catch { /* لا يضر */ }
    }
    if (fresh.length) setTimeout(() => toast(`تمت إضافة ${fresh.join(' و')} لصفحتك`, 'ok'), 400);

    let pub = null;
    let busy = false;

    // ---------- صورة ولي الأمر ----------
    // يراها من يسلّم الولد عند البوابة فيتأكد ممّن يستلمه.
    // تُصغَّر هنا إلى ١٦٠ بكسل قبل أن تُرسل: صورة الجوال ثلاثة ميغابايت،
    // وقاعدة البيانات هذه ليست مخزن صور. وتُمسح بضغطة متى شاء.
    const AVA_PX = 160;
    const LS_AVA = 'km-ava';
    let avatar = lsGet(LS_AVA) || '';
    const avaUrl = () => `${DB}/pa/${encodeURIComponent((kids[0] || {}).t || '')}.json`;

    function shrink(file) {
      return new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => {
          const side = Math.min(img.width, img.height);
          const c = document.createElement('canvas');
          c.width = c.height = AVA_PX;
          const g = c.getContext('2d');
          g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, AVA_PX, AVA_PX);
          URL.revokeObjectURL(img.src);
          res(c.toDataURL('image/jpeg', 0.7));
        };
        img.onerror = () => { URL.revokeObjectURL(img.src); rej(new Error('تعذّرت قراءة الصورة')); };
        img.src = URL.createObjectURL(file);
      });
    }

    const avaIn = el('input', {
      type: 'file', accept: 'image/*', hidden: true,
      onchange: async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        try {
          const data = await shrink(f);
          avatar = data;
          lsSet(LS_AVA, data);
          render();
          for (const k of kids) {
            await fetch(`${DB}/pa/${encodeURIComponent(k.t)}.json`, { method: 'PUT', body: JSON.stringify({ a: data }) });
          }
          toast('انحفظت صورتك', 'ok');
        } catch (err) {
          toast(String((err && err.message) || 'لم تُحفظ الصورة'), 'err');
        }
      },
    });
    const avaBtn = el('button', {
      type: 'button', 'aria-label': 'صورتك لمن يسلّم ولدك',
      onclick: () => {
        if (!avatar) { avaIn.click(); return; }
        if (confirm('تشيل صورتك؟')) {
          avatar = '';
          lsSet(LS_AVA, null);
          for (const k of kids) fetch(`${DB}/pa/${encodeURIComponent(k.t)}.json`, { method: 'DELETE' }).catch(() => {});
          render();
        } else { avaIn.click(); }
      },
    });
    const avaBox = el('div', { class: 'pr-me' }, avaBtn, el('small', null, 'صورتك'), avaIn);

    const head = el('header', { class: 'pr-head' },
      el('img', { class: 'pr-logo', src: 'assets/icon-192.png', alt: '' }),
      el('div', { class: 'pr-ttl' },
        el('strong', null, CFG.schoolName || 'المدرسة'),
        el('small', null, 'طلب انصراف')),
      avaBox);
    const note = el('p', { class: 'pr-note' });
    const list = el('div', { class: 'pr-kids' });

    // إضافة ولد بالرقم المدني: الرقم يتحوّل بصمةً على هذا الجهاز، وما يُرسل ولا يُحفظ
    const idIn = el('input', {
      class: 'pr-id', type: 'tel', inputmode: 'numeric', maxlength: '12', dir: 'ltr',
      placeholder: 'الرقم المدني للطالب', 'aria-label': 'الرقم المدني للطالب',
    });
    const idMsg = el('p', { class: 'pr-idmsg' });
    const addBtn = el('button', { class: 'btn primary', type: 'submit' }, 'أضف');
    const addForm = el('form', { class: 'pr-add', onsubmit: (e) => { e.preventDefault(); addKid(); } },
      el('label', { for: 'pr-id-in' }, 'أضف ولدك برقمه المدني'), idIn, addBtn);
    idIn.id = 'pr-id-in';
    const addBox = el('details', { class: 'pr-addbox' },
      el('summary', null, '＋ أضف ولدًا'), addForm, idMsg);

    async function addKid() {
      const raw = arDigits(idIn.value).replace(/\D/g, '');
      if (raw.length < 8) { idMsg.className = 'pr-idmsg bad'; idMsg.textContent = 'اكتب الرقم المدني كاملًا.'; return; }
      if (!pub || !pub.s) { idMsg.className = 'pr-idmsg bad'; idMsg.textContent = 'تعذّر الاتصال بالمدرسة — أعد المحاولة بعد قليل.'; return; }
      addBtn.disabled = true;
      idMsg.className = 'pr-idmsg';
      idMsg.textContent = 'نتأكد…';
      try {
        const h = await idHash(pub.s, raw);
        if (kids.some((k) => k.t === h)) { idMsg.textContent = 'هذا الولد موجود في صفحتك.'; return; }
        const r = await fetch(`${DB}/p/${encodeURIComponent(h)}.json`, { cache: 'no-store' });
        const v = r.ok ? await r.json() : null;
        if (!v) {
          idMsg.className = 'pr-idmsg bad';
          idMsg.textContent = 'لم نجد طالبًا بهذا الرقم المدني. تأكّد منه، أو راجع المدرسة.';
          return;
        }
        const n = (v && v.n) || '';
        if (!confirm(`${n || 'هذا الطالب'} — هذا ولدك؟`)) { idMsg.textContent = ''; return; }
        kids.push({ t: h, n, i: inbox });
        lsSet(LS_KIDS, JSON.stringify(kids));
        try { history.replaceState(null, '', location.pathname + location.search + kidsHash(kids)); } catch { /* لا يضر */ }
        idIn.value = '';
        idMsg.textContent = '';
        addBox.open = false;
        render();
        toast(`تمت إضافة ${n} لصفحتك`, 'ok');
      } catch {
        idMsg.className = 'pr-idmsg bad';
        idMsg.textContent = 'ما وصلنا للمدرسة — تأكد من الإنترنت.';
      } finally {
        addBtn.disabled = false;
      }
    }
    const allBtn = el('button', { class: 'btn primary big pr-all', type: 'button', hidden: true, onclick: () => request(kids) }, '🚗 وصلت — طلّعوا الكل');
    const foot = el('p', { class: 'pr-foot' }, 'اضغط وأنت قريب من المدرسة. موقعك والرقم المدني يُستخدمان على جهازك فقط، وما يُحفظ عندنا منهما شيء.');
    // تلميح الإضافة للشاشة الرئيسية: يفتح الصفحة بضغطة، وهو شرط الإشعارات
    // على الآيفون. يُغلق مرة واحدة فلا يلاحق ولي الأمر كل يوم.
    const LS_TIP = 'km-tip-home';
    const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const tip = el('div', { class: 'pr-tip', hidden: true },
      el('span', null, 'ثبّتها على جوالك: من قائمة المتصفح اختر «أضف إلى الشاشة الرئيسية»، فتفتح بضغطة واحدة.'),
      el('button', { type: 'button', 'aria-label': 'إخفاء', onclick: () => { lsSet(LS_TIP, '1'); tip.hidden = true; } }, '✕'));

    // الزر الجامع تحت القائمة لا فوقها: فوقها كان يكرّر أزرار الأولاد ويسبقها
    app.append(head, el('div', { class: 'pr-wrap' }, note, list, allBtn, tip, addBox, foot));

    const mins = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
    const openNow = () => !pub || pub.h1 == null || pub.h2 == null || (mins() >= pub.h1 && mins() <= pub.h2);
    const reqAt = (k) => Number(lsGet('km-req-' + k.t) || 0);
    const waiting = (k) => { const t = reqAt(k); return t && Date.now() - t < 3 * 60000; };

    // ---------- الرحلة: نرسل المنطقة ونقرأ الحالة ----------
    // الرحلة حيّة ٢٠ دقيقة من الضغط، أو حتى يُسلَّم الولد — أيهما أسبق.
    const TRIP_TTL = 20 * 60000;
    const trips = new Map();     // الرمز ← { z, s }
    const sentZone = new Map();  // آخر منطقة أرسلناها، فلا نكرّر الكتابة
    let watchId = null;
    const tripOf = (k) => trips.get(k.t) || null;
    const live = (k) => {
      const t = reqAt(k);
      if (!t || Date.now() - t > TRIP_TTL) return false;
      return (tripOf(k) || {}).s !== 2;
    };
    const tripUrl = (k) => `${DB}/trip/${encodeURIComponent(k.i || inbox)}/${encodeURIComponent(k.t)}.json`;

    async function pushZone(k, z) {
      if (!z || sentZone.get(k.t) === z) return;
      sentZone.set(k.t, z);
      try {
        await fetch(tripUrl(k), { method: 'PATCH', body: JSON.stringify({ z, u: SV }) });
      } catch { sentZone.delete(k.t); }
    }

    // لا نرسل إحداثية أبدًا: الموقع يُحسب هنا ويخرج منه رقم المنطقة وحده
    function startWatch() {
      if (watchId != null || !navigator.geolocation) return;
      watchId = navigator.geolocation.watchPosition((pos) => {
        if (!pub || typeof pub.lat !== 'number' || typeof pub.lng !== 'number') return;
        const z = zoneOf(distM(pos.coords.latitude, pos.coords.longitude, pub.lat, pub.lng), pub);
        for (const k of kids) if (live(k)) pushZone(k, z);
      }, () => { /* رفض الإذن: الطلب يمشي بلا منطقة */ },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
    }
    function stopWatch() {
      if (watchId == null) return;
      try { navigator.geolocation.clearWatch(watchId); } catch { /* ignore */ }
      watchId = null;
      sentZone.clear();
    }

    async function pollTrips() {
      const act = kids.filter(live);
      if (!act.length) { stopWatch(); return; }
      startWatch();
      let changed = false;
      for (const k of act) {
        try {
          const r = await fetch(tripUrl(k), { cache: 'no-store' });
          if (!r.ok) continue;
          const v = await r.json();
          const prev = trips.get(k.t) || null;
          if (JSON.stringify(v) === JSON.stringify(prev)) continue;
          const old = prev && prev.s;
          trips.set(k.t, v);
          changed = true;
          // ينبّه عند تغيّر الحالة وحده: التنبيه مع كل استطلاع إزعاجٌ كل أربع ثوانٍ
          const st = v && v.s;
          if (st && st !== old) {
            const who = k.n || 'ولدك';
            if (st === 1) alertUser('جاري التجهيز', `${who} — المدرسة استلمت طلبك`);
            if (st === 2) alertUser('تم التسليم ✓', `${who} خرج`);
          }
        } catch { /* الشبكة تتعثّر، نعيد بعد أربع ثوانٍ */ }
      }
      if (changed) render();
    }

    // ما يراه ولي الأمر. المنطقة ليست منها: هي إشارة تشغيلية للمدرسة وحدها
    function tripLabel(k) {
      if (!reqAt(k)) return null;
      const st = (tripOf(k) || {}).s;
      if (st === 2) return { t: '✓ تم التسليم', c: 'done' };
      if (st === 1) return { t: 'جاري التجهيز…', c: 'prep' };
      if (!live(k)) return null;
      return { t: '✓ وصل طلبك', c: 'sent' };
    }

    function removeKid(k) {
      if (!confirm(`تشيل ${k.n || 'الطالب'} من صفحتك؟`)) return;
      const i = kids.indexOf(k);
      if (i >= 0) kids.splice(i, 1);
      lsSet(LS_KIDS, JSON.stringify(kids));
      try { history.replaceState(null, '', location.pathname + location.search + kidsHash(kids)); } catch { /* لا يضر */ }
      render();
    }

    async function send(k, d) {
      const body = { t: SV };
      if (d != null) body.d = Math.round(d);
      const r = await fetch(`${DB}/inbox/${encodeURIComponent(k.i || inbox)}/${encodeURIComponent(k.t)}.json`, {
        method: 'PUT', body: JSON.stringify(body),
      });
      if (r.ok) return;
      // الخادم يرد بسبب الرفض؛ إخفاؤه خلف «تأكد من الإنترنت» يخلي العطل بلا دليل
      let why = '';
      try { const j = await r.json(); why = j && j.error ? String(j.error) : ''; } catch { /* بلا نص */ }
      throw new Error(`${r.status}${why ? ' — ' + why : ''}`);
    }

    async function request(ks) {
      const list2 = ks.filter((k) => !waiting(k));
      if (!list2.length) return;
      // الضغطة هي اللحظة الوحيدة التي يسمح فيها المتصفح بفتح الصوت، وهي أيضًا
      // اللحظة التي يفهم فيها ولي الأمر لماذا نطلب إذن الإشعار
      try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { /* غير مدعوم */ }
      if (actx && actx.state !== 'running') actx.resume().catch(() => {});
      askNotify();
      busy = true; render();
      const pos = await getPos();
      let d = null;
      if (pos && pub && typeof pub.lat === 'number' && typeof pub.lng === 'number') {
        d = distM(pos.latitude, pos.longitude, pub.lat, pub.lng);
      }
      const rad = (pub && pub.r) || 1000;
      // الموقع إرشادي لا شرط: جهاز ما ضبط موقعه أو موقف مغطّى ما يوقف ولي أمر واقف عند البوابة
      if (d != null && d > rad
        && !confirm(arNum(`أنت على بعد ${fmtDist(d)} عن المدرسة. هل ترسل الطلب الآن؟`))) {
        busy = false; render(); return;
      }
      try {
        for (const k of list2) { await send(k, d); lsSet('km-req-' + k.t, String(Date.now())); }
        toast(list2.length > 1 ? 'وصلت طلباتكم ✓' : 'وصل طلبك ✓', 'ok');
      } catch (err) {
        const why = String((err && err.message) || '').slice(0, 90);
        toast(why ? `ما وصل الطلب (${why})` : 'ما وصل الطلب — تأكد من الإنترنت', 'err',
          { label: 'أعد المحاولة', fn: () => request(list2) });
      }
      busy = false; render();
    }

    function render() {
      avaBtn.classList.toggle('has', !!avatar);
      avaBtn.replaceChildren(avatar ? el('img', { src: avatar, alt: '' }) : '＋');
      avaBox.hidden = !kids.length;
      if (!kids.length) {
        note.className = 'pr-note warn';
        note.textContent = 'أضف ولدك برقمه المدني، ومرة وحدة تكفي — جهازك بيتذكّره.';
        list.replaceChildren();
        allBtn.hidden = true;
        addBox.open = true;
        return;
      }
      const shut = !openNow();
      note.className = 'pr-note' + (shut ? ' warn' : '');
      note.textContent = shut && pub
        ? arNum(`الطلب يفتح من ${hhmm(pub.h1)} إلى ${hhmm(pub.h2)}`)
        : 'اضغط أول ما تقرب من المدرسة، فينزل اسم ولدك على شاشة مبناه.';
      allBtn.hidden = kids.length < 2 || shut;
      allBtn.disabled = busy || kids.every(waiting);
      tip.hidden = !kids.length || standalone() || lsGet(LS_TIP) === '1';
      list.replaceChildren(...kids.map((k) => {
        const w = waiting(k);
        const tl = tripLabel(k);
        // الحالة تسبق العدّاد: «جاري التجهيز» خبرٌ، و«قبل دقيقتين» مجرد وقت
        const act = busy ? 'لحظة…'
          : tl ? `${tl.t}${tl.c === 'sent' ? ' ' + ago(reqAt(k)) : ''}`
          : '🚗 وصلت — طلّعوه';
        return el('div', { class: 'pr-kid' + (w ? ' done' : '') + (tl ? ' st-' + tl.c : '') },
          el('button', {
            class: 'pr-btn', type: 'button',
            disabled: busy || shut || w ? true : null,
            onclick: () => request([k]),
          },
            el('span', { class: 'pr-name' }, k.n || 'ولدي'),
            el('span', { class: 'pr-act' }, act)),
          el('button', {
            class: 'pr-x', type: 'button', 'aria-label': `شيل ${k.n || 'الطالب'} من صفحتي`,
            onclick: () => removeKid(k),
          }, '✕'));
      }));
    }

    if (inbox) {
      fetch(`${DB}/pub/${encodeURIComponent(inbox)}.json`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((v) => { if (v && typeof v === 'object') pub = v; render(); })
        .catch(() => { /* نمشي بلا مسافة ولا ساعات */ });
    }
    render();
    const iv = setInterval(render, 5000);
    const ivTrip = setInterval(pollTrips, 4000);
    pollTrips();
    cleanup = () => { clearInterval(iv); clearInterval(ivTrip); stopWatch(); };
  }

  // ---------- النداء (المواقف) — لكل مبنى نداؤه الخاص ----------
  function viewCall() {
    document.body.className = 'page-call';
    const code = P.get('code') || '';

    // بدون مبنى: اختيار المبنى أولًا
    if (!code) {
      const body = el('main', { class: 'home' });
      app.append(topbar('النداء — اختر المبنى'), localBanner(), body);
      const render = () => {
        const last = lsGet('km-call-code');
        body.replaceChildren(
          el('p', { class: 'hint' }, 'كل مبنى له نداؤه الخاص. اختر المبنى اللي أنت عنده:'),
          el('div', { class: 'pick' }, buildings().map((b) => el('a', {
            class: 'pick-b' + (String(b.code) === last ? ' last' : ''),
            href: link('call', { code: b.code || b.name }),
          }, el('strong', null, b.name), el('small', null, b.desc || '')))));
      };
      subs.add(render);
      render();
      return;
    }

    lsSet('km-call-code', code);
    const inMode = modeOf() === MODE_IN;

    // الحضور بإذن: من فتح الرابط مباشرة بلا رمز مبناه يُسأل عنه هنا.
    // (حاجز أمانة لا حصن: الصفحة تُقرأ من المتصفح، فالرمز يمنع
    //  اللمسة العابرة لا من يصرّ على الدخول.)
    if (inMode) {
      // لا يُحكم بالإذن على قائمة لم تصل بعد: قبل وصول المباني يكون
      // buildings() فارغًا، فيمرّ الحارس ويُفتح الحضور بلا رمز.
      if (REMOTE && !ready) {
        const wait = el('main', { class: 'home' });
        app.append(topbar('الحضور', true), localBanner(), wait);
        wait.append(el('p', { class: 'hint' }, 'جاري التحميل…'));
        const again = () => { if (ready) { subs.delete(again); route(); } };
        subs.add(again);
        cleanup = () => subs.delete(again);
        return;
      }
      const bNow = buildings().find((b) => String(b.code || b.name) === String(code));
      if (bNow && bldPw(bNow) && !attOk(bNow.id)) {
        const inp = el('input', {
          class: 'code-input', placeholder: 'رمز الحضور', autocomplete: 'off',
          enterkeyhint: 'go', 'aria-label': 'رمز الحضور',
        });
        const er = el('p', { class: 'code-err', role: 'alert' });
        const body = el('main', { class: 'home' });
        app.append(topbar(`الحضور — ${bNow.name}`, true), localBanner(), body);
        body.append(el('form', {
          class: 'card setup', onsubmit: (e) => {
            e.preventDefault();
            if (pwNorm(inp.value) !== bldPw(bNow)) { er.textContent = 'رمز غير صحيح'; inp.select(); return; }
            attAdd(bNow.id);
            route();
          },
        },
          el('h2', null, 'رمز الحضور'),
          el('p', null, `تسجيل الحضور في ${bNow.name} يحتاج رمزه. اكتبه مرة واحدة ويتذكّره هذا الجهاز.`),
          el('div', { class: 'code-row' }, inp, el('button', { class: 'btn primary', type: 'submit' }, 'دخول')),
          er,
          el('a', { class: 'btn ghost', href: link('screen', { code }) }, '🖥️ افتح الشاشة بدل ذلك')));
        inp.focus();
        return;
      }
    }
    let showAll = false;
    let q = '';
    // 'all' أو حالة واحدة: called ينتظر، out خرج، none لم يُنادَ بعد
    let filt = 'all';
    const filtering = () => filt !== 'all';

    const search = el('input', {
      class: 'search', type: 'search', placeholder: 'ابحث باسم الطالب أو العائلة…',
      autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'بحث',
    });
    const clearBtn = el('button', {
      class: 'search-clear', type: 'button', 'aria-label': 'مسح البحث',
      onclick: () => { search.value = ''; q = ''; render(); search.focus(); },
    }, '×');
    // إعادة الرسم مع كل حرف تُقفز التخطيط وتُبطئ على 158 اسمًا
    let searchTimer = null;
    search.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { q = search.value; render(); }, 120);
    });

    const bar = topbar('النداء');
    const titleEl = bar.querySelector('.topbar-title strong');
    const jump = el('nav', { class: 'tabs', 'aria-label': 'الصفوف' });
    const summary = el('div', { class: 'summary' });
    const list = el('main', { class: 'call-list' });
    // تثبيت النداء مثل تثبيت الشاشة: جوال المسؤول في الموقف يفتح مبناه مباشرة
    const pinBtn = el('button', { class: 'btn small ghost', type: 'button' });
    const isPinned = () => { const t = homeTarget(); return !!t && t.v === 'call' && t.code === code; };
    const updPin = () => {
      const on = isPinned();
      pinBtn.textContent = on ? '📌 مثبّت على هذا الجهاز' : '📌 ثبّت هذا المبنى';
      pinBtn.classList.toggle('on', on);
      pinBtn.title = on
        ? 'الرابط الرئيسي يفتح نداء هذا المبنى على هذا الجهاز — اضغط للإلغاء'
        : 'اجعل الرابط الرئيسي يفتح نداء هذا المبنى مباشرة على هذا الجهاز';
    };
    pinBtn.addEventListener('click', () => {
      if (isPinned()) { setHomeTarget(null); toast('تم إلغاء التثبيت', 'ok'); }
      else {
        const sc = resolveScope(code);
        setHomeTarget({ v: 'call', code, label: arNum(`نداء ${(sc && sc.title) || code}`) });
        toast('تم — الرابط الرئيسي يفتح هذا النداء على هذا الجهاز', 'ok');
      }
      updPin();
    });
    updPin();
    subs.add(updPin);
    const undoRow = el('div', { class: 'undo-row' }, undoButton('btn undo-btn'), pinBtn,
      el('a', { class: 'btn small ghost', href: link('call') }, 'تغيير المبنى'));
    // وقت الوصول يُكتب فور اللمسة. الكتابة متفائلة: نعرضها ثم نصحّح لو فشلت،
    // لأن موظف البوابة يضغط عشرات الأسماء في دقائق ولا ينتظر ردًّا بين اثنين
    async function arrive(s) {
      if (typeof dayLog.i[s.id] === 'number') return;
      dayLog.i[s.id] = now();
      render();
      try { await markIn(s.id); } catch (e) {
        delete dayLog.i[s.id];
        render();
        toast(`لم يُحفظ (${String((e && e.message) || e)})`, 'err');
      }
    }
    async function unarrive(s) {
      const was = dayLog.i[s.id];
      delete dayLog.i[s.id];
      render();
      try { await writeAt('DELETE', `${atRoot()}/${ymd()}/i/${s.id}`); } catch (e) {
        dayLog.i[s.id] = was;
        render();
        toast(`لم يُحذف (${String((e && e.message) || e)})`, 'err');
      }
    }

    const pad = scrollPad();
    app.append(
      bar,
      localBanner(),
      el('div', { class: 'controls' }, el('div', { class: 'search-wrap' }, search, clearBtn), jump, summary, undoRow),
      list, pad);

    function render() {
      list.replaceChildren();
      if (!ready) { list.append(el('p', { class: 'empty-note' }, 'جاري التحميل…')); return; }
      const scope = resolveScope(code);
      if (!scope) {
        list.append(el('p', { class: 'empty-note' }, 'لم نجد المبنى. ', el('a', { href: link('call') }, 'اختر المبنى')));
        return;
      }
      titleEl.textContent = arNum(`${inMode ? 'الحضور' : 'النداء'} — ${scope.title}`);
      document.title = arNum(`${inMode ? 'حضور' : 'نداء'} ${scope.title}`);

      // نعيد استعمال الحالات الثلاث نفسها فتشتغل الفلترة والتجميع بلا تفريع:
      // called = موجود في المبنى، out = خرج، none = لم يصل
      const stIn = (id) => {
        const i = dayLog.i[id];
        const o = dayLog.o[id];
        if (typeof o === 'number') return { st: 'out', t: i || o, o };
        if (typeof i === 'number') return { st: 'called', t: i };
        return { st: 'none' };
      };
      const all = [...scope.ids].map((id) => ({ id, ...root.students[id], ...(inMode ? stIn(id) : stateOf(id)) }));
      const nCalled = all.filter((s) => s.st === 'called').length;
      const nOut = all.filter((s) => s.st === 'out').length;
      // من لم يصل الصباح لا يُنادى. لكن حارسان: إن لم يُسجَّل حضورٌ أصلًا
      // (البوابة ما استعملت التطبيق) نعرض الجميع وإلا فرغت قائمة النداء،
      // والبحث يلقى الجميع دائمًا حتى لا يضيع من فات تسجيل وصوله.
      const came = (id) => typeof dayLog.i[id] === 'number';
      const took = !inMode && all.some((s) => came(s.id));
      const hidden = took && !showAll ? all.filter((s) => !came(s.id)).length : 0;
      // الأرقام الثلاثة هي الأزرار: المسؤول في الموقف يشير إلى الرقم الذي يريده
      const stat = (k, label, n, dot) => el('button', {
        class: 'sum-b' + (filt === k ? ' on' : ''), type: 'button',
        'aria-pressed': String(filt === k),
        title: filt === k ? 'اعرض الكل' : `اعرض ${label} فقط`,
        onclick: () => {
          filt = filt === k ? 'all' : k;
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
      }, el('span', { class: 'dot ' + dot }), label, ' ', el('b', null, String(n)));
      summary.replaceChildren(
        el('span', { class: 'sum-stats' },
          stat('called', inMode ? 'موجود' : 'ينتظر', nCalled, 'called'),
          stat('out', 'خرج', nOut, 'out'),
          stat('none', inMode ? 'لم يصل' : 'الباقي', all.length - nCalled - nOut, 'none')),
        filtering() ? el('button', {
          class: 'chip on', type: 'button',
          onclick: () => { filt = 'all'; render(); },
        }, '✕ عرض الكل') : '',
        hidden ? el('button', {
          class: 'chip hid', type: 'button',
          title: 'من لم يُسجَّل وصوله اليوم مخفي عن النداء',
          onclick: () => { showAll = true; render(); },
        }, arNum(`${hidden} ما سُجّل حضورهم — اعرضهم`)) : '',
        took && showAll ? el('button', {
          class: 'chip hid on', type: 'button',
          onclick: () => { showAll = false; render(); },
        }, '✕ اخف من ما حضر') : '');

      const nq = norm(q);
      const rows = all.filter((s) => (filt === 'all' || s.st === filt)
        && (!nq || norm(s.n).includes(nq) || norm(s.c).includes(nq))
        && (!took || showAll || nq || came(s.id) || s.st !== 'none'));

      // أزرار الانتقال السريع للصفوف
      const classes = [...new Set(rows.map((s) => s.c))].sort(cmpClass);
      const jumpClasses = [...new Set(all.map((s) => s.c))].sort(cmpClass);
      jump.replaceChildren(...(filt === 'called' ? [] : (filt === 'all' ? jumpClasses : classes).map((c) => el('button', {
        class: 'tab', type: 'button',
        onclick: () => {
          const h = list.querySelector(`[data-class="${CSS.escape(c)}"]`);
          if (h) window.scrollTo({ top: h.getBoundingClientRect().top + window.scrollY - document.querySelector('.controls').getBoundingClientRect().bottom - 8, behavior: 'smooth' });
        },
      }, c))));

      // الأخ يجي على باب مبنى أخيه أحيانًا. البحث كان يقف عند حدود المبنى
      // فيرد «ما فيه نتائج»، والصحيح أن نعرضه ومعه اسم مبناه
      const others = (!filtering() && nq.length >= 2 ? students() : [])
        .filter((s) => !scope.ids.has(s.id) && (norm(s.n).includes(nq) || norm(s.c).includes(nq)))
        .map((s) => ({ ...s, ...stateOf(s.id) }))
        .sort((a, b) => cmpText(a.n, b.n))
        .slice(0, 12);

      const tile = (s, showB) => {
        const z = s.st === 'called' && s.r ? zoneFor(s.id) : 0;
        const meta = inMode
          ? (s.st === 'called' ? `✓ وصل ${timeFmt.format(s.t)}`
            : s.st === 'out' ? `خرج ${timeFmt.format(s.o)}`
            : showB ? `${s.c} · ${bldName(s.b)}` : (nq ? s.c : ''))
          : s.st === 'called' ? `${s.late ? '⚠️ تأخّر' : s.r ? '👪 طلب ولي الأمر' : '⏳ ينتظر'} · ${ago(s.t)}`
          : s.st === 'out' ? `✓ خرج ${timeFmt.format(s.o)}`
          : showB ? `${s.c} · ${bldName(s.b)}`
          // القائمة المسطّحة وحدها تحتاج اسم الصف؛ المجموعات تحمله في رأسها
          : (filt === 'called' || nq ? s.c : '');
        const ava = s.st === 'called' && s.r ? avaFor(s.id) : '';
        const metaEl = () => el('span', { class: 'nt-meta' },
          z ? el('span', { class: 'zone-tag z' + z }, ZONE_TXT[z]) : null, meta);
        // في الحضور: اللمسة تسجّل الوصول، ومن وصل لا يُسجَّل مرتين
        const head = inMode
          ? (s.st === 'none'
            ? el('button', {
                class: 'nt-main', type: 'button',
                onclick: () => arrive(s),
              }, el('span', { class: 'nt-name' }, s.n), metaEl())
            : el('div', { class: 'nt-main is-called' }, el('span', { class: 'nt-name' }, s.n), metaEl()))
          // الطالب المنادى لا يُعاد نداؤه بلمسة على اسمه — الإجراءان صريحان تحته
          : s.st === 'called'
          ? el('div', { class: 'nt-main is-called' },
              ava ? el('img', { class: 'nt-ava', src: ava, alt: 'صورة ولي الأمر', loading: 'lazy' }) : null,
              el('span', { class: 'nt-name' }, s.n), metaEl())
          : el('button', {
              class: 'nt-main', type: 'button',
              onclick: () => {
                if (s.st === 'out' && !confirm(`${s.n} سبق أن خرج. تنادونه مرة ثانية؟`)) return;
                callStudent(s);
              },
            }, el('span', { class: 'nt-name' }, s.n), metaEl());
        return el('div', { class: 'nt ' + s.st + (s.late ? ' late' : '') + (z ? ' z' + z : '') },
          head,
          inMode
            ? (s.st === 'called' ? el('div', { class: 'nt-acts' },
                el('button', {
                  class: 'nt-cancel wide', type: 'button', 'aria-label': `تراجع عن حضور ${s.n}`,
                  onclick: () => unarrive(s),
                }, '✕ غلط')) : null)
            : s.st === 'called'
            ? el('div', { class: 'nt-acts' },
                el('button', {
                  class: 'nt-cancel', type: 'button', 'aria-label': `إلغاء نداء ${s.n}`,
                  onclick: () => cancelCall(s),
                }, '✕ غلط'),
                // أمر لا خبر: «خرج ✓» كان يُقرأ إعلانًا عن حالته فلا يضغطه أحد
                el('button', {
                  class: 'nt-out', type: 'button', 'aria-label': `تأكيد خروج ${s.n}`,
                  onclick: () => markOut(s),
                }, 'أكّد الخروج ✓'))
            : null);
      };

      const elsewhere = () => {
        if (!others.length) return;
        list.append(
          el('h4', { class: 'group other' }, 'من مبانٍ ثانية', el('small', null, 'نداؤهم يظهر على شاشة مبناهم')),
          el('div', { class: 'ngrid' }, others.map((s) => tile(s, true))));
      };

      if (!rows.length) {
        list.append(el('p', { class: 'empty-note' },
          filt === 'called' ? 'لا أحد ينتظر الآن.'
            : filt === 'none' ? '✓ ما بقي أحد — كل الطلبة نودوا.'
            : filt === 'out' ? 'ما خرج أحد بعد.'
            : others.length ? 'لا نتائج في هذا المبنى.' : 'لا نتائج.'));
        elsewhere();
        return;
      }

      if (filt === 'called') {
        list.append(el('div', { class: 'ngrid' }, rows.sort((a, b) => b.t - a.t).map((s) => tile(s))));
        return;
      }
      for (const c of classes) {
        const items = rows.filter((s) => s.c === c).sort((a, b) => cmpText(a.n, b.n));
        const full = all.filter((s) => s.c === c);
        const outN = full.filter((s) => s.st === 'out').length;
        list.append(
          el('h4', { class: 'group', 'data-class': c }, c, el('small', null, `${outN}/${full.length} خرج`)),
          el('div', { class: 'ngrid' }, items.map((s) => tile(s))));
      }
      elsewhere();
    }

    // إعادة الرسم تحت الإصبع تسرق الضغطة أو تنقلها لاسم ثانٍ، فنؤجّلها
    let touching = false;
    let pendingRender = false;
    let touchGuard = null;
    const endTouch = () => {
      clearTimeout(touchGuard);
      touching = false;
      // نؤجّل قليلًا بعد رفع الإصبع: حدث click يصل بعد pointerup، ولو أعدنا
      // البناء فورًا وصل الحدث لعنصر مفصول من الصفحة فضاعت الضغطة
      if (pendingRender) {
        pendingRender = false;
        setTimeout(() => { if (touching) { pendingRender = true; return; } render(); }, 150);
      }
    };
    const onDown = () => {
      touching = true;
      clearTimeout(touchGuard);
      touchGuard = setTimeout(endTouch, 1000); // حارس: pointercancel قد لا يصل
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointerup', endTouch);
    document.addEventListener('pointercancel', endTouch);
    const safeRender = () => { if (touching) { pendingRender = true; return; } render(); };

    // أجهزة البوابة عدة، فكلٌّ يرى ما سجّله الآخر خلال ثوانٍ
    // الوضعان يحتاجانه: الحضور ليكتب فيه، والانصراف ليعرف من حضر اليوم
    const pull = () => loadDay(true).then(() => safeRender()).catch(() => { /* نعيد بعد قليل */ });
    pull();
    const logIv = setInterval(pull, 8000);
    subs.add(safeRender);
    render();
    const iv = setInterval(safeRender, 30000);
    cleanup = () => {
      clearInterval(iv);
      clearInterval(logIv);
      clearTimeout(touchGuard);
      clearTimeout(searchTimer);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', endTouch);
      document.removeEventListener('pointercancel', endTouch);
      pad.dispose();
    };
  }

  // ---------- صفحة المبنى / الصف (التلفزيون أو جوال المعلمة) ----------
  let actx = null;
  // ---------- التثبيت والتنبيه ----------
  // عامل الخدمة يجعلها تطبيقًا يُضاف للشاشة الرئيسية ويفتح بلا إنترنت،
  // وهو شرط iOS لتسليم أي إشعار. يُسجَّل بعد التحميل حتى لا يزاحم أول رسم.
  let swReg = null;
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then((r) => { swReg = r; })
        .catch(() => { /* متصفح قديم: التطبيق يشتغل بلا تثبيت */ });
    });
  }

  const canNotify = () => 'Notification' in window && Notification.permission === 'granted';
  function askNotify() {
    if (!('Notification' in window) || Notification.permission !== 'default') return;
    Notification.requestPermission().catch(() => { /* رفض، ولا يتكرر السؤال */ });
  }
  // الاهتزاز للجوال في الجيب، والصوت لمن ينظر، والإشعار لمن خرج من الصفحة
  function alertUser(title, body) {
    try { if (navigator.vibrate) navigator.vibrate([90, 60, 90]); } catch { /* غير مدعوم */ }
    chime();
    if (!canNotify() || !document.hidden) return;
    const opt = { body, icon: 'assets/icon-192.png', badge: 'assets/favicon-32.png', lang: 'ar', dir: 'rtl', tag: 'sia-trip' };
    try {
      if (swReg && swReg.showNotification) swReg.showNotification(title, opt);
      else new Notification(title, opt);
    } catch { /* المتصفح رفض، والصوت والاهتزاز وصلا */ }
  }

  function chime() {
    try {
      // بلا سياق شغّال لا صوت — وإنشاء مذبذبات على سياق معلّق يكدّسها حتى
      // تنفجر كلها دفعة واحدة عند أول استئناف
      if (!actx) return;
      if (actx.state !== 'running') { actx.resume().catch(() => {}); return; }
      const t0 = actx.currentTime;
      [[784, 0], [1047, 0.2]].forEach(([f, d]) => {
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + d);
        g.gain.exponentialRampToValueAtTime(0.4, t0 + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.7);
        o.connect(g).connect(actx.destination);
        o.start(t0 + d);
        o.stop(t0 + d + 0.75);
        o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* ignore */ } };
      });
    } catch { /* الصوت غير متاح */ }
  }

  function viewScreen() {
    document.body.className = 'page-screen';
    const code = P.get('code') || '';
    // وضع الجهاز يفصل الشاشتين: «حضور» من وصل فقط، و«انصراف» كما كانت دائمًا
    const inMode = modeOf() === MODE_IN;

    const title = el('h1');
    const sub = el('small');
    const clock = el('div', { class: 'clock' });
    const dateEl = el('div', { class: 'date' });
    const stats = el('div', { class: 'stats' });
    const cardsWrap = el('div', { class: 'grid' });
    const calledEmpty = el('div', { class: 'called-empty' }, el('p', null, 'لا يوجد أحد بانتظار الخروج'));
    const roster = el('div', { class: 'roster' });
    const rosterTitle = el('span', null, 'كل الطلبة');
    const body = el('main', { class: 'scr-body' },
      el('section', { class: 'panel called-panel' },
        el('h2', null, el('span', { class: 'dot called' }), 'وصل ولي الأمر — بانتظار الخروج'),
        cardsWrap, calledEmpty),
      el('section', { class: 'panel roster-panel' },
        el('h2', null, rosterTitle,
          el('span', { class: 'legend' },
            el('span', null, el('span', { class: 'dot none' }), 'لم يُنادَ'),
            el('span', null, el('span', { class: 'dot called' }), 'ينتظر'),
            el('span', null, el('span', { class: 'dot out' }), 'خرج'))),
        roster));
    const notFound = el('div', { class: 'scr-msg', hidden: true },
      el('img', { src: 'assets/icon-192.png', alt: '' }),
      el('p', null, 'لم نجد مبنًى أو صفًّا بالرمز: ', el('b', null, code)),
      el('a', { class: 'btn primary big', href: link('home') }, 'رجوع وإدخال رمز ثاني'));

    let wakeLock = null;
    // المتصفحات لا تسمح بالصوت ولا بملء الشاشة قبل تفاعل من المستخدم. كان ذلك
    // معلّقًا بزر واحد لا أحد يضغطه على تلفزيون الموقف، فيبقى بلا صوت طوال اليوم.
    // الآن أي ضغطة — حتى سهم في ريموت التلفزيون — تكفي، والزر يبقى دليلًا بصريًا.
    const startBtn = el('button', { class: 'start', type: 'button', title: 'يفعّل الصوت وملء الشاشة' },
      icon('sound'), 'شغّل الصوت');
    let unlocked = false;
    async function unlockScreen() {
      if (unlocked) return;
      unlocked = true;
      try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { /* غير مدعوم */ }
      chime();
      try { await document.documentElement.requestFullscreen(); } catch { /* غير مدعوم */ }
      await grabWakeLock();
      startBtn.remove();
    }
    async function grabWakeLock() {
      if (wakeLock || !navigator.wakeLock) return;
      try { wakeLock = await navigator.wakeLock.request('screen'); } catch { /* غير مدعوم */ }
    }
    startBtn.addEventListener('click', unlockScreen);
    document.addEventListener('pointerdown', unlockScreen, { once: true });
    document.addEventListener('keydown', unlockScreen, { once: true });

    // الرجوع: نخرج من ملء الشاشة أولًا وإلا ما يبين زر الرجوع في المتصفح
    async function goBack() {
      try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* ignore */ }
      try { if (wakeLock) { await wakeLock.release(); wakeLock = null; } } catch { /* ignore */ }
      location.hash = link('home');
    }
    const backBtn = el('button', { class: 'scr-back', type: 'button', 'aria-label': 'رجوع للرئيسية', onclick: goBack },
      el('span', { class: 'back-i' }, '›'), el('span', null, 'رجوع'));

    // تثبيت هذه الشاشة على الجهاز: بعدها الرابط الواحد يفتحها مباشرة
    const pinBtn = el('button', { class: 'scr-pin', type: 'button' });
    const pinned = () => { const t = homeTarget(); return !!t && t.v === 'screen' && t.code === code; };
    const updPin = () => {
      const on = pinned();
      pinBtn.textContent = on ? 'شاشة هذا الجهاز' : 'ثبّتها هنا';
      pinBtn.classList.toggle('on', on);
      pinBtn.title = on
        ? 'هذا الجهاز يفتح هذه الشاشة مباشرة — اضغط للإلغاء'
        : 'اجعل الرابط الرئيسي يفتح هذه الشاشة مباشرة على هذا الجهاز';
    };
    pinBtn.addEventListener('click', () => {
      if (pinned()) { setHomeTarget(null); toast('تم إلغاء التثبيت', 'ok'); }
      else {
        setHomeTarget({ v: 'screen', code, label: `شاشة ${(title.textContent || '').trim()}`.trim() });
        toast('تم — الرابط الرئيسي يفتح هذه الشاشة على هذا الجهاز', 'ok');
      }
      updPin();
    });
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) goBack();
      else if (e.key === 'Backspace' && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) { e.preventDefault(); goBack(); }
    };
    document.addEventListener('keydown', onKey);

    // التلفزيون المعلّق يعرض محتواه وحده: أزرار التشغيل تنسحب بعد خمس ثوانٍ
    // من السكون وترجع بأول حركة، فلا تبقى معروضة على الحائط طول اليوم
    let idleTimer = null;
    const wake = () => {
      document.body.classList.remove('scr-idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => document.body.classList.add('scr-idle'), 5000);
    };
    document.addEventListener('pointermove', wake, { passive: true });
    document.addEventListener('keydown', wake);
    wake();

    const pad = scrollPad();
    // شريط إنذار: بدونه يبدو التلفزيون المنقطع مطابقًا للحي — الساعة تمشي والقائمة ثابتة
    const alert = el('div', { class: 'scr-alert', hidden: true });
    let lastOk = Date.now();
    let badSince = 0;

    // ثلاثة أقسام لا صفٌّ واحد: الشعار في العمود الأوسط فلا يزاحمه زر التراجع
    app.append(
      el('header', { class: 'scr-head' },
        el('div', { class: 'scr-side' }, backBtn, pinBtn, startBtn, el('div', { class: 'scr-title' }, title, sub)),
        el('a', { class: 'scr-home', href: link('home'), title: 'تغيير الرمز' },
          el('img', { class: 'scr-logo', src: 'assets/icon-192.png', alt: 'الرئيسية' })),
        el('div', { class: 'scr-side end' },
          stats, el('div', { class: 'scr-time' }, clock, dateEl), statusPill())),
      alert, body, notFound, pad);

    const cards = new Map();
    let first = true;
    let rosterSig = '';

    function tick() {
      const t = new Date(now());
      clock.textContent = timeFmt.format(t);
      dateEl.textContent = dateFmt.format(t);

      // العدّاد يمشي كل ثانية، لا كل إعادة رسم (كل 15 ثانية)
      for (const card of cards.values()) {
        const el2 = card.querySelector('.ago');
        if (el2) el2.textContent = waited(Number(card.dataset.t));
      }

      // بعد 90 ثانية انقطاع نصرّح بذلك بخط كبير بدل ترك شاشة متجمّدة تبدو سليمة
      if (status === 'ok') { lastOk = Date.now(); badSince = 0; }
      else if (!badSince) badSince = Date.now();
      const stale = badSince && Date.now() - badSince > 90000;
      alert.hidden = !stale && !clockOff();
      if (stale) {
        alert.textContent = status === 'denied'
          // الرفض سببه القواعد غالبًا لا الرمز: قواعد قديمة أو «وضع تجربة» انتهى
          ? '⚠️ قاعدة البيانات ترفض القراءة — راجع قواعد Firebase أو رمز المدرسة'
          : `⚠️ انقطع الاتصال — المعروض قديم، آخر تحديث ${timeFmt.format(lastOk)}`;
      } else if (clockOff()) {
        // العرض صحيح لأننا نصحّح الفارق، لكن ساعة التلفزيون نفسها تحتاج ضبطًا
        alert.textContent = '⚠️ ساعة هذا الجهاز غير مضبوطة — الأوقات معروضة بوقت الخادم';
      }
    }

    function render() {
      if (!ready) { title.textContent = 'جاري التحميل…'; return; }
      const scope = code ? resolveScope(code) : { title: 'كل المباني', sub: '', ids: new Set(students().map((s) => s.id)) };
      notFound.hidden = !!scope;
      body.hidden = !scope;
      stats.hidden = !scope;
      pinBtn.hidden = !scope;
      if (!scope) { title.textContent = 'رمز غير معروف'; sub.textContent = ''; return; }

      title.textContent = arNum(inMode ? `الحضور — ${scope.title}` : scope.title);
      updPin();
      // اسم المدرسة أولًا: لو انتهى السطر برمز إنجليزي (G5) وقع الفاصل «·»
      // بعده بحكم اتجاه النص فصار يُقرأ «G50»
      sub.textContent = arNum([CFG.schoolName, scope.sub].filter(Boolean).join(' · '));
      document.title = arNum(`${inMode ? 'الحضور — ' : ''}${scope.title} · نداء الانصراف`);

      const full = [...scope.ids].map((id) => ({ id, ...root.students[id], ...stateOf(id) }));
      // الشاشة تعرض من هو في المبنى فعلًا: من لم يصل الصباح ليس بينهم.
      // وإن لم يُسجَّل حضورٌ أصلًا نعرض الجميع، وإلا فرغت شاشة التلفزيون.
      // ومن نودي يبقى ظاهرًا مهما كان، فالنداء نفسه دليل وجوده.
      // شاشتان لا واحدة: شاشة الانصراف كما هي بكل الطلبة واللوحين، وشاشة
      // الحضور بمن وصل فقط وبلا لوح انتظار — اللوح لا معنى له قبل الانصراف.
      const camed = (id) => typeof dayLog.i[id] === 'number';
      // الشاشتان كلتاهما تعرضان من داوم اليوم. ومن لم يحضر لا شأن له
      // بالانصراف، فبقاؤه في القائمة يُطيلها بلا فائدة ويُربك من يقرأها.
      // لكن إن لم يُسجَّل حضورٌ أصلًا — نسي أحدهم، أو تعطّل جهازه — نعرض
      // الجميع، وإلا فرغت شاشة التلفزيون في وقت الانصراف.
      // ومن نودي يبقى ظاهرًا مهما كان: النداء نفسه دليل وجوده.
      const took = full.some((s) => camed(s.id));
      // شاشة الحضور صادقة دائمًا: «ما وصل أحد بعد» حقيقةٌ تُقال، لا قائمةٌ
      // كاملة تُعرض كأن الجميع حاضر. والتراجع إلى الكل للانصراف وحده.
      const keep = (s) => (inMode ? camed(s.id)
        : !took || camed(s.id) || s.st !== 'none');
      const list = full.filter(keep);
      rosterTitle.textContent = inMode || took ? 'الحاضرون اليوم' : 'كل الطلبة';
      const called = list.filter((s) => s.st === 'called').sort((a, b) => b.t - a.t);
      const nOut = list.filter((s) => s.st === 'out').length;
      const multiB = new Set(list.map((s) => s.b)).size > 1;

      // العدّادات تتبع الشاشة: «ينتظر/خرج/لم يُنادَ» لا معنى لها صباحًا
      stats.replaceChildren(...(inMode ? [
        el('div', { class: 'stat out' }, el('b', null, String(list.length)), el('span', null, 'حضر')),
        el('div', { class: 'stat none' }, el('b', null, String(full.filter((s) => !camed(s.id)).length)), el('span', null, 'ما وصل')),
      ] : [
        el('div', { class: 'stat called' }, el('b', null, String(called.length)), el('span', null, 'ينتظر')),
        el('div', { class: 'stat out' }, el('b', null, String(nOut)), el('span', null, 'خرج')),
        el('div', { class: 'stat none' }, el('b', null, String(list.length - called.length - nOut)), el('span', null, 'لم يُنادَ')),
      ]));

      // البطاقات الكبيرة للمنتظرين (نحافظ عليها حتى لا تتكرر الحركة)
      const seen = new Set();
      let fresh = false;
      called.forEach((s, i) => {
        seen.add(s.id);
        let card = cards.get(s.id);
        if (!card || card.dataset.t !== String(s.t)) {
          if (card) card.remove();
          // الشاشة للعرض فقط: تسجيل الخروج من يد المسؤول في المواقف وحده،
          // فلمسة عابرة على تلفزيون أو على جوال معلمة ما تُخرج طالبًا
          card = el('div', { class: 'card' + (first ? '' : ' fresh') },
            el('span', { class: 'card-name' }),
            el('span', { class: 'card-meta' }, el('span', { class: 'badge' }), el('span', { class: 'ago' })));
          card.dataset.t = String(s.t);
          cards.set(s.id, card);
          cardsWrap.append(card);
          // الجرس للنداءات الحقيقية فقط. البطاقة قد يُعاد بناؤها لأسباب أخرى
          // (تغيير إعداد، عودة اتصال) فلا يصح أن تُطلق الجرس على كل التلفزيونات.
          if (!first && now() - s.t < 90000) fresh = true;
        }
        card.querySelector('.card-name').textContent = arNum(s.n);
        // نصغّر الخط للأسماء ذات الكلمات الطويلة بدل كسرها بنص الكلمة
        card.style.setProperty('--fit', String(fitName(s.n)));
        // أيقونة ولي الأمر: طلبٌ من البيت لا نداء من المواقف
        const badge = card.querySelector('.badge');
        badge.replaceChildren(
          s.r ? icon('parent') : '',
          arNum(multiB ? `${s.c} · ${bldName(s.b)}` : s.c));
        badge.classList.toggle('req', !!s.r);
        card.querySelector('.ago').textContent = waited(s.t);
        card.style.order = String(i);
        card.classList.toggle('latest', i === 0 && now() - s.t < 90000);
        card.classList.toggle('late', !!s.late);
      });
      for (const [id, card] of cards) if (!seen.has(id)) { card.remove(); cards.delete(id); }
      const n = called.length;
      // عرض العمودين يتبع العدد لا نسبة ثابتة: بطاقتان في ثلث الشاشة تتركان
      // فراغًا بنفسجيًا بينما تزدحم القائمة، وعشرون منتظرًا يحتاجون المساحة كلها
      const split = n === 0 ? 0.5 : n <= 2 ? 0.85 : n <= 4 ? 1.15 : n <= 8 ? 1.5 : 2;
      body.style.setProperty('--split', split + 'fr');
      // لوح الانتظار لشاشة الانصراف وحدها
      body.classList.toggle('solo', inMode);
      // الأعمدة تتبع العدد، لكن الأسماء الطويلة (عبدالمحسن، عبدالوهاب) تحتاج
      // عمودًا أعرض وإلا انكسرت بنص الكلمة — والبقية يعرضها التدوير
      const maxWord = called.reduce((m, s) => Math.max(m, longestWord(s.n)), 0);
      const narrow = split <= 1.15;
      let cols = narrow
        ? (n <= 2 ? 1 : n <= 6 ? 2 : 3)
        : (n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4);
      if (maxWord >= 8) cols = Math.min(cols, narrow ? 2 : 3);
      cardsWrap.style.setProperty('--cols', cols);
      // صفٌّ أو صفّان من البطاقات يتمدّدان لملء العمود: المنتظر هو الخبر،
      // فيستحق المساحة، وبقاؤها فارغة تحته كان يُقرأ نقصًا في التصميم
      cardsWrap.style.alignContent = n && Math.ceil(n / cols) <= 2 ? 'stretch' : 'start';
      cardsWrap.hidden = n === 0;
      calledEmpty.hidden = n > 0;
      // سقف لحجم الاسم مقيس من عرض العمود الفعلي: قاعدة vw وحدها كانت تفيض
      // متى ضاق العمود، لأنها تقيس الشاشة لا المساحة المتاحة للبطاقة
      if (n) {
        const w = cardsWrap.clientWidth;
        const h = cardsWrap.clientHeight;
        const rows = Math.ceil(n / cols);
        // سقفان: عرض العمود وارتفاع صفّ البطاقات. بالعرض وحده كان الاسم يفيض
        // من أعلى البطاقة وأسفلها متى قلّ عدد المنتظرين فاتّسع عمودهم
        if (w && h) {
          cardsWrap.style.setProperty('--namecap',
            Math.round(Math.min((w / cols) * 0.155, (h / rows) * 0.26)) + 'px');
        }
      }

      // كل الطلبة مجمّعين حسب الصف
      const groups = new Map();
      for (const s of list) {
        const g = s.c || '—';
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(s);
      }
      const rank = { called: 0, none: 1, out: 2 };
      const keys = [...groups.keys()].sort(cmpClass);
      for (const g of keys) groups.get(g).sort((a, b) => rank[a.st] - rank[b.st] || cmpText(a.n, b.n));
      // القائمة تُبنى كل ١٥ ثانية طول اليوم. بناء مئات العناصر بلا داعٍ يرهق
      // التلفزيون ويقطع التدوير السلس، فلا نبنيها إلا إذا تغيّر محتواها فعلًا.
      const sig = (list.length ? '' : 'none|') + keys.map((g) => g + ':' + groups.get(g).map((s) => s.id + s.st + s.b + s.n).join(',')).join('|');
      if (sig !== rosterSig) {
        rosterSig = sig;
        const rosterTop = roster.scrollTop;
        if (!list.length) {
          roster.replaceChildren(el('div', { class: 'called-empty' },
            el('p', null, inMode ? 'ما وصل أحد بعد'
              : took ? 'خرج كل من داوم اليوم' : 'لا طلبة في هذا المبنى')));
        } else roster.replaceChildren(...keys.map((g) => {
          const items = groups.get(g);
          const outN = items.filter((s) => s.st === 'out').length;
          // في عرض «كل المباني» نذكر المبنى في العنوان، وإلا تشابهت الصفوف
          const bset = multiB ? [...new Set(items.map((s) => bldName(s.b)))].join(' + ') : '';
          return el('div', { class: 'rgroup' },
            el('h3', null, g, el('small', null, `${outN}/${items.length} خرج${bset ? ' · ' + bset : ''}`)),
            el('div', { class: 'pills' }, items.map((s) => el('span', {
              class: 'pill ' + s.st,
              title: s.st === 'out' ? `خرج ${timeFmt.format(s.o)}` : s.st === 'called' ? 'ينتظر الخروج' : '',
            }, s.st === 'out' ? '✓ ' : '', s.n))));
        }));
        roster.scrollTop = rosterTop;
      }

      if (fresh) chime();
      first = false;
      setTimeout(markMore, 0); // بعد ما يستقر التخطيط
    }

    // wakeLock يسقط عند نوم الشاشة، ونعيد طلبه عند العودة. الشرط القديم
    // (wakeLock !== null) كان يمنع المحاولة الثانية متى فشلت الأولى.
    const onVis = () => { if (document.visibilityState === 'visible' && unlocked) grabWakeLock(); };
    document.addEventListener('visibilitychange', onVis);

    // لو ضاقت الشاشة عن كل المنتظرين، ندوّر العرض ببطء بدل إخفاء الأقدم إلى الأبد.
    // التلفزيون ما عنده من يمرّر، فالتدوير هو الطريقة الوحيدة ليظهر الجميع.
    // الصفوف تحت الطيّ لا يصلها أحد على تلفزيون بلا من يمرّر، فندوّرها ببطء
    function cycleRoster() {
      const over = roster.scrollHeight - roster.clientHeight;
      if (over <= 4) { roster.scrollTop = 0; return; }
      const atEnd = roster.scrollTop >= over - 4;
      roster.scrollTo({ top: atEnd ? 0 : Math.min(roster.scrollTop + roster.clientHeight * 0.9, over), behavior: 'smooth' });
    }

    function markMore() {
      cardsWrap.classList.toggle('more', cardsWrap.scrollHeight - cardsWrap.clientHeight > 4);
    }
    function cycleCards() {
      const over = cardsWrap.scrollHeight - cardsWrap.clientHeight;
      markMore();
      if (over <= 4) { cardsWrap.scrollTop = 0; return; }
      // نصعد للبداية فقط إذا وصلنا الطرف، وإلا نتقدّم ونقف عند الطرف تمامًا —
      // وإلا قفزت الشبكة راجعة كلما كان الفائض أقل من صفحة واحدة
      const atEnd = cardsWrap.scrollTop >= over - 4;
      const next = atEnd ? 0 : Math.min(cardsWrap.scrollTop + cardsWrap.clientHeight * 0.85, over);
      cardsWrap.scrollTo({ top: next, behavior: 'smooth' });
    }

    tick();
    subs.add(render);
    render();
    // سجل اليوم: الشاشة تحتاجه لتعرف من حضر
    const pullDay = () => loadDay(true).then(() => render()).catch(() => { /* نعيد بعد قليل */ });
    pullDay();
    const t0 = setInterval(pullDay, 20000);
    const t1 = setInterval(tick, 1000);
    const t2 = setInterval(render, 15000);
    const t4 = setInterval(cycleCards, 5000);
    const t5 = setInterval(cycleRoster, 10000);
    cleanup = () => {
      try { if (wakeLock) { wakeLock.release(); wakeLock = null; } } catch { /* ignore */ }
      document.removeEventListener('pointerdown', unlockScreen);
      document.removeEventListener('keydown', unlockScreen);
      clearInterval(t0);
      clearInterval(t1);
      clearInterval(t2);
      clearInterval(t4);
      clearInterval(t5);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointermove', wake);
      document.removeEventListener('keydown', wake);
      clearTimeout(idleTimer);
      pad.dispose();
    };
  }

  // ---------- التوزيع والإعدادات ----------
  // ---------- بوابة الرقم السري ----------
  // العدّاد هنا لا داخل الصفحة: كان تغيير الصفحة يصفّره، فتُجرّب خمسة أرقام
  // جديدة بعد كل رجوع. وهي الآن تخدم التوزيع ولوحة المتابعة معًا.
  let pinTries = 0;
  let pinLockedUntil = 0;
  function pinGate(title, onOk, opt) {
    const want = (opt && opt.pin) || adminPin();
    const slot = (opt && opt.slot) || 'km-unlock';
    const inp = el('input', {
      type: 'password', inputmode: 'numeric', autocomplete: 'off', class: 'code-input',
      placeholder: '••••', 'aria-label': 'الرقم السري',
    });
    const err = el('p', { class: 'code-err', role: 'alert' });
    const go = (e) => {
      if (e) e.preventDefault();
      if (Date.now() < pinLockedUntil) {
        err.textContent = arNum(`محاولات كثيرة — انتظر ${Math.ceil((pinLockedUntil - Date.now()) / 1000)} ثانية`);
        return;
      }
      if (arDigits(inp.value).trim() === want) {
        lsSet(slot, want);
        lsSet('km-admin', '1');
        pinTries = 0;
        onOk();
        return;
      }
      pinTries++;
      if (pinTries >= 5) { pinLockedUntil = Date.now() + 30000; pinTries = 0; err.textContent = 'محاولات كثيرة — انتظر ٣٠ ثانية'; }
      else err.textContent = 'الرقم غير صحيح';
      inp.select();
    };
    setTimeout(() => inp.focus(), 50);
    return el('form', { class: 'card code-form', onsubmit: go },
      el('label', null, `🔒 ${title}`),
      el('p', { class: 'hint' }, 'اكتب الرقم السري للدخول.'),
      el('div', { class: 'code-row' }, inp, el('button', { class: 'btn primary', type: 'submit' }, 'دخول')),
      err,
      el('p', { class: 'hint' }, el('a', { href: link('home') }, '← رجوع للرئيسية')));
  }

  // ---------- تحدي الفصول ----------
  // المعادلة المعتمدة في ورقة المشروع:
  //   المعدّل المعدَّل = (مجموع الصف + ٣ × متوسط المدرسة) ÷ (عدد الطلبة + ٣)
  //   نسبة المشاركة   = من حصّل ١٠٠ نقطة فأكثر ÷ عدد الطلبة
  //   النتيجة = الأول × الثاني
  // الـ٣ المضافة تشدّ الصفوف الصغيرة نحو متوسط المدرسة فلا يقلبها طالب واحد،
  // ونسبة المشاركة تجعل الصف يربح برفع أضعف طالب لا بزيادة أقواه.
  const CHALLENGE_PRIOR = 3;
  const CHALLENGE_BAR = 100;
  function challenge(list, weekPts) {
    const pts = (id) => sumCrit(weekPts[id]);
    const all = list.length ? list.reduce((a, s) => a + pts(s.id), 0) / list.length : 0;
    const byClass = new Map();
    for (const s of list) {
      if (!s.c) continue;
      if (!byClass.has(s.c)) byClass.set(s.c, []);
      byClass.get(s.c).push(s);
    }
    const rows = [];
    for (const [c, ss] of byClass) {
      const n = ss.length;
      const sum = ss.reduce((a, s) => a + pts(s.id), 0);
      const adj = (sum + CHALLENGE_PRIOR * all) / (n + CHALLENGE_PRIOR);
      const share = ss.filter((s) => pts(s.id) >= CHALLENGE_BAR).length / n;
      const i = classInfo(c);
      rows.push({
        c, n, sum, adj, share, score: adj * share,
        avg: sum / n,
        // المقارنة داخل المرحلة والفئة فقط: الأولى ما تُقاس بالثانوي
        stage: i ? (i.girls ? 'بنات ' : 'بنين ') + arNum(i.n) : c,
      });
    }
    return rows.sort((a, b) => b.score - a.score);
  }

  // ---------- من في المدرسة الآن ----------
  // سؤال واحد: كم طالبًا داخل كل مبنى هذه اللحظة، ومن دخل ومن طلع وبأي دقيقة.
  // ---------- التحليل والتقارير ----------
  // سجل السنة كله (sy) يُقرأ مرة واحدة ثم يُحلَّل على الجهاز، فالفلاتر المركّبة
  // والترتيب يستجيبان فورًا بلا طلب جديد لكل ضغطة.
  function viewRep() {
    document.body.className = 'page-app';
    const body = el('div', { class: 'wrap' });
    let err = '';
    let busy = true;
    let data = null;            // { sid: { ymd: {i,o} } }
    let sortKey = 'avgIn';
    let sortDir = 1;
    let fBld = new Set();
    let fCls = new Set();
    let fSt = new Set();
    let from = '';
    let to = '';

    const mins = (t) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
    const hm = (m) => m == null || !Number.isFinite(m) ? '—'
      : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
    const dash = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    const undash = (d) => String(d || '').replace(/-/g, '');

    async function load() {
      busy = true; err = ''; render();
      try { data = (await readAt(syRoot())) || {}; } catch (e) { err = String((e && e.message) || e); }
      busy = false; render();
    }

    // ---- الحساب: يوم دراسي = يومٌ حضر فيه أحد ----
    function compute() {
      const bell = bellMin();
      const f = undash(from);
      const t2 = undash(to);
      const inRange = (d) => (!f || d >= f) && (!t2 || d <= t2);
      const all = students();
      const bOf = new Map(buildings().map((b) => [b.id, b.name]));

      const days = new Set();
      for (const rec of Object.values(data || {})) for (const d of Object.keys(rec)) if (inRange(d)) days.add(d);
      const dayList = [...days].sort();

      const rows = all.map((s) => {
        const rec = data[s.id] || {};
        const ds = Object.keys(rec).filter(inRange).sort();
        const ins = [];
        const outs = [];
        const spans = [];
        let late = 0;
        for (const d of ds) {
          const v = rec[d] || {};
          if (typeof v.i === 'number') { const m = mins(v.i); ins.push(m); if (bell && m > bell) late++; }
          if (typeof v.o === 'number') outs.push(mins(v.o));
          if (typeof v.i === 'number' && typeof v.o === 'number') spans.push((v.o - v.i) / 60000);
        }
        const avg = (xs) => xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null;
        return {
          id: s.id, n: s.n, c: s.c || '—', b: s.b, bn: bOf.get(s.b) || '—',
          present: ins.length,
          absent: Math.max(0, dayList.length - ins.length),
          late,
          pct: dayList.length ? Math.round((ins.length / dayList.length) * 100) : 0,
          avgIn: avg(ins), avgOut: avg(outs), avgSpan: avg(spans),
          firstIn: ins.length ? Math.min(...ins) : null,
          lastIn: ins.length ? Math.max(...ins) : null,
          ins,
        };
      });
      return { rows, dayList, bell };
    }

    const passes = (r) => (!fBld.size || fBld.has(r.b))
      && (!fCls.size || fCls.has(r.c))
      && (!fSt.size
        || (fSt.has('late') && r.late > 0)
        || (fSt.has('absent') && r.absent > 0)
        || (fSt.has('full') && r.absent === 0));

    const COLS = [
      { k: 'n', t: 'الطالب', txt: 1 },
      { k: 'c', t: 'الصف', txt: 1 },
      { k: 'bn', t: 'المبنى', txt: 1 },
      { k: 'present', t: 'حضر' },
      { k: 'absent', t: 'غاب' },
      { k: 'late', t: 'تأخّر' },
      { k: 'pct', t: '٪ الحضور', pct: 1 },
      { k: 'avgIn', t: 'متوسط الدخول', time: 1 },
      { k: 'avgOut', t: 'متوسط الخروج', time: 1 },
      { k: 'avgSpan', t: 'متوسط المدة', dur: 1 },
      { k: 'firstIn', t: 'أبكر دخول', time: 1 },
      { k: 'lastIn', t: 'آخر دخول', time: 1 },
    ];
    const cellTxt = (r, c) => c.time ? hm(r[c.k]) : c.dur ? hm(r[c.k])
      : c.pct ? arNum(r[c.k] + '٪') : typeof r[c.k] === 'number' ? arNum(r[c.k]) : String(r[c.k] ?? '—');

    function sorted(rows) {
      const c = COLS.find((x) => x.k === sortKey) || COLS[0];
      return [...rows].sort((a, b) => {
        const x = a[c.k];
        const y = b[c.k];
        if (c.txt) return cmpText(String(x), String(y)) * sortDir;
        // من لا رقم له يُزاح للآخر دائمًا، فلا يتصدّر الترتيب من لم يحضر
        if (x == null) return 1;
        if (y == null) return -1;
        return (x - y) * sortDir;
      });
    }

    // ---- تجميع الصفوف ----
    function byClass(rows) {
      const m = new Map();
      for (const r of rows) {
        if (!m.has(r.c)) m.set(r.c, []);
        m.get(r.c).push(r);
      }
      const avg = (xs) => xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null;
      return [...m.entries()].map(([c, rs]) => ({
        c, bn: rs[0].bn, n: rs.length,
        present: rs.reduce((a, r) => a + r.present, 0),
        absent: rs.reduce((a, r) => a + r.absent, 0),
        late: rs.reduce((a, r) => a + r.late, 0),
        pct: Math.round(avg(rs.map((r) => r.pct)) || 0),
        avgIn: avg(rs.map((r) => r.avgIn).filter((x) => x != null)),
        avgOut: avg(rs.map((r) => r.avgOut).filter((x) => x != null)),
        avgSpan: avg(rs.map((r) => r.avgSpan).filter((x) => x != null)),
      }));
    }

    const chip = (on, label, fn) => el('button', {
      class: 'rp-chip' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), onclick: fn,
    }, label);

    const toggle = (set, v) => { if (set.has(v)) set.delete(v); else set.add(v); render(); };

    function preset(days) {
      const d = new Date(now());
      to = ymd(d);
      if (days == null) { from = ''; to = ''; } else {
        const a = new Date(now());
        a.setDate(a.getDate() - days + 1);
        from = ymd(a);
      }
      from = from ? dash(from) : '';
      to = to ? dash(to) : '';
      render();
    }

    function render() {
      if (!liveUnlocked()) {
        body.replaceChildren(pinGate('التحليل مقفل — خاص بالإدارة', render,
          { pin: livePin(), slot: 'km-unlock2' }));
        return;
      }
      // بيانات المدرسة تصل عبر EventSource بعد الرسم الأول، فبلا هذا الحارس
      // تُحسب النتيجة على قائمة طلبة فاضية ويُعرض جدول فاضٍ
      if (busy || !ready) { body.replaceChildren(el('p', { class: 'empty-note' }, 'جاري قراءة سجل السنة…')); return; }
      if (err) {
        body.replaceChildren(el('section', { class: 'card' },
          el('h2', null, 'تعذّرت قراءة السجل'),
          el('p', { class: 'hint' }, 'لو كان الرقم ٤٠١ فقواعد Firebase ما انحدّثت — الصق firebase-rules.json وانشرها.'),
          el('p', { class: 'tc-err' }, arNum(err)),
          el('button', { class: 'btn primary', type: 'button', onclick: load }, 'أعد المحاولة')));
        return;
      }

      const { rows: allRows, dayList, bell } = compute();
      const rows = allRows.filter(passes);
      const shown = sorted(rows);
      const cls = byClass(rows).sort((a, b) => (a.avgIn ?? 1e9) - (b.avgIn ?? 1e9));
      const blds = buildings();
      const clsAll = [...new Set(allRows.map((r) => r.c))].sort(cmpClass);

      const avg = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, x) => a + x, 0) / v.length : null; };
      const kpi = [
        ['أيام دراسية', arNum(dayList.length)],
        ['طلبة في النتيجة', arNum(rows.length)],
        ['نسبة الحضور', arNum(Math.round(avg(rows.map((r) => r.pct)) || 0) + '٪')],
        ['مرات التأخر', arNum(rows.reduce((a, r) => a + r.late, 0))],
        ['متوسط الدخول', hm(avg(rows.map((r) => r.avgIn)))],
        ['متوسط الخروج', hm(avg(rows.map((r) => r.avgOut)))],
      ];

      // توزيع أوقات الدخول بربع ساعة
      const buckets = new Map();
      for (const r of rows) for (const m of r.ins) {
        const k = Math.floor(m / 15) * 15;
        buckets.set(k, (buckets.get(k) || 0) + 1);
      }
      const bk = [...buckets.entries()].sort((a, b) => a[0] - b[0]);
      const bMax = Math.max(1, ...bk.map((x) => x[1]));

      const th = (c) => el('th', null, el('button', {
        class: 'rp-sort' + (sortKey === c.k ? ' on' : ''), type: 'button',
        onclick: () => { if (sortKey === c.k) sortDir = -sortDir; else { sortKey = c.k; sortDir = c.txt ? 1 : 1; } render(); },
      }, c.t, sortKey === c.k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''));

      const stuSheet = () => [COLS.map((c) => c.t),
        ...shown.map((r) => COLS.map((c) => c.time || c.dur ? hm(r[c.k])
          : typeof r[c.k] === 'number' ? r[c.k] : String(r[c.k] ?? '')))];
      const clsSheet = () => [['الصف', 'المبنى', 'عدد الطلبة', 'حضور', 'غياب', 'تأخّر', '٪ الحضور', 'متوسط الدخول', 'متوسط الخروج', 'متوسط المدة'],
        ...cls.map((c) => [c.c, c.bn, c.n, c.present, c.absent, c.late, c.pct, hm(c.avgIn), hm(c.avgOut), hm(c.avgSpan)])];
      const dailySheet = () => {
        const out = [['اليوم', 'حضروا', 'غابوا', 'متأخرون', 'متوسط الدخول']];
        for (const d of dayList) {
          const ins = [];
          let late = 0;
          let nn = 0;
          for (const r of rows) {
            const v = (data[r.id] || {})[d];
            if (v && typeof v.i === 'number') { nn++; const m = mins(v.i); ins.push(m); if (bell && m > bell) late++; }
          }
          out.push([dash(d), nn, rows.length - nn, late, hm(avg(ins))]);
        }
        return out;
      };
      const stamp = `${from || 'البداية'}_${to || 'اليوم'}`;

      body.replaceChildren(
        el('section', { class: 'card rp-filters no-print' },
          el('h2', null, 'الفلاتر'),
          el('div', { class: 'rp-row' },
            el('span', { class: 'rp-lab' }, 'المدة'),
            chip(!from && !to, 'كل السنة', () => preset(null)),
            chip(false, 'آخر ٧ أيام', () => preset(7)),
            chip(false, 'آخر ٣٠ يومًا', () => preset(30)),
            el('input', { type: 'date', class: 'num', value: from, 'aria-label': 'من',
              onchange: (e) => { from = e.target.value; render(); } }),
            el('span', null, '→'),
            el('input', { type: 'date', class: 'num', value: to, 'aria-label': 'إلى',
              onchange: (e) => { to = e.target.value; render(); } })),
          el('div', { class: 'rp-row' },
            el('span', { class: 'rp-lab' }, 'المبنى'),
            ...blds.map((b) => chip(fBld.has(b.id), b.name, () => toggle(fBld, b.id)))),
          el('div', { class: 'rp-row' },
            el('span', { class: 'rp-lab' }, 'الصف'),
            ...clsAll.map((c) => chip(fCls.has(c), arNum(c), () => toggle(fCls, c)))),
          el('div', { class: 'rp-row' },
            el('span', { class: 'rp-lab' }, 'الحالة'),
            chip(fSt.has('late'), 'فيهم تأخّر', () => toggle(fSt, 'late')),
            chip(fSt.has('absent'), 'فيهم غياب', () => toggle(fSt, 'absent')),
            chip(fSt.has('full'), 'حضور كامل', () => toggle(fSt, 'full')),
            (fBld.size || fCls.size || fSt.size || from || to) ? el('button', {
              class: 'btn small ghost', type: 'button',
              onclick: () => { fBld = new Set(); fCls = new Set(); fSt = new Set(); from = ''; to = ''; render(); },
            }, '✕ امسح الفلاتر') : ''),
          el('div', { class: 'rp-row' },
            el('button', { class: 'btn primary', type: 'button',
              onclick: () => saveXlsx([
                { name: 'الطلبة', rows: stuSheet(), widths: [26, 9, 12, 7, 7, 8, 10, 14, 14, 13, 12, 13] },
                { name: 'الصفوف', rows: clsSheet(), widths: [10, 13, 11, 9, 9, 8, 10, 14, 14, 13] },
                { name: 'اليوميّ', rows: dailySheet(), widths: [13, 9, 9, 11, 14] },
              ], `تحليل-الحضور-${stamp}`) }, '⬇️ إكسل (٣ أوراق)'),
            el('button', { class: 'btn', type: 'button', onclick: () => window.print() }, '🖨️ PDF / طباعة'),
            el('button', { class: 'btn small ghost', type: 'button', onclick: load }, '↻ حدّث'))),

        el('section', { class: 'card' },
          el('h2', null, 'الخلاصة',
            el('small', { class: 'rp-sub' }, arNum(`${from || 'من البداية'} → ${to || 'اليوم'}`))),
          el('div', { class: 'rp-kpis' }, kpi.map(([t, v]) =>
            el('div', { class: 'rp-kpi' }, el('b', null, v), el('small', null, t)))),
          bell ? el('p', { class: 'hint' }, arNum(`المتأخر من وصل بعد ${hm(bell)} — يُضبط من صفحة التوزيع.`))
            : el('p', { class: 'hint' }, 'اضبط وقت الجرس في صفحة التوزيع ليُحسب التأخر.')),

        bk.length ? el('section', { class: 'card' },
          el('h2', null, 'متى يصلون'),
          el('div', { class: 'rp-bars' }, bk.map(([m, n]) =>
            el('div', { class: 'rp-bar', title: arNum(`${hm(m)} — ${n}`) },
              el('span', { class: 'rp-bv', style: `height:${Math.max(3, Math.round((n / bMax) * 118))}px` }),
              el('small', null, arNum(hm(m)))))) ) : '',

        el('section', { class: 'card' },
          el('h2', null, 'ترتيب الصفوف', el('small', { class: 'rp-sub' }, 'الأبكر أولًا')),
          el('div', { class: 'tbl-wrap' },
            el('table', { class: 'dash-tbl rp-tbl' },
              el('thead', null, el('tr', null, ['الصف', 'المبنى', 'طلبة', 'حضور', 'غياب', 'تأخّر', '٪', 'الدخول', 'الخروج', 'المدة'].map((h) => el('th', null, h)))),
              el('tbody', null, cls.map((c, i2) => el('tr', null,
                el('td', null, el('span', { class: 'rp-rank' }, arNum(i2 + 1)), ' ', arNum(c.c)),
                el('td', null, c.bn), el('td', null, arNum(c.n)),
                el('td', null, arNum(c.present)), el('td', null, arNum(c.absent)),
                el('td', null, arNum(c.late)), el('td', null, arNum(c.pct + '٪')),
                el('td', null, hm(c.avgIn)), el('td', null, hm(c.avgOut)), el('td', null, hm(c.avgSpan))))))),

        el('section', { class: 'card' },
          el('h2', null, 'ترتيب الطلبة',
            el('small', { class: 'rp-sub' }, arNum(`${shown.length} طالبًا · اضغط أي عمود ليرتّب`))),
          el('div', { class: 'tbl-wrap' },
            el('table', { class: 'dash-tbl rp-tbl' },
              el('thead', null, el('tr', null, el('th', null, '#'), ...COLS.map(th))),
              el('tbody', null, shown.map((r, i2) => el('tr', { class: r.late ? 'rp-late' : '' },
                el('td', { class: 'rp-rank' }, arNum(i2 + 1)),
                ...COLS.map((c) => el('td', null, cellTxt(r, c)))))))))));
    }

    load();
    subs.add(render); // تُعاد عند وصول بيانات المدرسة
    cleanup = () => subs.delete(render);
    app.append(topbar('التحليل والتقارير'), localBanner(), body);
  }

  function viewLive() {
    document.body.className = 'page-manage';
    const body = el('main', { class: 'manage' });
    const pad = scrollPad();
    app.append(topbar('من في المدرسة الآن'), localBanner(), body, pad);

    let err = '';
    let loaded = false;
    let open = lsGet('km-live-b') || '';
    let opCls = lsGet('km-live-c') || '';
    const day = ymd();

    // سجل السنة: طالب واحد، طلب واحد
    let yrId = '';
    let yrName = '';
    let yr = null;
    let yrBusy = false;
    async function loadYear(id, name) {
      yrId = id; yrName = name; yr = null; yrBusy = true;
      render();
      try { yr = (await readAt(`${syRoot()}/${id}`)) || {}; } catch (e) { yr = null; err = String((e && e.message) || e); }
      yrBusy = false;
      render();
    }

    // إعادة البناء من عُقَد الأيام: عقدة اليوم هي المرجع، وهذه نسخة مشتقّة
    // قد تتخلّف لو انقطعت الشبكة بين الكتابتين
    async function rebuild(btn) {
      if (!confirm('نعيد بناء سجل السنة من سجلات الأيام؟ قد يأخذ دقيقة.')) return;
      btn.disabled = true;
      const was = btn.textContent;
      try {
        const all = await readAt(atRoot());
        const days = Object.keys(all || {}).sort();
        const patch = {};
        let n = 0;
        for (const d of days) {
          const v = all[d] || {};
          for (const [id, t] of Object.entries(v.i || {})) { patch[`${id}/${d}/i`] = t; n++; }
          for (const [id, t] of Object.entries(v.o || {})) { patch[`${id}/${d}/o`] = t; }
        }
        btn.textContent = arNum(`جاري الكتابة… ${n} يومًا`);
        if (Object.keys(patch).length) await writeAt('PATCH', syRoot(), patch);
        toast(arNum(`أُعيد بناء السجل من ${days.length} يومًا`), 'ok');
        if (yrId) await loadYear(yrId, yrName);
      } catch (e) {
        toast(`لم يُبنَ السجل (${String((e && e.message) || e)})`, 'err');
      }
      btn.disabled = false;
      btn.textContent = was;
    }

    async function load() {
      err = '';
      try { await loadDay(true); loaded = true; } catch (e) { err = String((e && e.message) || e); }
      render();
    }


    function render() {
      if (!liveUnlocked()) {
        body.replaceChildren(pinGate('سجل الحضور مقفل — خاص بالإدارة', render,
          { pin: livePin(), slot: 'km-unlock2' }));
        return;
      }
      if (err) {
        body.replaceChildren(el('section', { class: 'card' },
          el('h2', null, 'تعذّرت قراءة السجل'),
          el('p', { class: 'hint' }, 'لو كان الرقم ٤٠١ فقواعد Firebase ما انحدّثت — الصق firebase-rules.json في Rules وانشرها.'),
          el('p', { class: 'tc-err' }, arNum(err)),
          el('button', { class: 'btn primary', type: 'button', onclick: load }, 'أعد المحاولة')));
        return;
      }
      if (!ready || !loaded) { body.replaceChildren(el('p', { class: 'empty-note' }, 'جاري التحميل…')); return; }

      const list = students();
      const stOf = (id) => {
        const i = dayLog.i[id];
        const o = dayLog.o[id];
        if (typeof o === 'number') return { k: 'out', i, o };
        if (typeof i === 'number') return { k: 'in', i };
        return { k: 'none' };
      };
      const blds = buildings();
      const rowsOf = (bid) => list.filter((s) => s.b === bid).map((s) => ({ ...s, ...stOf(s.id) }));
      // حالة الصف في كلمة ولون: مكتمل أخضر، ناقص برتقالي، لم يصل أحد رمادي
      // مبنًى بلا طلبة ليس «مكتملًا» — لا أحد فيه ليكتمل
      const stateOf = (ct) => (!ct.all ? 'zero' : ct.none === 0 ? 'full'
        : ct.now + ct.out === 0 ? 'zero' : 'part');
      const stateTxt = (ct) => (!ct.all ? 'لا طلبة' : ct.none === 0 ? '✓ مكتمل'
        : ct.now + ct.out === 0 ? 'لم يصل أحد' : arNum(`ناقص ${ct.none}`));
      const tally = (rs) => ({
        now: rs.filter((r) => r.k === 'in').length,
        out: rs.filter((r) => r.k === 'out').length,
        none: rs.filter((r) => r.k === 'none').length,
        all: rs.length,
      });
      const total = tally(list.map((s) => ({ ...stOf(s.id) })));

      const card = (b) => {
        const rs = rowsOf(b.id);
        const t = tally(rs);
        const isOpen = open === b.id;
        const head = el('button', {
          class: 'lv-head' + (isOpen ? ' on' : ''), type: 'button',
          'aria-expanded': String(isOpen),
          onclick: () => {
            open = isOpen ? '' : b.id; lsSet('km-live-b', open);
            opCls = ''; lsSet('km-live-c', '');
            render();
          },
        },
          el('span', { class: 'lv-name' }, b.name, el('small', null, b.desc || '')),
          t.all ? el('span', { class: `lv-now is-${stateOf(t)}` },
            el('b', null, arNum(t.now + t.out)), el('i', null, arNum(`من ${t.all}`))) : el('span'),
          el('span', { class: 'lv-rest' }, el('em', { class: `lv-tag is-${stateOf(t)}` }, stateTxt(t)),
            t.now ? el('span', null, arNum(`${t.now} في المبنى`)) : null,
            t.out ? el('span', null, arNum(`خرج ${t.out}`)) : null));
        if (!isOpen) return el('section', { class: 'card lv-card' }, head);

        const sortRows = (xs) => [...xs].sort((a, b2) => (b2.i || 0) - (a.i || 0) || cmpText(a.n, b2.n));
        // ٢٤ ساعة بأرقام لاتينية: إكسل يفرزها ويفلترها، وصيغة «٨:٤٧ ص» لا
        const hm24 = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
        const dl = (xs, name) => el('button', {
          class: 'btn small', type: 'button',
          onclick: () => saveXlsx([{
            name: String(name).slice(0, 28),
            widths: [26, 9, 12, 9, 9, 12, 11],
            rows: [['الطالب', 'الصف', 'المبنى', 'دخل', 'خرج', 'المدة (دقيقة)', 'الحالة'],
              ...sortRows(xs).map((r) => [r.n, r.c || '', b.name,
                r.i ? hm24(r.i) : '', r.o ? hm24(r.o) : '',
                r.i && r.o ? Math.round((r.o - r.i) / 60000) : '',
                r.k === 'in' ? 'في المبنى' : r.k === 'out' ? 'خرج' : 'لم يصل'])],
          }], `حضور-${name}-${day}`),
        }, arNum(`⬇️ نزّل ${name} (إكسل)`));
        const table = (xs) => el('div', { class: 'tbl-wrap' },
          el('table', { class: 'dash-tbl lv-tbl' },
            el('thead', null, el('tr', null,
              ['الطالب', 'الصف', 'دخل', 'خرج', 'الحالة'].map((h) => el('th', null, h)))),
            el('tbody', null, sortRows(xs).map((r) => el('tr', { class: 'lv-' + r.k },
              el('td', null, r.n),
              el('td', null, arNum(r.c || '—')),
              el('td', null, r.i ? timeFmt.format(r.i) : '—'),
              el('td', null, r.o ? timeFmt.format(r.o) : '—'),
              el('td', null, r.k === 'in' ? 'في المبنى' : r.k === 'out' ? 'خرج' : 'لم يصل'))))));

        // طبقة الصفوف بين المبنى وطلبته: المبنى ستون اسمًا دفعة واحدة،
        // والصف خمسة — ومن يتابع الحضور يتابعه صفًّا صفًّا لا مبنًى كاملًا.
        const byCls = new Map();
        for (const r of rs) {
          const c = r.c || '—';
          if (!byCls.has(c)) byCls.set(c, []);
          byCls.get(c).push(r);
        }
        const clsKeys = [...byCls.keys()].sort(cmpClass);
        const openCls = clsKeys.includes(opCls) ? opCls : '';
        if (openCls) {
          const xs = byCls.get(openCls);
          const ct = tally(xs);
          return el('section', { class: 'card lv-card' }, head,
            el('button', {
              class: 'lv-crumb', type: 'button',
              onclick: () => { opCls = ''; lsSet('km-live-c', ''); render(); },
            }, '‹ كل صفوف ', b.name),
            el('h3', { class: `lv-ch is-${stateOf(ct)}` }, arNum(openCls),
              el('em', null, stateTxt(ct)),
              el('small', null, arNum(`${ct.now + ct.out} من ${ct.all} وصلوا`)),
              ct.out ? el('small', null, arNum(`خرج ${ct.out}`)) : null),
            table(xs), dl(xs, openCls));
        }
        return el('section', { class: 'card lv-card' }, head,
          el('div', { class: 'lv-cls' }, clsKeys.map((c) => {
            const ct = tally(byCls.get(c));
            const came = ct.now + ct.out;
            return el('button', {
              class: `lv-cb is-${stateOf(ct)}`, type: 'button',
              onclick: () => { opCls = c; lsSet('km-live-c', c); render(); },
            },
              el('span', { class: 'lv-cn' }, arNum(c)),
              // «٤ من ٥» أوضح من ثلاثة أرقام أكثرها أصفار
              el('span', { class: 'lv-cnum' }, el('b', null, arNum(came)),
                el('i', null, arNum(`من ${ct.all}`))),
              el('span', { class: 'lv-bar' },
                el('i', { style: `width:${ct.all ? Math.round((came / ct.all) * 100) : 0}%` })),
              el('span', { class: 'lv-cst' }, stateTxt(ct)),
              ct.out ? el('span', { class: 'lv-cout' }, arNum(`خرج ${ct.out}`)) : null);
          })),
          dl(rs, b.name));
      };

      // ---- سجل طالب للسنة ----
      function yearCard(all) {
        const sel = el('input', {
          class: 'cls-in', list: 'yrlist', placeholder: 'اكتب اسم الطالب…',
          'aria-label': 'الطالب', value: yrName,
        });
        const dl = el('datalist', { id: 'yrlist' },
          all.map((x) => el('option', { value: x.n }, arNum(x.c || ''))));
        const pick = () => {
          const v = norm(sel.value);
          const hit = all.find((x) => norm(x.n) === v) || all.find((x) => norm(x.n).includes(v) && v.length > 2);
          if (!hit) { toast('لم نجد الطالب', 'err'); return; }
          loadYear(hit.id, hit.n);
        };
        sel.addEventListener('change', pick);

        const head = el('div', { class: 'inline wrap' }, sel, dl,
          el('button', { class: 'btn primary', type: 'button', onclick: pick }, 'اعرض السنة'),
          el('button', {
            class: 'btn small ghost', type: 'button',
            title: 'يولّد السجل من سجلات الأيام — استعمله لو بان نقص',
            onclick: (e) => rebuild(e.target),
          }, '↻ أعد بناء السجل'));

        if (!yrId) {
          return el('section', { class: 'card' }, el('h2', null, 'سجل طالب للسنة'),
            el('p', { class: 'hint' }, 'كل يوم دراسي: متى دخل ومتى خرج. والتأخر يُحسب من وقت الجرس.'), head);
        }
        if (yrBusy || !yr) {
          return el('section', { class: 'card' }, el('h2', null, arNum(`سجل ${yrName}`)), head,
            el('p', { class: 'empty-note' }, yrBusy ? 'جاري التحميل…' : 'لا سجل لهذا الطالب بعد.'));
        }
        const days = Object.keys(yr).sort().reverse();
        const late = days.filter((d) => isLate(yr[d] && yr[d].i)).length;
        const bell = bellMin();
        return el('section', { class: 'card' },
          el('h2', null, arNum(`سجل ${yrName}`)),
          head,
          el('div', { class: 'dash-nums lv-nums' },
            el('div', { class: 'dash-n' }, el('b', null, arNum(days.length)), el('small', null, 'يوم حضور')),
            el('div', { class: 'dash-n' + (late ? ' bad' : '') },
              el('b', null, arNum(late)), el('small', null, bell ? `تأخّر بعد ${hhmm(bell)}` : 'التأخر — اضبط الجرس')),
            el('div', { class: 'dash-n' },
              el('b', null, arNum(days.filter((d) => !(yr[d] && yr[d].o)).length)),
              el('small', null, 'بلا وقت خروج'))),
          el('div', { class: 'tbl-wrap' },
            el('table', { class: 'dash-tbl lv-tbl' },
              el('thead', null, el('tr', null, ['اليوم', 'دخل', 'خرج', 'المدة'].map((h) => el('th', null, h)))),
              el('tbody', null, days.map((d) => {
                const v = yr[d] || {};
                const lateD = isLate(v.i);
                const mins = v.i && v.o ? Math.round((v.o - v.i) / 60000) : null;
                return el('tr', { class: lateD ? 'lv-none' : '' },
                  el('td', null, arNum(`${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}`)),
                  el('td', null, v.i ? timeFmt.format(v.i) + (lateD ? ' ⚠️' : '') : '—'),
                  el('td', null, v.o ? timeFmt.format(v.o) : '—'),
                  el('td', null, mins == null ? '—' : arNum(`${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`)));
              })))),
          el('button', {
            class: 'btn small', type: 'button',
            onclick: () => {
              const h24 = (t) => { const d2 = new Date(t); return `${String(d2.getHours()).padStart(2, '0')}:${String(d2.getMinutes()).padStart(2, '0')}`; };
              saveXlsx([{
                name: 'السجل', widths: [13, 9, 9, 14, 9],
                rows: [['اليوم', 'دخل', 'خرج', 'المدة (دقيقة)', 'متأخر'],
                  ...days.slice().reverse().map((d) => { const v = yr[d] || {};
                    return [`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
                      v.i ? h24(v.i) : '', v.o ? h24(v.o) : '',
                      v.i && v.o ? Math.round((v.o - v.i) / 60000) : '', isLate(v.i) ? 'نعم' : 'لا'];
                  })],
              }], `سجل-${yrName}-${day}`);
            },
          }, '⬇️ نزّل سنة هذا الطالب (إكسل)'));
      }

      body.replaceChildren(
        el('section', { class: 'card' },
          el('h2', null, arNum(`${dateFmt.format(new Date(now()))} — ${timeFmt.format(new Date(now()))}`)),
          el('div', { class: 'dash-nums lv-nums' },
            el('div', { class: 'dash-n tone-in' }, el('b', null, arNum(total.now)), el('small', null, 'في المدرسة الآن')),
            el('div', { class: 'dash-n tone-out' }, el('b', null, arNum(total.out)), el('small', null, 'خرجوا')),
            el('div', { class: 'dash-n' + (total.none ? ' bad' : ' tone-ok') },
              el('b', null, arNum(total.none)), el('small', null, 'لم يصلوا'))),
          el('p', { class: 'hint' }, 'الأوقات من ساعة الخادم لا من ساعة الجهاز. اضغط أي مبنى لتفاصيله.')),
        // الفرد ضروري: replaceChildren تقبل العقد لا المصفوفات، فتطبع المصفوفة نصًّا
        ...blds.map(card),
        el('section', { class: 'card' },
          el('h2', null, 'التحليل والتقارير'),
          el('p', { class: 'hint' }, 'ترتيب من يداوم أبكر، ومتوسط الدخول والخروج لكل طالب وصف، '
            + 'بفلاتر مركّبة وتصدير إكسل و PDF.'),
          el('a', { class: 'btn primary', href: link('rep') }, 'افتح التحليل →')),
        yearCard(list),
        el('p', { class: 'hint' },
          el('button', { class: 'btn small ghost', type: 'button', onclick: load }, '↻ حدّث'),
          ' ',
          el('button', {
            class: 'btn small ghost', type: 'button',
            onclick: () => {
              const h24 = (t) => { const d2 = new Date(t); return `${String(d2.getHours()).padStart(2, '0')}:${String(d2.getMinutes()).padStart(2, '0')}`; };
              saveXlsx([{
                name: 'حضور اليوم', widths: [26, 9, 12, 9, 9, 14, 11],
                rows: [['الطالب', 'الصف', 'المبنى', 'دخل', 'خرج', 'المدة (دقيقة)', 'الحالة'],
                  ...list.map((s2) => { const st = stOf(s2.id); return [s2.n, s2.c || '', bldName(s2.b),
                    st.i ? h24(st.i) : '', st.o ? h24(st.o) : '',
                    st.i && st.o ? Math.round((st.o - st.i) / 60000) : '',
                    st.k === 'in' ? 'في المبنى' : st.k === 'out' ? 'خرج' : 'لم يصل']; })],
              }], `حضور-المدرسة-${day}`);
            },
          }, '⬇️ نزّل المدرسة كلها')));
    }

    load();
    const iv = setInterval(load, 20000);
    subs.add(render);
    cleanup = () => { clearInterval(iv); pad.dispose(); };
  }

  // ---------- لوحة المتابعة ----------
  // تجاوب سؤالًا واحدًا: من تخلّف هذا الأسبوع؟ الأوائل لا يحتاجون لوحة.
  function viewDash() {
    document.body.className = 'page-manage';
    const body = el('main', { class: 'manage' });
    const pad = scrollPad();
    app.append(topbar('لوحة المتابعة'), localBanner(), body, pad);

    const today = ymd();
    const wk = weekId();
    let st = null;
    let err = '';

    async function load() {
      err = '';
      render();
      try {
        const [tot, week, gave, days] = await Promise.all([
          readAt(`${ptRoot()}/t`),
          readAt(`${ptRoot()}/w/${wk}`),
          readAt(`${ptRoot()}/g/${wk}`),
          readAt(atRoot()),
        ]);
        st = { tot: tot || {}, week: week || {}, gave: gave || {}, days: days || {} };
      } catch (e) {
        err = String((e && e.message) || e);
      }
      render();
    }

    const dayOf = (d) => st.days[d] || {};
    const absentToday = () => Object.keys(dayOf(today).a || {});
    // عدد غيابات كل طالب هذا الشهر — من كل الأيام المقروءة دفعة واحدة
    function monthAbs() {
      const pre = today.slice(0, 6);
      const m = new Map();
      for (const [d, v] of Object.entries(st.days)) {
        if (!d.startsWith(pre)) continue;
        for (const id of Object.keys((v && v.a) || {})) m.set(id, (m.get(id) || 0) + 1);
      }
      return m;
    }

    function csv(rows) {
      const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
      // BOM وإلا فتح إكسل العربية حروفًا مكسورة
      const text = '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      const a = el('a', { href: url, download: `غياب-${today}.csv` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    function render() {
      if (!unlocked()) { body.replaceChildren(pinGate('لوحة المتابعة مقفلة', render)); return; }
      if (err) {
        body.replaceChildren(el('section', { class: 'card' },
          el('h2', null, 'تعذّرت قراءة البيانات'),
          el('p', { class: 'hint' }, 'لو كان الرقم ٤٠١ فقواعد Firebase ما انحدّثت — الصق firebase-rules.json في Rules وانشرها.'),
          el('p', { class: 'tc-err' }, arNum(err)),
          el('button', { class: 'btn primary', type: 'button', onclick: load }, 'أعد المحاولة')));
        return;
      }
      if (!ready || !st) { body.replaceChildren(el('p', { class: 'empty-note' }, 'جاري التحميل…')); return; }

      const list = students();
      const cls = [...new Set(list.map((s) => s.c).filter(Boolean))].sort(cmpClass);
      const recorded = Object.keys(dayOf(today).d || {});
      const late = cls.filter((c) => {
        const i = classInfo(c);
        return !recorded.includes(i ? classCode(i) : c);
      });
      const gaveB = Object.keys(st.gave).filter((c) => (st.gave[c] || {}).b);
      const noGive = cls.filter((c) => {
        const i = classInfo(c);
        return !gaveB.includes(i ? classCode(i) : c);
      });
      const abs = absentToday();
      const mAbs = monthAbs();
      const sName = (id) => (list.find((s) => s.id === id) || {}).n || id;
      const sCls = (id) => (list.find((s) => s.id === id) || {}).c || '';
      const sBld = (id) => bldName((list.find((s) => s.id === id) || {}).b);

      const pct = (a, b) => (b ? Math.round(((b - a) / b) * 100) : 100);

      const chips = (arr, empty) => (arr.length
        ? el('div', { class: 'dash-chips' }, arr.map((c) => el('span', { class: 'cls-chip late' }, arNum(c))))
        : el('p', { class: 'tc-done' }, empty));

      // الأوائل: ثلاثة لكل مبنى — لا قائمة كاملة مرتّبة، فالفضيحة ليست تحفيزًا
      const tops = buildings().map((b) => {
        const top = list.filter((s) => s.b === b.id)
          .map((s) => ({ ...s, t: Number(st.tot[s.id]) || 0 }))
          .sort((x, y) => y.t - x.t).slice(0, 3).filter((s) => s.t > 0);
        return { b, top };
      }).filter((x) => x.top.length);

      const ch = challenge(list, st.week);
      const stages = [...new Set(ch.map((r) => r.stage))];

      body.replaceChildren(
        el('section', { class: 'card' },
          el('h2', null, arNum(`اليوم — ${dateFmt.format(new Date(now()))}`)),
          el('div', { class: 'dash-nums' },
            el('div', { class: 'dash-n' + (late.length ? ' bad' : '') },
              el('b', null, arNum(`${pct(late.length, cls.length)}٪`)), el('small', null, 'من الصفوف سجّلت الحضور')),
            el('div', { class: 'dash-n' }, el('b', null, arNum(abs.length)), el('small', null, 'غائب اليوم'))),
          el('h3', null, 'صفوف ما سجّلت بعد'),
          chips(late, '✓ كل الصفوف سجّلت الحضور'),
          abs.length ? el('button', {
            class: 'btn', type: 'button',
            onclick: () => saveXlsx([{
              name: 'غياب اليوم', widths: [26, 9, 12, 18],
              rows: [['الاسم', 'الصف', 'المبنى', 'غيابه هذا الشهر'],
                ...abs.map((id) => [sName(id), sCls(id), sBld(id), mAbs.get(id) || 1])],
            }], `غياب-${ymd()}`),
          }, '⬇️ نزّل غياب اليوم (إكسل)') : ''),

        el('section', { class: 'card' },
          el('h2', null, arNum(`هذا الأسبوع — أسبوع ${ymdLabel(wk)}`)),
          el('div', { class: 'dash-nums' },
            el('div', { class: 'dash-n' + (noGive.length > cls.length * 0.15 ? ' bad' : '') },
              el('b', null, arNum(`${pct(noGive.length, cls.length)}٪`)), el('small', null, 'من الصفوف منحت السلوك')),
            el('div', { class: 'dash-n' },
              el('b', null, arNum(Object.keys(st.week).length)), el('small', null, 'طالبًا كسب شيئًا'))),
          el('p', { class: 'hint' }, 'لو نزلت النسبة تحت ٨٥٪ فالمشكلة في عدد البنود أو سهولة الشاشة، لا في المعلمات.'),
          el('h3', null, 'صفوف ما منحت السلوك بعد'),
          chips(noGive, '✓ كل الصفوف منحت')),

        el('section', { class: 'card' },
          el('h2', null, 'تحدي الفصول'),
          el('p', { class: 'hint' }, arNum(`المقارنة داخل المرحلة فقط. المشاركة = من حصّل ${CHALLENGE_BAR} نقطة فأكثر هذا الأسبوع.`)),
          stages.map((g) => el('div', { class: 'dash-stage' },
            el('h3', null, arNum(g)),
            el('table', { class: 'dash-tbl' },
              el('thead', null, el('tr', null,
                ['الصف', 'طلبة', 'المتوسط', 'المشاركة', 'النتيجة'].map((h) => el('th', null, h)))),
              el('tbody', null, ch.filter((r) => r.stage === g).map((r, i) => el('tr', { class: i === 0 ? 'win' : '' },
                el('td', null, arNum(r.c)),
                el('td', null, arNum(r.n)),
                el('td', null, arNum(Math.round(r.avg))),
                el('td', null, arNum(`${Math.round(r.share * 100)}٪`)),
                el('td', null, el('b', null, arNum(r.score.toFixed(1))))))))))),

        el('section', { class: 'card' },
          el('h2', null, 'الأوائل'),
          el('p', { class: 'hint' }, 'ثلاثة لكل مبنى. لا تُنشر قائمة كاملة مرتّبة من الأعلى للأدنى.'),
          tops.length ? tops.map((x) => el('div', { class: 'dash-stage' },
            el('h3', null, x.b.name),
            el('ol', { class: 'dash-top' }, x.top.map((s) => el('li', null,
              el('span', null, s.n), el('b', null, arNum(s.t)))))))
            : el('p', { class: 'hint' }, 'لا نقاط بعد.')),

        el('p', { class: 'hint' },
          el('button', { class: 'btn small ghost', type: 'button', onclick: load }, '↻ حدّث')));
    }

    load();
    subs.add(render);
    cleanup = () => pad.dispose();
  }

  // ---------- شاشة المعلمة ----------
  // صفٌّ واحد بالضبط، لا مرحلة ولا مبنى: المعلمة تمنح طلبتها هي.
  function viewTeach() {
    document.body.className = 'page-teach';
    const code = P.get('code') || '';

    if (!code) {
      const body = el('main', { class: 'home' });
      app.append(topbar('النقاط — اختر الصف'), localBanner(), body);
      const render = () => {
        const cls = [...new Set(students().map((s) => s.c).filter(Boolean))].sort(cmpClass);
        body.replaceChildren(
          el('p', { class: 'hint' }, 'اختر صفك. الرابط اللي وصلك يفتحه مباشرة في المرات القادمة:'),
          el('div', { class: 'pick' }, cls.map((c) => el('a', {
            class: 'pick-b', href: link('teach', { code: c }),
          }, el('strong', null, arNum(c)),
             el('small', null, arNum(`${students().filter((s) => s.c === c).length} طالبًا`))))));
      };
      subs.add(render);
      render();
      return;
    }

    const want = (() => { const i = classInfo(code); return i ? classCode(i) : norm(code); })();
    const mine = () => students()
      .filter((s) => { const i = classInfo(s.c); return (i ? classCode(i) : norm(s.c)) === want; })
      .sort((a, b) => cmpText(a.n, b.n));

    const today = ymd();
    const wk = weekId();
    let st = null;        // { tot, week, day } المقروءة عند الطلب
    let err = '';
    let busy = false;
    let tab = 'a';
    const draft = { b: new Set(), p: new Set(), n: new Set() };

    const bar = topbar(arNum(`نقاط ${code}`));
    const body = el('main', { class: 'tc' });
    const pad = scrollPad();
    app.append(bar, localBanner(), body, pad);

    async function load() {
      err = '';
      render();
      try {
        const [tot, week, day] = await Promise.all([
          readAt(`${ptRoot()}/t`),
          readAt(`${ptRoot()}/w/${wk}`),
          readAt(`${atRoot()}/${today}`),
        ]);
        st = { tot: tot || {}, week: week || {}, day: day || {} };
      } catch (e) {
        err = String((e && e.message) || e);
      }
      render();
    }

    const total = (id) => Number((st && st.tot[id]) || 0);
    const got = (id, k) => Number(nodeGet(st && st.week, `${id}/${k}`)) || 0;
    const absent = (id) => nodeGet(st && st.day, `a/${id}`) === true;
    const paid = (id) => nodeGet(st && st.day, `p/${id}`) === true;
    const doneAt = () => Number(nodeGet(st && st.day, `d/${want}`)) || 0;

    // الغياب يُكتب لحظة الضغط: هو السجل الرسمي، ما ينتظر زرًا
    async function toggleAbsent(s) {
      if (busy) return;
      busy = true;
      const was = absent(s.id);
      try {
        await writeAt(was ? 'DELETE' : 'PUT', `${atRoot()}/${today}/a/${s.id}`, was ? undefined : true);
        nodeSet(st.day, `a/${s.id}`, was ? null : true);
        // رجع حاضرًا بعد ما أُنهي التسجيل: ناخذ له نقاط حضوره الآن، فلا يُظلم
        if (was && doneAt() && !paid(s.id)) {
          await award([{ sid: s.id, k: 'a', p: PTS.a, was: got(s.id, 'a'), total: total(s.id) }]);
          await writeAt('PUT', `${atRoot()}/${today}/p/${s.id}`, true);
          nodeSet(st.week, `${s.id}/a`, got(s.id, 'a') + PTS.a);
          st.tot[s.id] = total(s.id) + PTS.a;
          nodeSet(st.day, `p/${s.id}`, true);
          toast(arNum(`${s.n}: حاضر، و${PTS.a} نقاط حضور`), 'ok');
        }
      } catch (e) {
        toast(`لم يُحفظ (${String((e && e.message) || e)})`, 'err');
      } finally {
        busy = false;
        render();
      }
    }

    // إنهاء التسجيل: يمنح الحاضرين غير المدفوعين، ويختم اليوم بوقت التسجيل
    async function finishDay() {
      if (busy || !st) return;
      const due = mine().filter((s) => !absent(s.id) && !paid(s.id));
      busy = true;
      render();
      try {
        await award(due.map((s) => ({ sid: s.id, k: 'a', p: PTS.a, was: got(s.id, 'a'), total: total(s.id) })));
        const mark = { [`d/${want}`]: SV };
        for (const s of due) mark[`p/${s.id}`] = true;
        await writeAt('PATCH', `${atRoot()}/${today}`, mark);
        for (const s of due) {
          nodeSet(st.week, `${s.id}/a`, got(s.id, 'a') + PTS.a);
          st.tot[s.id] = total(s.id) + PTS.a;
          nodeSet(st.day, `p/${s.id}`, true);
        }
        nodeSet(st.day, `d/${want}`, now());
        const n = mine().filter((s) => absent(s.id)).length;
        toast(arNum(n ? `تم — ${n} غائب، والباقي أخذوا نقاط الحضور` : 'تم — الصف كامل، والكل أخذ نقاط الحضور'), 'ok');
      } catch (e) {
        toast(`لم يُحفظ (${String((e && e.message) || e)})`, 'err');
      } finally {
        busy = false;
        render();
      }
    }

    // بنود الأسبوع: الحارس هو w/<أسبوع>/<طالب>/<بند> — من أُعطي لا يُعطى ثانية
    async function saveWeek(keys) {
      if (busy || !st) return;
      const rows = [];
      for (const k of keys) {
        for (const id of draft[k]) {
          if (got(id, k)) continue;
          rows.push({ sid: id, k, p: PTS[k], was: 0, total: total(id) });
        }
      }
      if (!rows.length) { toast('ما اخترت أحدًا', 'err'); return; }
      busy = true;
      render();
      try {
        await award(rows, keys.map((k) => [want, k]));
        for (const r of rows) {
          nodeSet(st.week, `${r.sid}/${r.k}`, r.p);
          st.tot[r.sid] = total(r.sid) + r.p;
        }
        for (const k of keys) draft[k].clear();
        toast(arNum(`تم منح ${rows.length} طالبًا`), 'ok');
      } catch (e) {
        toast(`لم يُحفظ (${String((e && e.message) || e)})`, 'err');
      } finally {
        busy = false;
        render();
      }
    }

    // مربع واحد لبند واحد. الأسماء تُعرض مرة واحدة في كل تبويب، والمربعات بجانبها:
    // صفٌّ فيه ٢٥ طالبًا كان يصير أربع قوائم ومئة سطر على جوال المعلمة.
    function box(k, s) {
      const had = got(s.id, k);
      // المُنح يظهر ✓ وحده: مربع مؤشّر معطّل يوحي أنها تقدر تفكّه
      if (had) return el('span', { class: 'tc-box done', title: arNum(`${CRIT[k]} — ${had} نقطة`) }, '✓');
      const cap = k === 'n' && !draft[k].has(s.id) && draft[k].size >= PART_MAX;
      return el('label', { class: 'tc-box' + (cap ? ' cap' : ''), title: CRIT[k] },
        el('input', {
          type: 'checkbox', checked: draft[k].has(s.id), disabled: cap || busy,
          'aria-label': `${CRIT[k]} — ${s.n}`,
          onchange: (e) => {
            if (e.target.checked) draft[k].add(s.id); else draft[k].delete(s.id);
            render();
          },
        }));
    }

    // رأس الأعمدة يحمل أسماء البنود مرة واحدة، فيبقى للاسم عرضٌ يكفيه سطرًا.
    // و«الكل» في الرأس: مرشد الصف يبدأ بالجميع ثم يزيل من وقع منه شيء —
    // هذا هو سير العمل الحقيقي، وبدونه يضغط ٢٥ مربعًا كل خميس فيملّ ويترك.
    function tickTable(list, keys) {
      const head = (k) => {
        const open = list.filter((s) => !got(s.id, k));
        const all = open.length > 0 && open.every((s) => draft[k].has(s.id));
        return el('span', { class: 'tc-bk' },
          el('span', null, arNum(`${CRIT[k]} ${PTS[k]}`)),
          open.length && k !== 'n' ? el('button', {
            class: 'tc-all' + (all ? ' on' : ''), type: 'button', disabled: busy,
            onclick: () => {
              if (all) draft[k].clear();
              else for (const s of open) draft[k].add(s.id);
              render();
            },
          }, all ? 'امسح' : 'الكل') : '');
      };
      return el('div', { class: 'tc-ticks', style: `--cols:${keys.length}` },
        el('div', { class: 'tc-tick tc-head' },
          el('span', { class: 'tc-nm' }, 'الطالب'),
          el('span', { class: 'tc-bal' }, 'الرصيد'),
          keys.map(head)),
        list.map((s) => el('div', { class: 'tc-tick' },
          el('span', { class: 'tc-nm' }, s.n),
          el('span', { class: 'tc-bal' }, arNum(total(s.id))),
          keys.map((k) => box(k, s)))));
    }

    function card(title, note, ...kids) {
      return el('section', { class: 'card tc-card' },
        el('h2', null, title),
        note ? el('p', { class: 'hint' }, note) : '',
        ...kids.filter(Boolean));
    }

    function render() {
      const list = mine();
      if (err) {
        body.replaceChildren(card('تعذّرت قراءة النقاط',
          'لو كان الرقم ٤٠١ فقواعد Firebase ما انحدّثت بعد — الصق firebase-rules.json في Rules وانشرها.',
          el('p', { class: 'tc-err' }, arNum(err)),
          el('button', { class: 'btn primary', type: 'button', onclick: load }, 'أعد المحاولة')));
        return;
      }
      if (!ready || !st) {
        body.replaceChildren(el('p', { class: 'empty-note' }, 'جاري التحميل…'));
        return;
      }
      if (!list.length) {
        body.replaceChildren(card(arNum(`لا طلبة في ${code}`),
          'تأكد من رمز الصف في الرابط، أو أضف طلبة الصف من صفحة التوزيع.',
          el('a', { class: 'btn', href: link('teach') }, 'اختر صفًا آخر')));
        return;
      }

      const abs = list.filter((s) => absent(s.id));
      const done = doneAt();
      const left = (k) => list.filter((s) => !got(s.id, k)).length;

      const tabs = [
        { id: 'a', label: 'الحضور', badge: done ? '✓' : arNum(list.length - abs.length) },
        { id: 'w', label: 'نقاط الأسبوع', badge: left('b') ? arNum(left('b')) : '✓' },
        { id: 'n', label: 'الترشيح', badge: left('n') < list.length ? '✓' : '' },
      ];
      const nav = el('nav', { class: 'tc-tabs', 'aria-label': 'الأقسام' },
        tabs.map((t) => el('button', {
          class: 'tc-tab' + (tab === t.id ? ' on' : ''), type: 'button',
          'aria-pressed': tab === t.id ? 'true' : 'false',
          onclick: () => { tab = t.id; render(); window.scrollTo(0, 0); },
        }, el('span', null, t.label), t.badge ? el('b', null, t.badge) : '')));

      let panel;
      if (tab === 'a') {
        panel = card(arNum(`الحضور — ${dateFmt.format(new Date(now()))}`),
          done ? 'سُجّل. لو صحّحت غيابًا الآن يُحدَّث السجل فورًا.' : 'اضغط على اسم الغائب فقط. الباقي حاضرون.',
          el('div', { class: 'tc-rows' }, list.map((s) => el('button', {
            class: 'tc-row' + (absent(s.id) ? ' out' : ''), type: 'button', disabled: busy,
            onclick: () => toggleAbsent(s),
          }, el('span', { class: 'tc-nm' }, s.n),
             el('span', { class: 'tc-tag' }, absent(s.id) ? 'غائب' : 'حاضر')))),
          el('p', { class: 'tc-sum' }, arNum(abs.length
            ? `${abs.length} غائب من ${list.length}`
            : `الصف كامل — ${list.length} طالبًا`)),
          done
            ? el('p', { class: 'tc-done' }, arNum(`✓ سُجّل الحضور ${timeFmt.format(new Date(done))}`))
            : el('button', { class: 'btn primary big', type: 'button', disabled: busy, onclick: finishDay },
                '✅ أنهيت تسجيل الحضور'));
      } else if (tab === 'w') {
        panel = card('نقاط الأسبوع', arNum(`أسبوع ${ymdLabel(wk)} — سلوك ${PTS.b} نقطة، استعداد ${PTS.p} نقطة`),
          tickTable(list, ['b', 'p']),
          left('b') || left('p')
            ? el('button', { class: 'btn primary big', type: 'button', disabled: busy, onclick: () => saveWeek(['b', 'p']) },
                'احفظ نقاط الأسبوع')
            : el('p', { class: 'tc-done' }, '✓ منحت كل الصف هذا الأسبوع'));
      } else {
        panel = card('ترشيح المشاركة', arNum(`حتى ${PART_MAX} طلبة في الأسبوع، ${PTS.n} نقطة لكل واحد`),
          tickTable(list, ['n']),
          el('button', { class: 'btn primary big', type: 'button', disabled: busy, onclick: () => saveWeek(['n']) },
            'احفظ الترشيح'));
      }
      body.replaceChildren(nav, panel);
    }

    load();
    subs.add(render);
    cleanup = () => pad.dispose();
  }

  function viewManage() {
    document.body.className = 'page-manage';
    const body = el('main', { class: 'manage' });
    const pad = scrollPad();
    app.append(topbar('التوزيع والإعدادات'), localBanner(), body, pad);

    let fb = lsGet('km-mb') || 'all';
    let fq = '';
    let pending = false;
    let reviewing = false; // مراجعة الأسماء مفتوحة — ما نعيد الرسم حتى ما تضيع
    const openBoxes = new Set(); // الأقسام المفتوحة، حتى ما تنسكر عند إعادة الرسم
    const keepOpen = (id) => ({
      open: openBoxes.has(id) ? true : null,
      ontoggle: (e) => (e.target.open ? openBoxes.add(id) : openBoxes.delete(id)),
    });

    const bldSelect = (value, onchange, withAll) => {
      const s = el('select', { onchange: (e) => onchange(e.target.value) },
        withAll ? el('option', { value: 'all' }, 'كل المباني') : null,
        buildings().map((b) => el('option', { value: b.id }, b.name)));
      s.value = value || (withAll ? 'all' : (buildings()[0] || {}).id || '');
      return s;
    };

    // ---------- روابط أولياء الأمور ----------
    // الرابط يحمل رمز الطالب واسمه ومفتاح الصندوق فقط. لو تسرّب، ما فيه اسم
    // غير اسم صاحبه، ولا يفتح شيئًا من بيانات المدرسة.
    const parentLink = (tok, n) => {
      const q = new URLSearchParams();
      q.append('p', tok);
      q.append('n', n || '');
      q.set('i', String((root.settings || {}).inbox || ''));
      return location.href.split('#')[0] + '#' + q.toString();
    };
    const parentMsg = (s) => `رابط طلب انصراف ${s.n} — ${CFG.schoolName || 'المدرسة'}:
${parentLink(s.p, s.n)}
افتحه وأنت قريب من المدرسة واضغط الزر، فينزل اسم ولدك على شاشة مبناه. احفظه عندك ولا ترسله لأحد.`;

    // نشر ما يحتاجه أولياء الأمور: إحداثيات المدرسة ونصف القطر وساعات الاستقبال
    function publishPub() {
      const s = root.settings || {};
      if (!REMOTE || !s.inbox) return Promise.resolve();
      const body = {};
      if (s.salt) body.s = s.salt;
      if (typeof s.lat === 'number' && typeof s.lng === 'number') { body.lat = s.lat; body.lng = s.lng; }
      if (typeof s.rad === 'number') body.r = s.rad;
      if (typeof s.h1 === 'number') body.h1 = s.h1;
      if (typeof s.h2 === 'number') body.h2 = s.h2;
      const url = `${DB}/pub/${encodeURIComponent(s.inbox)}.json`;
      // الأساسي أولًا — الملح والموقع والساعات — ثم حلقات القرب في كتابة ثانية.
      // قواعد Firebase ترفض الحقل الذي لا تعرفه وترفض الكتابة كلها معه، فلو
      // كانت القواعد المنشورة أقدم من الحلقات لتوقّف نشر الإعدادات بالكامل.
      return fetch(url, { method: 'PUT', body: JSON.stringify(body) })
        .then((r) => {
          if (!r.ok) { toast(arNum(`لم تُحفظ إعدادات أولياء الأمور (${r.status}) — انشر قواعد Firebase`), 'err'); return; }
          return fetch(url, {
            method: 'PATCH',
            body: JSON.stringify({
              z1: Number(s.z1) || ZONES.z1,
              z2: Number(s.z2) || ZONES.z2,
              z3: Number(s.z3) || ZONES.z3,
            }),
          }).catch(() => { /* حلقات القرب وحدها، وبقية الإعدادات انحفظت */ });
        })
        .catch(() => toast('لم تُحفظ إعدادات أولياء الأمور — تأكّد من الاتصال', 'err'));
    }

    // الرموز تُسجَّل في فهرس عام لا يُقرأ، وجوده وحده يجعل القواعد تقبل الطلب
    function registerToks(map) {
      if (!REMOTE) return Promise.resolve();
      return fetch(`${DB}/p.json`, { method: 'PATCH', body: JSON.stringify(map) })
        .catch(() => toast('لم تُحفظ الرموز — تأكّد من الاتصال', 'err'));
    }

    async function makeToks(all) {
      const list = students().filter((s) => all || !s.p);
      if (!list.length) { toast('كل الطلبة عندهم روابط', 'ok'); return; }
      const pat = {};
      const reg = {};
      for (const s of list) { const t = newKey(); pat[`${s.id}/p`] = t; reg[t] = true; }
      await registerToks(reg);
      write('PATCH', 'students', pat);
      toast(`تم توليد ${plural(list.length, 'رابط واحد', 'رابطين', 'روابط', 'رابطًا')}`, 'ok');
    }

    // بعد نشر قواعد Firebase يبقى ما رُفض قبلها غير مكتوب: الرموز موجودة على
    // الطلبة لكنها ليست في الفهرس العام، والإعدادات ما نُشرت لأن نشرها لا يحدث
    // إلا عند تغيير إعداد. هذا يكتب الاثنين بما هو موجود أصلًا — بلا توليد
    // رموز جديدة، فالروابط الموزّعة تبقى صالحة.
    async function repairChain() {
      const toks = {};
      for (const st of students()) if (st.p) toks[st.p] = true;
      const n = Object.keys(toks).length;
      checkOut.replaceChildren(el('div', { class: 'pcheck-row' }, 'جاري الإصلاح…'));
      const bad = [];
      if (n) {
        try {
          const r = await fetch(`${DB}/p.json`, { method: 'PATCH', body: JSON.stringify(toks) });
          if (!r.ok) bad.push(arNum(`تسجيل الرموز: ${r.status}`));
        } catch (e) { bad.push(`تسجيل الرموز: ${(e && e.message) || 'شبكة'}`); }
      }
      // ملح البصمة شرطٌ لدخول ولي الأمر بالرقم المدني. يُولَّد مرة واحدة فقط:
      // تغييره بعد تحميل الأرقام يُبطل كل بصمة محفوظة
      if (!((root.settings || {}).salt)) await write('PATCH', 'settings', { salt: newKey().slice(0, 16) });
      await publishPub();
      toast(bad.length ? bad.join(' · ') : arNum(`سُجّل ${n} رمزًا، ونُشرت الإعدادات`), bad.length ? 'err' : 'ok');
      await runCheck();
    }

    // ---------- فحص سلسلة طلبات أولياء الأمور ----------
    // ثلاث خطوات على مسارات خارج عقدة المدرسة، وكل خطوة تعرض رد الخادم كما جاء.
    // الطلب التجريبي يُكتب بوقت قديم عشان يُهمل ولا ينادي طالبًا فعليًا.
    const checkOut = el('div', { class: 'pcheck' });
    async function runCheck() {
      const s2 = root.settings || {};
      const k = String(s2.inbox || '');
      const stu = students().find((x) => x.h);
      const line = (t, ok) => el('div', { class: 'pcheck-row ' + (ok ? 'ok' : 'bad') }, (ok ? '✅ ' : '❌ ') + t);
      checkOut.replaceChildren(el('div', { class: 'pcheck-row' }, 'جاري الفحص…'));
      const rows = [];
      const show = () => checkOut.replaceChildren(...rows);
      const status = async (r) => {
        if (r.ok) return '';
        let why = '';
        try { const j = await r.json(); why = j && j.error ? String(j.error) : ''; } catch { /* بلا نص */ }
        return `${r.status}${why ? ' — ' + why : ''}`;
      };

      // ١) إعدادات أولياء الأمور المنشورة
      try {
        const r = await fetch(`${DB}/pub/${encodeURIComponent(k)}.json`, { cache: 'no-store' });
        const e2 = await status(r);
        const v = r.ok ? await r.json() : null;
        rows.push(line(e2 ? `قراءة إعدادات أولياء الأمور: ${e2}` : `إعدادات أولياء الأمور: ${v && v.s ? 'موجودة' : 'ناقصة — اضبط الموقع والساعات'}`, r.ok && v && v.s));
      } catch (err) { rows.push(line(`قراءة الإعدادات فشلت: ${(err && err.message) || 'شبكة'}`, false)); }
      show();

      // الأرقام المدنية نقصٌ في البيانات لا عطلٌ في السلسلة: نقولها ونكمل.
      // التوقّف هنا كان يحرم من ٤ فحوص بسبب شيء لا علاقة له بها.
      const byTok = students().find((x) => x.p);
      const probe = stu || byTok;
      if (!stu) {
        rows.push(line(byTok
          ? 'لا يوجد رقم مدني محفوظ — حمّل الأرقام ليدخل بها أولياء الأمور (الفحص يُكمل بالرموز)'
          : 'لا يوجد رقم مدني ولا رمز طالب — حمّل الأرقام أو أنشئ الروابط', false));
        show();
      }
      if (!probe) return;

      // ٢) فهرس الطالب (هو ما يجعل القواعد تقبل الطلب)
      const pid = stu ? stu.h : probe.p;
      try {
        const r = await fetch(`${DB}/p/${encodeURIComponent(pid)}.json`, { cache: 'no-store' });
        const e2 = await status(r);
        const v = r.ok ? await r.json() : null;
        const got = stu ? !!(v && v.n) : v != null;
        rows.push(line(e2 ? `قراءة فهرس ${probe.n}: ${e2}`
          : `فهرس ${probe.n}: ${got ? (v && v.n ? v.n : 'مسجّل') : 'فاضي — جدّد الروابط'}`, r.ok && got));
      } catch (err) { rows.push(line(`قراءة الفهرس فشلت: ${(err && err.message) || 'شبكة'}`, false)); }
      show();

      // ٣) وقت الخادم: نفس شكل وقت الطلب (`.sv`) لكن على مسار المدرسة، فلا يؤثر على أحد.
      // لو رُفض هذا ونجح الطلب الرقمي، فالمشكلة في قبول قيمة وقت الخادم لا في المسار.
      try {
        const r = await fetch(`${DB}/schools/${encodeURIComponent(KEY)}/clock.json`, {
          method: 'PUT', body: JSON.stringify(SV),
        });
        const e2 = await status(r);
        rows.push(line(e2 ? `كتابة وقت الخادم: ${e2}` : 'وقت الخادم يُقبل', r.ok));
      } catch (err) { rows.push(line(`كتابة وقت الخادم فشلت: ${(err && err.message) || 'شبكة'}`, false)); }
      show();

      // ٤) كتابة طلب تجريبي (بوقت قديم فلا ينادي أحدًا)
      let wrote = false;
      try {
        const r = await fetch(`${DB}/inbox/${encodeURIComponent(k)}/${encodeURIComponent(pid)}.json`, {
          method: 'PUT', body: JSON.stringify({ t: now() - 30 * 60000 }),
        });
        const e2 = await status(r);
        wrote = r.ok;
        rows.push(line(e2 ? `كتابة طلب تجريبي: ${e2}` : 'كتابة طلب تجريبي: نجحت', r.ok));
      } catch (err) { rows.push(line(`كتابة الطلب فشلت: ${(err && err.message) || 'شبكة'}`, false)); }
      show();

      if (wrote) {
        try {
          await fetch(`${DB}/inbox/${encodeURIComponent(k)}/${encodeURIComponent(pid)}.json`, { method: 'DELETE' });
          rows.push(line('مسح الطلب التجريبي: تم', true));
        } catch { rows.push(line('لم يُحذف الطلب التجريبي — احذفه من Firebase', false)); }
        rows.push(line('السلسلة كاملة وتعمل', true));
      } else {
        rows.push(el('div', { class: 'pcheck-row bad' },
          'إن كان الرد «Permission denied» والفهرس فاضيًا، فالقواعد نُشرت بعد توليد الروابط: '
          + 'اضغط «أصلح الناقص» ليُسجَّل ما هو موجود. وإن بقي الرفض فالقواعد نفسها قديمة — '
          + 'الصق firebase-rules.json من جديد وانشرها.'));
      }
      show();
    }

    function parentsCard() {
      const s = root.settings || {};
      const on = !!s.inbox;
      if (!on) {
        return el('section', { class: 'card' },
          el('h2', null, 'طلبات أولياء الأمور'),
          el('p', { class: 'hint' }, 'لكل طالب رابط سري يُرسل لولي أمره. يضغط الزر وهو قريب من المدرسة، فينزل اسم ولده على شاشة مبناه مباشرة بوسم 👪.'),
          el('button', {
            class: 'btn primary', type: 'button',
            onclick: () => {
              write('PATCH', 'settings', { inbox: newKey(), salt: newKey().slice(0, 16), h1: 11 * 60, h2: 15 * 60, rad: 1000 });
              publishPub();
              toast('تم التفعيل — اضبط موقع المدرسة وحمّل الأرقام المدنية', 'ok');
            },
          }, 'فعّل طلبات أولياء الأمور'));
      }
      const withTok = students().filter((x) => x.p);
      const withId = students().filter((x) => x.h);
      const geo = typeof s.lat === 'number' && typeof s.lng === 'number';
      // مدرسة فعّلت قبل أن يوجد الملح: نولّده مرة واحدة بلا ما يحس أحد
      if (!s.salt) { write('PATCH', 'settings', { salt: newKey().slice(0, 16) }); publishPub(); }
      const openLink = location.href.split('#')[0] + '#' + new URLSearchParams({ i: String(s.inbox) }).toString();
      const openMsg = `رابط طلب الانصراف — ${CFG.schoolName || 'المدرسة'}:
${openLink}
افتحه وأضف ولدك برقمه المدني مرة وحدة، وبعدها اضغط الزر وأنت قريب من المدرسة فينزل اسمه على شاشة مبناه.`;
      const timeIn = (key, val) => el('input', {
        type: 'time', class: 'num', value: hhmm(val),
        'aria-label': key === 'h1' ? 'من' : key === 'bell' ? 'جرس الصباح' : 'إلى',
        onchange: (e) => {
          const m = /^(\d{1,2}):(\d{2})$/.exec(e.target.value || '');
          if (!m) return;
          write('PATCH', 'settings', { [key]: (+m[1]) * 60 + (+m[2]) });
          publishPub();
        },
      });
      return el('section', { class: 'card' },
        el('h2', null, 'طلبات أولياء الأمور'),
        el('p', { class: 'hint' }, 'الطلب ينادي الطالب مباشرة بوسم 👪، ويمكن إلغاؤه من صفحة النداء كأي نداء.'),
        el('div', { class: 'link-row' },
          el('a', { href: openLink, target: '_blank', rel: 'noopener' }, '🔗 رابط أولياء الأمور — واحد للجميع'),
          el('button', { class: 'btn small', type: 'button', onclick: () => copy(openMsg, 'رسالة الرابط') }, 'نسخ الرسالة')),
        el('p', { class: 'hint' }, arNum(`ولي الأمر يضيف ولده برقمه المدني. المسجّل الآن: ${withId.length} من ${students().length} طالب.`)),
        el('div', { class: 'inline wrap' },
          el('span', null, 'موقع المدرسة:'),
          el('b', null, geo ? arNum(`${s.lat.toFixed(5)}، ${s.lng.toFixed(5)}`) : 'ما انضبط'),
          el('button', {
            class: 'btn small', type: 'button',
            onclick: async (e) => {
              e.target.disabled = true;
              const pos = await getPos();
              e.target.disabled = false;
              if (!pos) { toast('تعذّرت قراءة موقعك — امنح إذن الموقع وأعد المحاولة', 'err'); return; }
              write('PATCH', 'settings', { lat: +pos.latitude.toFixed(6), lng: +pos.longitude.toFixed(6) });
              publishPub();
              toast('تم ضبط موقع المدرسة', 'ok');
            },
          }, '📍 استخدم موقعي الحالي'),
          geo ? el('a', {
            class: 'btn small ghost', target: '_blank', rel: 'noopener',
            href: `https://www.google.com/maps?q=${s.lat},${s.lng}`,
          }, 'تأكد على الخريطة') : ''),
        el('p', { class: 'hint' }, 'اضبطه وأنت في المدرسة. بدونه يعمل الطلب بلا حساب مسافة.'),
        el('div', { class: 'inline wrap' },
          el('span', null, 'يحذّر إذا كان أبعد من'),
          el('input', {
            type: 'number', min: '100', max: '20000', step: '100', class: 'num', 'aria-label': 'نصف القطر بالمتر',
            value: String(typeof s.rad === 'number' ? s.rad : 1000),
            onchange: (e) => {
              const v = Math.min(20000, Math.max(100, Number(e.target.value) || 1000));
              e.target.value = String(v);
              write('PATCH', 'settings', { rad: v });
              publishPub();
            },
          }),
          el('span', null, 'متر')),
        el('details', keepOpen('zones'),
          el('summary', null, 'حلقات القرب (تظهر للمواقف والإدارة فقط)'),
          el('p', { class: 'hint' },
            'جهاز ولي الأمر يحسب أي حلقة هو فيها ويرسل رقمها وحده — لا إحداثية ولا مسار. '
            + 'ولا تظهر له ولا لمعلمة الصف، إنما للمواقف لتعرف متى تنادي، ولك في لوحة المتابعة.'),
          [['z1', 'في الطريق', ZONES.z1], ['z2', 'استعدوا', ZONES.z2], ['z3', 'نزّلوه', ZONES.z3]]
            .map(([key, label, dflt]) => el('div', { class: 'inline wrap' },
              el('span', { class: 'zone-tag ' + key }, label),
              el('span', null, 'أقرب من'),
              el('input', {
                type: 'number', min: '20', max: '50000', step: '50', class: 'num',
                'aria-label': `${label} — المسافة بالمتر`,
                value: String(Number(s[key]) || dflt),
                onchange: (e) => {
                  const v = Math.min(50000, Math.max(20, Number(e.target.value) || dflt));
                  e.target.value = String(v);
                  write('PATCH', 'settings', { [key]: v });
                  publishPub();
                },
              }),
              el('span', null, 'متر'))),
          el('p', { class: 'hint' }, 'الأصغر أولى: من دخل «نزّلوه» لا يُحسب في «استعدوا».')),
        el('div', { class: 'inline wrap' },
          el('span', null, 'جرس الصباح'), timeIn('bell', typeof s.bell === 'number' ? s.bell : 7 * 60 + 30),
          el('span', { class: 'muted' }, '(من وصل بعده يُحسب متأخرًا في سجل السنة)')),
        el('div', { class: 'inline wrap' },
          el('span', null, 'الطلبات تُقبل من'), timeIn('h1', typeof s.h1 === 'number' ? s.h1 : 11 * 60),
          el('span', null, 'إلى'), timeIn('h2', typeof s.h2 === 'number' ? s.h2 : 15 * 60),
          el('span', { class: 'muted' }, '(خارجها يُرفض الطلب)')),
        el('div', { class: 'inline wrap' },
          el('button', { class: 'btn', type: 'button', onclick: runCheck }, '🩺 افحص السلسلة'),
          el('button', {
            class: 'btn', type: 'button', onclick: repairChain,
            title: 'يسجّل الرموز الموجودة في الفهرس وينشر الإعدادات — بلا توليد روابط جديدة',
          }, '🔧 أصلح الناقص'),
          el('button', { class: 'btn primary', type: 'button', onclick: () => makeToks(false) },
            arNum(`أنشئ روابط الجدد (${students().length - withTok.length})`)),
          withTok.length ? el('button', {
            class: 'btn', type: 'button',
            onclick: () => copy(withTok.sort((a, b) => cmpClass(a.c, b.c) || cmpText(a.n, b.n)).map(parentMsg).join('\n\n———\n\n'), 'كل الرسائل'),
          }, arNum(`انسخ كل الرسائل (${withTok.length})`)) : '',
          withTok.length ? el('button', {
            class: 'btn ghost danger', type: 'button',
            onclick: () => {
              if (!confirm('كل الروابط السابقة تبطل، ويلزم إرسال روابط جديدة لكل ولي أمر. هل أنت متأكد؟')) return;
              makeToks(true);
            },
          }, 'جدّد كل الروابط') : ''),
        checkOut,
        withTok.length ? el('details', keepOpen('plinks'),
          el('summary', null, arNum(`روابط الطلبة (${withTok.length})`)),
          el('div', { class: 'plinks' }, withTok
            .sort((a, b) => cmpClass(a.c, b.c) || cmpText(a.n, b.n))
            .map((x) => el('div', { class: 'link-row' },
              el('a', { href: parentLink(x.p, x.n), target: '_blank', rel: 'noopener' }, arNum(`${x.n} — ${x.c}`)),
              el('button', { class: 'btn small', type: 'button', onclick: () => copy(parentMsg(x), `رسالة ${x.n}`) }, 'نسخ الرسالة'))))) : '');
    }

    // ---------- تحميل الأرقام المدنية ----------
    // الرقم لا يُحفظ: يتحوّل بصمةً على هذا الجهاز، والبصمة وحدها تُكتب.
    // فلو تسرّبت قاعدة البيانات كاملة، ما فيها رقم مدني واحد.
    function civilCard() {
      const s = root.settings || {};
      if (!s.inbox) return '';
      const ta = el('textarea', {
        rows: '6', dir: 'auto',
        placeholder: 'كل سطر: اسم الطالب ثم رقمه المدني\nمثال: عبدالله محمد الصالح، 312050100123',
      });
      const out = el('div');

      function preview() {
        const pool = students().sort((a, b) => cmpClass(a.c, b.c) || cmpText(a.n, b.n));
        const byId = Object.fromEntries(pool.map((x) => [x.id, x]));
        const lines = [];
        for (const raw of ta.value.split('\n')) {
          const digits = (arDigits(raw).match(/\d[\d\s-]{7,}/) || [''])[0].replace(/\D/g, '');
          const name = arDigits(raw).replace(/\d[\d\s-]{7,}/, '').replace(/[،,\t]+/g, ' ').trim();
          if (digits.length >= 8 && name) lines.push({ name, digits, w: nameWords(name) });
        }
        if (!lines.length) { out.replaceChildren(el('p', { class: 'hint' }, 'لا يوجد سطر يحمل اسمًا ورقمًا مدنيًّا.')); return; }
        reviewing = true;

        const pairs = [];
        lines.forEach((ln, li) => pool.forEach((st) => {
          const sc = nameScore(nameWords(st.n), ln.w);
          if (sc >= 60) pairs.push({ li, id: st.id, sc });
        }));
        pairs.sort((a, b) => b.sc - a.sc);
        // نفس قاعدة أداة الأسماء: التعادل غموض يُترك لليد، لا مطابقة
        const bestLine = new Map();
        const bestStu = new Map();
        for (const p of pairs) {
          const L = bestLine.get(p.li);
          if (!L || p.sc > L.sc) bestLine.set(p.li, { sc: p.sc, ties: 1 }); else if (p.sc === L.sc) L.ties++;
          const S = bestStu.get(p.id);
          if (!S || p.sc > S.sc) bestStu.set(p.id, { sc: p.sc, ties: 1 }); else if (p.sc === S.sc) S.ties++;
        }
        const tl = new Set();
        const ts = new Set();
        for (const p of pairs) {
          if (tl.has(p.li) || ts.has(p.id)) continue;
          const L = bestLine.get(p.li);
          const S = bestStu.get(p.id);
          const tie = (L && L.ties > 1 && p.sc === L.sc) || (S && S.ties > 1 && p.sc === S.sc);
          if (tie && p.sc < 100) { tl.add(p.li); lines[p.li].tie = true; continue; }
          tl.add(p.li); ts.add(p.id);
          lines[p.li].id = p.id;
          lines[p.li].sc = p.sc;
        }

        const rows = lines.map((ln) => {
          const sel = el('select', { class: 'rn-target', 'aria-label': 'الطالب المقابل' },
            el('option', { value: '' }, '— تجاهل —'),
            pool.map((st) => el('option', { value: st.id }, `${st.n} · ${st.c || '—'}`)));
          sel.value = ln.id || '';
          const cls = ln.id ? (ln.sc >= 85 ? '' : ' weak') : ' none';
          return {
            ln, sel,
            node: el('div', { class: 'rn-row' + cls },
              el('span', { class: 'rn-new' }, ln.name,
                el('small', { class: 'muted' }, ' ••••' + ln.digits.slice(-4)),
                ln.tie ? el('span', { class: 'rn-tie' }, 'أكثر من طالب يطابق — اختر يدويًا') : null),
              sel),
          };
        });
        const matched = lines.filter((l) => l.id).length;
        const left = pool.filter((x) => !x.h && !ts.has(x.id)).length;

        out.replaceChildren(
          el('div', { class: 'rn-sum' },
            el('span', null, arNum(`تطابق ${matched} من ${lines.length}`)),
            lines.length - matched ? el('span', { class: 'bad' }, arNum(`${lines.length - matched} بدون مقابل`)) : null,
            left ? el('span', { class: 'muted' }, arNum(`${left} طالب بعده بلا رقم`)) : null),
          el('div', { class: 'rn-out' }, rows.map((r) => r.node)),
          el('button', {
            class: 'btn primary big', type: 'button', style: 'margin-top:10px',
            onclick: async (e) => {
              const salt = String((root.settings || {}).salt || '');
              if (!salt) { toast('فعّل طلبات أولياء الأمور أولًا', 'err'); return; }
              e.target.disabled = true;
              const patch = {};
              const reg = {};
              const used = new Set();
              let dup = 0;
              for (const r of rows) {
                const id = r.sel.value;
                if (!id || !byId[id]) continue;
                if (used.has(id)) { dup++; continue; }
                used.add(id);
                const h = await idHash(salt, r.ln.digits);
                if (!h) continue;
                patch[`${id}/h`] = h;
                reg[h] = { n: byId[id].n };
              }
              e.target.disabled = false;
              if (dup) { toast(`${names(dup)} مربوطة بنفس الطالب — صحّحها أولًا`, 'err'); return; }
              const n = Object.keys(patch).length;
              if (!n) { toast('لا شيء لحفظه'); return; }
              await registerToks(reg);
              write('PATCH', 'students', patch);
              ta.value = '';
              out.replaceChildren();
              reviewing = false;
              toast(arNum(`تم حفظ ${n} رقمًا — بصمات لا أرقام`), 'ok');
              render();
            },
          }, 'احفظ البصمات'));
      }

      return el('section', { class: 'card' },
        el('h2', null, 'الأرقام المدنية للطلبة'),
        el('p', { class: 'hint' }, 'بها يضيف ولي الأمر ولده من الرابط العام. الرقم ما يُحفظ عندنا ولا يطلع من جهازك — يتحوّل بصمة لا يمكن الرجوع منها للرقم.'),
        ta,
        el('div', { class: 'inline wrap', style: 'margin-top:8px' },
          el('button', { class: 'btn primary', type: 'button', onclick: preview }, 'طابِق وراجِع')),
        out);
    }

    function linksCard() {
      const row = (label, url) => el('div', { class: 'link-row' },
        el('a', { href: url, target: '_blank', rel: 'noopener' }, label),
        el('button', { class: 'btn small', type: 'button', onclick: () => copy(url, label) }, 'نسخ'));
      const grades = [...new Set(students().map((s) => classInfo(s.c)).filter((i) => i.n)
        .map((i) => classCode({ n: i.n, sec: '', girls: i.girls })))].sort(cmpClass);
      return el('section', { class: 'card' },
        el('h2', null, 'الروابط'),
        el('p', { class: 'hint' }, REMOTE
          ? 'كل رابط فيه رمز المدرسة. أرسل رابط الصفحة الرئيسية للمعلمات، وكل وحدة تكتب رمز مبناها أو صفها.'
          : 'الروابط تعمل الآن على هذا الجهاز فقط (وضع تجريبي).'),
        el('p', { class: 'hint' }, adminPin()
          ? '🔒 رابط التوزيع محمي بالرقم السري. ويمكن بدلًا منه كتابة الرقم في خانة الدخول بالصفحة الرئيسية.'
          : '⚠️ رابط التوزيع خاصّ بك — لا ترسله لأحد. زرّه مخفي عن الصفحة الرئيسية، لكن بدون رقم سري أي أحد عنده الرابط يقدر يفتحه.'),
        row('🏠 الصفحة الرئيسية (للمعلمات)', absLink('home')),
        row('🗂️ التوزيع والإعدادات (خاص بك)', absLink('manage')),
        buildings().map((b) => [
          row(`📣 نداء ${b.name} (المواقف)`, absLink('call', { code: b.code || b.name })),
          row(`🖥️ شاشة ${b.name} — الرمز ${b.code || '—'}`, absLink('screen', { code: b.code || b.name })),
        ]),
        el('details', keepOpen('grades'),
          el('summary', null, 'روابط الصفوف (رمز كل صف)'),
          el('p', { class: 'hint' }, 'الرمز: B للبنين أو G للبنات، ثم G، ثم رقم المرحلة، ثم حرف الشعبة. مثال: BG1A بنين أولى شعبة A، وGG1B بنات أولى شعبة B. وبدون حرف الشعبة (BG1) تفتح المرحلة كاملة.'),
          grades.map((g) => row(`🖥️ ${g}`, absLink('screen', { code: g })))));
    }

    // روابط النقاط: المعلمة ما تكتب رمزًا ولا تختار صفًّا — رابطها يفتح صفها
    function pointsCard() {
      const row = (label, url) => el('div', { class: 'link-row' },
        el('a', { href: url, target: '_blank', rel: 'noopener' }, label),
        el('button', { class: 'btn small', type: 'button', onclick: () => copy(url, label) }, 'نسخ'));
      const cls = [...new Set(students().map((s) => s.c).filter(Boolean))].sort(cmpClass);
      const count = (c) => students().filter((s) => s.c === c).length;
      // قائمة واحدة تُلصق في الواتساب: كل صف وسطره ورابطه
      const all = () => cls.map((c) => `${c} (${count(c)}): ${absLink('teach', { code: c })}`).join('\n');
      return el('section', { class: 'card' },
        el('h2', null, 'النقاط والحضور'),
        el('p', { class: 'hint' }, 'أرسل لكل معلمة رابط صفها وحده. الرابط يفتح الحضور وبنود الأسبوع لصفها مباشرة، بلا رمز ولا كلمة سر.'),
        row('📊 لوحة المتابعة (لك ولمشرفي المباني)', absLink('dash')),
        el('details', keepOpen('tlinks'),
          el('summary', null, arNum(`روابط المعلمات (${cls.length} صفًّا)`)),
          el('p', { class: 'hint' }, 'الرابط فيه رمز المدرسة، فلا تنشره في مجموعة عامة.'),
          el('button', {
            class: 'btn small', type: 'button',
            onclick: () => copy(all(), arNum(`${cls.length} رابطًا`)),
          }, '📋 انسخ القائمة كلها'),
          el('div', { class: 'plinks' },
            cls.map((c) => row(arNum(`${c} — ${count(c)} طالبًا`), absLink('teach', { code: c }))))));
    }

    function buildingsCard() {
      const blds = buildings();
      return el('section', { class: 'card' },
        el('h2', null, 'المباني ورموزها'),
        el('div', { class: 'bld-head' }, el('span', null, 'الاسم'), el('span', null, 'الرمز'), el('span', null, 'الوصف'), el('span')),
        blds.map((b) => {
          const n = students().filter((s) => s.b === b.id).length;
          return el('div', { class: 'bld-item' }, el('div', { class: 'bld-row' },
            el('input', {
              value: b.name || '', 'aria-label': 'اسم المبنى',
              onchange: (e) => { const v = e.target.value.trim(); if (v) write('PATCH', `buildings/${b.id}`, { name: v }); },
            }),
            el('input', {
              value: b.code || '', 'aria-label': 'رمز الدخول', class: 'code-field', dir: 'ltr',
              onchange: (e) => {
                const v = arDigits(e.target.value).trim();
                if (blds.some((x) => x.id !== b.id && String(x.code) === v)) { toast('هذا الرمز مستخدم لمبنى ثاني', 'err'); e.target.value = b.code || ''; return; }
                // التلفزيونات مثبّتة على الرابط بالرمز القديم: بعد التغيير تعرض
                // «رمز غير معروف» إلى أن يفتح أحد الرابط الجديد عليها
                if (b.code && v !== String(b.code)
                  && !confirm(arNum(`الشاشات المثبّتة على الرمز ${b.code} ستعرض «رمز غير معروف»، ويلزم فتح الرابط الجديد عليها. هل أنت متأكد؟`))) {
                  e.target.value = b.code || '';
                  return;
                }
                write('PATCH', `buildings/${b.id}`, { code: v });
              },
            }),
            el('input', {
              value: b.desc || '', 'aria-label': 'الوصف', placeholder: `${n} طالب`,
              onchange: (e) => write('PATCH', `buildings/${b.id}`, { desc: e.target.value.trim() }),
            }),
            el('button', {
              class: 'btn small ghost', type: 'button', disabled: n > 0 ? true : null,
              title: n > 0 ? `فيه ${n} طالب — انقلهم أولًا` : 'حذف',
              onclick: () => { if (confirm(`حذف ${b.name}؟`)) write('DELETE', `buildings/${b.id}`); },
            }, 'حذف')),
          // العنوان ورابط الخريطة — يظهران للمعلمات في الصفحة الرئيسية
          el('details', { class: 'bld-extra', ...keepOpen('loc' + b.id) },
            el('summary', null, b.map ? '📍 الموقع — مضبوط' : '📍 أضف موقع المبنى على الخريطة'),
            el('div', { class: 'bld-loc' },
              el('input', {
                value: b.addr || '', placeholder: 'العنوان (مثل: قطعة 3، شارع 5)', 'aria-label': `عنوان ${b.name}`,
                onchange: (e) => write('PATCH', `buildings/${b.id}`, { addr: e.target.value.trim() }),
              }),
              el('input', {
                value: b.map || '', placeholder: 'الصق رابط خرائط قوقل', dir: 'ltr', type: 'url',
                'aria-label': `رابط خريطة ${b.name}`, inputmode: 'url',
                onchange: (e) => {
                  const v = e.target.value.trim();
                  if (v && !/^https:\/\//i.test(v)) { toast('الرابط يبدأ بـ https://', 'err'); return; }
                  write('PATCH', `buildings/${b.id}`, { map: v });
                  toast(v ? `تم حفظ موقع ${b.name}` : `تم مسح موقع ${b.name}`, 'ok');
                },
              }),
              safeUrl(b.map) ? el('a', { class: 'btn small', href: safeUrl(b.map), target: '_blank', rel: 'noopener' }, 'جرّب الرابط') : null)));
        }),
        el('button', {
          class: 'btn', type: 'button',
          onclick: () => {
            let i = blds.length + 1;
            while ((root.buildings || {})['b' + i]) i++;
            write('PUT', `buildings/b${i}`, { name: 'مبنى جديد', code: '', desc: '', order: i });
          },
        }, '+ إضافة مبنى'));
    }

    function settingsCard() {
      return el('section', { class: 'card' },
        el('h2', null, 'الإعدادات والأدوات'),
        el('div', { class: 'inline wrap' },
          el('span', null, 'إذا ما أحد ضغط "خرج"، يُعلَّم الطالب متأخرًا بعد'),
          el('input', {
            type: 'number', min: '0', max: '180', value: String(minutes()), class: 'num', 'aria-label': 'الدقائق',
            onchange: (e) => write('PATCH', 'settings', { minutes: Math.max(0, Number(e.target.value) || 0) }),
          }),
          el('span', null, 'دقيقة'),
          el('span', { class: 'muted' }, '(0 = أبدًا)')));
    }

    // تحويل رموز الصفوف القديمة (G5A / «بنات G6») إلى الصيغة المعتمدة (BG5A / GG6)
    function migrateCard() {
      const target = (s) => {
        const c = String(s.c || '').trim();
        if (!c || isNew(c)) return null;
        const i = classInfo(c);
        if (i.n == null) return null; // رعاية وما شابهها: لا رقم مرحلة، تُترك كما هي
        // الصيغة تنتهي دائمًا بحرف الشعبة، فالصف بلا حرف (G1) يصير الشعبة A
        return classCode({ n: i.n, sec: i.sec || 'A', girls: i.girls || girlsBuilding(s.b) });
      };

      const all = students();
      const moves = new Map(); // "قديم→جديد" : عدد
      let done = 0;
      let kept = 0;
      for (const s of all) {
        const t = target(s);
        if (!t) { isNew(s.c) ? done++ : kept++; continue; }
        const key = `${s.c}\u0000${t}`;
        moves.set(key, (moves.get(key) || 0) + 1);
      }
      const rows = [...moves.entries()].map(([k, n]) => {
        const [from, to] = k.split('\u0000');
        return { from, to, n };
      }).sort((a, b) => cmpClass(a.to, b.to));
      const total = rows.reduce((a, r) => a + r.n, 0);

      return el('section', { class: 'card' },
        el('h2', null, 'تحويل رموز الصفوف للصيغة الجديدة'),
        el('p', { class: 'hint' }, 'الصيغة المعتمدة BG1A: بنين/بنات، ثم G، ثم المرحلة، ثم الشعبة. الفئة تُؤخذ من الرمز القديم أو من مبنى الطالب، والصف بلا حرف شعبة يُعدّ A.'),
        !total
          ? el('p', { class: 'hint' }, done
            ? `كل الرموز محوَّلة أصلًا (${done} طالب)${kept ? ` — و${kept} بلا رقم مرحلة (رعاية وغيرها) تبقى كما هي.` : ''}`
            : 'لا توجد رموز قابلة للتحويل.')
          : el('div', null,
            el('div', { class: 'mig-list' }, rows.map((r) => el('div', { class: 'mig-row' },
              el('span', { class: 'mig-from' }, r.from),
              el('span', { class: 'mig-arrow' }, '←'),
              el('b', { class: 'mig-to' }, r.to),
              el('span', { class: 'muted' }, `${r.n} طالب`)))),
            kept ? el('p', { class: 'hint' }, `و${kept} بلا رقم مرحلة (رعاية وغيرها) تبقى كما هي.`) : null,
            el('button', {
              class: 'btn primary big', type: 'button',
              onclick: () => {
                if (!confirm(`تحويل رموز ${total} طالب إلى الصيغة الجديدة؟ يمكنك تعديل أي رمز بعدها يدويًا.`)) return;
                const patch = {};
                for (const s of all) {
                  const t = target(s);
                  if (t) patch[`${s.id}/c`] = t;
                }
                write('PATCH', 'students', patch);
                toast(`تم تحويل ${total} رمز`, 'ok');
              },
            }, `حوّل ${total} رمز`)));
    }

    // رموز الحضور: رمز لكل مبنى يُعطى لمن يسجّل حضوره
    function attPwCard() {
      const rows = buildings().map((b) => {
        const auto = (() => {
          const st = (arDigits(b.addr || '').match(/شارع\s*(\d{1,4})/) || [])[1];
          const code = arDigits(b.code || '').replace(/\D/g, '');
          return st && code ? `SIA${st}${code.padStart(2, '0')}` : '';
        })();
        const inp = el('input', {
          class: 'cls-in', value: b.pw || auto, placeholder: auto || 'بلا رمز',
          'aria-label': `رمز ${b.name}`, spellcheck: 'false',
        });
        const save = () => {
          const v = pwNorm(inp.value);
          if (v && v.length < 6) { toast('الرمز ٦ خانات فأكثر', 'err'); return; }
          if (v === auto) { write('PATCH', `buildings/${b.id}`, { pw: null }); toast('رجع للرمز التلقائي', 'ok'); return; }
          write('PATCH', `buildings/${b.id}`, { pw: v || null });
          toast(v ? 'انحفظ الرمز' : 'انشال الرمز', 'ok');
        };
        return el('div', { class: 'pw-row' },
          el('span', { class: 'pw-b' }, b.name, el('small', null, arNum(b.addr || '—'))),
          inp,
          el('button', { class: 'btn small', type: 'button', onclick: save }, 'احفظ'),
          el('button', {
            class: 'btn small ghost', type: 'button',
            onclick: () => {
              const v = pwNorm(inp.value);
              if (!v) return;
              if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => toast('انتسخ', 'ok'), () => {});
            },
          }, '📋'));
      });
      return el('section', { class: 'card' },
        el('h2', null, 'رموز الحضور'),
        el('p', { class: 'hint' }, 'من يسجّل الحضور في مبنًى يكتب رمزه في خانة الدخول بالصفحة الرئيسية، '
          + 'فيفتح له حضور مبناه وحده ويتذكّره جهازه. والباقي لا يرى إلا الشاشة.'),
        el('p', { class: 'hint' }, 'الرمز التلقائي = SIA + رقم الشارع + رقم المبنى برقمين. '
          + 'ولهذا لم يعد العنوان يظهر في الصفحة الرئيسية.'),
        ...rows,
        el('p', { class: 'hint warn-t' }, '⚠️ حاجز أمانة لا حصن: الصفحة تُقرأ من المتصفح، '
          + 'فالرمز يمنع اللمسة العابرة لا من يصرّ على الدخول.'));
    }

    function pinCard() {
      const cur = adminPin();
      const inp = el('input', {
        value: cur, inputmode: 'numeric', dir: 'ltr', class: 'num', 'aria-label': 'الرقم السري',
        placeholder: 'بدون رقم', autocomplete: 'off',
      });
      const save = () => {
        const v = arDigits(inp.value).replace(/\s/g, '');
        if (v && !/^\d{4,8}$/.test(v)) { toast('الرقم يكون من ٤ إلى ٨ أرقام', 'err'); inp.select(); return; }
        if (v === cur) { toast('لا تغيير'); return; }
        if (!v && !confirm('إلغاء الرقم السري؟ صفحة التوزيع تصير مفتوحة لأي أحد عنده الرابط.')) { inp.value = cur; return; }
        write('PATCH', 'settings', { pin: v });
        lsSet('km-unlock', v || null); // نبقي هذا الجهاز مفتوحًا
        toast(v ? 'تم حفظ الرقم السري' : 'تم إلغاء الرقم السري', 'ok');
      };
      // رقم ثانٍ لسجل الحضور: لوحة المتابعة تُعطى لمشرفي المباني، ومن عنده
      // رقمها كان يفتح سجل من دخل ومن طلع أيضًا
      const cur2 = String((root.settings || {}).pin2 || '').trim();
      const inp2 = el('input', {
        value: cur2, inputmode: 'numeric', dir: 'ltr', class: 'num',
        'aria-label': 'رقم سجل الحضور', placeholder: 'نفس رقم التوزيع', autocomplete: 'off',
      });
      const save2 = () => {
        const v = arDigits(inp2.value).replace(/\s/g, '');
        if (v && !/^\d{4,8}$/.test(v)) { toast('الرقم يكون من ٤ إلى ٨ أرقام', 'err'); inp2.select(); return; }
        if (v === cur2) { toast('لا تغيير'); return; }
        write('PATCH', 'settings', { pin2: v });
        lsSet('km-unlock2', v || null);
        toast(v ? 'سجل الحضور صار له رقمه الخاص' : 'سجل الحضور رجع لرقم التوزيع', 'ok');
      };

      return el('section', { class: 'card' },
        el('h2', null, '🔒 الرقم السري لصفحة التوزيع'),
        el('p', { class: 'hint' }, cur
          ? 'اكتبه في خانة الدخول بالصفحة الرئيسية وتنفتح لك صفحة التوزيع من أي جهاز.'
          : 'بدون رقم سري، يستطيع أي أحد لديه الرابط الرئيسي فتح صفحة التوزيع. ضع رقمًا من ٤ إلى ٨ أرقام.'),
        el('div', { class: 'inline wrap' },
          inp,
          el('button', { class: 'btn primary', type: 'button', onclick: save }, 'حفظ'),
          cur ? el('button', {
            class: 'btn small ghost danger', type: 'button',
            onclick: () => { inp.value = ''; save(); },
          }, 'إلغاء الرقم') : null),
        cur ? el('p', { class: 'hint' }, '⚠️ احفظه في مكان آمن — إن نسيته فلا سبيل لاسترجاعه إلا من قاعدة البيانات مباشرة.') : null,
        el('p', { class: 'hint' }, 'تغيير الرقم يقفل كل الأجهزة الثانية تلقائيًا.'),
        el('div', { class: 'sub' },
          el('div', { class: 'sub-body' },
            el('p', { class: 'hint' },
              '🔒 سجل الحضور — من في المدرسة الآن وسجل السنة. لوحة المتابعة تُعطى لمشرفي '
              + 'المباني، فضع له رقمًا مختلفًا ليبقى لك وحدك. فارغ = نفس رقم التوزيع.'),
            el('div', { class: 'inline wrap' },
              inp2, el('button', { class: 'btn', type: 'button', onclick: save2 }, 'حفظ')))));
    }

    // رمز قديم (G5A) إلى الصيغة المعتمدة (BG5A). الفئة من الرمز، وإلا من المبنى.
    const isNew = (c) => /^[BG]G\d{1,2}[A-Za-z]?$/i.test(String(c || '').trim());
    const girlsBuilding = (bid) => {
      const b = bld(bid);
      return /بنات|بنت/.test(`${b.name || ''} ${b.desc || ''}`);
    };
    const normClass = (c, bid) => {
      const t = arDigits(String(c || '')).trim();
      if (!t) return '—';
      if (isNew(t)) return t.toUpperCase();
      const i = classInfo(t);
      if (i.n == null) return t; // رعاية وما شابهها تبقى كما هي
      return classCode({ n: i.n, sec: i.sec || 'A', girls: i.girls || girlsBuilding(bid) });
    };

    // ---------- الصفوف ----------
    // صفّ جديد يُعلَن مرة فيظهر في كل قوائم الصفوف حتى قبل أن يدخله طالب
    function classesCard() {
      const counts = {};
      for (const s of students()) counts[s.c || '—'] = (counts[s.c || '—'] || 0) + 1;
      const declared = root.classes || {};
      const all = classesOf(null);
      const inp = el('input', {
        placeholder: 'رمز الصف (مثل BG1C)', 'aria-label': 'صف جديد', dir: 'auto', class: 'cls-in',
      });
      const add = () => {
        const v = arDigits(inp.value).trim().toUpperCase();
        if (!v) { inp.focus(); return; }
        if (badClass(v)) { toast('رمز الصف لا يزيد على ١٢ حرفًا وبلا الرموز . # $ [ ] /', 'err'); return; }
        if (all.includes(v)) { toast(`${v} موجود أصلًا`); inp.value = ''; return; }
        write('PATCH', 'classes', { [v]: true });
        inp.value = '';
        toast(`تمت إضافة ${v}`, 'ok');
      };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
      return el('section', { class: 'card' },
        el('h2', null, 'الصفوف ', el('span', { class: 'muted' }, `(${all.length})`)),
        el('p', { class: 'hint' }, 'الصيغة: B للبنين أو G للبنات، ثم G، ثم المرحلة، ثم حرف الشعبة — مثل BG1C. والصف يظهر في قوائم الصفوف فورًا ولو لم يكن فيه طالب بعد.'),
        el('div', { class: 'inline wrap' }, inp,
          el('button', { class: 'btn primary', type: 'button', onclick: add }, '+ إضافة صف')),
        el('div', { class: 'cls-wrap' }, all.map((c) => el('span', { class: 'cls-chip' + (counts[c] ? '' : ' empty') },
          c, el('small', null, arNum(counts[c] ? `${counts[c]}` : 'فاضي')),
          // الصف المُعلَن الفاضي وحده يُحذف — الصف الذي فيه طلبة يختفي بنقلهم
          !counts[c] && declared[c] ? el('button', {
            class: 'cls-x', type: 'button', 'aria-label': `حذف ${c}`,
            onclick: () => write('DELETE', `classes/${c}`),
          }, '✕') : null))));
    }

    function moveClassCard() {
      const cSel = el('select', { 'aria-label': 'الصف' }, classesOf(null).map((c) => el('option', { value: c }, c)));
      const bSel = bldSelect(null, () => {}, false);
      return el('section', { class: 'card' },
        el('h2', null, 'نقل صف كامل'),
        el('p', { class: 'hint' }, 'مثلًا اليوم G5A في مبنى 25، وباكر في مبنى 10.'),
        el('div', { class: 'inline wrap' },
          cSel, el('span', null, 'إلى'), bSel,
          el('button', {
            class: 'btn primary', type: 'button',
            onclick: () => {
              const c = cSel.value;
              const b = bSel.value;
              const patch = {};
              // الطلبة بلا صف تظهر لهم «—» في القائمة، فنطابقها كما تُعرض
              for (const s of students()) if ((s.c || '—') === c && s.b !== b) patch[`${s.id}/b`] = b;
              const n = Object.keys(patch).length;
              if (!n) { toast('الصف أصلًا في هذا المبنى'); return; }
              write('PATCH', 'students', patch);
              toast(`تم نقل ${pupils(n)} من ${c} إلى ${bldName(b)}`, 'ok');
            },
          }, 'نقل')));
    }

    function studentsCard() {
      const list = students()
        .filter((s) => fb === 'all' || s.b === fb)
        .sort((a, b) => cmpClass(a.c, b.c) || cmpText(a.n, b.n));
      const applyFilter = () => {
        const q = norm(fq);
        body.querySelectorAll('.mrow').forEach((r) => { r.hidden = !!q && !r.dataset.q.includes(q); });
      };
      const searchIn = el('input', {
        type: 'search', placeholder: 'بحث…', value: fq, 'aria-label': 'بحث في الطلبة',
        // البحث يفتح القائمة المطوية، وإلا بحث ولا شاف نتيجة
        oninput: (e) => { fq = e.target.value; box.open = true; applyFilter(); },
      });

      // إضافة طالب
      const nName = el('input', { placeholder: 'اسم الطالب', 'aria-label': 'اسم الطالب الجديد' });
      const nClass = el('input', { placeholder: 'الصف (مثل G5A)', list: 'classlist', 'aria-label': 'الصف' });
      const nB = bldSelect(fb === 'all' ? null : fb, () => {}, false);
      const add = () => {
        const n = nName.value.trim();
        if (!n) { nName.focus(); return; }
        const id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        write('PUT', `students/${id}`, { n, c: nClass.value.trim() || '—', b: nB.value });
        toast(`تمت إضافة ${n}`, 'ok');
        nName.value = '';
        nName.focus();
      };
      nName.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });

      // ٣٠٠ طالب في قائمة مفتوحة تدفن بقية الصفحة، فتُطوى وتُفتح عند الحاجة
      const kp = keepOpen('stulist');
      const box = el('details', { class: 'stu-box', ...kp, open: kp.open || (fq ? true : null) },
        el('summary', null, arNum(`اعرض القائمة وعدّل فيها (${list.length})`)),
        el('div', { class: 'mlist' },
          list.map((s) => el('div', { class: 'mrow', 'data-q': norm(s.n) + '|' + norm(s.c) },
            el('input', {
              class: 'm-name', value: s.n, 'aria-label': 'الاسم',
              onchange: (e) => { const v = e.target.value.trim(); if (v) write('PATCH', `students/${s.id}`, { n: v }); },
            }),
            el('input', {
              class: 'm-class', value: s.c || '', list: 'classlist', 'aria-label': 'الصف', dir: 'auto',
              onchange: (e) => write('PATCH', `students/${s.id}`, { c: e.target.value.trim() || '—' }),
            }),
            bldSelect(s.b, (v) => write('PATCH', `students/${s.id}`, { b: v }), false),
            el('button', {
              class: 'btn small ghost danger', type: 'button', 'aria-label': `حذف ${s.n}`,
              onclick: () => { if (confirm(`حذف ${s.n} من القائمة؟`)) { write('DELETE', `students/${s.id}`); write('DELETE', `calls/${s.id}`); } },
            }, 'حذف')))));
      const card = el('section', { class: 'card' },
        el('h2', null, 'الطلبة ', el('span', { class: 'muted' }, `(${list.length})`)),
        el('datalist', { id: 'classlist' }, classesOf(null).map((c) => el('option', { value: c }))),
        el('div', { class: 'add-row' }, nName, nClass, nB, el('button', { class: 'btn primary', type: 'button', onclick: add }, 'إضافة')),
        el('div', { class: 'inline wrap filters' },
          bldSelect(fb, (v) => { fb = v; lsSet('km-mb', v); render(); }, true), searchIn),
        box);
      setTimeout(applyFilter, 0);
      return card;
    }

    // ---------- لصق قائمة (أداة واحدة بدل ثلاث) ----------
    // كانت ثلاث بطاقات تفعل الشيء نفسه: إضافة مجموعة، وتحديث الأسماء، ومقارنة كشف.
    // كلها «الصق أسماء وطابقها بالموجود»، والفرق فقط في ما تفعله بالنتيجة.
    function pasteBox() {
      const ta = el('textarea', {
        rows: '6', dir: 'auto',
        placeholder: 'كل سطر: الاسم ثم الصف\nمثال: أحمد خداده، G1A\n(الصف اختياري)',
      });
      const bSel = bldSelect(fb === 'all' ? null : fb, () => {}, false);
      const defCls = el('input', { class: 'cls-in', placeholder: 'صف افتراضي', list: 'classlist', 'aria-label': 'صف افتراضي لمن ما له صف' });
      const out = el('div');

      // قائمة الطلبة تُعبّأ عند فتحها فقط: ٣٠٠ خيار في كل سطر تُثقل الجوال
      function bindSelect(pool, chosen) {
        const label = (st) => `${st.n} · ${st.c || '—'}`;
        const s = el('select', { class: 'rn-target', 'aria-label': 'الطالب المقابل' },
          el('option', { value: chosen || '' }, chosen && pool.find((x) => x.id === chosen) ? label(pool.find((x) => x.id === chosen)) : '— جديد —'));
        let filled = false;
        const fill = () => {
          if (filled) return;
          filled = true;
          const v = s.value;
          s.replaceChildren(el('option', { value: '' }, '— جديد —'), pool.map((st) => el('option', { value: st.id }, label(st))));
          s.value = v;
        };
        s.addEventListener('focus', fill);
        s.addEventListener('pointerdown', fill);
        return s;
      }

      function run() {
        const bid = bSel.value;
        const pool = students().filter((s) => s.b === bid)
          .sort((a, b) => cmpClass(a.c, b.c) || cmpText(a.n, b.n));
        const byId = Object.fromEntries(pool.map((x) => [x.id, x]));
        const dflt = defCls.value.trim();
        const lines = [];
        for (const raw of ta.value.split('\n')) {
          const [n, c] = raw.split(/[،,\t]/).map((x) => (x || '').replace(/^[\s*\-•\d.)٠-٩]+/, '').trim());
          if (n && n.length > 2) lines.push({ name: n, cls: normClass(c || dflt, bid), w: nameWords(n) });
        }
        if (!lines.length) { out.replaceChildren(el('p', { class: 'hint' }, 'لا أسماء في المربع.')); return; }
        reviewing = true;

        // نوزّع من الأقوى للأضعف حتى لا يتكرر طالب، والصف المختلف يضعف المطابقة
        const pairs = [];
        lines.forEach((ln, li) => pool.forEach((st) => {
          let sc = nameScore(nameWords(st.n), ln.w);
          if (!sc) return;
          if (ln.cls !== '—' && st.c && norm(ln.cls) !== norm(st.c)) sc -= 30;
          if (sc >= 60) pairs.push({ li, id: st.id, sc });
        }));
        pairs.sort((a, b) => b.sc - a.sc);
        const bestLine = new Map();
        const bestStu = new Map();
        for (const p2 of pairs) {
          const L = bestLine.get(p2.li);
          if (!L || p2.sc > L.sc) bestLine.set(p2.li, { sc: p2.sc, ties: 1 }); else if (p2.sc === L.sc) L.ties++;
          const S = bestStu.get(p2.id);
          if (!S || p2.sc > S.sc) bestStu.set(p2.id, { sc: p2.sc, ties: 1 }); else if (p2.sc === S.sc) S.ties++;
        }
        const tl = new Set();
        const ts = new Set();
        for (const p2 of pairs) {
          if (tl.has(p2.li) || ts.has(p2.id)) continue;
          const L = bestLine.get(p2.li);
          const S = bestStu.get(p2.id);
          // التعادل غموض لا مطابقة: يُترك «جديدًا» مع تنبيه، وللمستخدم أن يربطه يدويًا
          const tie = (L && L.ties > 1 && p2.sc === L.sc) || (S && S.ties > 1 && p2.sc === S.sc);
          if (tie && p2.sc < 100) { tl.add(p2.li); lines[p2.li].tie = true; continue; }
          tl.add(p2.li); ts.add(p2.id);
          lines[p2.li].id = p2.id;
          lines[p2.li].sc = p2.sc;
        }

        const fresh = lines.filter((l) => !l.id);
        const edits = lines.filter((l) => l.id
          && (byId[l.id].n !== l.name || (l.cls !== '—' && String(byId[l.id].c || '') !== l.cls)));
        const same = lines.length - fresh.length - edits.length;
        const extra = pool.filter((x) => !ts.has(x.id));

        const rowsNew = fresh.map((l) => {
          l.cb = el('input', { type: 'checkbox', checked: true, 'aria-label': `أضف ${l.name}` });
          l.sel = bindSelect(pool, '');
          return el('div', { class: 'cmp-row' }, l.cb,
            el('span', { class: 'cmp-n' }, l.name,
              el('small', { class: 'muted' }, ' ' + l.cls),
              l.tie ? el('span', { class: 'rn-tie' }, 'يشبه أكثر من طالب — اربطه يدويًا') : null),
            l.sel);
        });
        const rowsEdit = edits.map((l) => {
          l.cb = el('input', { type: 'checkbox', checked: true, 'aria-label': `عدّل ${l.name}` });
          const st = byId[l.id];
          const bits = [];
          if (st.n !== l.name) bits.push(`${st.n} ← ${l.name}`);
          if (l.cls !== '—' && String(st.c || '') !== l.cls) bits.push(arNum(`${st.c || '—'} ← ${l.cls}`));
          return el('div', { class: 'cmp-row' }, l.cb, el('span', { class: 'cmp-n' }, bits.join(' · ')));
        });

        const box = (title, cls, kids) => el('div', { class: 'cmp-box ' + cls }, el('h3', null, title), kids);
        out.replaceChildren(...[
          el('div', { class: 'rn-sum' },
            el('span', null, arNum(`القائمة ${lines.length}`)),
            same ? el('span', null, arNum(`مطابق ${same}`)) : null,
            fresh.length ? el('span', { class: 'bad' }, arNum(`جديد ${fresh.length}`)) : null,
            edits.length ? el('span', { class: 'muted' }, arNum(`تعديل ${edits.length}`)) : null,
            extra.length ? el('span', { class: 'muted' }, arNum(`عندكم وليسوا فيها ${extra.length}`)) : null),
          fresh.length ? box(arNum(`جديدة — تُضاف (${fresh.length})`), 'miss', rowsNew) : null,
          edits.length ? box(arNum(`تعديل على الموجودين (${edits.length})`), 'moved', rowsEdit) : null,
          extra.length ? box(arNum(`عندكم وليس في القائمة (${extra.length})`), 'extra',
            el('div', { class: 'cmp-list' }, extra.map((x) => el('div', null, x.n,
              el('small', { class: 'muted' }, ' ' + (x.c || '—')))))) : null,
          fresh.length || edits.length ? el('button', {
            class: 'btn primary big', type: 'button', style: 'margin-top:10px',
            onclick: () => {
              const patch = {};
              const used = new Set();
              let add = 0;
              let upd = 0;
              let dup = 0;
              // سطر رُبط يدويًا بطالب = تعديل عليه، لا طالب جديد
              for (const l of fresh) {
                const id = l.sel.value;
                if (id && byId[id]) {
                  if (used.has(id)) { dup++; continue; }
                  used.add(id);
                  if (byId[id].n !== l.name) { patch[`${id}/n`] = l.name; upd++; }
                  if (l.cls !== '—' && String(byId[id].c || '') !== l.cls) { patch[`${id}/c`] = l.cls; upd++; }
                  continue;
                }
                if (!l.cb.checked) continue;
                patch['s' + Date.now().toString(36) + (add++).toString(36) + Math.random().toString(36).slice(2, 4)] = {
                  n: l.name, c: l.cls, b: bid,
                };
              }
              for (const l of edits) {
                if (!l.cb.checked) continue;
                if (used.has(l.id)) { dup++; continue; }
                used.add(l.id);
                const st = byId[l.id];
                if (st.n !== l.name) { patch[`${l.id}/n`] = l.name; upd++; }
                if (l.cls !== '—' && String(st.c || '') !== l.cls) { patch[`${l.id}/c`] = l.cls; upd++; }
              }
              if (dup) { toast('سطران مربوطان بنفس الطالب — صحّحهما أولًا', 'err'); return; }
              if (!Object.keys(patch).length) { toast('لا تغيير'); return; }
              write('PATCH', 'students', patch);
              ta.value = '';
              out.replaceChildren();
              reviewing = false;
              toast(`${add ? `أُضيف ${pupils(add)}` : ''}${add && upd ? '، و' : ''}${upd ? arNum(`عُدّل ${upd}`) : ''}`.trim() || 'تم', 'ok');
              render();
            },
          }, 'احفظ التغييرات') : el('p', { class: 'hint ok' }, '✅ القائمة مطابقة لطلبة هذا المبنى.'),
        ].filter(Boolean));
      }

      return [
        el('p', { class: 'hint' }, 'أداة واحدة للثلاث: تضيف الجدد، وتحدّث أسماء الموجودين وصفوفهم، وتبيّن لك من هو مسجّل عندكم وليس في القائمة. راجِع قبل الحفظ.'),
        ta,
        el('div', { class: 'inline wrap', style: 'margin-top:8px' },
          el('span', null, 'القائمة تخص'), bSel, defCls,
          el('button', { class: 'btn primary', type: 'button', onclick: run }, 'طابِق وراجِع')),
        out,
      ];
    }

    function toolsCard() {
      return el('section', { class: 'card' },
        el('h2', null, 'أدوات'),
        el('div', { class: 'inline wrap' },
          el('button', {
            class: 'btn', type: 'button',
            onclick: () => { if (confirm('تصفير اليوم؟ (كل النداءات وحالات الخروج)')) write('DELETE', 'calls'); },
          }, 'تصفير اليوم'),
          window.SEED ? el('button', {
            class: 'btn ghost danger', type: 'button',
            onclick: () => {
              if (!confirm('هذا يستبدل كل المباني والطلبة بالقائمة الأولية. هل أنت متأكد؟')) return;
              seedFill();
              toast('تمت تعبئة القائمة الأولية', 'ok');
            },
          }, 'استرجاع القائمة الأولية') : null,
          el('button', {
            class: 'btn', type: 'button',
            title: 'يخفي زر التوزيع من الصفحة الرئيسية على هذا الجهاز',
            onclick: () => {
              if (!confirm('إخفاء زر التوزيع من الصفحة الرئيسية على هذا الجهاز؟ يمكنك العودة إليه دائمًا برابط التوزيع المباشر.')) return;
              lsSet('km-admin', null);
              toast('تم الإخفاء من هذا الجهاز', 'ok');
              location.hash = link('home');
            },
          }, 'أخفِ زر التوزيع من هذا الجهاز'),
          el('button', {
            class: 'btn ghost danger', type: 'button',
            title: 'يمسح رمز المدرسة من هذا الجهاز — استخدمه قبل ما تعطي الجهاز لأحد',
            onclick: async () => {
              if (!confirm('نسيان المدرسة من هذا الجهاز؟ بعدها ما يفتح شي إلا برابط المدرسة من جديد.')) return;
              for (const k of ['km-key', 'km-admin', 'km-unlock', 'km-home-target', 'km-mb', 'km-last-code', 'km-call-code', 'km-local-state-v2']) lsSet(k, null);
              try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* ignore */ }
              location.href = location.href.split('#')[0];
            },
          }, 'انسَ المدرسة من هذا الجهاز')),
        el('p', { class: 'hint' }, 'النداءات تتصفّر تلقائيًا كل يوم جديد.'),
        REMOTE ? el('p', { class: 'hint' }, 'رمز المدرسة: ', el('code', null, KEY)) : null);
    }

    const lockCard = () => pinGate('صفحة التوزيع مقفلة', render);

    // بطاقة كاملة تصير قسمًا مطويًا داخل مجموعة: أربع عشرة بطاقة كانت تطوّل الصفحة
    // بلا داعٍ، والعنوان الأصلي يصير عنوان القسم.
    const subOf = (cardEl, id) => {
      if (!cardEl || !cardEl.querySelector) return null;
      const h = cardEl.querySelector('h2');
      const title = h ? h.textContent : id;
      if (h) h.remove();
      return el('details', { class: 'sub', ...keepOpen('s-' + id) },
        el('summary', null, title),
        el('div', { class: 'sub-body' }, [...cardEl.childNodes]));
    };
    const subNew = (title, id, kids) => el('details', { class: 'sub', ...keepOpen('s-' + id) },
      el('summary', null, title), el('div', { class: 'sub-body' }, kids));
    const withSubs = (main, ...kids) => { main.append(...kids.filter(Boolean)); return main; };

    function render() {
      pending = false;
      if (!ready) { body.replaceChildren(el('p', { class: 'empty-note' }, 'جاري التحميل…')); return; }
      if (!unlocked()) { body.replaceChildren(lockCard()); return; }
      lsSet('km-admin', '1'); // وصل هنا = مصرّح له، فنظهر زر التوزيع على هذا الجهاز
      const y = window.scrollY;
      const empty = !Object.keys(root.students || {}).length;
      body.replaceChildren(
        empty && window.SEED ? el('section', { class: 'card warn' },
          el('p', null, `القائمة فاضية. عبّئها بالقائمة الأولية (${pupils(Object.keys(window.SEED.students).length)}):`),
          el('button', {
            class: 'btn primary big', type: 'button',
            onclick: () => { seedFill(); toast('تمت التعبئة', 'ok'); },
          }, 'تعبئة القائمة')) : '',
        buildingsCard(),
        withSubs(classesCard(),
          subOf(moveClassCard(), 'move'),
          subOf(migrateCard(), 'mig')),
        withSubs(studentsCard(),
          subNew('لصق قائمة أو كشف', 'paste', pasteBox())),
        linksCard(),
        pointsCard(),
        withSubs(parentsCard(),
          subOf(civilCard(), 'civil')),
        withSubs(settingsCard(),
          subOf(pinCard(), 'pin'),
          subOf(attPwCard(), 'attpw'),
          subOf(toolsCard(), 'tools')));
      window.scrollTo(0, y);
    }

    // لا نعيد الرسم أثناء الكتابة في حقل حتى لا يضيع المؤشر
    const maybeRender = () => {
      if (reviewing) { pending = true; return; }
      const a = document.activeElement;
      if (a && body.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { pending = true; return; }
      render();
    };
    const onFocusOut = () => setTimeout(() => { if (pending) maybeRender(); }, 50);
    body.addEventListener('focusout', onFocusOut);
    subs.add(maybeRender);
    render();
    cleanup = () => pad.dispose();
  }

  route();
})();
