// منصة سلطان التعليمية — الواجهة (بدون إطار)
// كل الصلاحيات تُفحص في الخادم؛ الواجهة تعرض فقط ما يعيده.

const $app = document.getElementById('app');
const $logout = document.getElementById('logout');
let me = null;

/* ───── أدوات ───── */
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const raw = (s) => new Raw(s);
/** قالب يهرّب كل القيم تلقائياً — لا يدخل نص من المستخدم إلى الصفحة كـ HTML أبداً */
function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) {
      const v = vals[i];
      out += Array.isArray(v) ? v.map((x) => (x instanceof Raw ? x.s : esc(x))).join('') : v instanceof Raw ? v.s : esc(v);
    }
  });
  return raw(out);
}
const render = (r) => { $app.innerHTML = String(r); window.scrollTo(0, 0); };

const ROLE_AR = { admin: 'مدير النظام', management: 'الإدارة', teacher: 'معلم', specialist: 'أخصائي', student: 'طالب', guardian: 'ولي أمر' };

let toastTimer;
function toast(msg, bad = false) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = bad ? 'bad' : ''; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3200);
}

class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function api(path, { method = 'GET', body, form } = {}) {
  const opt = { method, headers: {}, credentials: 'same-origin' };
  if (form) opt.body = form;
  else if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch('/api' + path, opt);
  const data = r.headers.get('content-type')?.includes('json') ? await r.json() : {};
  if (r.status === 401 && !path.startsWith('/auth')) { me = null; location.hash = '#/login'; throw new ApiError(401, data.error); }
  if (!r.ok) throw new ApiError(r.status, data.error || 'حدث خطأ');
  return data;
}

const fmtDate = (ms) => new Date(ms).toLocaleString('ar-KW', { dateStyle: 'medium', timeStyle: 'short' });
const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' م.ب' : Math.ceil(b / 1024) + ' ك.ب');
const formData = (form) => Object.fromEntries(new FormData(form).entries());

/** يربط نموذجاً بدالة؛ يعرض الخطأ تحته ويعطّل الزر أثناء الإرسال */
function onSubmit(sel, fn) {
  const f = $app.querySelector(sel);
  if (!f) return;
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = f.querySelector('button[type=submit]');
    const err = f.querySelector('.err');
    if (err) err.textContent = '';
    if (btn) btn.disabled = true;
    try { await fn(formData(f), f); }
    catch (ex) { if (err) err.textContent = ex.message; else toast(ex.message, true); }
    finally { if (btn) btn.disabled = false; }
  });
}
function onClick(sel, fn) {
  $app.querySelectorAll(sel).forEach((el) => el.addEventListener('click', async (e) => {
    e.preventDefault();
    try { await fn(el.dataset, el); } catch (ex) { toast(ex.message, true); }
  }));
}

/* ───── تسجيل الدخول ───── */
function viewLogin() {
  $logout.hidden = true;
  render(html`
    <section class="login card">
      <img class="logo" src="icons/logo.png" alt="">
      <h1 class="center">تسجيل الدخول</h1>
      <form id="f-phone">
        <label for="phone">رقم الجوال</label>
        <input id="phone" name="phone" inputmode="numeric" autocomplete="tel" placeholder="5xxxxxxx" maxlength="15" required>
        <button class="btn-block" type="submit">أرسل رمز الدخول</button>
        <p class="err"></p>
      </form>
      <form id="f-code" hidden>
        <p class="muted small" id="sent-msg"></p>
        <label for="code">رمز الدخول (6 أرقام)</label>
        <input id="code" name="code" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>
        <p class="muted small">ينتهي الرمز خلال <b id="ttl">5:00</b></p>
        <button class="btn-block" type="submit">دخول</button>
        <div class="row" style="margin-top:8px">
          <button type="button" class="link auto" id="resend" disabled>إعادة الإرسال</button>
          <button type="button" class="link auto" id="change">تغيير الرقم</button>
        </div>
        <p class="err"></p>
      </form>
    </section>`);
  let phone = '';
  let timer;
  const fPhone = $app.querySelector('#f-phone');
  const fCode = $app.querySelector('#f-code');
  const startTimers = (ttl) => {
    clearInterval(timer);
    const end = Date.now() + ttl * 1000;
    const resendAt = Date.now() + 60_000;
    const tick = () => {
      if (!document.body.contains(fCode)) return clearInterval(timer);
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      $app.querySelector('#ttl').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      $app.querySelector('#resend').disabled = Date.now() < resendAt;
    };
    tick(); timer = setInterval(tick, 1000);
  };
  const send = async () => {
    const r = await api('/auth/request-otp', { method: 'POST', body: { phone } });
    fPhone.hidden = true; fCode.hidden = false;
    $app.querySelector('#sent-msg').textContent = r.message;
    $app.querySelector('#code').focus();
    startTimers(r.ttl);
  };
  onSubmit('#f-phone', async (d) => { phone = d.phone; await send(); });
  onSubmit('#f-code', async (d) => {
    await api('/auth/verify-otp', { method: 'POST', body: { phone, code: d.code } });
    clearInterval(timer);
    me = null;
    location.hash = '#/';
  });
  $app.querySelector('#resend').addEventListener('click', () => send().catch((e) => (fCode.querySelector('.err').textContent = e.message)));
  $app.querySelector('#change').addEventListener('click', () => { fCode.hidden = true; fPhone.hidden = false; clearInterval(timer); });
}

