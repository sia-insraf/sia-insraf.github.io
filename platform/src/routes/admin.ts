import { Hono, Context } from 'hono';
import { AppEnv } from '../types';
import { requireRole } from '../lib/session';
import { fail, intParam, now } from '../lib/http';
import { normalizePhone, optInt, role as parseRole, str } from '../lib/validate';
import { auditStmt } from '../lib/audit';

/**
 * لوحة المدير. القراءة: admin و management. الكتابة: admin فقط.
 * كل تعديل يُكتب مع سطر سجل التدقيق في نفس الـ batch.
 */
const admin = new Hono<AppEnv>();
admin.use('*', async (c, next) => {
  const r = c.get('user').role;
  const write = !['GET', 'HEAD'].includes(c.req.method);
  if (r !== 'admin' && !(r === 'management' && !write)) fail(403, 'لا تملك صلاحية لهذا الإجراء');
  await next();
});

async function body(c: Context<AppEnv>) {
  return (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
}

function phoneOf(v: unknown, optional = false): string | null {
  if (optional && (v === undefined || v === null || v === '')) return null;
  const p = normalizePhone(v);
  if (!p) fail(400, 'رقم الجوال غير صحيح — 8 أرقام');
  return p;
}

async function mustExist(db: D1Database, sql: string, id: number, msg: string) {
  if (!(await db.prepare(sql).bind(id).first())) fail(400, msg);
}

async function phoneFree(db: D1Database, phone: string, exceptUserId = 0) {
  if (await db.prepare('SELECT 1 FROM users WHERE phone = ? AND id != ?').bind(phone, exceptUserId).first()) {
    fail(409, 'رقم الجوال مسجّل لمستخدم آخر');
  }
}

/* ═════ المستخدمون ═════ */
admin.get('/users', async (c) => {
  const role = c.req.query('role');
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.phone, u.role, u.active, u.created_at,
            st.id AS student_id, st.class_id, cl.name AS class_name, g.id AS guardian_id
       FROM users u LEFT JOIN students st ON st.user_id = u.id LEFT JOIN classes cl ON cl.id = st.class_id
       LEFT JOIN guardians g ON g.user_id = u.id
      WHERE (? IS NULL OR u.role = ?) ORDER BY u.role, u.name`,
  ).bind(role ?? null, role ?? null).all();
  return c.json({ users: results });
});

admin.post('/users', async (c) => {
  const b = await body(c);
  const name = str(b.name, 'الاسم', { max: 120 });
  const phone = phoneOf(b.phone)!;
  const role = parseRole(b.role);
  const classId = optInt(b.class_id, 'الصف');
  if (role === 'student' && !classId) fail(400, 'اختر صف الطالب');
  if (classId) await mustExist(c.env.DB, 'SELECT 1 FROM classes WHERE id = ?', classId, 'الصف غير موجود');
  await phoneFree(c.env.DB, phone);

  const t = now();
  const id = await c.env.DB.prepare(
    'INSERT INTO users (phone, name, role, active, created_at, updated_at) VALUES (?,?,?,1,?,?) RETURNING id',
  ).bind(phone, name, role, t, t).first<number>('id');
  const extra: D1PreparedStatement[] = [];
  if (role === 'guardian') extra.push(c.env.DB.prepare('INSERT INTO guardians (user_id, created_at, updated_at) VALUES (?,?,?)').bind(id, t, t));
  if (role === 'student') {
    // لو فيه سجل طالب بلا حساب بنفس الاسم والصف نربطه بدل التكرار
    const sid = optInt(b.student_id, 'الطالب');
    if (sid) extra.push(c.env.DB.prepare('UPDATE students SET user_id = ?, updated_at = ? WHERE id = ? AND user_id IS NULL').bind(id, t, sid));
    else extra.push(c.env.DB.prepare('INSERT INTO students (user_id, name, class_id, created_at, updated_at) VALUES (?,?,?,?,?)').bind(id, name, classId, t, t));
  }
  await c.env.DB.batch([...extra, auditStmt(c, 'create', 'user', id, null, { name, phone, role, class_id: classId })]);
  return c.json({ id }, 201);
});

admin.put('/users/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  const before = await c.env.DB.prepare('SELECT id, name, phone, role, active FROM users WHERE id = ?').bind(id).first<any>();
  if (!before) fail(404, 'المستخدم غير موجود');
  const b = await body(c);
  const name = str(b.name, 'الاسم', { max: 120 });
  const phone = phoneOf(b.phone)!;
  const active = [false, 0, '0', 'false'].includes(b.active as never) ? 0 : 1;
  if (id === c.get('user').id && !active) fail(400, 'لا يمكنك تعطيل حسابك');
  // تغيير الدور غير مسموح بعد الإنشاء لأنه يغيّر الجداول المرتبطة (طالب/ولي أمر)
  if (b.role !== undefined && b.role !== before.role) fail(400, 'لا يمكن تغيير الدور — احذف المستخدم وأنشئه من جديد');
  await phoneFree(c.env.DB, phone, id);
  const t = now();
  const stmts = [
    c.env.DB.prepare('UPDATE users SET name=?, phone=?, active=?, updated_at=? WHERE id=?').bind(name, phone, active, t, id),
  ];
  if (!active) stmts.push(c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id));
  if (before.role === 'student') {
    const classId = optInt(b.class_id, 'الصف');
    if (classId) {
      await mustExist(c.env.DB, 'SELECT 1 FROM classes WHERE id = ?', classId, 'الصف غير موجود');
      stmts.push(c.env.DB.prepare('UPDATE students SET class_id = ?, name = ?, updated_at = ? WHERE user_id = ?').bind(classId, name, t, id));
    }
  }
  stmts.push(auditStmt(c, 'update', 'user', id, before, { name, phone, active, class_id: b.class_id ?? undefined }));
  await c.env.DB.batch(stmts);
  return c.json({ ok: true });
});

admin.delete('/users/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  if (id === c.get('user').id) fail(400, 'لا يمكنك حذف حسابك');
  const before = await c.env.DB.prepare('SELECT id, name, phone, role FROM users WHERE id = ?').bind(id).first();
  if (!before) fail(404, 'المستخدم غير موجود');
  await c.env.DB.batch([
    // سجل الطالب المدرسي يبقى (user_id يصير NULL)، وملف ولي الأمر وروابطه تُحذف
    c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
    auditStmt(c, 'delete', 'user', id, before, null),
  ]);
  return c.json({ ok: true });
});

/* ═════ الصفوف والشعب ═════ */
admin.get('/classes', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count
       FROM classes c ORDER BY grade, section`,
  ).all();
  return c.json({ classes: results });
});

