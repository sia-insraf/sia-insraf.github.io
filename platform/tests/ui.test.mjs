// اختبار الواجهة في متصفح حقيقي بعرض 380px: الدخول بكل دور عبر النموذج، وأهم الشاشات، ولقطات في tests/out/
// يتطلب: wrangler dev يعمل (npm run dev > tests/dev.log) وقاعدة مبذورة.
import { chromium } from 'playwright';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8787';
const LOG = new URL('./dev.log', import.meta.url);
const OUT = new URL('./out/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const FOOTER = 'تم تطوير التطبيق بواسطة بدر المسلم';
const exe = process.env.CHROMIUM || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

let pass = 0, failN = 0;
const out = [];
const check = (name, cond, extra = '') => { cond ? pass++ : failN++; out.push(`${cond ? '✅' : '❌'} ${name}${!cond && extra ? '  → ' + extra : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function otpFor(phone, from) {
  for (let i = 0; i < 50; i++) {
    const m = [...readFileSync(LOG, 'utf8').slice(from).matchAll(new RegExp(`\\[DEV OTP\\] phone=${phone} code=(\\d{6})`, 'g'))].pop();
    if (m) return m[1];
    await sleep(100);
  }
  throw new Error('no otp for ' + phone);
}

const browser = await chromium.launch({ executablePath: exe });

async function session(label, phone) {
  const ctx = await browser.newContext({ viewport: { width: 380, height: 800 }, locale: 'ar-KW', deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/youtube|ytimg|google|doubleclick/i.test(m.text() + (m.location()?.url || ''))) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/#/login');
  await page.fill('#phone', phone);
  const from = readFileSync(LOG, 'utf8').length;
  await page.click('#f-phone button[type=submit]');
  await page.waitForSelector('#f-code:not([hidden])');
  await page.fill('#code', await otpFor(phone, from));
  await page.click('#f-code button[type=submit]');
  await page.waitForFunction(() => !location.hash.includes('login') && !document.querySelector('#app').textContent.includes('جارٍ'));
  await page.waitForLoadState('networkidle');
  const shot = async (name) => {
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: new URL(`${label}-${name}.png`, OUT).pathname, fullPage: true });
    const footer = await page.locator('footer.credit').innerText();
    check(`[${label}] ${name}: التذييل ظاهر`, footer.trim() === FOOTER);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(`[${label}] ${name}: لا تمرير أفقي على 380px`, !overflow);
  };
  return { ctx, page, errors, shot };
}

/* المدير */
{
  const s = await session('admin', '50000001');
  await s.page.waitForSelector('text=لوحة الإدارة');
  check('[admin] يدخل لوحة الإدارة', s.page.url().includes('#/admin/users'));
  await s.shot('users');
  for (const tab of ['students', 'classes', 'subjects', 'links', 'audit']) {
    await s.page.goto(`${BASE}/#/admin/${tab}`);
    await s.page.waitForSelector('nav.tabs a.on');
    await s.shot(tab);
  }
  // إضافة صف عبر النموذج
  await s.page.goto(`${BASE}/#/admin/classes`);
  await s.page.waitForSelector('#f-cl');
  await s.page.fill('#f-cl [name=grade]', '7');
  await s.page.fill('#f-cl [name=section]', 'B');
  await s.page.click('#f-cl button[type=submit]');
  await s.page.waitForSelector('text=الصف 7 - B');
  check('[admin] إضافة صف من الواجهة', true);
  // ربط ولي أمر بطالب
  await s.page.goto(`${BASE}/#/admin/links`);
  await s.page.waitForSelector('#f-ln');
  await s.page.selectOption('#f-ln [name=guardian_user_id]', { label: 'ولي أمر جديد — 65000099' });
  await s.page.selectOption('#f-ln [name=student_id]', { label: 'طالب جديد — السادس - A' });
  await s.page.click('#f-ln button[type=submit]');
  await s.page.waitForSelector('text=تم الربط');
  check('[admin] ربط ولي أمر بطالب من الواجهة', true);
  check('[admin] لا أخطاء في وحدة التحكم (ومنها CSP)', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();
}

/* المعلم: إنشاء درس + رفع مرفق + ترتيب */
{
  const s = await session('teacher', '60000002');
  await s.page.waitForSelector('text=موادي');
  const subjects = await s.page.locator('a.item .t').allInnerTexts();
  check('[teacher] يرى مادته فقط (اللغة العربية)', subjects.length === 1 && subjects[0] === 'اللغة العربية', subjects.join(','));
  await s.shot('home');
  await s.page.click('a.item');
  await s.page.waitForSelector('text=+ درس جديد');
  await s.page.click('text=+ درس جديد');
  await s.page.fill('#title', 'درس من الواجهة');
  await s.page.fill('#body', 'السطر الأول\nالسطر الثاني <b>ليس عريضاً</b>');
  await s.page.fill('#youtube', 'https://youtu.be/M7lc1UVf-VE');
  await s.page.click('#f-lesson button[type=submit]');
  await s.page.waitForSelector('#f-upload');
  await s.page.setInputFiles('#f-upload input[type=file]', { name: 'ورقة.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
  await s.page.click('#f-upload button[type=submit]');
  await s.page.waitForSelector('text=ورقة.pdf');
  check('[teacher] إنشاء درس ورفع PDF من الواجهة', true);
  await s.shot('edit-lesson');
  await s.page.click('text=‹ رجوع');
  await s.page.waitForSelector('article h1');
  check('[teacher] النص يُعرض كنص لا كـ HTML', (await s.page.locator('.lesson-body b').count()) === 0);
  check('[teacher] فيديو يوتيوب مضمّن', (await s.page.locator('.video iframe').count()) === 1);
  await s.shot('lesson');
  await s.page.click('.crumb a');
  await s.page.waitForSelector('#lessons');
  const before = await s.page.locator('#lessons .t').allInnerTexts();
  await s.page.click('#lessons li:last-child [data-move="-1"]');
  await s.page.waitForSelector('text=تم تحديث الترتيب');
  await s.page.waitForFunction((b) => document.querySelector('#lessons .t')?.textContent !== b, before[0]);
  const after = await s.page.locator('#lessons .t').allInnerTexts();
  check('[teacher] ترتيب الدروس بالأسهم', after.length === before.length && after[before.length - 2].includes('درس من الواجهة'), after.join(' / '));
  await s.shot('subject');
  await s.page.goto(`${BASE}/#/subject/1`);
  await s.page.waitForSelector('text=لا تملك صلاحية الوصول');
  check('[teacher] فتح مادة غيره بتغيير الرابط ← رسالة منع', true);
  check('[teacher] لا أخطاء في وحدة التحكم (عدا 403 المتوقع)', s.errors.filter((e) => !/403/.test(e)).length === 0, s.errors.join(' | '));
  await s.ctx.close();
}

/* الطالب */
{
  const s = await session('student', '90000001');
  await s.page.waitForSelector('text=مواد صفي');
  const subjects = await s.page.locator('a.item .t').allInnerTexts();
  check('[student] يرى مواد صفه فقط', subjects.join(',') === 'الرياضيات,اللغة العربية', subjects.join(','));
  await s.shot('home');
  await s.page.click('text=الرياضيات');
  await s.page.waitForSelector('#lessons');
  check('[student] لا يرى أزرار التعديل', (await s.page.locator('[data-move]').count()) + (await s.page.getByText('+ درس جديد').count()) === 0);
  await s.page.click('text=الكسور العادية');
  await s.page.waitForSelector('article h1');
  await s.shot('lesson');
  await s.page.goto(`${BASE}/#/subject/2`);
  await s.page.waitForSelector('text=درس من الواجهة');
  await s.page.click('text=درس من الواجهة');
  await s.page.waitForSelector('text=ورقة.pdf');
  const href = await s.page.locator('a.item[target=_blank]').getAttribute('href');
  const r = await s.page.request.get(BASE + href);
  check('[student] رابط PDF الموقّع يفتح', r.status() === 200 && r.headers()['content-type'] === 'application/pdf');
  await s.page.goto(`${BASE}/#/subject/3`);
  await s.page.waitForSelector('text=لا تملك صلاحية الوصول');
  check('[student] فتح مادة صف آخر بتغيير الرابط ← رسالة منع', true);
  check('[student] لا أخطاء في وحدة التحكم (عدا 403 المتوقع)', s.errors.filter((e) => !/403/.test(e)).length === 0, s.errors.join(' | '));
  await s.ctx.close();
}

/* ولي الأمر */
{
  const s = await session('guardian', '65000001');
  await s.page.waitForSelector('text=أبنائي');
  const kids = await s.page.locator('a.item .t').allInnerTexts();
  check('[guardian] يرى ابنيه فقط', kids.length === 2, kids.join(','));
  await s.shot('home');
  await s.page.click('a.item >> nth=0');
  await s.page.waitForSelector('text=المواد');
  await s.shot('child');
  await s.page.click('a.item >> nth=0');
  await s.page.waitForSelector('text=الدروس');
  await s.page.click('[data-back]');
  await s.page.waitForSelector('text=المواد');
  check('[guardian] زر الرجوع يعيد لصفحة الابن', s.page.url().includes('#/child/'));
  // تغيير رقم الطالب في الرابط
  for (const id of [2, 3, 8, 10, 14]) {
    await s.page.goto(`${BASE}/#/child/${id}`);
    await s.page.waitForSelector('text=لا تملك صلاحية الوصول');
    const txt = await s.page.locator('#app').innerText();
    check(`[guardian] #/child/${id} (ليس ابنه) ← منع ولا يظهر أي اسم`, !/الصف|المواد/.test(txt), txt);
  }
  await s.shot('forbidden');
  check('[guardian] لا أخطاء في وحدة التحكم', s.errors.filter((e) => !/403/.test(e)).length === 0, s.errors.join(' | '));
  await s.ctx.close();
}

/* الإدارة والأخصائي */
for (const [label, phone] of [['management', '50000002'], ['specialist', '50000003']]) {
  const s = await session(label, phone);
  await s.page.waitForSelector('text=كل المواد');
  check(`[${label}] يرى كل المواد`, (await s.page.locator('a.item .t').count()) >= 4);
  await s.shot('home');
  if (label === 'management') {
    await s.page.click('text=لوحة الإدارة (قراءة فقط)');
    await s.page.waitForSelector('text=قراءة فقط');
    check('[management] لوحة الإدارة بلا نماذج تعديل', (await s.page.locator('form, [data-edit], [data-del]').count()) === 0);
    await s.shot('admin');
  }
  await s.ctx.close();
}

/* الخروج */
{
  const s = await session('logout', '90000008');
  await s.page.click('#logout');
  await s.page.waitForSelector('#f-phone');
  await s.page.goto(`${BASE}/#/`);
  await s.page.waitForSelector('#f-phone');
  check('[logout] بعد الخروج يرجع لصفحة الدخول', true);
  await s.ctx.close();
}

await browser.close();
console.log(out.join('\n'));
console.log(`\n${pass} نجح، ${failN} فشل`);
process.exit(failN ? 1 : 0);