/* ───── الصفحة الرئيسية حسب الدور ───── */
const subjectItem = (s) => html`
  <li><a class="item" href="#/subject/${s.id}">
    <span class="grow"><span class="t">${s.name}</span><span class="s">${s.class_name}${s.teacher_name ? ' · ' + s.teacher_name : ''}</span></span>
    <span class="badge">${s.lesson_count} درس</span><span class="chev"></span></a></li>`;

async function viewHome() {
  if (me.role === 'admin') return (location.hash = '#/admin/users');
  const hello = html`<h1>أهلاً ${me.name}</h1><p class="muted small">${ROLE_AR[me.role]}${me.student ? ' · ' + me.student.class_name : ''}</p>`;
  if (me.role === 'guardian') {
    return render(html`${hello}<h2>أبنائي</h2>
      ${me.children.length ? html`<ul class="list">${me.children.map((s) => html`
        <li><a class="item" href="#/child/${s.id}"><span class="grow"><span class="t">${s.name}</span><span class="s">${s.class_name || '—'}</span></span><span class="chev"></span></a></li>`)}</ul>`
        : html`<p class="muted">لم يُربط أي طالب بحسابك بعد. تواصل مع إدارة المدرسة.</p>`}`);
  }
  const { subjects } = await api('/subjects');
  const extra = ['teacher', 'management', 'specialist'].includes(me.role)
    ? html`<a class="btn btn-ghost btn-block" href="#/students">الطلبة</a>` : '';
  const title = me.role === 'teacher' ? 'موادي' : me.role === 'student' ? 'مواد صفي' : 'كل المواد';
  render(html`${hello}${me.role === 'management' ? html`<a class="btn btn-ghost btn-block" href="#/admin/users">لوحة الإدارة (قراءة فقط)</a>` : ''}
    <h2>${title}</h2>
    ${subjects.length ? html`<ul class="list">${subjects.map(subjectItem)}</ul>` : html`<p class="muted">لا توجد مواد.</p>`}${extra}`);
}

async function viewChild(id) {
  const { student, subjects } = await api(`/students/${id}`);
  render(html`<p class="crumb"><a href="#/">‹ أبنائي</a></p>
    <h1>${student.name}</h1><p class="muted small">${student.class_name || ''}</p>
    <h2>المواد</h2>
    ${subjects.length ? html`<ul class="list">${subjects.map(subjectItem)}</ul>` : html`<p class="muted">لا توجد مواد لهذا الصف بعد.</p>`}`);
}

async function viewStudents() {
  const { students } = await api('/students');
  render(html`<p class="crumb"><a href="#/">‹ الرئيسية</a></p><h1>الطلبة</h1>
    <ul class="list">${students.map((s) => html`<li class="item"><span class="grow"><span class="t">${s.name}</span><span class="s">${s.class_name || '—'}</span></span></li>`)}</ul>`);
}

