// يولّد seed/seed.sql — بيانات تجريبية فقط (أسماء وأرقام وهمية)
import { writeFileSync } from 'node:fs';

const t = Date.UTC(2026, 8, 1);
const q = (s) => (s === null || s === undefined ? 'NULL' : typeof s === 'number' ? String(s) : `'${String(s).replace(/'/g, "''")}'`);
const out = ['-- بيانات تجريبية — مولّدة من scripts/gen-seed.mjs', 'PRAGMA foreign_keys = ON;'];
const ins = (table, row) => out.push(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(q).join(', ')});`);

let uid = 0;
const user = (phone, name, role) => { const id = ++uid; ins('users', { id, phone, name, role, active: 1, created_at: t, updated_at: t }); return id; };

// الإدارة
user('50000001', 'مدير النظام', 'admin');
user('50000002', 'أ. سعاد الإدارية', 'management');
user('50000003', 'أ. منى الأخصائية', 'specialist');

// المعلمون (3)
const teachers = [
  user('60000001', 'أ. خالد الرشيدي', 'teacher'),
  user('60000002', 'أ. فاطمة العنزي', 'teacher'),
  user('60000003', 'أ. يوسف الكندري', 'teacher'),
];

// الصفان
ins('classes', { id: 1, grade: 5, section: 'A', name: 'الخامس - A', created_at: t, updated_at: t });
ins('classes', { id: 2, grade: 5, section: 'B', name: 'الخامس - B', created_at: t, updated_at: t });

// المواد (4): المعلم 1 يدرّس الصفين، والمعلم 2 صف A فقط، والمعلم 3 صف B فقط
const subjects = [
  { id: 1, name: 'الرياضيات', class_id: 1, teacher_id: teachers[0] },
  { id: 2, name: 'اللغة العربية', class_id: 1, teacher_id: teachers[1] },
  { id: 3, name: 'الرياضيات', class_id: 2, teacher_id: teachers[0] },
  { id: 4, name: 'العلوم', class_id: 2, teacher_id: teachers[2] },
];
for (const s of subjects) ins('subjects', { ...s, created_at: t, updated_at: t });

// الطلبة (14): 7 في كل صف، ولكل واحد حساب دخول
const names = ['عبدالله', 'محمد', 'سارة', 'نورة', 'فيصل', 'ريم', 'حمد', 'جنى', 'علي', 'لولوة', 'بدر', 'دانة', 'مشاري', 'شهد'];
const fam = ['الصباح', 'المطيري', 'العجمي', 'الشمري', 'الهاجري', 'الفضلي', 'العتيبي', 'المطيري', 'العجمي', 'الشمري', 'الهاجري', 'الدوسري', 'البلوشي', 'القحطاني'];
const students = names.map((n, i) => {
  const userId = user(`9${String(i + 1).padStart(7, '0')}`, `${n} ${fam[i]}`, 'student');
  const id = i + 1;
  ins('students', { id, user_id: userId, name: `${n} ${fam[i]}`, class_id: i < 7 ? 1 : 2, created_at: t, updated_at: t });
  return id;
});

// أولياء الأمور (10): أربعة منهم لهم ابنان في صفين مختلفين
const gnames = ['أبو عبدالله', 'أبو محمد', 'أم سارة', 'أم نورة', 'أبو فيصل', 'أم ريم', 'أبو حمد', 'أم دانة', 'أبو مشاري', 'أم شهد'];
const links = [[1, 9], [2, 8], [3, 10], [4, 11], [5], [6], [7], [12], [13], [14]];
gnames.forEach((n, i) => {
  const userId = user(`6500${String(i + 1).padStart(4, '0')}`, `${n} ${fam[links[i][0] - 1]}`, 'guardian');
  ins('guardians', { id: i + 1, user_id: userId, created_at: t, updated_at: t });
  for (const s of links[i]) ins('guardian_students', { guardian_id: i + 1, student_id: students[s - 1], relation: n.startsWith('أم') ? 'أم' : 'أب', created_at: t });
});

// دروس تجريبية
const lessons = [
  [1, 'الكسور العادية', 'نتعرف في هذا الدرس على البسط والمقام وكيف نقارن بين كسرين.', 'dQw4w9WgXcQ'],
  [1, 'جمع الكسور', 'جمع كسرين لهما نفس المقام، ثم كسرين بمقامين مختلفين.', null],
  [2, 'الجملة الاسمية', 'المبتدأ والخبر وعلامات رفعهما.', null],
  [3, 'الأعداد العشرية', 'قراءة الأعداد العشرية وكتابتها.', null],
  [4, 'دورة حياة النبات', 'من البذرة إلى الزهرة: مراحل نمو النبات.', 'M7lc1UVf-VE'],
];
lessons.forEach(([subject_id, title, body, youtube_id], i) => {
  ins('lessons', { id: i + 1, subject_id, title, body, youtube_id, position: i + 1, created_by: subjects[subject_id - 1].teacher_id, created_at: t, updated_at: t });
});

writeFileSync(new URL('../seed/seed.sql', import.meta.url), out.join('\n') + '\n');
console.log(`seed.sql: ${uid} users, ${students.length} students, ${gnames.length} guardians, ${subjects.length} subjects`);