function classInput(b: Record<string, unknown>) {
  const grade = Number(b.grade);
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) fail(400, 'المرحلة من 1 إلى 12');
  const section = str(b.section, 'الشعبة', { max: 10 }).toUpperCase();
  const name = str(b.name, 'الاسم', { optional: true, max: 60 }) || `الصف ${grade} - ${section}`;
  return { grade, section, name };
}

function uniqueGuard(e: unknown, msg: string): never {
  if (String((e as Error)?.message || e).includes('UNIQUE')) fail(409, msg);
  throw e;
}

admin.post('/classes', async (c) => {
  const inp = classInput(await body(c));
  const t = now();
  const id = await c.env.DB.prepare('INSERT INTO classes (grade, section, name, created_at, updated_at) VALUES (?,?,?,?,?) RETURNING id')
    .bind(inp.grade, inp.section, inp.name, t, t).first<number>('id').catch((e) => uniqueGuard(e, 'هذه الشعبة موجودة'));
  await auditStmt(c, 'create', 'class', id, null, inp).run();
  return c.json({ id }, 201);
});

admin.put('/classes/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  const before = await c.env.DB.prepare('SELECT grade, section, name FROM classes WHERE id = ?').bind(id).first();
  if (!before) fail(404, 'الصف غير موجود');
  const inp = classInput(await body(c));
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE classes SET grade=?, section=?, name=?, updated_at=? WHERE id=?').bind(inp.grade, inp.section, inp.name, now(), id),
    auditStmt(c, 'update', 'class', id, before, inp),
  ]).catch((e) => uniqueGuard(e, 'هذه الشعبة موجودة'));
  return c.json({ ok: true });
});

admin.delete('/classes/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  const before = await c.env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(id).first();
  if (!before) fail(404, 'الصف غير موجود');
  if (await c.env.DB.prepare('SELECT 1 FROM subjects WHERE class_id = ?').bind(id).first()) {
    fail(409, 'احذف مواد هذا الصف أو انقلها أولاً');
  }
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM classes WHERE id = ?').bind(id), auditStmt(c, 'delete', 'class', id, before, null)]);
  return c.json({ ok: true });
});