/* ───── المادة والدروس ───── */
async function viewSubject(id) {
  const { subject, lessons, can_edit } = await api(`/subjects/${id}`);
  const back = me.role === 'guardian' ? html`<a href="#/" data-back>‹ رجوع</a>` : html`<a href="#/">‹ المواد</a>`;
  render(html`<p class="crumb">${back}</p>
    <h1>${subject.name}</h1><p class="muted small">${subject.class_name}${subject.teacher_name ? ' · ' + subject.teacher_name : ''}</p>
    ${can_edit ? html`<a class="btn btn-block" href="#/subject/${id}/new">+ درس جديد</a>` : ''}
    <h2>الدروس</h2>
    ${lessons.length ? html`<ul class="list" id="lessons">${lessons.map((l, i) => html`
      <li class="item" data-id="${l.id}">
        <a class="grow" href="#/lesson/${l.id}" style="text-decoration:none;color:inherit">
          <span class="t">${i + 1}. ${l.title}</span>
          <span class="s">${l.has_video ? '🎬 فيديو · ' : ''}${l.attachment_count ? `📎 ${l.attachment_count} مرفق · ` : ''}${fmtDate(l.updated_at)}</span>
        </a>
        ${can_edit ? html`<span class="row auto" style="flex-wrap:nowrap">
          <button class="btn-ghost btn-sm" data-move="-1" data-id="${l.id}" aria-label="أعلى" ${i === 0 ? raw('disabled') : ''}>▲</button>
          <button class="btn-ghost btn-sm" data-move="1" data-id="${l.id}" aria-label="أسفل" ${i === lessons.length - 1 ? raw('disabled') : ''}>▼</button>
        </span>` : html`<span class="chev"></span>`}
      </li>`)}</ul>` : html`<p class="muted">لا توجد دروس بعد.</p>`}`);
  onClick('[data-back]', () => (history.length > 1 ? history.back() : (location.hash = '#/')));
  if (can_edit) {
    onClick('[data-move]', async (d) => {
      const ids = lessons.map((l) => l.id);
      const i = ids.indexOf(Number(d.id));
      const j = i + Number(d.move);
      [ids[i], ids[j]] = [ids[j], ids[i]];
      await api(`/subjects/${id}/lessons/order`, { method: 'PUT', body: { ids } });
      toast('تم تحديث الترتيب');
      viewSubject(id);
    });
  }
}

let refreshTimer;
async function viewLesson(id) {
  const { lesson, attachments, can_edit } = await api(`/lessons/${id}`);
  render(html`<p class="crumb"><a href="#/subject/${lesson.subject_id}">‹ ${lesson.subject_name}</a></p>
    <article>
      <h1>${lesson.title}</h1>
      ${can_edit ? html`<a class="btn btn-ghost btn-sm" href="#/lesson/${id}/edit">تعديل الدرس</a>` : ''}
      ${lesson.youtube_id ? html`<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(lesson.youtube_id)}" title="فيديو الدرس"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}
      ${lesson.body ? html`<div class="card lesson-body">${lesson.body}</div>` : ''}
      ${attachments.length ? html`<h2>المرفقات</h2>${attachments.map((a) => a.mime.startsWith('image/')
        ? html`<figure style="margin:0 0 10px"><img class="att-img" src="${a.url}" alt="${a.filename}" loading="lazy"><figcaption class="small muted">${a.filename}</figcaption></figure>`
        : html`<a class="item" href="${a.url}" target="_blank" rel="noopener"><span class="grow"><span class="t">📄 ${a.filename}</span><span class="s">${fmtSize(a.size)} · يفتح في نافذة جديدة</span></span></a>`)}
        <p class="muted small">روابط المرفقات مؤقتة (10 دقائق) وتتجدد تلقائياً ما دامت الصفحة مفتوحة.</p>` : ''}
    </article>`);
  // تجديد الروابط الموقّعة قبل انتهائها
  clearTimeout(refreshTimer);
  if (attachments.length) refreshTimer = setTimeout(() => { if (location.hash === `#/lesson/${id}`) viewLesson(id).catch(() => {}); }, 9 * 60 * 1000);
}

