import { Hono } from 'hono';
import { AppEnv } from '../types';
import { canEditSubject, canViewStudent, canViewSubject, subjectOfLesson, subjectScope, studentScope } from '../lib/access';
import { fail, forbid, intParam, now } from '../lib/http';
import { str, youtubeId } from '../lib/validate';
import { auditStmt } from '../lib/audit';
import { MAX_UPLOAD_BYTES, signFileUrl, sniff } from '../lib/files';

const content = new Hono<AppEnv>();

const SUBJECT_COLS = `s.id, s.name, s.class_id, c.name AS class_name, s.teacher_id, t.name AS teacher_name,
  (SELECT COUNT(*) FROM lessons l WHERE l.subject_id = s.id) AS lesson_count`;
const SUBJECT_FROM = `subjects s JOIN classes c ON c.id = s.class_id LEFT JOIN users t ON t.id = s.teacher_id`;

/* ───── من أنا ───── */
content.get('/me', async (c) => {
  const u = c.get('user');
  const out: any = { id: u.id, name: u.name, phone: u.phone, role: u.role };
  if (u.role === 'student' && u.studentId) {
    out.student = await c.env.DB.prepare(
      'SELECT st.id, st.name, st.class_id, c.name AS class_name FROM students st LEFT JOIN classes c ON c.id = st.class_id WHERE st.id = ?',
    ).bind(u.studentId).first();
  }
  if (u.role === 'guardian') {
    const { results } = await c.env.DB.prepare(
      `SELECT st.id, st.name, st.class_id, c.name AS class_name, gs.relation
         FROM guardian_students gs JOIN students st ON st.id = gs.student_id LEFT JOIN classes c ON c.id = st.class_id
        WHERE gs.guardian_id = ? ORDER BY st.name`,
    ).bind(u.guardianId ?? -1).all();
    out.children = results;
  }
  return c.json(out);
});

/* ───── المواد ───── */
content.get('/subjects', async (c) => {
  const u = c.get('user');
  const sc = subjectScope(u);
  const { results } = await c.env.DB.prepare(
    `SELECT ${SUBJECT_COLS} FROM ${SUBJECT_FROM} WHERE (${sc.sql}) ORDER BY c.grade, c.section, s.name`,
  ).bind(...sc.binds).all();
  return c.json({ subjects: results });
});

content.get('/subjects/:id', async (c) => {
  const u = c.get('user');
  const id = intParam(c.req.param('id'));
  if (!(await canViewSubject(c.env.DB, u, id))) forbid();
  const subject = await c.env.DB.prepare(`SELECT ${SUBJECT_COLS} FROM ${SUBJECT_FROM} WHERE s.id = ?`).bind(id).first();
  const { results: lessons } = await c.env.DB.prepare(
    `SELECT l.id, l.title, l.position, l.youtube_id IS NOT NULL AS has_video, l.updated_at,
            (SELECT COUNT(*) FROM attachments a WHERE a.lesson_id = l.id) AS attachment_count
       FROM lessons l WHERE l.subject_id = ? ORDER BY l.position, l.id`,
  ).bind(id).all();
  return c.json({ subject, lessons, can_edit: await canEditSubject(c.env.DB, u, id) });
});

/* ───── الطلبة (ولي الأمر يرى أبناءه فقط، الطالب نفسه فقط، المعلم طلبة صفوفه) ───── */
content.get('/students', async (c) => {
  const u = c.get('user');
  const sc = studentScope(u);
  const { results } = await c.env.DB.prepare(
    `SELECT st.id, st.name, st.class_id, c.name AS class_name FROM students st LEFT JOIN classes c ON c.id = st.class_id
      WHERE (${sc.sql}) ORDER BY c.grade, c.section, st.name`,
  ).bind(...sc.binds).all();
  return c.json({ students: results });
});

