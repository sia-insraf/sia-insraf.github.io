import { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { AppEnv, Role, SessionUser } from '../types';
import { randomToken, sha256 } from './crypto';
import { clientIp, fail, now } from './http';

export const COOKIE = 'sid';
const SESSION_MS = 30 * 24 * 3600 * 1000;

function cookieOpts(maxAgeSec: number) {
  // Secure دائماً: المتصفحات تقبله على http://localhost أثناء التطوير
  return { httpOnly: true, secure: true, sameSite: 'Lax' as const, path: '/', maxAge: maxAgeSec };
}

export async function createSession(c: Context<AppEnv>, userId: number) {
  const token = randomToken(32);
  const t = now();
  await c.env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at, ip, user_agent) VALUES (?,?,?,?,?,?)',
  ).bind(await sha256(token), userId, t + SESSION_MS, t, clientIp(c.req.raw), (c.req.header('user-agent') || '').slice(0, 200)).run();
  setCookie(c, COOKIE, token, cookieOpts(SESSION_MS / 1000));
}

export async function destroySession(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE);
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  deleteCookie(c, COOKIE, { path: '/', secure: true });
}

/** يحمّل المستخدم من الكوكي، مع ربطه بسجل الطالب/ولي الأمر حسب الدور. لا يثق بأي شيء يرسله المتصفح غير الكوكي. */
export async function loadUser(c: Context<AppEnv>): Promise<SessionUser | null> {
  const token = getCookie(c, COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const row = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.phone, u.role, u.active, s.expires_at,
            st.id AS student_id, st.class_id AS class_id, g.id AS guardian_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN students st ON st.user_id = u.id
       LEFT JOIN guardians g ON g.user_id = u.id
      WHERE s.token_hash = ?`,
  ).bind(await sha256(token)).first<any>();
  if (!row || !row.active || row.expires_at < now()) return null;
  return {
    id: row.id, name: row.name, phone: row.phone, role: row.role as Role,
    studentId: row.student_id, classId: row.class_id, guardianId: row.guardian_id,
  };
}

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const u = await loadUser(c);
  if (!u) fail(401, 'يلزم تسجيل الدخول');
  c.set('user', u);
  await next();
};

export const requireRole = (...roles: Role[]): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (!roles.includes(c.get('user').role)) fail(403, 'لا تملك صلاحية لهذا الإجراء');
  await next();
};

/** حماية CSRF إضافية فوق SameSite=Lax: أي طلب يغيّر بيانات لازم يأتي من نفس الأصل */
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin');
    const self = new URL(c.req.url).origin;
    if (!origin || origin !== self) fail(403, 'طلب من مصدر غير موثوق');
  }
  await next();
};