async function viewLessonEdit(subjectId, lessonId) {
  let lesson = { title: '', body: '', youtube_id: '' };
  let attachments = [];
  if (lessonId) {
    const r = await api(`/lessons/${lessonId}`);
    if (!r.can_edit) throw new ApiError(403, 'لا تملك صلاحية تعديل هذا الدرس');
    ({ lesson, attachments } = r);
    subjectId = lesson.subject_id;
  }
  render(html`<p class="crumb"><a href="${lessonId ? `#/lesson/${lessonId}` : `#/subject/${subjectId}`}">‹ رجوع</a></p>
    <h1>${lessonId ? 'تعديل الدرس' : 'درس جديد'}</h1>
    <form id="f-lesson" class="card">
      <label for="title">العنوان</label><input id="title" name="title" value="${lesson.title}" maxlength="200" required>
      <label for="body">نص الدرس</label><textarea id="body" name="body" maxlength="50000">${lesson.body}</textarea>
      <label for="youtube">رابط يوتيوب (اختياري)</label>
      <input id="youtube" name="youtube" class="ltr" inputmode="url" placeholder="https://youtu.be/…" value="${lesson.youtube_id ? 'https://youtu.be/' + lesson.youtube_id : ''}">
      <button class="btn-block" type="submit">${lessonId ? 'حفظ التعديلات' : 'إنشاء الدرس'}</button>
      <p class="err"></p>
    </form>
    ${lessonId ? html`
    <section class="card">
      <h2 style="margin-top:0">المرفقات (PDF أو صور، حتى 15 م.ب)</h2>
      <ul class="list">${attachments.map((a) => html`<li class="item"><span class="grow"><span class="t">${a.filename}</span><span class="s">${fmtSize(a.size)}</span></span>
        <button class="btn-danger btn-sm" data-del-att="${a.id}">حذف</button></li>`)}</ul>
      <form id="f-upload">
        <input type="file" name="file" accept="application/pdf,image/png,image/jpeg,image/webp,image/gif" required>
        <button class="btn-block btn-ghost" type="submit">رفع الملف</button>
        <p class="err"></p>
      </form>
    </section>
    <button class="btn-danger btn-block" id="del-lesson">حذف الدرس</button>` : ''}`);

  onSubmit('#f-lesson', async (d) => {
    if (lessonId) {
      await api(`/lessons/${lessonId}`, { method: 'PUT', body: d });
      toast('تم الحفظ');
      location.hash = `#/lesson/${lessonId}`;
    } else {
      const r = await api(`/subjects/${subjectId}/lessons`, { method: 'POST', body: d });
      toast('تم إنشاء الدرس — أضف المرفقات إن وجدت');
      location.hash = `#/lesson/${r.id}/edit`;
    }
  });
  onSubmit('#f-upload', async (_d, f) => {
    await api(`/lessons/${lessonId}/attachments`, { method: 'POST', form: new FormData(f) });
    toast('تم رفع الملف');
    viewLessonEdit(null, lessonId);
  });
  onClick('[data-del-att]', async (d) => {
    if (!confirm('حذف المرفق؟')) return;
    await api(`/attachments/${d.delAtt}`, { method: 'DELETE' });
    viewLessonEdit(null, lessonId);
  });
  onClick('#del-lesson', async () => {
    if (!confirm('حذف الدرس بكل مرفقاته؟ لا يمكن التراجع.')) return;
    await api(`/lessons/${lessonId}`, { method: 'DELETE' });
    toast('تم حذف الدرس');
    location.hash = `#/subject/${subjectId}`;
  });
}

/* ───── لوحة المدير ───── */
const ADMIN_TABS = [['users', 'المستخدمون'], ['students', 'الطلبة'], ['classes', 'الصفوف والشعب'], ['subjects', 'المواد'], ['links', 'ربط أولياء الأمور'], ['audit', 'سجل التدقيق']];
const adminTabs = (cur) => html`<h1>لوحة الإدارة</h1>${me.role !== 'admin' ? html`<p class="muted small">قراءة فقط</p>` : ''}
  <nav class="tabs">${ADMIN_TABS.map(([k, v]) => html`<a href="#/admin/${k}" class="${k === cur ? 'on' : ''}">${v}</a>`)}</nav>`;
const opts = (rows, sel, label = (r) => r.name, empty = '') =>
  raw((empty ? `<option value="">${esc(empty)}</option>` : '') + rows.map((r) => `<option value="${r.id}" ${String(r.id) === String(sel ?? '') ? 'selected' : ''}>${esc(label(r))}</option>`).join(''));
const canWrite = () => me.role === 'admin';

