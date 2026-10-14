-- منصة سلطان التعليمية — المخطط الأولي
-- التواريخ كلها بالمللي ثانية منذ 1970 (INTEGER)

PRAGMA foreign_keys = ON;

-- كل من يدخل المنصة: مدير، إدارة، معلم، أخصائي، طالب، ولي أمر
CREATE TABLE users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  phone       TEXT    NOT NULL UNIQUE,              -- 8 أرقام كويتية بلا مفتاح الدولة
  name        TEXT    NOT NULL,
  role        TEXT    NOT NULL CHECK (role IN ('admin','management','teacher','specialist','student','guardian')),
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_users_role ON users(role);

-- الصف = المرحلة + الشعبة (مثل: الصف 5 شعبة A)
CREATE TABLE classes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  grade       INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 12),
  section     TEXT    NOT NULL,
  name        TEXT    NOT NULL,                      -- اسم العرض، مثل "الخامس - أ"
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  UNIQUE (grade, section)
);

-- الطالب سجلّ مدرسي؛ وحسابه للدخول (user_id) اختياري لأن الصغار قد لا يملكون جوالاً
CREATE TABLE students (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  name        TEXT    NOT NULL,
  class_id    INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_students_class ON students(class_id);

-- ملف ولي الأمر مرتبط بحسابه
CREATE TABLE guardians (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- ربط ولي الأمر بأبنائه (أكثر من ابن، وأكثر من ولي أمر للابن)
CREATE TABLE guardian_students (
  guardian_id INTEGER NOT NULL REFERENCES guardians(id) ON DELETE CASCADE,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  relation    TEXT,                                  -- أب، أم، ...
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (guardian_id, student_id)
);
CREATE INDEX idx_gs_student ON guardian_students(student_id);

-- المادة تخص صفاً واحداً ومعلماً واحداً
CREATE TABLE subjects (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  class_id    INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  teacher_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  UNIQUE (class_id, name)
);
CREATE INDEX idx_subjects_teacher ON subjects(teacher_id);

CREATE TABLE lessons (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title       TEXT    NOT NULL,
  body        TEXT    NOT NULL DEFAULT '',
  youtube_id  TEXT,                                  -- معرّف الفيديو فقط (11 حرفاً)
  position    INTEGER NOT NULL DEFAULT 0,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_lessons_subject ON lessons(subject_id, position);

-- مرفقات الدروس في R2 (خاصة، تُعرض بروابط موقّعة فقط)
CREATE TABLE attachments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id   INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  r2_key      TEXT    NOT NULL UNIQUE,
  filename    TEXT    NOT NULL,
  mime        TEXT    NOT NULL,
  size        INTEGER NOT NULL,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_attachments_lesson ON attachments(lesson_id);

-- سجل التدقيق: كل إنشاء/تعديل/حذف
CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER,                               -- بلا مفتاح أجنبي حتى يبقى السجل لو حُذف المستخدم
  user_name   TEXT,
  action      TEXT    NOT NULL CHECK (action IN ('create','update','delete','login','logout')),
  entity      TEXT    NOT NULL,
  entity_id   TEXT,
  before_json TEXT,
  after_json  TEXT,
  ip          TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX idx_audit_created ON audit_log(created_at DESC);
CREATE INDEX idx_audit_entity ON audit_log(entity, entity_id);

-- رموز الدخول: رمز واحد فعّال لكل جوال، يُخزَّن مُجزّأً (hash) لا نصاً
CREATE TABLE otp_codes (
  phone       TEXT    PRIMARY KEY,
  code_hash   TEXT    NOT NULL,
  expires_at  INTEGER NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  sent_count  INTEGER NOT NULL DEFAULT 1,            -- عدد مرات الإرسال خلال الساعة الحالية
  window_start INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

-- الجلسات: نخزّن بصمة الرمز لا الرمز نفسه
CREATE TABLE sessions (
  token_hash  TEXT    PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  ip          TEXT,
  user_agent  TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
