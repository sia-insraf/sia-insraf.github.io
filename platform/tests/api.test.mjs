// اختبار تكامل للـ API على خادم `wrangler dev` يعمل محلياً، بقاعدة بيانات مبذورة حديثاً (npm run db:reset).
// يقرأ رموز الدخول من سجل الخادم (tests/dev.log) كما تُطبع في بيئة التطوير.
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { createHmac } from 'node:crypto';

const BASE = process.env.BASE || 'http://localhost:8787';
const LOG = new URL('./dev.log', import.meta.url);
const SECRET = readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').match(/SIGNING_SECRET=(.+)/)[1].trim();

let pass = 0, failN = 0;
const results = [];
function check(name, cond, extra = '') {
  if (cond) pass++; else failN++;
  results.push(`${cond ? '✅' : '❌'} ${name}${!cond && extra ? '  → ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function req(path, { method = 'GET', body, cookie, origin = BASE, form, raw } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (origin && method !== 'GET') headers.origin = origin;
  let b;
  if (form) b = form;
  else if (body !== undefined) { headers['content-type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(BASE + path, { method, headers, body: b, redirect: 'manual' });
  const ct = r.headers.get('content-type') || '';
  const data = raw ? await r.arrayBuffer() : ct.includes('json') ? await r.json() : await r.text();
  return { status: r.status, data, headers: r.headers };
}

async function lastOtp(phone, afterLen) {
  for (let i = 0; i < 30; i++) {
    const log = readFileSync(LOG, 'utf8').slice(afterLen);
    const m = [...log.matchAll(new RegExp(`\\[DEV OTP\\] phone=${phone} code=(\\d{6})`, 'g'))].pop();
    if (m) return m[1];
    await sleep(100);
  }
  return null;
}
const logLen = () => readFileSync(LOG, 'utf8').length;

async function login(phone) {
  const before = logLen();
  const r1 = await req('/api/auth/request-otp', { method: 'POST', body: { phone } });
  if (r1.status !== 200) throw new Error(`request-otp ${phone}: ${r1.status} ${JSON.stringify(r1.data)}`);
  const code = await lastOtp(phone, before);
  const r2 = await req('/api/auth/verify-otp', { method: 'POST', body: { phone, code } });
  const sc = r2.headers.get('set-cookie') || '';
  return { status: r2.status, cookie: sc.split(';')[0], setCookie: sc, role: r2.data.role };
}

function d1(sql) {
  execSync(`npx wrangler d1 execute sultan-db --local --command ${JSON.stringify(sql)}`, { cwd: new URL('..', import.meta.url), stdio: 'pipe' });
}

const ids = (arr) => arr.map((x) => x.id).sort((a, b) => a - b).join(',');

/* ═════ 1. الدخول بكل دور ═════ */
const PHONES = { admin: '50000001', management: '50000002', specialist: '50000003', teacher: '60000001', teacher2: '60000002', teacher3: '60000003',
  student: '90000001', studentB: '90000008', guardian: '65000001', guardian5: '65000005' };
const S = {};
for (const [k, phone] of Object.entries(PHONES)) {
  const r = await login(phone);
  S[k] = r.cookie;
  const me = await req('/api/me', { cookie: r.cookie });
  const expectRole = k.replace(/\d|B$/g, '');
  check(`الدخول بدور ${k} (${phone}) → ${me.data.role}`, r.status === 200 && me.data.role === expectRole, `${r.status} ${JSON.stringify(me.data)}`);
  if (k === 'admin') {
    check('الكوكي HttpOnly', /HttpOnly/i.test(r.setCookie), r.setCookie);
    check('الكوكي Secure', /Secure/i.test(r.setCookie), r.setCookie);
    check('الكوكي SameSite=Lax', /SameSite=Lax/i.test(r.setCookie), r.setCookie);
  }
}

/* ═════ 2. OTP ═════ */
{
  const phone = '90000002';
  const before = logLen();
  const r = await req('/api/auth/request-otp', { method: 'POST', body: { phone: '+965 9000 0002' } });
  const code = await lastOtp(phone, before);
  check('الرمز 6 أرقام يُطبع في السجل (وضع التطوير) ويُقبل الرقم بصيغة +965', r.status === 200 && /^\d{6}$/.test(code || ''));
  const again = await req('/api/auth/request-otp', { method: 'POST', body: { phone } });
  check('إعادة الطلب خلال أقل من دقيقة → 429', again.status === 429, again.status);
  const wrong = code === '000000' ? '111111' : '000000';
  let last;
  for (let i = 1; i <= 5; i++) last = await req('/api/auth/verify-otp', { method: 'POST', body: { phone, code: wrong } });
  check('المحاولة الخامسة الخاطئة ترفض', last.status === 400, `${last.status} ${JSON.stringify(last.data)}`);
  const sixth = await req('/api/auth/verify-otp', { method: 'POST', body: { phone, code } });
  check('بعد 5 محاولات خاطئة يُرفض حتى الرمز الصحيح (429)', sixth.status === 429, `${sixth.status} ${JSON.stringify(sixth.data)}`);

  // انتهاء الصلاحية: نرجع created_at و expires_at للخلف بدل الانتظار 5 دقائق
  d1(`UPDATE otp_codes SET created_at = created_at - 120000 WHERE phone='90000003'`);
  const p3 = '90000003';
  const b3 = logLen();
  await req('/api/auth/request-otp', { method: 'POST', body: { phone: p3 } });
  const c3 = await lastOtp(p3, b3);
  d1(`UPDATE otp_codes SET expires_at = ${Date.now() - 1000} WHERE phone='${p3}'`);
  const exp = await req('/api/auth/verify-otp', { method: 'POST', body: { phone: p3, code: c3 } });
  check('رمز منتهي الصلاحية (بعد 5 دقائق) يُرفض', exp.status === 400, `${exp.status} ${JSON.stringify(exp.data)}`);

  const b4 = logLen();
  const unk = await req('/api/auth/request-otp', { method: 'POST', body: { phone: '51234567' } });
  await sleep(300);
  check('رقم غير مسجّل: نفس الرد ولا يُرسل رمز', unk.status === 200 && !readFileSync(LOG, 'utf8').slice(b4).includes('51234567'));
  const bad = await req('/api/auth/request-otp', { method: 'POST', body: { phone: '123' } });
  check('رقم غير صالح → 400', bad.status === 400);
  const code2 = await req('/api/auth/verify-otp', { method: 'POST', body: { phone: '90000002', code: '12' } });
  check('رمز ليس 6 أرقام → 400', code2.status === 400);
}

/* ═════ 3. الجلسات و CSRF ═════ */
{
  check('بدون كوكي → 401', (await req('/api/me')).status === 401);
  check('كوكي مزوّر → 401', (await req('/api/me', { cookie: 'sid=' + 'a'.repeat(64) })).status === 401);
  const x = await req('/api/admin/classes', { method: 'POST', cookie: S.admin, origin: 'https://evil.example', body: { grade: 7, section: 'Z' } });
  check('طلب كتابة من أصل خارجي (Origin مختلف) → 403', x.status === 403, x.status);
  const y = await req('/api/admin/classes', { method: 'POST', cookie: S.admin, origin: null, body: { grade: 7, section: 'Z' } });
  check('طلب كتابة بلا Origin → 403', y.status === 403, y.status);
}

/* ═════ 4. ولي الأمر: أبناؤه فقط ═════ */
{
  // ولي الأمر 1 مربوط بالطالبين 1 (صف A) و 9 (صف B)
  const me = await req('/api/me', { cookie: S.guardian });
  check('ولي الأمر 1 يرى ابنيه فقط [1,9]', ids(me.data.children) === '1,9', ids(me.data.children));
  const own = await req('/api/students/1', { cookie: S.guardian });
  check('ولي الأمر يفتح بيانات ابنه /students/1', own.status === 200 && own.data.student.id === 1);
  let leaked = [];
  for (let id = 1; id <= 20; id++) {
    if (id === 1 || id === 9) continue;
    const r = await req(`/api/students/${id}`, { cookie: S.guardian });
    if (r.status !== 403) leaked.push(`${id}:${r.status}`);
  }
  check('تغيير الرقم في الرابط /students/2..20 (غير أبنائه) → 403 لكل واحد', leaked.length === 0, leaked.join(' '));
  const list = await req('/api/students', { cookie: S.guardian });
  check('قائمة /students لولي الأمر = أبناؤه فقط', ids(list.data.students) === '1,9', ids(list.data.students));
  for (const bad of ['0', '-1', 'abc', '1.5', '9999999999999']) {
    const r = await req(`/api/students/${bad}`, { cookie: S.guardian });
    if (r.status !== 400 && r.status !== 403) leaked.push(`${bad}:${r.status}`);
  }
  check('معرّفات مشوّهة (0, -1, abc, …) لا تكشف شيئاً', leaked.length === 0, leaked.join(' '));

  // ولي الأمر 5 ابنه في صف A فقط
  const g5 = await req('/api/subjects', { cookie: S.guardian5 });
  check('ولي الأمر 5 يرى مواد صف ابنه فقط [1,2]', ids(g5.data.subjects) === '1,2', ids(g5.data.subjects));
  check('ولي الأمر 5 لا يفتح مادة صف آخر /subjects/3 → 403', (await req('/api/subjects/3', { cookie: S.guardian5 })).status === 403);
  check('ولي الأمر 5 لا يفتح درساً من صف آخر /lessons/4 → 403', (await req('/api/lessons/4', { cookie: S.guardian5 })).status === 403);
  check('ولي الأمر 5 لا يفتح ابن ولي الأمر 1 /students/9 → 403', (await req('/api/students/9', { cookie: S.guardian5 })).status === 403);
  check('ولي الأمر 5 يفتح درساً من صف ابنه /lessons/1', (await req('/api/lessons/1', { cookie: S.guardian5 })).status === 200);
  check('ولي الأمر لا يدخل لوحة الإدارة → 403', (await req('/api/admin/users', { cookie: S.guardian })).status === 403);
  const w = await req('/api/subjects/1/lessons', { method: 'POST', cookie: S.guardian, body: { title: 'x' } });
  check('ولي الأمر لا ينشئ درساً → 403', w.status === 403);
}

/* ═════ 5. الطالب: مواد صفه فقط ═════ */
{
  const s = await req('/api/subjects', { cookie: S.student });
  check('الطالب (صف A) يرى مواد صفه فقط [1,2]', ids(s.data.subjects) === '1,2', ids(s.data.subjects));
  const sb = await req('/api/subjects', { cookie: S.studentB });
  check('الطالب (صف B) يرى مواد صفه فقط [3,4]', ids(sb.data.subjects) === '3,4', ids(sb.data.subjects));
  check('الطالب لا يفتح مادة صف آخر /subjects/3 → 403', (await req('/api/subjects/3', { cookie: S.student })).status === 403);
  check('الطالب لا يفتح درساً من صف آخر /lessons/5 → 403', (await req('/api/lessons/5', { cookie: S.student })).status === 403);
  check('الطالب لا يفتح سجل طالب آخر /students/2 → 403', (await req('/api/students/2', { cookie: S.student })).status === 403);
  check('الطالب يفتح سجله /students/1', (await req('/api/students/1', { cookie: S.student })).status === 200);
  const w = await req('/api/lessons/1', { method: 'PUT', cookie: S.student, body: { title: 'hack' } });
  check('الطالب لا يعدّل درساً → 403', w.status === 403);
}

/* ═════ 6. المعلم: مواده فقط + الدروس والمرفقات ═════ */
let pdfUrl, lessonId, attId;
{
  const t1 = await req('/api/subjects', { cookie: S.teacher });
  check('المعلم 1 يرى مواده فقط [1,3]', ids(t1.data.subjects) === '1,3', ids(t1.data.subjects));
  const t2 = await req('/api/subjects', { cookie: S.teacher2 });
  check('المعلم 2 يرى مادته فقط [2]', ids(t2.data.subjects) === '2', ids(t2.data.subjects));
  check('المعلم 2 لا يفتح مادة ليست له /subjects/1 → 403', (await req('/api/subjects/1', { cookie: S.teacher2 })).status === 403);
  const no = await req('/api/subjects/1/lessons', { method: 'POST', cookie: S.teacher2, body: { title: 'x' } });
  check('المعلم 2 لا ينشئ درساً في مادة غيره → 403', no.status === 403);
  const ed = await req('/api/lessons/1', { method: 'PUT', cookie: S.teacher2, body: { title: 'x' } });
  check('المعلم 2 لا يعدّل درس غيره → 403', ed.status === 403);
  check('المعلم لا يدخل لوحة الإدارة → 403', (await req('/api/admin/users', { cookie: S.teacher })).status === 403);
  const st = await req('/api/students', { cookie: S.teacher2 });
  check('المعلم 2 يرى طلبة صف A فقط (7)', st.data.students.length === 7 && st.data.students.every((x) => x.class_id === 1), st.data.students.length);

  const c = await req('/api/subjects/2/lessons', { method: 'POST', cookie: S.teacher2, body: { title: 'درس اختبار', body: 'نص <script>alert(1)</script>', youtube: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10' } });
  lessonId = c.data.id;
  check('المعلم 2 ينشئ درساً في مادته (مع رابط يوتيوب)', c.status === 201 && lessonId > 0, JSON.stringify(c.data));
  const l = await req(`/api/lessons/${lessonId}`, { cookie: S.teacher2 });
  check('يُستخرج معرّف يوتيوب من الرابط', l.data.lesson?.youtube_id === 'dQw4w9WgXcQ', JSON.stringify(l.data.lesson));
  const badYt = await req('/api/subjects/2/lessons', { method: 'POST', cookie: S.teacher2, body: { title: 'x', youtube: 'https://evil.com/watch?v=dQw4w9WgXcQ' } });
  check('رابط يوتيوب من دومين آخر يُرفض → 400', badYt.status === 400);
  const noTitle = await req('/api/subjects/2/lessons', { method: 'POST', cookie: S.teacher2, body: { title: '  ' } });
  check('درس بلا عنوان يُرفض → 400', noTitle.status === 400);

  const pdf = new Blob(['%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'], { type: 'application/pdf' });
  const fd = new FormData(); fd.append('file', pdf, 'ورقة عمل.pdf');
  const up = await req(`/api/lessons/${lessonId}/attachments`, { method: 'POST', cookie: S.teacher2, form: fd });
  attId = up.data.id;
  check('رفع PDF إلى R2', up.status === 201 && up.data.mime === 'application/pdf', JSON.stringify(up.data));
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const fd2 = new FormData(); fd2.append('file', new Blob([png], { type: 'image/png' }), 'صورة.png');
  check('رفع صورة PNG', (await req(`/api/lessons/${lessonId}/attachments`, { method: 'POST', cookie: S.teacher2, form: fd2 })).status === 201);
  const fake = new FormData(); fake.append('file', new Blob(['<html><script>alert(1)</script>'], { type: 'application/pdf' }), 'x.pdf');
  const fk = await req(`/api/lessons/${lessonId}/attachments`, { method: 'POST', cookie: S.teacher2, form: fake });
  check('ملف HTML متنكر بامتداد PDF يُرفض → 415', fk.status === 415, fk.status);
  const other = new FormData(); other.append('file', pdf, 'a.pdf');
  check('المعلم 1 لا يرفع مرفقاً لدرس المعلم 2 → 403', (await req(`/api/lessons/${lessonId}/attachments`, { method: 'POST', cookie: S.teacher, form: other })).status === 403);

  // الترتيب
  const sub = await req('/api/subjects/2', { cookie: S.teacher2 });
  const order = sub.data.lessons.map((x) => x.id).reverse();
  const ro = await req('/api/subjects/2/lessons/order', { method: 'PUT', cookie: S.teacher2, body: { ids: order } });
  const sub2 = await req('/api/subjects/2', { cookie: S.teacher2 });
  check('إعادة ترتيب الدروس', ro.status === 200 && sub2.data.lessons.map((x) => x.id).join() === order.join(), JSON.stringify(sub2.data.lessons.map((x) => x.id)));
  const ro2 = await req('/api/subjects/2/lessons/order', { method: 'PUT', cookie: S.teacher2, body: { ids: [...order, 1] } });
  check('ترتيب يحوي درساً من مادة أخرى يُرفض → 400', ro2.status === 400);

  // الروابط الموقّعة
  const ls = await req(`/api/lessons/${lessonId}`, { cookie: S.student });
  const att = ls.data.attachments?.find((a) => a.mime === 'application/pdf');
  pdfUrl = att?.url;
  check('الطالب (صف A) يرى الدرس ومرفقاته برابط موقّع', ls.status === 200 && /^\/files\/\d+\?exp=\d+&sig=[0-9a-f]{64}$/.test(pdfUrl || ''), JSON.stringify(ls.data.attachments));
  const ttl = att.expires - Math.floor(Date.now() / 1000);
  check(`صلاحية الرابط ≤ 10 دقائق (${ttl} ثانية)`, ttl > 590 && ttl <= 600);
  const f = await req(pdfUrl, { raw: true });
  check('الرابط الموقّع يفتح الملف (بدون كوكي)', f.status === 200 && f.headers.get('content-type') === 'application/pdf' && new TextDecoder().decode(f.data).startsWith('%PDF'));
  check('ترويسة nosniff على الملف', f.headers.get('x-content-type-options') === 'nosniff');
  const tampered = pdfUrl.replace(/sig=(.)/, (m, ch) => `sig=${ch === 'a' ? 'b' : 'a'}`);
  check('توقيع معدّل → 403', (await req(tampered)).status === 403);
  const otherId = pdfUrl.replace(/\/files\/(\d+)/, (m, n) => `/files/${Number(n) + 1}`);
  check('نفس التوقيع لملف آخر → 403', (await req(otherId)).status === 403);
  const past = Math.floor(Date.now() / 1000) - 1;
  const sigPast = createHmac('sha256', SECRET).update(`file:${att.id}:${past}`).digest('hex');
  check('رابط موقّع منتهي الصلاحية → 403', (await req(`/files/${att.id}?exp=${past}&sig=${sigPast}`)).status === 403);
  const far = Math.floor(Date.now() / 1000) + 86400;
  const sigFar = createHmac('sha256', SECRET).update(`file:${att.id}:${far}`).digest('hex');
  check('رابط بصلاحية أطول من 10 دقائق يُرفض حتى لو كان التوقيع صحيحاً', (await req(`/files/${att.id}?exp=${far}&sig=${sigFar}`)).status === 403);
  check('/files بدون توقيع → 403', (await req(`/files/${att.id}`)).status === 403);
  const g5 = await req(`/api/lessons/${lessonId}`, { cookie: S.studentB });
  check('طالب صف B لا يحصل على رابط مرفق درس صف A → 403', g5.status === 403);

  // التعديل والحذف
  const up2 = await req(`/api/lessons/${lessonId}`, { method: 'PUT', cookie: S.teacher2, body: { title: 'درس اختبار (معدّل)', body: 'نص', youtube: '' } });
  check('المعلم يعدّل درسه', up2.status === 200);
  const da = await req(`/api/attachments/${attId}`, { method: 'DELETE', cookie: S.teacher2 });
  check('حذف مرفق', da.status === 200);
  check('رابط مرفق محذوف لم يعد يعمل', (await req(pdfUrl)).status === 404);
}

/* ═════ 7. الإدارة والأخصائي ═════ */
{
  check('الإدارة تقرأ لوحة الإدارة', (await req('/api/admin/users', { cookie: S.management })).status === 200);
  const w = await req('/api/admin/classes', { method: 'POST', cookie: S.management, body: { grade: 6, section: 'A' } });
  check('الإدارة لا تكتب في لوحة الإدارة → 403', w.status === 403);
  check('الأخصائي لا يدخل لوحة الإدارة → 403', (await req('/api/admin/users', { cookie: S.specialist })).status === 403);
  const sp = await req('/api/subjects', { cookie: S.specialist });
  check('الأخصائي يقرأ كل المواد (4)', sp.data.subjects?.length === 4);
  check('الأخصائي لا يعدّل درساً → 403', (await req('/api/lessons/1', { method: 'PUT', cookie: S.specialist, body: { title: 'x' } })).status === 403);
}

/* ═════ 8. لوحة المدير + سجل التدقيق ═════ */
{
  const a = S.admin;
  const cl = await req('/api/admin/classes', { method: 'POST', cookie: a, body: { grade: 6, section: 'a', name: 'السادس - A' } });
  check('المدير ينشئ صفاً', cl.status === 201);
  const dup = await req('/api/admin/classes', { method: 'POST', cookie: a, body: { grade: 6, section: 'A' } });
  check('صف مكرر → 409', dup.status === 409);
  const t = await req('/api/admin/users', { method: 'POST', cookie: a, body: { name: 'أ. معلم جديد', phone: '60000009', role: 'teacher' } });
  check('المدير ينشئ معلماً', t.status === 201);
  const dupP = await req('/api/admin/users', { method: 'POST', cookie: a, body: { name: 'x', phone: '60000009', role: 'teacher' } });
  check('رقم جوال مكرر → 409', dupP.status === 409);
  const sb = await req('/api/admin/subjects', { method: 'POST', cookie: a, body: { name: 'الإنجليزي', class_id: cl.data.id, teacher_id: t.data.id } });
  check('المدير ينشئ مادة ويسند معلماً', sb.status === 201);
  const badT = await req('/api/admin/subjects', { method: 'POST', cookie: a, body: { name: 'فن', class_id: cl.data.id, teacher_id: 30 } });
  check('إسناد مادة لمستخدم ليس معلماً → 400', badT.status === 400);
  const st = await req('/api/admin/users', { method: 'POST', cookie: a, body: { name: 'طالب جديد', phone: '90000099', role: 'student', class_id: cl.data.id } });
  check('المدير ينشئ طالباً بحساب', st.status === 201);
  const g = await req('/api/admin/users', { method: 'POST', cookie: a, body: { name: 'ولي أمر جديد', phone: '65000099', role: 'guardian' } });
  check('المدير ينشئ ولي أمر', g.status === 201);
  const stRec = (await req('/api/admin/students', { cookie: a })).data.students.find((x) => x.name === 'طالب جديد');
  const ln = await req('/api/admin/links', { method: 'POST', cookie: a, body: { guardian_user_id: g.data.id, student_id: stRec.id, relation: 'أب' } });
  check('المدير يربط ولي الأمر بالطالب', ln.status === 201);
  const upU = await req(`/api/admin/users/${t.data.id}`, { method: 'PUT', cookie: a, body: { name: 'أ. معلم معدّل', phone: '60000009', active: true } });
  check('المدير يعدّل مستخدماً', upU.status === 200);
  const role = await req(`/api/admin/users/${t.data.id}`, { method: 'PUT', cookie: a, body: { name: 'x', phone: '60000009', role: 'admin' } });
  check('تغيير الدور بالتعديل مرفوض (منع تصعيد الصلاحيات)', role.status === 400);
  const delSelf = await req('/api/admin/users/1', { method: 'DELETE', cookie: a });
  check('المدير لا يحذف نفسه', delSelf.status === 400);
  const unl = await req(`/api/admin/links/${g.data.id}/${stRec.id}`, { method: 'DELETE', cookie: a });
  check('فك الربط', unl.status === 200);

  // تعطيل حساب يُنهي جلساته فوراً
  const tlog = await login('60000003');
  await req('/api/admin/users/6', { method: 'PUT', cookie: a, body: { name: 'أ. يوسف الكندري', phone: '60000003', active: '0' } });
  check('تعطيل الحساب يُنهي جلسته فوراً', (await req('/api/me', { cookie: tlog.cookie })).status === 401);
  await req('/api/admin/users/6', { method: 'PUT', cookie: a, body: { name: 'أ. يوسف الكندري', phone: '60000003', active: true } });

  const au = await req('/api/admin/audit?limit=500', { cookie: a });
  const has = (action, entity) => au.data.entries.some((e) => e.action === action && e.entity === entity);
  check('سجل التدقيق: إنشاء/تعديل/حذف درس', has('create', 'lesson') && has('update', 'lesson') && has('update', 'lesson_order'));
  check('سجل التدقيق: إنشاء وحذف مرفق', has('create', 'attachment') && has('delete', 'attachment'));
  check('سجل التدقيق: صف، مادة، مستخدم، ربط', has('create', 'class') && has('create', 'subject') && has('create', 'user') && has('update', 'user') && has('create', 'guardian_link') && has('delete', 'guardian_link'));
  check('سجل التدقيق: الدخول', has('login', 'session'));
  const upd = au.data.entries.find((e) => e.action === 'update' && e.entity === 'lesson');
  check('سجل التدقيق يحفظ القيمة قبل وبعد', upd && JSON.parse(upd.before_json).title === 'درس اختبار' && JSON.parse(upd.after_json).title === 'درس اختبار (معدّل)');
  const csv = await req('/api/admin/audit.csv', { cookie: a });
  check('تصدير CSV يحتوي سطر "تم تطوير التطبيق بواسطة بدر المسلم"', csv.status === 200 && csv.data.trim().endsWith('تم تطوير التطبيق بواسطة بدر المسلم'));
  check('الإدارة لا تحذف درساً → 403', (await req('/api/lessons/1', { method: 'DELETE', cookie: S.management })).status === 403);

  const dl = await req(`/api/lessons/${lessonId}`, { method: 'DELETE', cookie: S.teacher2 });
  const au2 = await req('/api/admin/audit?limit=5', { cookie: a });
  check('حذف درس يُسجَّل في التدقيق', dl.status === 200 && au2.data.entries.some((e) => e.action === 'delete' && e.entity === 'lesson' && e.entity_id === String(lessonId)));
}

/* ═════ 9. الخروج ═════ */
{
  const lo = await req('/api/auth/logout', { method: 'POST', cookie: S.guardian });
  check('الخروج يمسح الجلسة من الخادم', lo.status === 200 && (await req('/api/me', { cookie: S.guardian })).status === 401);
}

console.log(results.join('\n'));
console.log(`\n${pass} نجح، ${failN} فشل`);
process.exit(failN ? 1 : 0);