/* ═════ المواد ═════ */
admin.get('/subjects', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT s.id, s.name, s.class_id, c.name AS class_name, s.teacher_id, t.name AS teacher_name
       FROM subjects s JOIN classes c ON c.id = s.class_id LEFT JOIN users t ON t.id = s.teacher_id
      ORDER BY c.grade, c.section, s.name`,
  ).all();
  return c.json({ subjects: results });
});

async function subjectInput(db: D1Database, b: Record<string, unknown>) {
  const name = str(b.name, 'اسم المادة', { max: 80 });
  const class_id = optInt(b.class_id, 'الصف');
  if (!class_id) fail(400, 'اختر الصف');
  await mustExist(db, 'SELECT 1 FROM classes WHERE id = ?', class_id, 'الصف غير موجود');
  const teacher_id = optInt(b.teacher_id, 'المعلم');
  if (teacher_id) await mustExist(db, "SELECT 1 FROM users WHERE id = ? AND role = 'teacher'", teacher_id, 'المعلم غير موجود');
  return { name, class_id, teacher_id };
}

admin.post('/subjects', async (c) => {
  const inp = await subjectInput(c.env.DB, await body(c));
  const t = now();
  const id = await c.env.DB.prepare('INSERT INTO subjects (name, class_id, teacher_id, created_at, updated_at) VALUES (?,?,?,?,?) RETURNING id')
    .bind(inp.name, inp.class_id, inp.teacher_id, t, t).first<number>('id').catch((e) => uniqueGuard(e, 'المادة موجودة لهذا الصف'));
  await auditStmt(c, 'create', 'subject', id, null, inp).run();
  return c.json({ id }, 201);
});

admin.put('/subjects/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  const before = await c.env.DB.prepare('SELECT name, class_id, teacher_id FROM subjects WHERE id = ?').bind(id).first();
  if (!before) fail(404, 'المادة غير موجودة');
  const inp = await subjectInput(c.env.DB, await body(c));
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE subjects SET name=?, class_id=?, teacher_id=?, updated_at=? WHERE id=?').bind(inp.name, inp.class_id, inp.teacher_id, now(), id),
    auditStmt(c, 'update', 'subject', id, before, inp),
  ]).catch((e) => uniqueGuard(e, 'المادة موجودة لهذا الصف'));
  return c.json({ ok: true });
});

admin.delete('/subjects/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  const before = await c.env.DB.prepare('SELECT * FROM subjects WHERE id = ?').bind(id).first();
  if (!before) fail(404, 'المادة غير موجودة');
  const { results: files } = await c.env.DB.prepare(
    'SELECT a.r2_key FROM attachments a JOIN lessons l ON l.id = a.lesson_id WHERE l.subject_id = ?',
  ).bind(id).all<any>();
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM subjects WHERE id = ?').bind(id), auditStmt(c, 'delete', 'subject', id, before, null)]);
  if (files.length) await c.env.FILES.delete(files.map((f) => f.r2_key));
  return c.json({ ok: true });
});

/* ═════ سجلات الطلبة (حتى من لا يملك جوالاً) ═════ */
admin.get('/students', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT st.id, st.name, st.class_id, c.name AS class_name, st.user_id, u.phone,
            (SELECT GROUP_CONCAT(gu.name, '، ') FROM guardian_students gs JOIN guardians g ON g.id = gs.guardian_id
               JOIN users gu ON gu.id = g.user_id WHERE gs.student_id = st.id) AS guardians
       FROM students st LEFT JOIN classes c ON c.id = st.class_id LEFT JOIN users u ON u.id = st.user_id
      ORDER BY c.grade, c.section, st.name`,
  ).all();
  return c.json({ students: results });
});

admin.post('/students', async (c) => {
  const b = await body(c);
  const name = str(b.name, 'الاسم', { max: 120 });
  const class_id = optInt(b.class_id, 'الصف');
  if (!class_id) fail(400, 'اختر الصف');
  await mustExist(c.env.DB, 'SELECT 1 FROM classes WHERE id = ?', class_id, 'الصف غير موجود');
  const phone = phoneOf(b.phone, true);
  const t = now();
  let userId: number | null = null;
  if (phone) {
    await phoneFree(c.env.DB, phone);
    userId = await c.env.DB.prepare("INSERT INTO users (phone, name, role, active, created_at, updated_at) VALUES (?,?,'student',1,?,?) RETURNING id")
      .bind(phone, name, t, t).first<number>('id');
  }
  const id = await c.env.DB.prepare('INSERT INTO students (user_id, name, class_id, created_at, updated_at) VALUES (?,?,?,?,?) RETURNING id')
    .bind(userId, name, class_id, t, t).first<number>('id');
  await auditStmt(c, 'create', 'student', id, null, { name, class_id, phone, user_id: userId }).run();
  return c.json({ id }, 201);
});

admin.put('/students/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  const before = await c.env.DB.prepare('SELECT name, class_id, user_id FROM students WHERE id = ?').bind(id).first<any>();
  if (!before) fail(404, 'الطالب غير موجود');
  const b = await body(c);
  const name = str(b.name, 'الاسم', { max: 120 });
  const class_id = optInt(b.class_id, 'الصف');
  if (!class_id) fail(400, 'اختر الصف');
  await mustExist(c.env.DB, 'SELECT 1 FROM classes WHERE id = ?', class_id, 'الصف غير موجود');
  const t = now();
  const stmts = [c.env.DB.prepare('UPDATE students SET name=?, class_id=?, updated_at=? WHERE id=?').bind(name, class_id, t, id)];
  if (before.user_id) stmts.push(c.env.DB.prepare('UPDATE users SET name=?, updated_at=? WHERE id=?').bind(name, t, before.user_id));
  stmts.push(auditStmt(c, 'update', 'student', id, before, { name, class_id }));
  await c.env.DB.batch(stmts);
  return c.json({ ok: true });
});

