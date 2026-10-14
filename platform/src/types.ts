export type Role = 'admin' | 'management' | 'teacher' | 'specialist' | 'student' | 'guardian';
export const ROLES: Role[] = ['admin', 'management', 'teacher', 'specialist', 'student', 'guardian'];

export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  ASSETS: Fetcher;
  APP_ENV: string;
  SIGNING_SECRET: string;
}

export interface SessionUser {
  id: number;
  name: string;
  phone: string;
  role: Role;
  // يُملأ حسب الدور مرة واحدة في كل طلب
  studentId?: number | null;    // للطالب: سجله
  classId?: number | null;      // للطالب: صفه
  guardianId?: number | null;   // لولي الأمر: ملفه
}

export type AppEnv = { Bindings: Env; Variables: { user: SessionUser } };