content.get('/students/:id', async (c) => {
  const u = c.get('user');
  const id = intParam(c.req.param('id'));
  if (!(await canViewStudent(c.env.DB, u, id))) forbid();
  const student = await c.env.DB.prepare(
    'SELECT st.id, st.name, st.class_id, c.name AS class_name FROM students st LEFT JOIN classes c ON c.id = st.class_id WHERE st.id = ?',
  ).bind(id).first<any>();
  // مواد الطالب = مواد صفّه، ومحصورة أيضاً بما يحق للمستخدم رؤيته
  const sc = subjectScope(u);
  const { results: subjects } = await c.env.DB.prepare(
    `SELECT ${SUBJECT_COLS} FROM ${SUBJECT_FROM} WHERE s.class_id = ? AND (${sc.sql}) ORDER BY s.name`,
  ).bind(student.class_id ?? -1, ...sc.binds).all();
  return c.json({ student, subjects });
});

/* ───── الدروس ───── */
content.get('/lessons/:id', async (c) => {
  const u = c.get('user');
  const id = intParam(c.req.param('id'));
  const subjectId = await subjectOfLesson(c.env.DB, id);
  if (!subjectId || !(await canViewSubject(c.env.DB, u, subjectId))) forbid();
  const lesson = await c.env.DB.prepare(
    `SELECT l.id, l.subject_id, s.name AS subject_name, l.title, l.body, l.youtube_id, l.position, l.updated_at
       FROM lessons l JOIN subjects s ON s.id = l.subject_id WHERE l.id = ?`,
  ).bind(id).first();
  const { results } = await c.env.DB.prepare(
    'SELECT id, filename, mime, size FROM attachments WHERE lesson_id = ? ORDER BY id',
  ).bind(id).all<any>();
  const attachments = await Promise.all(results.map(async (a) => ({ ...a, ...(await signFileUrl(c.env, a.id)) })));
  return c.json({ lesson, attachments, can_edit: await canEditSubject(c.env.DB, u, subjectId) });
});

function lessonInput(body: any) {
  return {
    title: str(body.title, 'العنوان', { max: 200 }),
    body: str(body.body, 'النص', { max: 50_000, optional: true }),
    youtube_id: youtubeId(body.youtube),
  };
}

content.post('/subjects/:id/lessons', async (c) => {
  const u = c.get('user');
  const subjectId = intParam(c.req.param('id'));
  if (!(await canEditSubject(c.env.DB, u, subjectId))) forbid();
  const inp = lessonInput(await c.req.json().catch(() => ({})));
  const t = now();
  const pos = await c.env.DB.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM lessons WHERE subject_id = ?').bind(subjectId).first<number>('p');
  const r = await c.env.DB.prepare(
    `INSERT INTO lessons (subject_id, title, body, youtube_id, position, created_by, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?) RETURNING id`,
  ).bind(subjectId, inp.title, inp.body, inp.youtube_id, pos, u.id, t, t).first<number>('id');
  await auditStmt(c, 'create', 'lesson', r, null, { subject_id: subjectId, ...inp, position: pos }).run();
  return c.json({ id: r }, 201);
});

content.put('/lessons/:id', async (c) => {
  const u = c.get('user');
  const id = intParam(c.req.param('id'));
  const subjectId = await subjectOfLesson(c.env.DB, id);
  if (!subjectId || !(await canEditSubject(c.env.DB, u, subjectId))) forbid();
  const inp = lessonInput(await c.req.json().catch(() => ({})));
  const before = await c.env.DB.prepare('SELECT title, body, youtube_id FROM lessons WHERE id = ?').bind(id).first();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE lessons SET title=?, body=?, youtube_id=?, updated_at=? WHERE id=?')
      .bind(inp.title, inp.body, inp.youtube_id, now(), id),
    auditStmt(c, 'update', 'lesson', id, before, inp),
  ]);
  return c.json({ ok: true });
});

content.delete('/lessons/:id', async (c) => {
  const u = c.get('user');
  const id = intParam(c.req.param('id'));
  const subjectId = await subjectOfLesson(c.env.DB, id);
  if (!subjectId || !(await canEditSubject(c.env.DB, u, subjectId))) forbid();
  const before = await c.env.DB.prepare('SELECT * FROM lessons WHERE id = ?').bind(id).first();
  const { results: files } = await c.env.DB.prepare('SELECT r2_key FROM attachments WHERE lesson_id = ?').bind(id).all<any>();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM lessons WHERE id = ?').bind(id),
    auditStmt(c, 'delete', 'lesson', id, before, null),
  ]);
  if (files.length) await c.env.FILES.delete(files.map((f) => f.r2_key));
  return c.json({ ok: true });
});