/** نموذج إضافة/تعديل عام: يملأ القيم عند الضغط على «تعديل» */
function crud({ formSel, base, rows, fill, reload }) {
  let editId = null;
  const f = $app.querySelector(formSel);
  if (!f) return;
  const title = f.querySelector('.form-title');
  const cancel = f.querySelector('.cancel');
  const reset = () => { editId = null; f.reset(); title.textContent = 'إضافة'; cancel.hidden = true; };
  cancel?.addEventListener('click', reset);
  onClick('[data-edit]', (d) => {
    const r = rows.find((x) => String(x.id) === d.edit);
    editId = r.id; fill(f, r); title.textContent = 'تعديل'; cancel.hidden = false;
    f.scrollIntoView({ behavior: 'smooth' });
  });
  onClick('[data-del]', async (d) => {
    if (!confirm('تأكيد الحذف؟')) return;
    await api(`${base}/${d.del}`, { method: 'DELETE' });
    toast('تم الحذف'); reload();
  });
  onSubmit(formSel, async (d) => {
    if (editId) await api(`${base}/${editId}`, { method: 'PUT', body: d });
    else await api(base, { method: 'POST', body: d });
    toast('تم الحفظ'); reload();
  });
}
const rowBtns = (id) => (canWrite() ? html`<span class="row auto" style="flex-wrap:nowrap"><button class="btn-ghost btn-sm" data-edit="${id}">تعديل</button><button class="btn-danger btn-sm" data-del="${id}">حذف</button></span>` : '');
const formHead = () => html`<div class="row"><h2 class="form-title" style="margin:0">إضافة</h2><button type="button" class="link auto cancel" hidden>إلغاء</button></div>`;

async function adminUsers() {
  const [{ users }, { classes }] = await Promise.all([api('/admin/users'), api('/admin/classes')]);
  render(html`${adminTabs('users')}
    ${canWrite() ? html`<form id="f-user" class="card">${formHead()}
      <label>الاسم</label><input name="name" required maxlength="120">
      <label>رقم الجوال</label><input name="phone" inputmode="numeric" required maxlength="15">
      <label>الدور</label><select name="role" id="role-sel">${raw(Object.entries(ROLE_AR).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''))}</select>
      <div id="class-wrap" hidden><label>الصف (للطالب)</label><select name="class_id">${opts(classes, null, (c) => c.name, 'اختر الصف')}</select></div>
      <label class="row" style="font-weight:400"><input type="checkbox" name="active" value="1" checked class="auto" style="width:auto"> الحساب مفعّل</label>
      <button class="btn-block" type="submit">حفظ</button><p class="err"></p></form>` : ''}
    <h2>المستخدمون (${users.length})</h2>
    <select id="role-filter" aria-label="تصفية حسب الدور"><option value="">كل الأدوار</option>${raw(Object.entries(ROLE_AR).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''))}</select>
    <ul class="list" style="margin-top:8px">${users.map((u) => html`<li class="item" data-role="${u.role}"><span class="grow"><span class="t">${u.name}${u.active ? '' : ' (معطّل)'}</span>
      <span class="s ltr">${u.phone}</span><span class="s">${ROLE_AR[u.role]}${u.class_name ? ' · ' + u.class_name : ''}</span></span>${rowBtns(u.id)}</li>`)}</ul>`);
  $app.querySelector('#role-filter').addEventListener('change', (e) => {
    $app.querySelectorAll('li[data-role]').forEach((li) => (li.hidden = !!e.target.value && li.dataset.role !== e.target.value));
  });
  const roleSel = $app.querySelector('#role-sel');
  const syncRole = () => { $app.querySelector('#class-wrap').hidden = roleSel.value !== 'student'; };
  roleSel?.addEventListener('change', syncRole);
  crud({
    formSel: '#f-user', base: '/admin/users', rows: users, reload: adminUsers,
    fill: (f, u) => { f.name.value = u.name; f.phone.value = u.phone; f.role.value = u.role; f.class_id.value = u.class_id ?? ''; f.active.checked = !!u.active; syncRole(); },
  });
  // الخادم يتوقع active صريحاً
  $app.querySelector('#f-user')?.addEventListener('formdata', (e) => e.formData.set('active', e.target.active.checked ? '1' : '0'));
}

