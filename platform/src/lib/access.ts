/**
 * قواعد الصلاحيات — كلها تُطبَّق في الخادم على كل طلب، بالاستعلام من قاعدة البيانات
 * (لا نثق بأي معرّف صف أو طالب يأتي من المتصفح).
 *
 *  admin       : كل شيء قراءة وكتابة
 *  management  : قراءة كل المواد والدروس والطلبة، بلا تعديل
 *  specialist  : قراءة كل المواد والدروس والطلبة، بلا تعديل
 *  teacher     : مواده فقط (subjects.teacher_id)، وطلبة الصفوف التي يدرّسها، ويعدّل دروس مواده
 *  student     : مواد صفّه فقط، وسجلّه فقط
 *  guardian    : أبناؤه المربوطون به فقط، ومواد صفوفهم فقط
 */
import { SessionUser } from '../types';

const SEE_ALL = new Set(['admin', 'management', 'specialist']);

/** شرط SQL على جدول المواد (alias s) يحصر ما يراه المستخدم */
export function subjectScope(u: SessionUser): { sql: string; binds: unknown[] } {
  if (SEE_ALL.has(u.role)) return { sql: '1=1', binds: [] };
  switch (u.role) {
    case 'teacher':
      return { sql: 's.teacher_id = ?', binds: [u.id] };
    case 'student':
      return { sql: 's.class_id = ?', binds: [u.classId ?? -1] };
    case 'guardian':
      return {
        sql: `s.class_id IN (SELECT st.class_id FROM guardian_students gs JOIN students st ON st.id = gs.student_id
                              WHERE gs.guardian_id = ? AND st.class_id IS NOT NULL)`,
        binds: [u.guardianId ?? -1],
      };
    default:
      return { sql: '0=1', binds: [] };
  }
}

/** شرط SQL على جدول الطلبة (alias st) */
export function studentScope(u: SessionUser): { sql: string; binds: unknown[] } {
  if (SEE_ALL.has(u.role)) return { sql: '1=1', binds: [] };
  switch (u.role) {
    case 'teacher':
      return { sql: 'st.class_id IN (SELECT class_id FROM subjects WHERE teacher_id = ?)', binds: [u.id] };
    case 'student':
      return { sql: 'st.id = ?', binds: [u.studentId ?? -1] };
    case 'guardian':
      return { sql: 'st.id IN (SELECT student_id FROM guardian_students WHERE guardian_id = ?)', binds: [u.guardianId ?? -1] };
    default:
      return { sql: '0=1', binds: [] };
  }
}

export async function canViewSubject(db: D1Database, u: SessionUser, subjectId: number): Promise<boolean> {
  const sc = subjectScope(u);
  const r = await db.prepare(`SELECT 1 FROM subjects s WHERE s.id = ? AND (${sc.sql})`).bind(subjectId, ...sc.binds).first();
  return !!r;
}

export async function canViewStudent(db: D1Database, u: SessionUser, studentId: number): Promise<boolean> {
  const sc = studentScope(u);
  const r = await db.prepare(`SELECT 1 FROM students st WHERE st.id = ? AND (${sc.sql})`).bind(studentId, ...sc.binds).first();
  return !!r;
}

/** تعديل الدروس: المدير، أو معلم المادة نفسه */
export async function canEditSubject(db: D1Database, u: SessionUser, subjectId: number): Promise<boolean> {
  if (u.role === 'admin') return !!(await db.prepare('SELECT 1 FROM subjects WHERE id = ?').bind(subjectId).first());
  if (u.role !== 'teacher') return false;
  return !!(await db.prepare('SELECT 1 FROM subjects WHERE id = ? AND teacher_id = ?').bind(subjectId, u.id).first());
}

export async function subjectOfLesson(db: D1Database, lessonId: number): Promise<number | null> {
  const r = await db.prepare('SELECT subject_id FROM lessons WHERE id = ?').bind(lessonId).first<{ subject_id: number }>();
  return r?.subject_id ?? null;
}