/** ترتيب الدروس: مصفوفة معرّفات بالترتيب الجديد، ولازم تكون كل دروس المادة بالضبط */
content.put('/subjects/:id/lessons/order', async (c) => {
  const u = c.get('user');
  const subjectId = intParam(c.req.param('id'));
  if (!(await canEditSubject(c.env.DB, u, subjectId))) forbid();
  const body = await c.req.json().catch(() => ({}));
  const ids: unknown = body.ids;
  if (!Array.isArray(ids) || !ids.every((x) => Number.isInteger(x))) fail(400, 'ترتيب غير صالح');
  const { results } = await c.env.DB.prepare('SELECT id, position FROM lessons WHERE subject_id = ? ORDER BY position, id').bind(subjectId).all<any>();
  const current = results.map((r) => r.id);
  if (ids.length !== current.length || new Set(ids).size !== ids.length || !ids.every((x) => current.includes(x))) {
    fail(400, 'قائمة الدروس لا تطابق دروس المادة');
  }
  await c.env.DB.batch([
    ...(ids as number[]).map((lid, i) => c.env.DB.prepare('UPDATE lessons SET position = ? WHERE id = ? AND subject_id = ?').bind(i + 1, lid, subjectId)),
    auditStmt(c, 'update', 'lesson_order', subjectId, { ids: current }, { ids }),
  ]);
  return c.json({ ok: true });
});

/* ───── المرفقات ───── */
content.post('/lessons/:id/attachments', async (c) => {
  const u = c.get('user');
  const lessonId = intParam(c.req.param('id'));
  const subjectId = await subjectOfLesson(c.env.DB, lessonId);
  if (!subjectId || !(await canEditSubject(c.env.DB, u, subjectId))) forbid();

  const len = Number(c.req.header('content-length') || 0);
  if (len > MAX_UPLOAD_BYTES + 64 * 1024) fail(413, 'حجم الملف أكبر من 15 ميغابايت');
  const form = await c.req.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file === 'string') fail(400, 'اختر ملفاً');
  if (file.size === 0) fail(400, 'الملف فارغ');
  if (file.size > MAX_UPLOAD_BYTES) fail(413, 'حجم الملف أكبر من 15 ميغابايت');

  const buf = await file.arrayBuffer();
  const kind = sniff(new Uint8Array(buf.slice(0, 16)));
  if (!kind) fail(415, 'نوع الملف غير مسموح — PDF أو صور فقط');

  const filename = (file.name || `file.${kind.ext}`).replace(/[\\/\u0000-\u001f"]/g, '_').slice(0, 150);
  const key = `lessons/${lessonId}/${crypto.randomUUID()}.${kind.ext}`;
  await c.env.FILES.put(key, buf, { httpMetadata: { contentType: kind.mime } });
  const t = now();
  const id = await c.env.DB.prepare(
    'INSERT INTO attachments (lesson_id, r2_key, filename, mime, size, created_by, created_at) VALUES (?,?,?,?,?,?,?) RETURNING id',
  ).bind(lessonId, key, filename, kind.mime, file.size, u.id, t).first<number>('id');
  await auditStmt(c, 'create', 'attachment', id, null, { lesson_id: lessonId, filename, mime: kind.mime, size: file.size }).run();
  return c.json({ id, filename, mime: kind.mime, size: file.size }, 201);
});

content.delete('/attachments/:id', async (c) => {
  const u = c.get('user');
  const id = intParam(c.req.param('id'));
  const a = await c.env.DB.prepare(
    'SELECT a.*, l.subject_id FROM attachments a JOIN lessons l ON l.id = a.lesson_id WHERE a.id = ?',
  ).bind(id).first<any>();
  if (!a || !(await canEditSubject(c.env.DB, u, a.subject_id))) forbid();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM attachments WHERE id = ?').bind(id),
    auditStmt(c, 'delete', 'attachment', id, { lesson_id: a.lesson_id, filename: a.filename, r2_key: a.r2_key }, null),
  ]);
  await c.env.FILES.delete(a.r2_key);
  return c.json({ ok: true });
});

export default content;