async function adminStudents() {
  const [{ students }, { classes }] = await Promise.all([api('/admin/students'), api('/admin/classes')]);
  render(html`${adminTabs('students')}
    ${canWrite() ? html`<form id="f-st" class="card">${formHead()}
      <label>اسم الطالب</label><input name="name" required maxlength="120">
      <label>الصف والشعبة</label><select name="class_id" required>${opts(classes, null, (c) => c.name, 'اختر الصف')}</select>
      <label>جوال الطالب للدخول (اختياري، عند الإضافة فقط)</label><input name="phone" inputmode="numeric" maxlength="15">
      <button class="btn-block" type="submit">حفظ</button><p class="err"></p></form>` : ''}
    <h2>الطلبة (${students.length})</h2>
    <ul class="list">${students.map((s) => html`<li class="item"><span class="grow"><span class="t">${s.name}</span>
      <span class="s">${s.class_name || '—'}${s.phone ? ' · ' : ''}<span class="ltr">${s.phone || ''}</span></span>
      <span class="s">ولي الأمر: ${s.guardians || '—'}</span></span>${rowBtns(s.id)}</li>`)}</ul>`);
  crud({ formSel: '#f-st', base: '/admin/students', rows: students, reload: adminStudents,
    fill: (f, s) => { f.name.value = s.name; f.class_id.value = s.class_id ?? ''; f.phone.value = ''; } });
}

async function adminClasses() {
  const { classes } = await api('/admin/classes');
  render(html`${adminTabs('classes')}
    ${canWrite() ? html`<form id="f-cl" class="card">${formHead()}
      <div class="row"><div><label>المرحلة</label><input name="grade" type="number" min="1" max="12" required></div>
      <div><label>الشعبة</label><input name="section" maxlength="10" required placeholder="A"></div></div>
      <label>اسم العرض (اختياري)</label><input name="name" maxlength="60" placeholder="الخامس - A">
      <button class="btn-block" type="submit">حفظ</button><p class="err"></p></form>` : ''}
    <h2>الصفوف (${classes.length})</h2>
    <ul class="list">${classes.map((c) => html`<li class="item"><span class="grow"><span class="t">${c.name}</span>
      <span class="s">المرحلة ${c.grade} · الشعبة ${c.section} · ${c.student_count} طالب</span></span>${rowBtns(c.id)}</li>`)}</ul>`);
  crud({ formSel: '#f-cl', base: '/admin/classes', rows: classes, reload: adminClasses,
    fill: (f, c) => { f.grade.value = c.grade; f.section.value = c.section; f.name.value = c.name; } });
}

async function adminSubjects() {
  const [{ subjects }, { classes }, { users: teachers }] = await Promise.all([api('/admin/subjects'), api('/admin/classes'), api('/admin/users?role=teacher')]);
  render(html`${adminTabs('subjects')}
    ${canWrite() ? html`<form id="f-sb" class="card">${formHead()}
      <label>اسم المادة</label><input name="name" required maxlength="80">
      <label>الصف</label><select name="class_id" required>${opts(classes, null, (c) => c.name, 'اختر الصف')}</select>
      <label>المعلم</label><select name="teacher_id">${opts(teachers, null, (t) => t.name, 'بدون معلم')}</select>
      <button class="btn-block" type="submit">حفظ</button><p class="err"></p></form>` : ''}
    <h2>المواد (${subjects.length})</h2>
    <ul class="list">${subjects.map((s) => html`<li class="item"><span class="grow"><a class="t" href="#/subject/${s.id}">${s.name}</a>
      <span class="s">${s.class_name} · ${s.teacher_name || 'بدون معلم'}</span></span>${rowBtns(s.id)}</li>`)}</ul>`);
  crud({ formSel: '#f-sb', base: '/admin/subjects', rows: subjects, reload: adminSubjects,
    fill: (f, s) => { f.name.value = s.name; f.class_id.value = s.class_id; f.teacher_id.value = s.teacher_id ?? ''; } });
}