admin.delete('/students/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  const before = await c.env.DB.prepare('SELECT * FROM students WHERE id = ?').bind(id).first<any>();
  if (!before) fail(404, 'الطالب غير موجود');
  const stmts = [c.env.DB.prepare('DELETE FROM students WHERE id = ?').bind(id)];
  if (before.user_id) stmts.push(c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(before.user_id));
  stmts.push(auditStmt(c, 'delete', 'student', id, before, null));
  await c.env.DB.batch(stmts);
  return c.json({ ok: true });
});

/* ═════ ربط ولي الأمر بالطالب ═════ */
admin.get('/links', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT gs.guardian_id, gu.id AS guardian_user_id, gu.name AS guardian_name, gu.phone AS guardian_phone,
            st.id AS student_id, st.name AS student_name, c.name AS class_name, gs.relation
       FROM guardian_students gs JOIN guardians g ON g.id = gs.guardian_id JOIN users gu ON gu.id = g.user_id
       JOIN students st ON st.id = gs.student_id LEFT JOIN classes c ON c.id = st.class_id
      ORDER BY gu.name, st.name`,
  ).all();
  return c.json({ links: results });
});

admin.post('/links', async (c) => {
  const b = await body(c);
  const guardianUserId = optInt(b.guardian_user_id, 'ولي الأمر');
  const studentId = optInt(b.student_id, 'الطالب');
  if (!guardianUserId || !studentId) fail(400, 'اختر ولي الأمر والطالب');
  const relation = str(b.relation, 'صلة القرابة', { optional: true, max: 30 }) || null;
  const g = await c.env.DB.prepare('SELECT id FROM guardians WHERE user_id = ?').bind(guardianUserId).first<number>('id');
  if (!g) fail(400, 'ولي الأمر غير موجود');
  await mustExist(c.env.DB, 'SELECT 1 FROM students WHERE id = ?', studentId, 'الطالب غير موجود');
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO guardian_students (guardian_id, student_id, relation, created_at) VALUES (?,?,?,?)').bind(g, studentId, relation, now()),
    auditStmt(c, 'create', 'guardian_link', `${guardianUserId}:${studentId}`, null, { guardian_user_id: guardianUserId, student_id: studentId, relation }),
  ]).catch((e) => uniqueGuard(e, 'الطالب مربوط بولي الأمر هذا مسبقاً'));
  return c.json({ ok: true }, 201);
});

admin.delete('/links/:guardianUserId/:studentId', async (c) => {
  const gu = intParam(c.req.param('guardianUserId'));
  const sid = intParam(c.req.param('studentId'));
  const g = await c.env.DB.prepare('SELECT id FROM guardians WHERE user_id = ?').bind(gu).first<number>('id');
  const r = g ? await c.env.DB.prepare('SELECT relation FROM guardian_students WHERE guardian_id = ? AND student_id = ?').bind(g, sid).first() : null;
  if (!r) fail(404, 'الربط غير موجود');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM guardian_students WHERE guardian_id = ? AND student_id = ?').bind(g, sid),
    auditStmt(c, 'delete', 'guardian_link', `${gu}:${sid}`, { guardian_user_id: gu, student_id: sid, ...r }, null),
  ]);
  return c.json({ ok: true });
});

/* ═════ سجل التدقيق ═════ */
admin.get('/audit', async (c) => {
  const limit = Math.min(Number(c.req.query('limit')) || 100, 500);
  const before = Number(c.req.query('before')) || Number.MAX_SAFE_INTEGER;
  const { results } = await c.env.DB.prepare('SELECT * FROM audit_log WHERE id < ? ORDER BY id DESC LIMIT ?').bind(before, limit).all();
  return c.json({ entries: results });
});

const FOOTER = 'تم تطوير التطبيق بواسطة بدر المسلم';
const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // منع حقن الصيغ في Excel
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

admin.get('/audit.csv', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 10000').all<any>();
  const head = ['#', 'الوقت', 'المستخدم', 'الإجراء', 'الكيان', 'المعرّف', 'قبل', 'بعد', 'IP'];
  const rows = results.map((r) => [r.id, new Date(r.created_at).toISOString(), r.user_name, r.action, r.entity, r.entity_id, r.before_json, r.after_json, r.ip]);
  const csv = '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + `\r\n\r\n${csvCell(FOOTER)}\r\n`;
  return c.body(csv, 200, {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
  });
});

export default admin;