async function adminLinks() {
  const [{ links }, { users: guardians }, { students }] = await Promise.all([api('/admin/links'), api('/admin/users?role=guardian'), api('/admin/students')]);
  render(html`${adminTabs('links')}
    ${canWrite() ? html`<form id="f-ln" class="card"><h2 style="margin-top:0">ربط ولي أمر بطالب</h2>
      <label>ولي الأمر</label><select name="guardian_user_id" required>${opts(guardians, null, (g) => `${g.name} — ${g.phone}`, 'اختر ولي الأمر')}</select>
      <label>الطالب</label><select name="student_id" required>${opts(students, null, (s) => `${s.name} — ${s.class_name || ''}`, 'اختر الطالب')}</select>
      <label>صلة القرابة (اختياري)</label><input name="relation" maxlength="30" placeholder="أب / أم">
      <button class="btn-block" type="submit">ربط</button><p class="err"></p></form>` : ''}
    <h2>الروابط (${links.length})</h2>
    <ul class="list">${links.map((l) => html`<li class="item"><span class="grow"><span class="t">${l.guardian_name}${l.relation ? ` (${l.relation})` : ''}</span>
      <span class="s">← ${l.student_name} · ${l.class_name || ''}</span></span>
      ${canWrite() ? html`<button class="btn-danger btn-sm" data-unlink="${l.guardian_user_id}/${l.student_id}">فك الربط</button>` : ''}</li>`)}</ul>`);
  onSubmit('#f-ln', async (d) => { await api('/admin/links', { method: 'POST', body: d }); toast('تم الربط'); adminLinks(); });
  onClick('[data-unlink]', async (d) => {
    if (!confirm('فك الربط؟')) return;
    await api(`/admin/links/${d.unlink}`, { method: 'DELETE' }); toast('تم فك الربط'); adminLinks();
  });
}

const ACTION_AR = { create: 'إنشاء', update: 'تعديل', delete: 'حذف', login: 'دخول', logout: 'خروج' };
async function adminAudit() {
  const { entries } = await api('/admin/audit?limit=200');
  render(html`${adminTabs('audit')}
    <a class="btn btn-ghost btn-block" href="/api/admin/audit.csv" download>تصدير CSV</a>
    <h2>آخر ${entries.length} عملية</h2>
    <ul class="list">${entries.map((e) => html`<li class="item" style="display:block">
      <span class="t">${ACTION_AR[e.action] || e.action} · ${e.entity} ${e.entity_id ? '#' + e.entity_id : ''}</span>
      <span class="s">${e.user_name || '—'} · ${fmtDate(e.created_at)}</span>
      ${e.before_json || e.after_json ? html`<details class="small"><summary>التفاصيل</summary>
        ${e.before_json ? html`<div class="muted">قبل:</div><pre class="ltr scroll-x" style="white-space:pre-wrap">${e.before_json}</pre>` : ''}
        ${e.after_json ? html`<div class="muted">بعد:</div><pre class="ltr scroll-x" style="white-space:pre-wrap">${e.after_json}</pre>` : ''}</details>` : ''}
    </li>`)}</ul>`);
}
const ADMIN_VIEWS = { users: adminUsers, students: adminStudents, classes: adminClasses, subjects: adminSubjects, links: adminLinks, audit: adminAudit };

/* ───── التوجيه ───── */
async function route() {
  clearTimeout(refreshTimer);
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/');
  if (parts[0] === 'login') return viewLogin();
  if (!me) {
    try { me = await api('/me'); } catch { return; }
  }
  $logout.hidden = false;
  try {
    if (!h) return await viewHome();
    const [a, b, c] = parts;
    const id = Number(b);
    if (a === 'subject' && id && c === 'new') return await viewLessonEdit(id, null);
    if (a === 'subject' && id) return await viewSubject(id);
    if (a === 'lesson' && id && c === 'edit') return await viewLessonEdit(null, id);
    if (a === 'lesson' && id) return await viewLesson(id);
    if (a === 'child' && id) return await viewChild(id);
    if (a === 'students') return await viewStudents();
    if (a === 'admin' && ADMIN_VIEWS[b]) return await ADMIN_VIEWS[b]();
    render(html`<p class="muted center">الصفحة غير موجودة. <a href="#/">الرئيسية</a></p>`);
  } catch (e) {
    if (e.status === 401) return;
    render(html`<div class="card center"><p><b>${e.status === 403 ? 'لا تملك صلاحية الوصول' : 'تعذّر الفتح'}</b></p><p class="muted">${e.message}</p><a class="btn" href="#/">الرئيسية</a></div>`);
  }
}

$logout.addEventListener('click', async () => {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  me = null; location.hash = '#/login';
});
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
